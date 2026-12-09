import { nanoid } from "nanoid";
import { z } from "zod";
import type {
  DesignThemeTokens,
  ThemeChromeStyle,
  ThemeNumberBadgeStyle,
} from "@/types/presentation";

export type FontKey =
  | "inter"
  | "jakarta"
  | "ibm-sans"
  | "pt-serif"
  | "unbounded"
  | "onest";

const FONT_MAP: Record<
  FontKey,
  { css: string; pptx: string }
> = {
  inter: { css: "var(--font-inter), sans-serif", pptx: "Calibri" },
  jakarta: { css: "var(--font-jakarta), sans-serif", pptx: "Arial" },
  "ibm-sans": { css: "var(--font-ibm-sans), sans-serif", pptx: "Calibri" },
  "pt-serif": { css: "var(--font-pt-serif), serif", pptx: "Georgia" },
  unbounded: { css: "var(--font-unbounded), sans-serif", pptx: "Trebuchet MS" },
  onest: { css: "var(--font-onest), sans-serif", pptx: "Arial" },
};

export const GeneratedStyleRawSchema = z.object({
  name: z.string().min(2).max(60),
  tagline: z.string().min(2).max(90),
  description: z.string().min(5).max(240),
  headingFont: z
    .enum(["inter", "jakarta", "ibm-sans", "pt-serif", "unbounded", "onest"])
    .default("jakarta"),
  bodyFont: z
    .enum(["inter", "jakarta", "ibm-sans", "pt-serif", "onest"])
    .default("inter"),
  headingWeight: z.union([z.literal(600), z.literal(700)]).default(700),
  kickerUppercase: z.boolean().default(true),
  canvasBg: z.string(),
  surfaceBg: z.string(),
  surfaceAltBg: z.string().optional(),
  textPrimary: z.string(),
  textSecondary: z.string(),
  accentPrimary: z.string(),
  accentSecondary: z.string().optional(),
  borderColor: z.string(),
  cardRadius: z.number().min(0).max(28).default(8),
  cardBorderWidth: z.number().min(1).max(3).default(1),
  cardShadow: z.enum(["none", "soft", "hard-offset"]).default("none"),
  chromeStyle: z
    .enum([
      "swiss-grid",
      "minimal-clean",
      "terminal-header",
      "editorial-rules",
      "bauhaus-frame",
    ])
    .default("minimal-clean"),
});

export type GeneratedStyleRaw = z.infer<typeof GeneratedStyleRawSchema>;

function normalizeHex(input: string, fallback: string): string {
  const clean = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, "#111111").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const brightest = Math.max(lumA, lumB);
  const darkest = Math.min(lumA, lumB);
  return (brightest + 0.05) / (darkest + 0.05);
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function badgeForChrome(chrome: ThemeChromeStyle): ThemeNumberBadgeStyle {
  switch (chrome) {
    case "swiss-grid":
      return "slash-large";
    case "terminal-header":
      return "mono-tag";
    case "editorial-rules":
      return "roman-serif";
    case "bauhaus-frame":
      return "solid-block";
    default:
      return "pill-subtle";
  }
}

/**
 * Преобразует сырой ответ LLM в полный DesignThemeTokens с обязательной коррекцией
 * контраста WCAG AA (>= 4.5:1) между фоном слайда/карточек и текстом.
 */
export function normalizeAndValidateCustomTheme(
  raw: GeneratedStyleRaw,
  prompt: string,
  existingId?: string
): DesignThemeTokens {
  const canvasBg = normalizeHex(raw.canvasBg, "#F5F5F3");
  const isDark = relativeLuminance(canvasBg) < 0.22;
  const surfaceBg = normalizeHex(
    raw.surfaceBg,
    isDark ? "#151D2C" : "#FFFFFF"
  );
  const surfaceAltBg = normalizeHex(
    raw.surfaceAltBg || (isDark ? "#1D283B" : "#ECEAE4"),
    isDark ? "#1D283B" : "#ECEAE4"
  );

  let textPrimary = normalizeHex(
    raw.textPrimary,
    isDark ? "#F8FAFC" : "#121316"
  );
  if (
    getContrastRatio(textPrimary, canvasBg) < 4.5 ||
    getContrastRatio(textPrimary, surfaceBg) < 4.5
  ) {
    textPrimary = isDark ? "#F8FAFC" : "#111315";
  }

  let textSecondary = normalizeHex(
    raw.textSecondary,
    isDark ? "#CBD5E1" : "#374151"
  );
  if (
    getContrastRatio(textSecondary, canvasBg) < 3.8 ||
    getContrastRatio(textSecondary, surfaceBg) < 3.8
  ) {
    textSecondary = isDark ? "#CBD5E1" : "#334155";
  }

  const textMuted = isDark ? "#94A3B8" : "#64748B";

  let accentPrimary = normalizeHex(
    raw.accentPrimary,
    isDark ? "#38BDF8" : "#0F766E"
  );
  if (getContrastRatio(accentPrimary, surfaceBg) < 2.6) {
    accentPrimary = isDark ? "#38BDF8" : "#0B57D0";
  }

  const accentSecondary = normalizeHex(
    raw.accentSecondary || (isDark ? "#10B981" : "#1E293B"),
    isDark ? "#10B981" : "#1E293B"
  );

  const borderColor = normalizeHex(
    raw.borderColor,
    isDark ? "#263449" : "#D6D3CD"
  );
  const borderStrong = isDark ? "#475569" : "#18181B";

  const headingMeta = FONT_MAP[raw.headingFont] ?? FONT_MAP.jakarta;
  const bodyMeta = FONT_MAP[raw.bodyFont] ?? FONT_MAP.inter;

  return {
    id: existingId || `custom-${nanoid(8)}`,
    name: raw.name.trim(),
    tagline: raw.tagline.trim(),
    description: raw.description.trim(),
    isBuiltin: false,
    prompt,
    isDark,
    typography: {
      headingFontFamily: headingMeta.css,
      bodyFontFamily: bodyMeta.css,
      monoFontFamily: "var(--font-ibm-mono), monospace",
      pptxHeadingFont: headingMeta.pptx,
      pptxBodyFont: bodyMeta.pptx,
      headingWeight: raw.headingWeight,
      headingTracking:
        raw.headingFont === "pt-serif" ? "-0.015em" : "-0.028em",
      kickerUppercase: raw.kickerUppercase,
    },
    colors: {
      canvasBg,
      surfaceBg,
      surfaceAltBg,
      textPrimary,
      textSecondary,
      textMuted,
      accentPrimary,
      accentSecondary,
      accentSoft: hexToRgba(accentPrimary, isDark ? 0.16 : 0.1),
      borderColor,
      borderStrong,
      chartPalette: [
        accentPrimary,
        accentSecondary,
        isDark ? "#F59E0B" : "#334155",
        isDark ? "#34D399" : "#64748B",
        isDark ? "#93C5FD" : "#94A3B8",
      ],
    },
    geometry: {
      cardRadius: Math.round(raw.cardRadius),
      cardBorderWidth: Math.round(raw.cardBorderWidth),
      cardShadow: raw.cardShadow,
      chromeStyle: raw.chromeStyle,
      numberBadgeStyle: badgeForChrome(raw.chromeStyle),
      slidePadding: 56,
    },
  };
}

/**
 * Локальный детерминированный генератор темы по ключевым словам промпта
 * (срабатывает, если в .env не заданы облачные ключи или оба провайдера недоступны).
 */
export function buildLocalFallbackStyleFromPrompt(
  prompt: string
): GeneratedStyleRaw {
  const lower = prompt.toLowerCase();
  const isDark =
    /т[её]мн|dark|ноч|кибер|терминал|обсидиан|ч[её]рн|графит/.test(lower);
  const isSerif =
    /антикв|засеч|serif|книж|журнал|классик|газет|литерат|музей/.test(lower);
  const isBauhaus =
    /архитект|баухаус|конструкт|геометр|брутал|рамк|модул/.test(lower);
  const isWarm =
    /т[её]пл|песоч|терракот|кофе|крем|глина|осен|золот|шафран/.test(lower);
  const isNordicGreen =
    /сканди|эко|зелен|шалфей|природ|лес|изумруд|ботаник/.test(lower);

  const shortTitle =
    prompt
      .trim()
      .split(/[.,;!?]/)[0]
      ?.slice(0, 34)
      .trim() || "Авторский стиль";

  if (isDark) {
    return {
      name: shortTitle,
      tagline: "Контрастная тёмная студийная палитра",
      description: `Пользовательская тёмная система оформления по запросу: «${prompt.slice(
        0,
        120
      )}».`,
      headingFont: isBauhaus ? "unbounded" : "ibm-sans",
      bodyFont: "onest",
      headingWeight: 600,
      kickerUppercase: true,
      canvasBg: "#0E131B",
      surfaceBg: "#161F2C",
      surfaceAltBg: "#1F2B3D",
      textPrimary: "#F8FAFC",
      textSecondary: "#CBD5E1",
      accentPrimary: isWarm ? "#F59E0B" : "#14B8A6",
      accentSecondary: "#38BDF8",
      borderColor: "#29374D",
      cardRadius: isBauhaus ? 0 : 10,
      cardBorderWidth: isBauhaus ? 2 : 1,
      cardShadow: "none",
      chromeStyle: "terminal-header",
    };
  }

  if (isSerif) {
    return {
      name: shortTitle,
      tagline: "Издательская антиква и мягкий тон",
      description: `Журнальная типографика с засечками по запросу: «${prompt.slice(
        0,
        120
      )}».`,
      headingFont: "pt-serif",
      bodyFont: "onest",
      headingWeight: 700,
      kickerUppercase: true,
      canvasBg: isNordicGreen ? "#F2F5F1" : "#F7F2EA",
      surfaceBg: "#FFFFFF",
      surfaceAltBg: isNordicGreen ? "#E4ECE2" : "#EDE4D5",
      textPrimary: "#18221D",
      textSecondary: "#3D4B44",
      accentPrimary: isNordicGreen ? "#1E5631" : "#9A3412",
      accentSecondary: "#18221D",
      borderColor: "#D5CEC2",
      cardRadius: 4,
      cardBorderWidth: 1,
      cardShadow: "none",
      chromeStyle: "editorial-rules",
    };
  }

  if (isBauhaus) {
    return {
      name: shortTitle,
      tagline: "Геометрическая архитектурная сетка",
      description: `Конструктивный стиль с чёткими контурами по запросу: «${prompt.slice(
        0,
        120
      )}».`,
      headingFont: "unbounded",
      bodyFont: "onest",
      headingWeight: 600,
      kickerUppercase: true,
      canvasBg: "#F1F3F5",
      surfaceBg: "#FFFFFF",
      surfaceAltBg: "#E2E6EC",
      textPrimary: "#111315",
      textSecondary: "#2F353D",
      accentPrimary: isWarm ? "#C2410C" : "#1D4ED8",
      accentSecondary: "#111315",
      borderColor: "#94A3B8",
      cardRadius: 0,
      cardBorderWidth: 2,
      cardShadow: "hard-offset",
      chromeStyle: "bauhaus-frame",
    };
  }

  return {
    name: shortTitle,
    tagline: isNordicGreen
      ? "Скандинавский природный баланс"
      : "Чистая современная редакция",
    description: `Индивидуальная дизайн-система слайдов по запросу: «${prompt.slice(
      0,
      120
    )}».`,
    headingFont: "jakarta",
    bodyFont: "inter",
    headingWeight: 700,
    kickerUppercase: true,
    canvasBg: isNordicGreen ? "#F3F6F3" : isWarm ? "#FAF6F0" : "#F5F7FA",
    surfaceBg: "#FFFFFF",
    surfaceAltBg: isNordicGreen ? "#E6EDE7" : isWarm ? "#F0E8DC" : "#E8EEF5",
    textPrimary: "#12181B",
    textSecondary: "#374151",
    accentPrimary: isNordicGreen
      ? "#0F766E"
      : isWarm
      ? "#C2410C"
      : "#0B57D0",
    accentSecondary: "#1E293B",
    borderColor: "#D8DEE6",
    cardRadius: 12,
    cardBorderWidth: 1,
    cardShadow: "soft",
    chromeStyle: isWarm ? "swiss-grid" : "minimal-clean",
  };
}

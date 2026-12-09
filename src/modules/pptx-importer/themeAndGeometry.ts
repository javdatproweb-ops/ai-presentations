import { nanoid } from "nanoid";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  type DesignThemeTokens,
} from "@/types/presentation";
import {
  asNode,
  attrNum,
  attrStr,
  parseXmlObject,
  resolveOoxmlColor,
  type ThemeColorMap,
} from "./xmlHelpers";

// Стандартный слайд 16:9 в OpenXML: 12192000 x 6858000 EMU (13.333 x 7.5 in) или 9144000 x 5143500 EMU (10 x 5.625 in)
const DEFAULT_SLIDE_CX = 12_192_000;
const DEFAULT_SLIDE_CY = 6_858_000;

export interface SlideCoordinateConverter {
  slideCx: number;
  slideCy: number;
  toX: (emuX: number) => number;
  toY: (emuY: number) => number;
  toW: (emuW: number) => number;
  toH: (emuH: number) => number;
  ptHundredthsToPx: (szHundredths: number) => number;
}

export function createCoordinateConverter(
  presentationXml?: string
): SlideCoordinateConverter {
  let slideCx = DEFAULT_SLIDE_CX;
  let slideCy = DEFAULT_SLIDE_CY;

  if (presentationXml) {
    const root = parseXmlObject(presentationXml);
    const pres = asNode(root.presentation);
    const sldSz = asNode(pres?.sldSz);
    const cx = attrNum(sldSz, "cx");
    const cy = attrNum(sldSz, "cy");
    if (cx && cx > 1_000_000) slideCx = cx;
    if (cy && cy > 1_000_000) slideCy = cy;
  }

  // Ширина презентации в дюймах (1 inch = 914400 EMU), 1 inch = 72 pt
  const slideWidthPoints = (slideCx / 914_400) * 72;
  const ptToCanvasPx = SLIDE_WIDTH / slideWidthPoints;

  return {
    slideCx,
    slideCy,
    toX: (emuX) => Math.round((emuX / slideCx) * SLIDE_WIDTH),
    toY: (emuY) => Math.round((emuY / slideCy) * SLIDE_HEIGHT),
    toW: (emuW) => Math.max(16, Math.round((emuW / slideCx) * SLIDE_WIDTH)),
    toH: (emuH) => Math.max(12, Math.round((emuH / slideCy) * SLIDE_HEIGHT)),
    ptHundredthsToPx: (szHundredths) => {
      const pt = szHundredths / 100;
      return Math.max(12, Math.min(116, Math.round(pt * ptToCanvasPx)));
    },
  };
}

export interface ParsedPptxTheme {
  colorMap: ThemeColorMap;
  majorFont: string;
  minorFont: string;
  themeTokens: DesignThemeTokens;
}

function mapFontToCssStack(fontName: string, isHeading: boolean): string {
  const lower = fontName.toLowerCase();
  if (/georgia|times|serif|garamond|cambria|antiqua/.test(lower)) {
    return "var(--font-pt-serif), Georgia, serif";
  }
  if (/consolas|mono|courier|menlo/.test(lower)) {
    return "var(--font-ibm-mono), monospace";
  }
  if (/unbounded|impact|futura/.test(lower)) {
    return "var(--font-unbounded), sans-serif";
  }
  if (/ibm/.test(lower)) {
    return "var(--font-ibm-sans), sans-serif";
  }
  return isHeading
    ? "var(--font-jakarta), var(--font-inter), sans-serif"
    : "var(--font-inter), sans-serif";
}

export function parsePptxThemeXml(
  themeXml: string | undefined,
  deckTitle: string
): ParsedPptxTheme {
  const colorMap: ThemeColorMap = {
    dk1: "#111315",
    lt1: "#FFFFFF",
    dk2: "#27303F",
    lt2: "#F3F4F6",
    accent1: "#0B57D0",
    accent2: "#10B981",
    accent3: "#F59E0B",
    accent4: "#E11D48",
    accent5: "#6366F1",
    accent6: "#14B8A6",
  };

  let majorFont = "Arial";
  let minorFont = "Calibri";

  if (themeXml) {
    const root = parseXmlObject(themeXml);
    const theme = asNode(root.theme);
    const themeElements = asNode(theme?.themeElements);

    const clrScheme = asNode(themeElements?.clrScheme);
    if (clrScheme) {
      const keys = [
        "dk1",
        "lt1",
        "dk2",
        "lt2",
        "accent1",
        "accent2",
        "accent3",
        "accent4",
        "accent5",
        "accent6",
      ];
      for (const k of keys) {
        const resolved = resolveOoxmlColor(asNode(clrScheme[k]), colorMap);
        if (resolved) {
          colorMap[k] = resolved;
        }
      }
    }

    const fontScheme = asNode(themeElements?.fontScheme);
    const majorLatin = asNode(asNode(fontScheme?.majorFont)?.latin);
    const minorLatin = asNode(asNode(fontScheme?.minorFont)?.latin);
    const parsedMajor = attrStr(majorLatin, "typeface");
    const parsedMinor = attrStr(minorLatin, "typeface");
    if (parsedMajor) majorFont = parsedMajor;
    if (parsedMinor) minorFont = parsedMinor;
  }

  const canvasBg = colorMap.lt1 || "#FFFFFF";
  const textPrimary = colorMap.dk1 || "#111315";
  const accentPrimary = colorMap.accent1 || "#0B57D0";
  const accentSecondary = colorMap.accent2 || "#10B981";

  const themeTokens: DesignThemeTokens = {
    id: `pptx-theme-${nanoid(7)}`,
    name: `Тема PPTX (${deckTitle.slice(0, 22)})`,
    tagline: "Оригинальная тема импортированного PPTX",
    description: `Сохранены исходные цвета темы и гарнитуры (${majorFont} / ${minorFont}).`,
    isBuiltin: false,
    isDark: false,
    typography: {
      headingFontFamily: mapFontToCssStack(majorFont, true),
      bodyFontFamily: mapFontToCssStack(minorFont, false),
      monoFontFamily: "var(--font-ibm-mono), monospace",
      pptxHeadingFont: majorFont,
      pptxBodyFont: minorFont,
      headingWeight: 700,
      headingTracking: "-0.02em",
      kickerUppercase: false,
    },
    colors: {
      canvasBg,
      surfaceBg: colorMap.lt2 || "#F8FAFC",
      surfaceAltBg: colorMap.lt2 || "#F1F5F9",
      textPrimary,
      textSecondary: colorMap.dk2 || "#334155",
      textMuted: "#64748B",
      accentPrimary,
      accentSecondary,
      accentSoft: "rgba(11, 87, 208, 0.09)",
      borderColor: "#CBD5E1",
      borderStrong: textPrimary,
      chartPalette: [
        colorMap.accent1,
        colorMap.accent2,
        colorMap.accent3,
        colorMap.accent4,
        colorMap.accent5,
      ],
    },
    geometry: {
      cardRadius: 6,
      cardBorderWidth: 1,
      cardShadow: "none",
      chromeStyle: "minimal-clean",
      numberBadgeStyle: "pill-subtle",
      slidePadding: 48,
    },
  };

  return {
    colorMap,
    majorFont,
    minorFont,
    themeTokens,
  };
}

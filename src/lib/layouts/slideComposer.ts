import { nanoid } from "nanoid";
import { z } from "zod";
import type {
  Slide,
  SlideElement,
  SlideLayoutId,
} from "@/types/presentation";

export const COMPOSABLE_LAYOUT_IDS = [
  "hero-title",
  "section-divider",
  "two-column-editorial",
  "three-column-cards",
  "big-metrics",
  "quote-spotlight",
  "comparison-matrix",
  "timeline-roadmap",
  "chart-insight",
  "table-data",
  "diagram-process",
  "media-split",
] as const;

export const SlideBlueprintSchema = z.object({
  layoutId: z.enum(COMPOSABLE_LAYOUT_IDS),
  title: z.string().min(1),
  sectionTag: z.string().optional(),
  kicker: z.string().optional(),
  subtitle: z.string().optional(),
  columns: z
    .array(
      z.object({
        heading: z.string().optional(),
        body: z.string().optional(),
        bullets: z.array(z.string()).optional(),
      })
    )
    .optional(),
  metrics: z
    .array(
      z.object({
        value: z.string(),
        label: z.string(),
      })
    )
    .optional(),
  quote: z
    .object({
      text: z.string(),
      author: z.string().optional(),
    })
    .optional(),
  chart: z
    .object({
      chartType: z.enum(["bar", "line", "area", "pie", "donut"]).default("bar"),
      title: z.string(),
      unit: z.string().optional(),
      categories: z.array(z.string()).min(2),
      series: z
        .array(
          z.object({
            name: z.string(),
            values: z.array(z.number()),
          })
        )
        .min(1),
      takeaways: z.array(z.string()).optional(),
    })
    .optional(),
  table: z
    .object({
      headers: z.array(z.string()).min(2),
      rows: z.array(z.array(z.string())).min(1),
    })
    .optional(),
  steps: z
    .array(
      z.object({
        step: z.string().optional(),
        title: z.string(),
        description: z.string().optional(),
      })
    )
    .optional(),
});

export type SlideBlueprint = z.infer<typeof SlideBlueprintSchema>;

function makeSvgIllustrationDataUrl(title: string): string {
  const safe = title
    .replace(/[<>&"]/g, "")
    .slice(0, 36);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
    <rect width="640" height="480" fill="#E8ECEF"/>
    <line x1="0" y1="96" x2="640" y2="96" stroke="#CBD5E1" stroke-width="1"/>
    <line x1="0" y1="384" x2="640" y2="384" stroke="#CBD5E1" stroke-width="1"/>
    <line x1="96" y1="0" x2="96" y2="480" stroke="#CBD5E1" stroke-width="1"/>
    <line x1="544" y1="0" x2="544" y2="480" stroke="#CBD5E1" stroke-width="1"/>
    <rect x="136" y="132" width="368" height="216" rx="12" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.5"/>
    <circle cx="204" cy="200" r="24" fill="#0F172A" opacity="0.12"/>
    <rect x="248" y="182" width="204" height="14" rx="4" fill="#0F172A" opacity="0.75"/>
    <rect x="248" y="208" width="144" height="10" rx="4" fill="#475569" opacity="0.45"/>
    <rect x="172" y="262" width="296" height="44" rx="6" fill="#F1F5F9"/>
    <text x="320" y="290" font-family="sans-serif" font-size="14" font-weight="600" fill="#334155" text-anchor="middle">${safe}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Компонует семантический чертёж слайда в точные координаты элементов на сетке 1280x720.
 */
export function composeSlideFromBlueprint(
  bp: SlideBlueprint,
  slideNumber: number
): Slide {
  const layoutId: SlideLayoutId = bp.layoutId;
  const tag =
    bp.sectionTag ||
    `${String(slideNumber).padStart(2, "0")} / РАЗДЕЛ`;
  const elements: SlideElement[] = [];

  if (layoutId === "hero-title") {
    elements.push(
      {
        id: nanoid(8),
        kind: "text",
        role: "kicker",
        content: bp.kicker || "АНАЛИТИЧЕСКАЯ ПРЕЗЕНТАЦИЯ",
        x: 72,
        y: 128,
        w: 840,
        h: 36,
        fontSize: 15,
        fontWeight: 600,
      },
      {
        id: nanoid(8),
        kind: "text",
        role: "title",
        content: bp.title,
        x: 72,
        y: 180,
        w: 1040,
        h: 200,
        fontSize: 54,
        fontWeight: 700,
        lineHeight: 1.12,
      },
      {
        id: nanoid(8),
        kind: "text",
        role: "subtitle",
        content:
          bp.subtitle ||
          bp.columns?.[0]?.body ||
          "Ключевые выводы, структура аргументов и целевые показатели.",
        x: 72,
        y: 404,
        w: 880,
        h: 130,
        fontSize: 22,
        lineHeight: 1.45,
      }
    );
    return { id: nanoid(8), layoutId, title: bp.title, sectionTag: tag, elements };
  }

  if (layoutId === "section-divider") {
    elements.push(
      {
        id: nanoid(8),
        kind: "text",
        role: "kicker",
        content: bp.kicker || `ЧАСТЬ ${String(slideNumber).padStart(2, "0")}`,
        x: 72,
        y: 220,
        w: 600,
        h: 36,
        fontSize: 16,
        fontWeight: 600,
      },
      {
        id: nanoid(8),
        kind: "text",
        role: "title",
        content: bp.title,
        x: 72,
        y: 268,
        w: 1060,
        h: 160,
        fontSize: 50,
        fontWeight: 700,
      },
      {
        id: nanoid(8),
        kind: "text",
        role: "subtitle",
        content: bp.subtitle || bp.columns?.[0]?.body || "",
        x: 72,
        y: 444,
        w: 860,
        h: 100,
        fontSize: 21,
      }
    );
    return { id: nanoid(8), layoutId, title: bp.title, sectionTag: tag, elements };
  }

  // Для всех контентных макетов добавляем аккуратный заголовок слайда
  elements.push({
    id: nanoid(8),
    kind: "text",
    role: "heading",
    content: bp.title,
    x: 72,
    y: 78,
    w: 1136,
    h: 74,
    fontSize: 34,
    fontWeight: 700,
  });

  if (layoutId === "big-metrics") {
    const metrics = (bp.metrics && bp.metrics.length > 0
      ? bp.metrics
      : [
          { value: "100%", label: bp.columns?.[0]?.body || "Целевой охват задачи" },
          { value: "3.2×", label: bp.columns?.[1]?.body || "Ускорение ключевого цикла" },
          { value: "< 5%", label: "Доля операционных отклонений" },
        ]
    ).slice(0, 3);

    const gap = 30;
    const colW = Math.floor((1136 - gap * (metrics.length - 1)) / metrics.length);

    metrics.forEach((m, idx) => {
      const x = 72 + idx * (colW + gap);
      elements.push(
        {
          id: nanoid(8),
          kind: "text",
          role: "metricValue",
          content: m.value,
          x,
          y: 192,
          w: colW,
          h: 150,
          fontSize: 58,
          fontWeight: 700,
          cardVariant: "surface",
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: m.label,
          x: x + 12,
          y: 364,
          w: colW - 24,
          h: 220,
          fontSize: 19,
          lineHeight: 1.45,
        }
      );
    });
    return { id: nanoid(8), layoutId, title: bp.title, sectionTag: tag, elements };
  }

  if (layoutId === "quote-spotlight") {
    const qText =
      bp.quote?.text ||
      bp.subtitle ||
      bp.columns?.[0]?.body ||
      bp.title;
    elements.push(
      {
        id: nanoid(8),
        kind: "text",
        role: "quote",
        content: `«${qText.replace(/^[«"]|[»"]$/g, "")}»`,
        x: 72,
        y: 196,
        w: 1136,
        h: 310,
        fontSize: 32,
        italic: true,
        lineHeight: 1.38,
        cardVariant: "surface",
      },
      {
        id: nanoid(8),
        kind: "text",
        role: "caption",
        content: bp.quote?.author ? `— ${bp.quote.author}` : tag,
        x: 72,
        y: 530,
        w: 800,
        h: 48,
        fontSize: 18,
        fontWeight: 600,
      }
    );
    return { id: nanoid(8), layoutId, title: bp.title, sectionTag: tag, elements };
  }

  if (layoutId === "chart-insight" && bp.chart) {
    const categories = bp.chart.categories.slice(0, 8);
    const series = bp.chart.series.map((s) => ({
      id: nanoid(6),
      name: s.name,
      values: categories.map((_, idx) => Number(s.values[idx] ?? 0)),
    }));
    const takeaways =
      bp.chart.takeaways && bp.chart.takeaways.length > 0
        ? bp.chart.takeaways
        : bp.columns?.[0]?.bullets ?? [
            "Устойчивая положительная динамика по основным периодам наблюдения.",
            "Ключевой вклад обеспечивает лидирующий сегмент выборки.",
          ];

    elements.push(
      {
        id: nanoid(8),
        kind: "chart",
        chartType: bp.chart.chartType,
        title: bp.chart.title,
        unit: bp.chart.unit,
        categories,
        series,
        showLegend: series.length > 1,
        showGrid: true,
        x: 72,
        y: 176,
        w: 710,
        h: 460,
      },
      {
        id: nanoid(8),
        kind: "text",
        role: "body",
        content: "Аналитические выводы",
        listStyle: "bullet",
        listItems: takeaways,
        x: 814,
        y: 176,
        w: 394,
        h: 460,
        fontSize: 18,
        lineHeight: 1.45,
        cardVariant: "surface",
      }
    );
    return { id: nanoid(8), layoutId, title: bp.title, sectionTag: tag, elements };
  }

  if (layoutId === "table-data" && bp.table) {
    const colCount = bp.table.headers.length;
    const normalizedRows = bp.table.rows.slice(0, 7).map((r) =>
      Array.from({ length: colCount }, (_, i) => String(r[i] ?? "—"))
    );
    elements.push({
      id: nanoid(8),
      kind: "table",
      headers: bp.table.headers,
      rows: normalizedRows,
      zebra: true,
      highlightHeader: true,
      x: 72,
      y: 176,
      w: 1136,
      h: 456,
    });
    return { id: nanoid(8), layoutId, title: bp.title, sectionTag: tag, elements };
  }

  if (
    (layoutId === "timeline-roadmap" || layoutId === "diagram-process") &&
    bp.steps &&
    bp.steps.length > 0
  ) {
    elements.push({
      id: nanoid(8),
      kind: "diagram",
      variant: layoutId === "timeline-roadmap" ? "timeline" : "process",
      nodes: bp.steps.slice(0, 4).map((st, idx) => ({
        id: nanoid(6),
        step: st.step || `0${idx + 1}`,
        title: st.title,
        description: st.description,
      })),
      x: 72,
      y: 188,
      w: 1136,
      h: 420,
    });
    return { id: nanoid(8), layoutId, title: bp.title, sectionTag: tag, elements };
  }

  if (layoutId === "media-split") {
    const col0 = bp.columns?.[0];
    elements.push(
      {
        id: nanoid(8),
        kind: "text",
        role: "body",
        content: col0?.heading || bp.subtitle || "Ключевые положения",
        listStyle: "bullet",
        listItems:
          col0?.bullets && col0.bullets.length > 0
            ? col0.bullets
            : col0?.body
            ? [col0.body]
            : ["Визуальная демонстрация и структурное описание объекта."],
        x: 72,
        y: 176,
        w: 560,
        h: 460,
        fontSize: 20,
        lineHeight: 1.48,
        cardVariant: "surface",
      },
      {
        id: nanoid(8),
        kind: "image",
        src: makeSvgIllustrationDataUrl(bp.title),
        alt: bp.title,
        objectFit: "cover",
        borderRadius: 12,
        x: 664,
        y: 176,
        w: 544,
        h: 460,
      }
    );
    return { id: nanoid(8), layoutId, title: bp.title, sectionTag: tag, elements };
  }

  if (layoutId === "three-column-cards") {
    const cols = (bp.columns && bp.columns.length >= 3
      ? bp.columns
      : [
          bp.columns?.[0] ?? { heading: "Направление 1", body: bp.subtitle || "" },
          bp.columns?.[1] ?? { heading: "Направление 2", body: "" },
          { heading: "Направление 3", body: "" },
        ]
    ).slice(0, 3);

    cols.forEach((col, idx) => {
      const colW = 358;
      const gap = 31;
      elements.push({
        id: nanoid(8),
        kind: "text",
        role: "body",
        content: col.heading || `Блок ${idx + 1}`,
        listStyle: "bullet",
        listItems:
          col.bullets && col.bullets.length > 0
            ? col.bullets
            : col.body
            ? [col.body]
            : undefined,
        x: 72 + idx * (colW + gap),
        y: 178,
        w: colW,
        h: 458,
        fontSize: 19,
        lineHeight: 1.45,
        cardVariant: "surface",
      });
    });

    return { id: nanoid(8), layoutId, title: bp.title, sectionTag: tag, elements };
  }

  // two-column-editorial или comparison-matrix (по умолчанию)
  const cols = bp.columns && bp.columns.length > 0 ? bp.columns : [];
  if (cols.length >= 2) {
    [cols[0], cols[1]].forEach((col, idx) => {
      elements.push({
        id: nanoid(8),
        kind: "text",
        role: "body",
        content:
          col.heading ||
          (layoutId === "comparison-matrix"
            ? idx === 0
              ? "Текущий подход"
              : "Целевая модель"
            : idx === 0
            ? "Ключевые тезисы"
            : "Детализация"),
        listStyle: "bullet",
        listItems:
          col.bullets && col.bullets.length > 0
            ? col.bullets
            : col.body
            ? [col.body]
            : undefined,
        x: idx === 0 ? 72 : 660,
        y: 178,
        w: 548,
        h: 458,
        fontSize: 20,
        lineHeight: 1.46,
        cardVariant: idx === 1 && layoutId === "comparison-matrix" ? "accent" : "surface",
      });
    });
  } else {
    const single = cols[0];
    elements.push({
      id: nanoid(8),
      kind: "text",
      role: "body",
      content: single?.heading || single?.body || bp.subtitle || bp.title,
      listStyle: "bullet",
      listItems:
        single?.bullets && single.bullets.length > 0
          ? single.bullets
          : single?.heading && single?.body
          ? [single.body]
          : undefined,
      x: 72,
      y: 178,
      w: 1136,
      h: 458,
      fontSize: 21,
      lineHeight: 1.48,
      cardVariant: "surface",
    });
  }

  return {
    id: nanoid(8),
    layoutId:
      layoutId === "comparison-matrix"
        ? "comparison-matrix"
        : "two-column-editorial",
    title: bp.title,
    sectionTag: tag,
    elements,
  };
}

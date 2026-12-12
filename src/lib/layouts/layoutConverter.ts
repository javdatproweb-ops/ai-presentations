import { nanoid } from "nanoid";
import {
  composeSlideFromBlueprint,
  type COMPOSABLE_LAYOUT_IDS,
  type SlideBlueprint,
} from "./slideComposer";
import { enforceSlideOverflowGuard } from "@/lib/overflow/overflowGuard";
import type {
  ChartElement,
  DiagramElement,
  ImageElement,
  Slide,
  SlideLayoutId,
  TableElement,
  TextElement,
} from "@/types/presentation";

type ComposableLayoutId = (typeof COMPOSABLE_LAYOUT_IDS)[number];

/**
 * Извлекает весь осмысленный контент текущего слайда и бережно переупаковывает
 * его в новую выбранную композицию макета без потери существующих данных.
 */
export function convertSlideToLayout(
  slide: Slide,
  targetLayoutId: Exclude<SlideLayoutId, "freeform">,
  slideNumber = 1
): Slide {
  const textEls = slide.elements.filter(
    (e): e is TextElement => e.kind === "text"
  );
  const existingChart = slide.elements.find(
    (e): e is ChartElement => e.kind === "chart"
  );
  const existingTable = slide.elements.find(
    (e): e is TableElement => e.kind === "table"
  );
  const existingDiagram = slide.elements.find(
    (e): e is DiagramElement => e.kind === "diagram"
  );
  const existingImage = slide.elements.find(
    (e): e is ImageElement => e.kind === "image"
  );

  const titleEl = textEls.find(
    (t) => t.role === "title" || t.role === "heading"
  );
  const kickerEl = textEls.find((t) => t.role === "kicker");
  const subtitleEl = textEls.find((t) => t.role === "subtitle");
  const quoteEl = textEls.find((t) => t.role === "quote");
  const metricEls = textEls.filter((t) => t.role === "metricValue");
  const bodyEls = textEls.filter(
    (t) =>
      t.id !== titleEl?.id &&
      t.id !== kickerEl?.id &&
      t.id !== subtitleEl?.id &&
      t.role !== "metricValue"
  );

  // Собираем все текстовые пункты из абзацев, списков, ячеек таблицы или узлов схемы
  const collectedPoints: string[] = [];
  for (const b of bodyEls) {
    if (b.content && b.content !== "Ключевые выводы" && b.content !== "Аналитические выводы") {
      collectedPoints.push(b.content);
    }
    if (b.listItems) {
      collectedPoints.push(...b.listItems);
    }
  }
  if (collectedPoints.length === 0 && subtitleEl?.content) {
    collectedPoints.push(subtitleEl.content);
  }
  if (collectedPoints.length === 0 && existingDiagram) {
    for (const n of existingDiagram.nodes) {
      collectedPoints.push(
        n.description ? `${n.title}: ${n.description}` : n.title
      );
    }
  }
  if (collectedPoints.length === 0 && existingTable) {
    for (const r of existingTable.rows) {
      collectedPoints.push(r.join(" — "));
    }
  }
  if (collectedPoints.length === 0) {
    collectedPoints.push(
      "Ключевой тезис раздела для раскрытия основной мысли слайда.",
      "Поддерживающий аргумент с фокусом на практический результат.",
      "Целевой ориентир и критерий успешного выполнения."
    );
  }

  const resolvedTitle = titleEl?.content || slide.title || "Слайд презентации";
  const mid = Math.max(1, Math.ceil(collectedPoints.length / 2));
  const third = Math.max(1, Math.ceil(collectedPoints.length / 3));

  const bp: SlideBlueprint = {
    layoutId: targetLayoutId as ComposableLayoutId,
    title: resolvedTitle,
    sectionTag: slide.sectionTag,
    kicker: kickerEl?.content,
    subtitle: subtitleEl?.content || collectedPoints[0],
    columns: [
      {
        heading: bodyEls[0]?.content || "Ключевые тезисы",
        bullets:
          targetLayoutId === "three-column-cards"
            ? collectedPoints.slice(0, third)
            : collectedPoints.slice(0, mid),
      },
      {
        heading:
          bodyEls[1]?.content ||
          (targetLayoutId === "comparison-matrix"
            ? "Целевая модель"
            : "Детализация"),
        bullets:
          targetLayoutId === "three-column-cards"
            ? collectedPoints.slice(third, third * 2)
            : collectedPoints.slice(mid),
      },
      {
        heading: bodyEls[2]?.content || "Результат",
        bullets: collectedPoints.slice(third * 2),
      },
    ],
    metrics:
      metricEls.length > 0
        ? metricEls.slice(0, 3).map((m, idx) => ({
            value: m.content,
            label:
              collectedPoints[idx] ||
              "Показатель эффективности по выбранному направлению",
          }))
        : [
            { value: "+34%", label: collectedPoints[0] || "Динамика ключевой метрики" },
            { value: "2.5×", label: collectedPoints[1] || "Рост производительности" },
            { value: "98%", label: collectedPoints[2] || "Выполнение целевого SLA" },
          ],
    quote: {
      text: quoteEl?.content || collectedPoints[0] || resolvedTitle,
      author: slide.sectionTag || "Ключевой инсайт",
    },
    chart: existingChart
      ? {
          chartType: existingChart.chartType,
          title: existingChart.title,
          unit: existingChart.unit,
          categories: existingChart.categories,
          series: existingChart.series.map((s) => ({
            name: s.name,
            values: s.values,
          })),
          takeaways: collectedPoints.slice(0, 3),
        }
      : {
          chartType: "bar",
          title: `${resolvedTitle} — показатели`,
          categories: ["Q1", "Q2", "Q3", "Q4"],
          series: [
            { name: "Факт", values: [44, 59, 76, 94] },
            { name: "План", values: [40, 52, 68, 85] },
          ],
          takeaways: collectedPoints.slice(0, 3),
        },
    table: existingTable
      ? {
          headers: existingTable.headers,
          rows: existingTable.rows,
        }
      : {
          headers: ["Параметр", "Текущее значение", "Целевой ориентир"],
          rows: collectedPoints.slice(0, 4).map((pt, i) => [
            pt.slice(0, 48),
            `База #${i + 1}`,
            "Выполнено",
          ]),
        },
    steps: existingDiagram
      ? existingDiagram.nodes.map((n, idx) => ({
          step: n.step || `0${idx + 1}`,
          title: n.title,
          description: n.description,
        }))
      : collectedPoints.slice(0, 4).map((pt, idx) => ({
          step: `0${idx + 1}`,
          title: pt.split(/[:.—-]/)[0]?.slice(0, 36) || `Этап ${idx + 1}`,
          description: pt.slice(0, 96),
        })),
  };

  const composed = composeSlideFromBlueprint(bp, slideNumber);

  // Если пользователь переключается на media-split и на слайде уже была его картинка — сохраняем именно её!
  if (targetLayoutId === "media-split" && existingImage) {
    composed.elements = composed.elements.map((el) =>
      el.kind === "image"
        ? {
            ...el,
            id: nanoid(8),
            src: existingImage.src,
            alt: existingImage.alt,
            objectFit: existingImage.objectFit,
            caption: existingImage.caption,
          }
        : el
    );
  }

  // Если переключаемся на chart-insight и уже была диаграмма — сохраняем её ID и настройки сетки/легенды
  if (targetLayoutId === "chart-insight" && existingChart) {
    composed.elements = composed.elements.map((el) =>
      el.kind === "chart"
        ? {
            ...existingChart,
            x: el.x,
            y: el.y,
            w: el.w,
            h: el.h,
          }
        : el
    );
  }

  const guarded = enforceSlideOverflowGuard({
    ...composed,
    id: slide.id,
    backgroundOverride: slide.backgroundOverride,
    notes: slide.notes,
  });

  return guarded.slides[0] ?? composed;
}

import { nanoid } from "nanoid";
import type { PresentationDocument, Slide } from "@/types/presentation";

export function createBlankPresentation(params: {
  title: string;
  themeId: string;
  slideCount?: number;
}): PresentationDocument {
  const id = nanoid(10);
  const now = Date.now();
  const count = Math.min(20, Math.max(3, params.slideCount ?? 4));

  const slides: Slide[] = [
    {
      id: nanoid(8),
      layoutId: "hero-title",
      title: params.title,
      sectionTag: "ОБЗОР ПРОЕКТА",
      elements: [
        {
          id: nanoid(8),
          kind: "text",
          role: "kicker",
          content: "СТРАТЕГИЧЕСКАЯ ПРЕЗЕНТАЦИЯ",
          x: 72,
          y: 130,
          w: 760,
          h: 36,
          fontSize: 15,
          fontWeight: 600,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "title",
          content: params.title,
          x: 72,
          y: 184,
          w: 980,
          h: 190,
          fontSize: 54,
          fontWeight: 700,
          lineHeight: 1.12,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "subtitle",
          content:
            "Структурированный документ, готовый к наполнению через AI-генератор, импорту данных или ручной вёрстке на холсте.",
          x: 72,
          y: 400,
          w: 820,
          h: 110,
          fontSize: 22,
          fontWeight: 400,
          lineHeight: 1.45,
        },
      ],
    },
    {
      id: nanoid(8),
      layoutId: "big-metrics",
      title: "Ключевые показатели и ориентиры",
      sectionTag: "01 / МЕТРИКИ",
      elements: [
        {
          id: nanoid(8),
          kind: "text",
          role: "heading",
          content: "Ключевые показатели и ориентиры",
          x: 72,
          y: 78,
          w: 960,
          h: 64,
          fontSize: 36,
          fontWeight: 700,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "metricValue",
          content: "+38%",
          x: 72,
          y: 196,
          w: 356,
          h: 140,
          fontSize: 64,
          fontWeight: 700,
          cardVariant: "surface",
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: "Рост операционной эффективности за счёт автоматизации рутинных этапов.",
          x: 92,
          y: 352,
          w: 316,
          h: 120,
          fontSize: 18,
          lineHeight: 1.45,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "metricValue",
          content: "2.4×",
          x: 462,
          y: 196,
          w: 356,
          h: 140,
          fontSize: 64,
          fontWeight: 700,
          cardVariant: "surface",
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: "Ускорение подготовки аналитических материалов и квартальных отчётов.",
          x: 482,
          y: 352,
          w: 316,
          h: 120,
          fontSize: 18,
          lineHeight: 1.45,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "metricValue",
          content: "99.2%",
          x: 852,
          y: 196,
          w: 356,
          h: 140,
          fontSize: 64,
          fontWeight: 700,
          cardVariant: "surface",
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: "Сохранность структуры таблиц и векторных графиков при экспорте в PDF и PPTX.",
          x: 872,
          y: 352,
          w: 316,
          h: 120,
          fontSize: 18,
          lineHeight: 1.45,
        },
      ],
    },
    {
      id: nanoid(8),
      layoutId: "chart-insight",
      title: "Динамика по кварталам",
      sectionTag: "02 / АНАЛИТИКА",
      elements: [
        {
          id: nanoid(8),
          kind: "text",
          role: "heading",
          content: "Динамика целевых показателей по кварталам",
          x: 72,
          y: 78,
          w: 1020,
          h: 64,
          fontSize: 34,
          fontWeight: 700,
        },
        {
          id: nanoid(8),
          kind: "chart",
          chartType: "bar",
          title: "Выручка и план (млн ₽)",
          unit: "млн ₽",
          categories: ["Q1", "Q2", "Q3", "Q4"],
          series: [
            { id: "s1", name: "Факт", values: [42, 58, 74, 96] },
            { id: "s2", name: "План", values: [40, 52, 68, 85] },
          ],
          showLegend: true,
          showGrid: true,
          x: 72,
          y: 176,
          w: 700,
          h: 450,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: "Ключевые выводы",
          listStyle: "bullet",
          listItems: [
            "Во втором полугодии фактический темп превысил плановый коридор на 12.9%.",
            "Основной вклад обеспечили корпоративные контракты и повторные продажи.",
            "Запас маржинальности позволяет масштабировать команду без кассового разрыва.",
          ],
          x: 812,
          y: 176,
          w: 396,
          h: 450,
          fontSize: 19,
          lineHeight: 1.5,
          cardVariant: "surface",
        },
      ],
    },
  ];

  for (let i = slides.length; i < count; i += 1) {
    slides.push({
      id: nanoid(8),
      layoutId: "two-column-editorial",
      title: `Раздел ${i}: Ключевые тезисы и план действий`,
      sectionTag: `0${i} / СТРУКТУРА`,
      elements: [
        {
          id: nanoid(8),
          kind: "text",
          role: "heading",
          content: `Раздел ${i}: Ключевые тезисы и план действий`,
          x: 72,
          y: 78,
          w: 1136,
          h: 64,
          fontSize: 34,
          fontWeight: 700,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: "Контекст и предпосылки",
          listStyle: "bullet",
          listItems: [
            "Сфокусируйте внимание аудитории на одной главной проблеме на слайд.",
            "Подкрепите аргумент проверяемой цифрой или сравнением.",
          ],
          x: 72,
          y: 182,
          w: 548,
          h: 430,
          fontSize: 20,
          lineHeight: 1.5,
          cardVariant: "surface",
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: "Предлагаемое решение",
          listStyle: "numbered",
          listItems: [
            "Запустить пилотный контур на ключевом сегменте клиентов.",
            "Замерить конверсию и удержание через 4 недели.",
            "Масштабировать подтверждённые гипотезы на весь продукт.",
          ],
          x: 660,
          y: 182,
          w: 548,
          h: 430,
          fontSize: 20,
          lineHeight: 1.5,
          cardVariant: "surface",
        },
      ],
    });
  }

  return {
    id,
    title: params.title,
    themeId: params.themeId,
    sourceType: "manual",
    processingMode: "enhance",
    slides,
    createdAt: now,
    updatedAt: now,
  };
}

export function createSeedPresentations(): PresentationDocument[] {
  const deckA = createBlankPresentation({
    title: "Квартальная стратегия продукта 2027",
    themeId: "swiss-editorial",
    slideCount: 5,
  });

  const deckB = createBlankPresentation({
    title: "Финансовый отчёт и unit-экономика Q4",
    themeId: "financial-terminal",
    slideCount: 4,
  });
  deckB.updatedAt = Date.now() - 3_600_000 * 3;

  const deckC = createBlankPresentation({
    title: "Архитектурная концепция кампуса",
    themeId: "bauhaus-construct",
    slideCount: 4,
  });
  deckC.updatedAt = Date.now() - 3_600_000 * 19;

  return [deckA, deckB, deckC];
}

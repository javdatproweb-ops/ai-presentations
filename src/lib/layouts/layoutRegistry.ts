import type { SlideLayoutId } from "@/types/presentation";

export interface LayoutDefinition {
  id: Exclude<SlideLayoutId, "freeform">;
  name: string;
  shortLabel: string;
  category: "intro" | "content" | "data" | "visual";
  description: string;
  previewSlots: Array<{ x: number; y: number; w: number; h: number; accent?: boolean }>;
}

export const LAYOUT_GALLERY: LayoutDefinition[] = [
  {
    id: "hero-title",
    name: "Титульный слайд",
    shortLabel: "Титул",
    category: "intro",
    description: "Крупный заголовок презентации, надзаголовок и вводный лид-абзац.",
    previewSlots: [
      { x: 8, y: 16, w: 38, h: 6, accent: true },
      { x: 8, y: 28, w: 78, h: 24 },
      { x: 8, y: 58, w: 62, h: 14 },
    ],
  },
  {
    id: "section-divider",
    name: "Разделитель главы",
    shortLabel: "Раздел",
    category: "intro",
    description: "Акцентный переход к новой смысловой части с индексом секции.",
    previewSlots: [
      { x: 8, y: 30, w: 28, h: 6, accent: true },
      { x: 8, y: 42, w: 80, h: 20 },
      { x: 8, y: 68, w: 56, h: 10 },
    ],
  },
  {
    id: "two-column-editorial",
    name: "Две колонки",
    shortLabel: "2 колонки",
    category: "content",
    description: "Сбалансированная двухколоночная сетка для тезисов и аргументов.",
    previewSlots: [
      { x: 8, y: 12, w: 84, h: 11 },
      { x: 8, y: 30, w: 40, h: 56 },
      { x: 52, y: 30, w: 40, h: 56 },
    ],
  },
  {
    id: "three-column-cards",
    name: "Три карточки",
    shortLabel: "3 колонки",
    category: "content",
    description: "Три равнозначных блока для направлений, тарифов или принципов.",
    previewSlots: [
      { x: 8, y: 12, w: 84, h: 11 },
      { x: 8, y: 30, w: 26, h: 56 },
      { x: 37, y: 30, w: 26, h: 56 },
      { x: 66, y: 30, w: 26, h: 56 },
    ],
  },
  {
    id: "big-metrics",
    name: "Крупные цифры (KPI)",
    shortLabel: "Крупные цифры",
    category: "data",
    description: "Выразительные ключевые метрики с пояснениями под каждым числом.",
    previewSlots: [
      { x: 8, y: 12, w: 84, h: 11 },
      { x: 8, y: 30, w: 26, h: 24, accent: true },
      { x: 37, y: 30, w: 26, h: 24, accent: true },
      { x: 66, y: 30, w: 26, h: 24, accent: true },
      { x: 8, y: 60, w: 26, h: 24 },
      { x: 37, y: 60, w: 26, h: 24 },
      { x: 66, y: 60, w: 26, h: 24 },
    ],
  },
  {
    id: "quote-spotlight",
    name: "Акцентная цитата",
    shortLabel: "Цитата",
    category: "content",
    description: "Крупная прямая речь, миссия или ключевой аналитический инсайт.",
    previewSlots: [
      { x: 8, y: 12, w: 68, h: 10 },
      { x: 8, y: 28, w: 84, h: 42, accent: true },
      { x: 8, y: 76, w: 42, h: 8 },
    ],
  },
  {
    id: "comparison-matrix",
    name: "Сравнение А / Б",
    shortLabel: "Сравнение",
    category: "content",
    description: "Наглядное сопоставление «До / После» или двух сценариев.",
    previewSlots: [
      { x: 8, y: 12, w: 84, h: 11 },
      { x: 8, y: 30, w: 40, h: 56 },
      { x: 52, y: 30, w: 40, h: 56, accent: true },
    ],
  },
  {
    id: "timeline-roadmap",
    name: "Таймлайн / Дорожная карта",
    shortLabel: "Таймлайн",
    category: "visual",
    description: "Последовательные этапы проекта по времени с вехами и описанием.",
    previewSlots: [
      { x: 8, y: 12, w: 84, h: 11 },
      { x: 8, y: 46, w: 84, h: 4, accent: true },
      { x: 8, y: 54, w: 25, h: 28 },
      { x: 37, y: 54, w: 25, h: 28 },
      { x: 67, y: 54, w: 25, h: 28 },
    ],
  },
  {
    id: "chart-insight",
    name: "Диаграмма + выводы",
    shortLabel: "Диаграмма",
    category: "data",
    description: "Интерактивный график слева и колонка аналитических выводов справа.",
    previewSlots: [
      { x: 8, y: 12, w: 84, h: 11 },
      { x: 8, y: 30, w: 52, h: 56, accent: true },
      { x: 64, y: 30, w: 28, h: 56 },
    ],
  },
  {
    id: "table-data",
    name: "Таблица данных",
    shortLabel: "Таблица",
    category: "data",
    description: "Структурированная таблица показателей с выделенной шапкой.",
    previewSlots: [
      { x: 8, y: 12, w: 84, h: 11 },
      { x: 8, y: 30, w: 84, h: 12, accent: true },
      { x: 8, y: 45, w: 84, h: 12 },
      { x: 8, y: 60, w: 84, h: 12 },
      { x: 8, y: 75, w: 84, h: 11 },
    ],
  },
  {
    id: "diagram-process",
    name: "Схема процесса",
    shortLabel: "Схема",
    category: "visual",
    description: "Векторная схема процесса, воронки или архитектуры с узлами.",
    previewSlots: [
      { x: 8, y: 12, w: 84, h: 11 },
      { x: 8, y: 36, w: 25, h: 44, accent: true },
      { x: 37, y: 36, w: 25, h: 44 },
      { x: 67, y: 36, w: 25, h: 44 },
    ],
  },
  {
    id: "media-split",
    name: "Изображение + текст",
    shortLabel: "Медиа + текст",
    category: "visual",
    description: "Иллюстрация или фото в паре с текстовой карточкой.",
    previewSlots: [
      { x: 8, y: 12, w: 84, h: 11 },
      { x: 8, y: 30, w: 41, h: 56 },
      { x: 53, y: 30, w: 39, h: 56, accent: true },
    ],
  },
];

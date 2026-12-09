export const SLIDE_WIDTH = 1280;
export const SLIDE_HEIGHT = 720;

export type SlideLayoutId =
  | "hero-title"
  | "section-divider"
  | "two-column-editorial"
  | "three-column-cards"
  | "big-metrics"
  | "quote-spotlight"
  | "comparison-matrix"
  | "timeline-roadmap"
  | "chart-insight"
  | "table-data"
  | "diagram-process"
  | "media-split"
  | "freeform";

export type PresentationSourceType =
  | "prompt"
  | "text"
  | "docx"
  | "pdf"
  | "pptx"
  | "manual";

export type TextProcessingMode = "preserve" | "enhance";

export type AiModelSelection =
  | "auto"
  | "gemini-4-hydrogen"
  | "gemini-3.1-flash-lite"
  | "gemini-3.5-flash"
  | "openai/gpt-oss-120b";

export interface ElementGeometry {
  x: number;
  y: number;
  w: number;
  h: number;
  zIndex?: number;
}

export type TextRole =
  | "kicker"
  | "title"
  | "subtitle"
  | "heading"
  | "body"
  | "metricValue"
  | "metricLabel"
  | "quote"
  | "caption";

export interface TextElement extends ElementGeometry {
  id: string;
  kind: "text";
  role: TextRole;
  content: string;
  listItems?: string[];
  listStyle?: "none" | "bullet" | "numbered";
  fontSize: number;
  fontWeight?: 400 | 500 | 600 | 700;
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right";
  lineHeight?: number;
  color?: string;
  cardVariant?: "plain" | "surface" | "accent" | "outline";
}

export interface ChartSeries {
  id: string;
  name: string;
  values: number[];
  color?: string;
}

export interface ChartElement extends ElementGeometry {
  id: string;
  kind: "chart";
  chartType: "bar" | "line" | "area" | "pie" | "donut";
  title: string;
  unit?: string;
  categories: string[];
  series: ChartSeries[];
  showLegend: boolean;
  showGrid: boolean;
}

export interface TableElement extends ElementGeometry {
  id: string;
  kind: "table";
  title?: string;
  headers: string[];
  rows: string[][];
  zebra: boolean;
  highlightHeader: boolean;
}

export interface DiagramNode {
  id: string;
  step?: string;
  title: string;
  description?: string;
  accent?: string;
}

export interface DiagramElement extends ElementGeometry {
  id: string;
  kind: "diagram";
  variant: "process" | "timeline" | "funnel" | "hierarchy" | "comparison";
  nodes: DiagramNode[];
}

export interface ImageElement extends ElementGeometry {
  id: string;
  kind: "image";
  src: string;
  alt: string;
  objectFit: "cover" | "contain";
  borderRadius: number;
  caption?: string;
}

export interface ShapeElement extends ElementGeometry {
  id: string;
  kind: "shape";
  shapeType: "rect" | "line" | "pill" | "accent-bar";
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  borderRadius?: number;
  opacity?: number;
  label?: string;
}

export type SlideElement =
  | TextElement
  | ChartElement
  | TableElement
  | DiagramElement
  | ImageElement
  | ShapeElement;

export interface Slide {
  id: string;
  layoutId: SlideLayoutId;
  title: string;
  sectionTag?: string;
  notes?: string;
  backgroundOverride?: string;
  elements: SlideElement[];
}

export type ThemeChromeStyle =
  | "swiss-grid"
  | "minimal-clean"
  | "terminal-header"
  | "editorial-rules"
  | "bauhaus-frame";

export type ThemeNumberBadgeStyle =
  | "slash-large"
  | "pill-subtle"
  | "mono-tag"
  | "roman-serif"
  | "solid-block";

export interface DesignThemeTokens {
  id: string;
  name: string;
  tagline: string;
  description: string;
  isBuiltin: boolean;
  prompt?: string;
  isDark: boolean;
  typography: {
    headingFontFamily: string;
    bodyFontFamily: string;
    monoFontFamily: string;
    pptxHeadingFont: string;
    pptxBodyFont: string;
    headingWeight: 600 | 700;
    headingTracking: string;
    kickerUppercase: boolean;
  };
  colors: {
    canvasBg: string;
    surfaceBg: string;
    surfaceAltBg: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    accentPrimary: string;
    accentSecondary: string;
    accentSoft: string;
    borderColor: string;
    borderStrong: string;
    chartPalette: string[];
  };
  geometry: {
    cardRadius: number;
    cardBorderWidth: number;
    cardShadow: "none" | "soft" | "hard-offset";
    chromeStyle: ThemeChromeStyle;
    numberBadgeStyle: ThemeNumberBadgeStyle;
    slidePadding: number;
  };
}

export interface PresentationDocument {
  id: string;
  title: string;
  subtitle?: string;
  themeId: string;
  customThemeTokens?: DesignThemeTokens;
  sourceType: PresentationSourceType;
  processingMode: TextProcessingMode;
  slides: Slide[];
  createdAt: number;
  updatedAt: number;
}

export interface ProjectSummary {
  id: string;
  title: string;
  themeId: string;
  slideCount: number;
  sourceType: PresentationSourceType;
  firstSlide: Slide | null;
  createdAt: number;
  updatedAt: number;
}

import { nanoid } from "nanoid";
import type { Slide, SlideElement, TextElement, TextRole } from "@/types/presentation";

const MIN_FONT_BY_ROLE: Record<TextRole, number> = {
  kicker: 12,
  title: 30,
  subtitle: 17,
  heading: 24,
  body: 15,
  metricValue: 36,
  metricLabel: 14,
  quote: 20,
  caption: 13,
};

const SAFE_SLIDE_BOTTOM = 662;

/**
 * Удаляет мягкие переносы (\u00AD) и невидимые разрывы, чтобы исключить
 * некорректные переносы слов по слогам на холсте и при экспорте.
 */
export function sanitizeTypographyString(text: string): string {
  return text
    .replace(/[\u00AD\u200B\u200C\u200D]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function countWrappedLinesForParagraph(
  paragraph: string,
  innerWidthPx: number,
  charAdvancePx: number
): number {
  const trimmed = paragraph.trim();
  if (!trimmed) return 1;

  const maxCharsPerLine = Math.max(8, Math.floor(innerWidthPx / charAdvancePx));
  const words = trimmed.split(/\s+/);

  let lines = 1;
  let currentLen = 0;

  for (const word of words) {
    const wLen = word.length;
    if (currentLen === 0) {
      if (wLen > maxCharsPerLine) {
        lines += Math.ceil(wLen / maxCharsPerLine) - 1;
        currentLen = wLen % maxCharsPerLine || maxCharsPerLine;
      } else {
        currentLen = wLen;
      }
    } else if (currentLen + 1 + wLen <= maxCharsPerLine) {
      currentLen += 1 + wLen;
    } else {
      lines += 1;
      if (wLen > maxCharsPerLine) {
        lines += Math.ceil(wLen / maxCharsPerLine) - 1;
        currentLen = wLen % maxCharsPerLine || maxCharsPerLine;
      } else {
        currentLen = wLen;
      }
    }
  }

  return lines;
}

/**
 * Математически оценивает требуемую высоту текстового блока (в пикселях сетки 1280x720)
 * с учётом карточных отступов, кегля, межстрочного интервала и пунктов списка.
 */
export function estimateTextElementHeight(el: TextElement): number {
  const hasCard = Boolean(el.cardVariant && el.cardVariant !== "plain");
  const padX = hasCard ? 52 : 4;
  const padY = hasCard ? 48 : 4;
  const innerWidth = Math.max(100, el.w - padX);

  const isHeading =
    el.role === "title" ||
    el.role === "heading" ||
    el.role === "metricValue" ||
    el.role === "kicker";
  const advanceRatio = el.role === "kicker" ? 0.66 : isHeading ? 0.6 : 0.55;
  const lineHeight = el.lineHeight ?? (isHeading ? 1.18 : 1.45);

  let totalHeight = padY;

  if (el.content.trim().length > 0) {
    const paragraphs = el.content.split("\n");
    let contentLines = 0;
    for (const p of paragraphs) {
      contentLines += countWrappedLinesForParagraph(
        p,
        innerWidth,
        el.fontSize * advanceRatio
      );
    }
    totalHeight += contentLines * el.fontSize * lineHeight;
  }

  if (el.listItems && el.listItems.length > 0) {
    const listFontSize = Math.max(15, el.fontSize - 2);
    const listInnerWidth = Math.max(80, innerWidth - 28);
    if (el.content.trim().length > 0) {
      totalHeight += 16; // отступ mt-4 перед списком
    }
    for (let i = 0; i < el.listItems.length; i += 1) {
      const itemLines = countWrappedLinesForParagraph(
        el.listItems[i],
        listInnerWidth,
        listFontSize * 0.55
      );
      totalHeight += itemLines * listFontSize * 1.45;
      if (i < el.listItems.length - 1) {
        totalHeight += 12; // gap-3 между элементами списка
      }
    }
  }

  return Math.ceil(totalHeight);
}

function maxAvailableHeightForElement(
  target: TextElement,
  allElements: SlideElement[]
): number {
  let limitY = SAFE_SLIDE_BOTTOM;

  for (const other of allElements) {
    if (other.id === target.id) continue;
    const horizOverlap =
      target.x < other.x + other.w && target.x + target.w > other.x;
    if (horizOverlap && other.y >= target.y + target.h - 4) {
      limitY = Math.min(limitY, other.y - 12);
    }
  }

  return Math.max(target.h, limitY - target.y);
}

function fitTextElementFont(
  el: TextElement,
  allElements: SlideElement[]
): { element: TextElement; scaled: boolean; stillOverflowing: boolean } {
  const cleaned: TextElement = {
    ...el,
    content: sanitizeTypographyString(el.content),
    listItems: el.listItems
      ?.map((item) => sanitizeTypographyString(item))
      .filter((item) => item.length > 0),
  };

  let current = { ...cleaned };
  let required = estimateTextElementHeight(current);
  if (required <= current.h) {
    return { element: current, scaled: false, stillOverflowing: false };
  }

  // Сначала используем свободное место под блоком на слайде, если оно есть
  const maxGrowH = maxAvailableHeightForElement(current, allElements);
  let scaled = false;
  if (maxGrowH > current.h) {
    current.h = Math.min(maxGrowH, required + 6);
    scaled = true;
    if (required <= current.h) {
      return { element: current, scaled: true, stillOverflowing: false };
    }
  }

  const minFont = MIN_FONT_BY_ROLE[current.role] ?? 15;
  while (current.fontSize > minFont) {
    current = {
      ...current,
      fontSize: current.fontSize - 1,
      lineHeight:
        current.role === "title" || current.role === "heading"
          ? 1.14
          : Math.max(1.34, (current.lineHeight ?? 1.45) - 0.01),
    };
    scaled = true;
    required = estimateTextElementHeight(current);
    if (required <= current.h) {
      return { element: current, scaled: true, stillOverflowing: false };
    }
  }

  return {
    element: current,
    scaled,
    stillOverflowing: required > current.h + 6,
  };
}

/**
 * Перестраивает тесные узкие колонки (3 колонки / мелкие карточки) в просторный 2-колоночный или полноширинный макет.
 */
function upgradeToSpaciousLayout(slide: Slide): Slide | null {
  if (
    slide.layoutId !== "three-column-cards" &&
    slide.layoutId !== "big-metrics" &&
    slide.layoutId !== "comparison-matrix"
  ) {
    return null;
  }

  const headingEl = slide.elements.find(
    (e): e is TextElement =>
      e.kind === "text" && (e.role === "heading" || e.role === "title")
  );
  const bodyBlocks = slide.elements.filter(
    (e): e is TextElement =>
      e.kind === "text" && e.id !== headingEl?.id && e.role !== "kicker"
  );

  if (bodyBlocks.length < 2) return null;

  const mid = Math.ceil(bodyBlocks.length / 2);
  const leftGroup = bodyBlocks.slice(0, mid);
  const rightGroup = bodyBlocks.slice(mid);

  const mergeBlocksToList = (group: TextElement[]): string[] => {
    const out: string[] = [];
    for (const b of group) {
      if (b.content) out.push(b.content);
      if (b.listItems) out.push(...b.listItems);
    }
    return out;
  };

  const leftItems = mergeBlocksToList(leftGroup);
  const rightItems = mergeBlocksToList(rightGroup);

  const newElements: SlideElement[] = [
    headingEl
      ? { ...headingEl, x: 72, y: 78, w: 1136, h: 72 }
      : {
          id: nanoid(8),
          kind: "text",
          role: "heading",
          content: slide.title,
          x: 72,
          y: 78,
          w: 1136,
          h: 72,
          fontSize: 34,
          fontWeight: 700,
        },
    {
      id: nanoid(8),
      kind: "text",
      role: "body",
      content: leftItems[0] || "Ключевые тезисы",
      listStyle: "bullet",
      listItems: leftItems.slice(1),
      x: 72,
      y: 174,
      w: rightItems.length > 0 ? 548 : 1136,
      h: 468,
      fontSize: 19,
      lineHeight: 1.42,
      cardVariant: "surface",
    },
  ];

  if (rightItems.length > 0) {
    newElements.push({
      id: nanoid(8),
      kind: "text",
      role: "body",
      content: rightItems[0] || "Детализация",
      listStyle: "bullet",
      listItems: rightItems.slice(1),
      x: 660,
      y: 174,
      w: 548,
      h: 468,
      fontSize: 19,
      lineHeight: 1.42,
      cardVariant: "surface",
    });
  }

  return {
    ...slide,
    layoutId: "two-column-editorial",
    elements: newElements,
  };
}

/**
 * Делит переполненный текстовый слайд на основной и слайд-продолжение, чтобы ни одна строка не обрезалась.
 */
function splitOverflowingSlide(slide: Slide): [Slide, Slide] | null {
  const overflowingIdx = slide.elements.findIndex(
    (e) =>
      e.kind === "text" && estimateTextElementHeight(e) > e.h + 8
  );
  if (overflowingIdx === -1) return null;

  const target = slide.elements[overflowingIdx] as TextElement;

  // Вариант 1: делим длинный список listItems
  if (target.listItems && target.listItems.length >= 4) {
    const splitPoint = Math.ceil(target.listItems.length / 2);
    const firstHalf = target.listItems.slice(0, splitPoint);
    const secondHalf = target.listItems.slice(splitPoint);

    const firstSlide: Slide = {
      ...slide,
      elements: slide.elements.map((el, idx) =>
        idx === overflowingIdx
          ? { ...target, listItems: firstHalf, fontSize: Math.max(17, target.fontSize) }
          : el
      ),
    };

    const continuationSlide: Slide = {
      id: nanoid(8),
      layoutId: "two-column-editorial",
      title: `${slide.title} (продолжение)`,
      sectionTag: slide.sectionTag,
      elements: [
        {
          id: nanoid(8),
          kind: "text",
          role: "heading",
          content: `${slide.title} — продолжение`,
          x: 72,
          y: 78,
          w: 1136,
          h: 72,
          fontSize: 34,
          fontWeight: 700,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: target.content || "Продолжение раздела",
          listStyle: target.listStyle || "bullet",
          listItems: secondHalf,
          x: 72,
          y: 174,
          w: 1136,
          h: 468,
          fontSize: 20,
          lineHeight: 1.45,
          cardVariant: "surface",
        },
      ],
    };

    return [firstSlide, continuationSlide];
  }

  // Вариант 2: делим длинный сплошной текст по предложениям
  const sentences = target.content
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length >= 4) {
    const mid = Math.ceil(sentences.length / 2);
    const part1 = sentences.slice(0, mid).join(" ");
    const part2 = sentences.slice(mid).join(" ");

    const firstSlide: Slide = {
      ...slide,
      elements: slide.elements.map((el, idx) =>
        idx === overflowingIdx
          ? { ...target, content: part1, fontSize: Math.max(17, target.fontSize) }
          : el
      ),
    };

    const continuationSlide: Slide = {
      id: nanoid(8),
      layoutId: "two-column-editorial",
      title: `${slide.title} (продолжение)`,
      sectionTag: slide.sectionTag,
      elements: [
        {
          id: nanoid(8),
          kind: "text",
          role: "heading",
          content: `${slide.title} — продолжение`,
          x: 72,
          y: 78,
          w: 1136,
          h: 72,
          fontSize: 34,
          fontWeight: 700,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: part2,
          x: 72,
          y: 174,
          w: 1136,
          h: 468,
          fontSize: 20,
          lineHeight: 1.48,
          cardVariant: "surface",
        },
      ],
    };

    return [firstSlide, continuationSlide];
  }

  return null;
}

export interface OverflowGuardResult {
  slides: Slide[];
  adjusted: boolean;
  actions: Array<"font-scaled" | "layout-upgraded" | "slide-split">;
}

/**
 * Главный конвейер контроля переполнения слайда:
 * 1) Адаптация размера шрифта и высоты блока;
 * 2) Автоматическая смена тесного макета на более вместительный;
 * 3) Перенос избыточного материала на следующий слайд.
 */
export function enforceSlideOverflowGuard(slide: Slide): OverflowGuardResult {
  const actions: Array<"font-scaled" | "layout-upgraded" | "slide-split"> = [];
  let workingSlide: Slide = structuredClone(slide);

  let anyScaled = false;
  let anyStillOverflow = false;

  workingSlide.elements = workingSlide.elements.map((el) => {
    if (el.kind !== "text") return el;
    const res = fitTextElementFont(el, workingSlide.elements);
    if (res.scaled) anyScaled = true;
    if (res.stillOverflowing) anyStillOverflow = true;
    return res.element;
  });

  if (anyScaled) actions.push("font-scaled");
  if (!anyStillOverflow) {
    return { slides: [workingSlide], adjusted: anyScaled, actions };
  }

  // Ступень 2: смена композиции на более вместительную
  const upgraded = upgradeToSpaciousLayout(workingSlide);
  if (upgraded) {
    actions.push("layout-upgraded");
    let stillAfterUpgrade = false;
    upgraded.elements = upgraded.elements.map((el) => {
      if (el.kind !== "text") return el;
      const res = fitTextElementFont(el, upgraded.elements);
      if (res.stillOverflowing) stillAfterUpgrade = true;
      return res.element;
    });
    workingSlide = upgraded;

    if (!stillAfterUpgrade) {
      return { slides: [workingSlide], adjusted: true, actions };
    }
  }

  // Ступень 3: перенос материала на слайд-продолжение
  const splitPair = splitOverflowingSlide(workingSlide);
  if (splitPair) {
    actions.push("slide-split");
    const [s1, s2] = splitPair;
    const fittedS1 = {
      ...s1,
      elements: s1.elements.map((el) =>
        el.kind === "text" ? fitTextElementFont(el, s1.elements).element : el
      ),
    };
    const fittedS2 = {
      ...s2,
      elements: s2.elements.map((el) =>
        el.kind === "text" ? fitTextElementFont(el, s2.elements).element : el
      ),
    };
    return { slides: [fittedS1, fittedS2], adjusted: true, actions };
  }

  return { slides: [workingSlide], adjusted: actions.length > 0, actions };
}

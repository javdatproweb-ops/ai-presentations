"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  type DesignThemeTokens,
  type Slide,
  type SlideElement,
  type TextElement,
} from "@/types/presentation";
import { ChartElementRenderer } from "@/components/elements/ChartElementRenderer";
import { TableElementRenderer } from "@/components/elements/TableElementRenderer";
import { DiagramElementRenderer } from "@/components/elements/DiagramElementRenderer";
import { ImageElementRenderer } from "@/components/elements/ImageElementRenderer";
import { cn } from "@/lib/utils";

interface SlidePreviewSurfaceProps {
  slide: Slide;
  theme: DesignThemeTokens;
  slideIndex?: number;
  totalSlides?: number;
  deckTitle?: string;
  className?: string;
  interactive?: boolean;
  selectedElementId?: string | null;
  onSelectElement?: (elementId: string | null) => void;
}

function toRoman(num: number): string {
  const map: Array<[number, string]> = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let n = Math.max(1, num);
  let out = "";
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function renderThemeChrome(
  theme: DesignThemeTokens,
  slide: Slide,
  slideIndex: number,
  totalSlides: number,
  deckTitle?: string
) {
  const idxFormatted = String(slideIndex + 1).padStart(2, "0");
  const tag = slide.sectionTag || deckTitle || theme.name;

  switch (theme.geometry.chromeStyle) {
    case "swiss-grid":
      return (
        <>
          <div
            className="pointer-events-none absolute inset-x-14 top-11 flex items-center justify-between pb-2.5"
            style={{ borderBottom: `1px solid ${theme.colors.borderStrong}` }}
          >
            <span
              className="text-[12px] font-semibold tracking-[0.14em] uppercase"
              style={{
                color: theme.colors.textPrimary,
                fontFamily: theme.typography.monoFontFamily,
              }}
            >
              {idxFormatted} / {String(totalSlides).padStart(2, "0")} — {tag}
            </span>
            <span
              className="inline-block h-2.5 w-2.5"
              style={{ backgroundColor: theme.colors.accentPrimary }}
            />
          </div>
          <div
            className="pointer-events-none absolute inset-x-14 bottom-8 flex items-center justify-between pt-2 text-[11px]"
            style={{
              borderTop: `1px solid ${theme.colors.borderColor}`,
              color: theme.colors.textMuted,
              fontFamily: theme.typography.monoFontFamily,
            }}
          >
            <span>{deckTitle || "SLIDECRAFT EDITORIAL"}</span>
            <span>GRID 1280×720</span>
          </div>
        </>
      );

    case "terminal-header":
      return (
        <>
          <div
            className="pointer-events-none absolute inset-x-0 top-0 flex h-11 items-center justify-between px-12"
            style={{
              backgroundColor: theme.colors.surfaceBg,
              borderBottom: `1px solid ${theme.colors.borderStrong}`,
            }}
          >
            <div className="flex items-center gap-3">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: theme.colors.accentPrimary }}
              />
              <span
                className="text-[11px] font-medium tracking-[0.12em] uppercase"
                style={{
                  color: theme.colors.textSecondary,
                  fontFamily: theme.typography.monoFontFamily,
                }}
              >
                {tag}
              </span>
            </div>
            <span
              className="rounded px-2 py-0.5 text-[11px] tabular-nums"
              style={{
                backgroundColor: theme.colors.accentSoft,
                color: theme.colors.accentPrimary,
                fontFamily: theme.typography.monoFontFamily,
              }}
            >
              SLIDE {idxFormatted}/{String(totalSlides).padStart(2, "0")}
            </span>
          </div>
          <div
            className="pointer-events-none absolute inset-x-12 bottom-6 flex items-center justify-between text-[11px]"
            style={{
              color: theme.colors.textMuted,
              fontFamily: theme.typography.monoFontFamily,
            }}
          >
            <span>{deckTitle || "EXECUTIVE BRIEF"}</span>
            <span>CONFIDENTIAL // ANALYTICS</span>
          </div>
        </>
      );

    case "editorial-rules":
      return (
        <div className="pointer-events-none absolute inset-x-14 top-10">
          <div
            className="flex items-center justify-between pb-2 text-[12px] tracking-[0.16em] uppercase"
            style={{
              color: theme.colors.accentPrimary,
              fontFamily: theme.typography.bodyFontFamily,
            }}
          >
            <span>{tag}</span>
            <span style={{ fontFamily: theme.typography.headingFontFamily }}>
              {toRoman(slideIndex + 1)}
            </span>
          </div>
          <div
            style={{
              borderTop: `2px solid ${theme.colors.borderStrong}`,
              borderBottom: `1px solid ${theme.colors.borderColor}`,
              height: 5,
            }}
          />
        </div>
      );

    case "bauhaus-frame":
      return (
        <>
          <div
            className="pointer-events-none absolute inset-5"
            style={{
              border: `2px solid ${theme.colors.borderStrong}`,
            }}
          />
          <div
            className="pointer-events-none absolute top-5 right-5 flex h-10 items-center px-4 text-[12px] font-bold tracking-wider uppercase"
            style={{
              backgroundColor: theme.colors.accentPrimary,
              color: "#FFFFFF",
              borderLeft: `2px solid ${theme.colors.borderStrong}`,
              borderBottom: `2px solid ${theme.colors.borderStrong}`,
              fontFamily: theme.typography.monoFontFamily,
            }}
          >
            № {idxFormatted}
          </div>
        </>
      );

    case "minimal-clean":
    default:
      return (
        <div className="pointer-events-none absolute top-10 right-16 left-16 flex items-center justify-between">
          <span
            className="rounded-full px-3 py-1 text-[12px] font-medium"
            style={{
              backgroundColor: theme.colors.accentSoft,
              color: theme.colors.accentPrimary,
            }}
          >
            {tag}
          </span>
          <span
            className="text-[12px] font-medium tabular-nums"
            style={{ color: theme.colors.textMuted }}
          >
            {idxFormatted}
          </span>
        </div>
      );
  }
}

export function TextPreview({
  el,
  theme,
}: {
  el: TextElement;
  theme: DesignThemeTokens;
}) {
  const isHeadingRole =
    el.role === "title" ||
    el.role === "heading" ||
    el.role === "metricValue" ||
    el.role === "quote";

  const hasCard = el.cardVariant && el.cardVariant !== "plain";
  const cardShadow =
    hasCard && theme.geometry.cardShadow === "hard-offset"
      ? `4px 4px 0px ${theme.colors.borderStrong}`
      : hasCard && theme.geometry.cardShadow === "soft"
      ? "0 8px 24px rgba(15, 23, 42, 0.05)"
      : "none";

  const textColor =
    el.color ||
    (el.role === "kicker" || el.role === "metricValue"
      ? theme.colors.accentPrimary
      : el.role === "subtitle" || el.role === "caption"
      ? theme.colors.textSecondary
      : theme.colors.textPrimary);

  return (
    <div
      className="slide-typography flex h-full w-full flex-col justify-start"
      style={{
        backgroundColor:
          el.cardVariant === "surface"
            ? theme.colors.surfaceBg
            : el.cardVariant === "accent"
            ? theme.colors.accentSoft
            : "transparent",
        borderRadius: hasCard ? theme.geometry.cardRadius : 0,
        border: hasCard
          ? `${theme.geometry.cardBorderWidth}px solid ${
              theme.geometry.cardBorderWidth > 1
                ? theme.colors.borderStrong
                : theme.colors.borderColor
            }`
          : "none",
        boxShadow: cardShadow,
        padding: hasCard ? "24px 26px" : 0,
        textAlign: el.align || "left",
        justifyContent: el.role === "metricValue" ? "center" : "flex-start",
      }}
    >
      <div
        className={el.role === "metricValue" ? "tabular-nums" : undefined}
        style={{
          fontFamily:
            el.role === "metricValue" && theme.id === "financial-terminal"
              ? theme.typography.monoFontFamily
              : isHeadingRole
              ? theme.typography.headingFontFamily
              : theme.typography.bodyFontFamily,
          fontSize: `${el.fontSize}px`,
          fontWeight:
            el.fontWeight ??
            (isHeadingRole ? theme.typography.headingWeight : 400),
          fontStyle: el.italic ? "italic" : "normal",
          textDecoration: el.underline ? "underline" : "none",
          lineHeight: el.lineHeight ?? (isHeadingRole ? 1.15 : 1.45),
          letterSpacing: isHeadingRole
            ? theme.typography.headingTracking
            : "normal",
          textTransform:
            el.role === "kicker" && theme.typography.kickerUppercase
              ? "uppercase"
              : "none",
          color: textColor,
        }}
      >
        {el.content}
      </div>

      {el.listItems && el.listItems.length > 0 && (
        <ul className="mt-4 flex flex-col gap-3">
          {el.listItems.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3"
              style={{
                fontFamily: theme.typography.bodyFontFamily,
                fontSize: `${Math.max(15, el.fontSize - 2)}px`,
                lineHeight: 1.45,
                color: theme.colors.textSecondary,
              }}
            >
              <span
                className="mt-1 inline-block shrink-0 font-semibold tabular-nums"
                style={{ color: theme.colors.accentPrimary }}
              >
                {el.listStyle === "numbered" ? `${idx + 1}.` : "•"}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function renderSlideElementContent(
  el: SlideElement,
  theme: DesignThemeTokens
) {
  switch (el.kind) {
    case "text":
      return <TextPreview el={el} theme={theme} />;
    case "chart":
      return <ChartElementRenderer el={el} theme={theme} />;
    case "table":
      return <TableElementRenderer el={el} theme={theme} />;
    case "diagram":
      return <DiagramElementRenderer el={el} theme={theme} />;
    case "image":
      return <ImageElementRenderer el={el} theme={theme} />;
    case "shape":
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: el.fill,
            borderRadius: el.borderRadius ?? 0,
            border: el.stroke
              ? `${el.strokeWidth ?? 1}px solid ${el.stroke}`
              : "none",
            opacity: el.opacity ?? 1,
          }}
        />
      );
  }
}

export function SlidePreviewSurface({
  slide,
  theme,
  slideIndex = 0,
  totalSlides = 1,
  deckTitle,
  className = "",
  interactive = false,
  selectedElementId = null,
  onSelectElement,
}: SlidePreviewSurfaceProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number>(0.25);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const measure = () => {
      const width = node.clientWidth;
      if (width > 0) {
        setScale(width / SLIDE_WIDTH);
      }
    };

    measure();
    const observer = new ResizeObserver(() => measure());
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      onClick={() => {
        if (interactive && onSelectElement) {
          onSelectElement(null);
        }
      }}
      className={cn(
        "relative aspect-video w-full overflow-hidden select-none",
        className
      )}
      style={{
        backgroundColor: slide.backgroundOverride || theme.colors.canvasBg,
      }}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          width: `${SLIDE_WIDTH}px`,
          height: `${SLIDE_HEIGHT}px`,
          transform: `scale(${scale})`,
        }}
      >
        {slide.layoutId !== "freeform" &&
          renderThemeChrome(theme, slide, slideIndex, totalSlides, deckTitle)}

        {slide.elements.map((el) => {
          const isSelected = interactive && selectedElementId === el.id;
          return (
            <div
              key={el.id}
              onClick={(e) => {
                if (interactive && onSelectElement) {
                  e.stopPropagation();
                  onSelectElement(el.id);
                }
              }}
              className={cn(
                "absolute transition-shadow",
                interactive && "cursor-pointer",
                isSelected && "ring-3 ring-[#0B57D0]"
              )}
              style={{
                left: `${el.x}px`,
                top: `${el.y}px`,
                width: `${el.w}px`,
                height: `${el.h}px`,
                zIndex: el.zIndex ?? 1,
              }}
            >
              {renderSlideElementContent(el, theme)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

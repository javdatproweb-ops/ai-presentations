"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  type ChartElement,
  type DesignThemeTokens,
  type DiagramElement,
  type Slide,
  type SlideElement,
  type TableElement,
  type TextElement,
} from "@/types/presentation";

interface SlidePreviewSurfaceProps {
  slide: Slide;
  theme: DesignThemeTokens;
  slideIndex?: number;
  totalSlides?: number;
  deckTitle?: string;
  className?: string;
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

function renderThemeChrome(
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
        <>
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
        </>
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

function VectorChartPreview({
  el,
  theme,
}: {
  el: ChartElement;
  theme: DesignThemeTokens;
}) {
  const cardShadow =
    theme.geometry.cardShadow === "hard-offset"
      ? `4px 4px 0px ${theme.colors.borderStrong}`
      : theme.geometry.cardShadow === "soft"
      ? "0 8px 24px rgba(15, 23, 42, 0.05)"
      : "none";

  const allValues = el.series.flatMap((s) => s.values);
  const maxVal = Math.max(1, ...allValues);

  return (
    <div
      className="flex h-full w-full flex-col justify-between p-6"
      style={{
        backgroundColor: theme.colors.surfaceBg,
        borderRadius: theme.geometry.cardRadius,
        border: `${theme.geometry.cardBorderWidth}px solid ${
          theme.geometry.cardBorderWidth > 1
            ? theme.colors.borderStrong
            : theme.colors.borderColor
        }`,
        boxShadow: cardShadow,
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <span
          className="text-[17px] font-semibold"
          style={{
            color: theme.colors.textPrimary,
            fontFamily: theme.typography.headingFontFamily,
          }}
        >
          {el.title}
        </span>
        {el.showLegend && (
          <div className="flex items-center gap-4">
            {el.series.map((s, idx) => {
              const color =
                s.color ||
                theme.colors.chartPalette[idx % theme.colors.chartPalette.length];
              return (
                <div key={s.id} className="flex items-center gap-1.5 text-[13px]">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: color }}
                  />
                  <span style={{ color: theme.colors.textSecondary }}>
                    {s.name}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="relative mt-4 flex flex-1 items-end gap-6 pt-4 pb-2">
        {el.categories.map((cat, catIdx) => (
          <div
            key={`${cat}-${catIdx}`}
            className="flex h-full flex-1 flex-col justify-end"
          >
            <div className="flex flex-1 items-end justify-center gap-2">
              {el.series.map((seriesItem, sIdx) => {
                const rawVal = seriesItem.values[catIdx] ?? 0;
                const heightPct = Math.max(6, Math.round((rawVal / maxVal) * 100));
                const barColor =
                  seriesItem.color ||
                  theme.colors.chartPalette[
                    sIdx % theme.colors.chartPalette.length
                  ];
                return (
                  <div
                    key={seriesItem.id}
                    className="flex h-full flex-1 flex-col items-center justify-end"
                  >
                    <span
                      className="mb-1 text-[12px] font-medium tabular-nums"
                      style={{ color: theme.colors.textMuted }}
                    >
                      {rawVal}
                    </span>
                    <div
                      className="w-full max-w-[44px]"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: barColor,
                        borderRadius:
                          theme.geometry.cardRadius > 6 ? "6px 6px 0 0" : 0,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div
              className="mt-2 pt-2 text-center text-[13px] font-medium"
              style={{
                borderTop: `1px solid ${theme.colors.borderColor}`,
                color: theme.colors.textSecondary,
              }}
            >
              {cat}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TablePreview({
  el,
  theme,
}: {
  el: TableElement;
  theme: DesignThemeTokens;
}) {
  return (
    <div
      className="h-full w-full overflow-hidden"
      style={{
        backgroundColor: theme.colors.surfaceBg,
        borderRadius: theme.geometry.cardRadius,
        border: `${theme.geometry.cardBorderWidth}px solid ${theme.colors.borderColor}`,
      }}
    >
      <table className="h-full w-full border-collapse text-left text-[16px]">
        <thead>
          <tr
            style={{
              backgroundColor: el.highlightHeader
                ? theme.colors.surfaceAltBg
                : "transparent",
              borderBottom: `1px solid ${theme.colors.borderStrong}`,
            }}
          >
            {el.headers.map((h, i) => (
              <th
                key={i}
                className="px-4 py-3 font-semibold"
                style={{ color: theme.colors.textPrimary }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {el.rows.map((row, rIdx) => (
            <tr
              key={rIdx}
              style={{
                backgroundColor:
                  el.zebra && rIdx % 2 === 1
                    ? theme.colors.surfaceAltBg
                    : "transparent",
                borderBottom: `1px solid ${theme.colors.borderColor}`,
              }}
            >
              {row.map((cell, cIdx) => (
                <td
                  key={cIdx}
                  className="px-4 py-2.5 tabular-nums"
                  style={{ color: theme.colors.textSecondary }}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DiagramPreview({
  el,
  theme,
}: {
  el: DiagramElement;
  theme: DesignThemeTokens;
}) {
  return (
    <div className="grid h-full w-full grid-cols-3 gap-4">
      {el.nodes.map((node, idx) => (
        <div
          key={node.id}
          className="flex flex-col justify-between p-5"
          style={{
            backgroundColor: theme.colors.surfaceBg,
            borderRadius: theme.geometry.cardRadius,
            border: `${theme.geometry.cardBorderWidth}px solid ${theme.colors.borderColor}`,
          }}
        >
          <span
            className="text-[13px] font-semibold"
            style={{
              color: theme.colors.accentPrimary,
              fontFamily: theme.typography.monoFontFamily,
            }}
          >
            {node.step || `0${idx + 1}`}
          </span>
          <div>
            <div
              className="text-[19px] font-semibold"
              style={{
                color: theme.colors.textPrimary,
                fontFamily: theme.typography.headingFontFamily,
              }}
            >
              {node.title}
            </div>
            {node.description && (
              <div
                className="mt-1.5 text-[15px]"
                style={{ color: theme.colors.textSecondary }}
              >
                {node.description}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function TextPreview({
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
                className="mt-1.5 inline-block shrink-0 font-semibold tabular-nums"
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

function renderSlideElement(el: SlideElement, theme: DesignThemeTokens) {
  switch (el.kind) {
    case "text":
      return <TextPreview el={el} theme={theme} />;
    case "chart":
      return <VectorChartPreview el={el} theme={theme} />;
    case "table":
      return <TablePreview el={el} theme={theme} />;
    case "diagram":
      return <DiagramPreview el={el} theme={theme} />;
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
    case "image":
      return (
        <div
          className="relative h-full w-full overflow-hidden"
          style={{
            borderRadius: el.borderRadius,
            backgroundColor: theme.colors.surfaceAltBg,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={el.src}
            alt={el.alt}
            className="h-full w-full"
            style={{ objectFit: el.objectFit }}
          />
        </div>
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
      className={`relative aspect-video w-full overflow-hidden select-none ${className}`}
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

        {slide.elements.map((el) => (
          <div
            key={el.id}
            className="absolute"
            style={{
              left: `${el.x}px`,
              top: `${el.y}px`,
              width: `${el.w}px`,
              height: `${el.h}px`,
              zIndex: el.zIndex ?? 1,
            }}
          >
            {renderSlideElement(el, theme)}
          </div>
        ))}
      </div>
    </div>
  );
}

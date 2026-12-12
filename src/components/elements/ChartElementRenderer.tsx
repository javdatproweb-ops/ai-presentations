"use client";

import React, { useId, useState } from "react";
import type { ChartElement, DesignThemeTokens } from "@/types/presentation";

interface ChartElementRendererProps {
  el: ChartElement;
  theme: DesignThemeTokens;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcSlice(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const safeEnd = Math.min(startAngle + 359.95, endAngle);
  const startOuter = polarToCartesian(cx, cy, outerR, safeEnd);
  const endOuter = polarToCartesian(cx, cy, outerR, startAngle);
  const largeArcFlag = safeEnd - startAngle <= 180 ? "0" : "1";

  if (innerR <= 0) {
    return [
      `M ${cx} ${cy}`,
      `L ${startOuter.x} ${startOuter.y}`,
      `A ${outerR} ${outerR} 0 ${largeArcFlag} 0 ${endOuter.x} ${endOuter.y}`,
      "Z",
    ].join(" ");
  }

  const startInner = polarToCartesian(cx, cy, innerR, startAngle);
  const endInner = polarToCartesian(cx, cy, innerR, safeEnd);

  return [
    `M ${startOuter.x} ${startOuter.y}`,
    `A ${outerR} ${outerR} 0 ${largeArcFlag} 0 ${endOuter.x} ${endOuter.y}`,
    `L ${startInner.x} ${startInner.y}`,
    `A ${innerR} ${innerR} 0 ${largeArcFlag} 1 ${endInner.x} ${endInner.y}`,
    "Z",
  ].join(" ");
}

export function ChartElementRenderer({ el, theme }: ChartElementRendererProps) {
  const gradPrefix = useId();
  const [hoveredInfo, setHoveredInfo] = useState<{
    label: string;
    seriesName: string;
    value: number;
    color: string;
  } | null>(null);

  const cardShadow =
    theme.geometry.cardShadow === "hard-offset"
      ? `4px 4px 0px ${theme.colors.borderStrong}`
      : theme.geometry.cardShadow === "soft"
      ? "0 8px 24px rgba(15, 23, 42, 0.05)"
      : "none";

  const palette = theme.colors.chartPalette;
  const categories = el.categories.length > 0 ? el.categories : ["A", "B", "C"];
  const series =
    el.series.length > 0
      ? el.series
      : [{ id: "default", name: "Значение", values: [10, 20, 30] }];

  const svgW = Math.max(260, el.w - 48);
  const svgH = Math.max(180, el.h - 104);

  const isRadial = el.chartType === "pie" || el.chartType === "donut";

  // Расчёты для Bar / Line / Area
  const allNumeric = series.flatMap((s) =>
    categories.map((_, idx) => Number(s.values[idx] ?? 0))
  );
  const maxRaw = Math.max(1, ...allNumeric);
  const niceMax = Math.ceil(maxRaw * 1.12);
  const padLeft = 48;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 36;
  const plotW = Math.max(100, svgW - padLeft - padRight);
  const plotH = Math.max(80, svgH - padTop - padBottom);
  const gridTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between p-6"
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
      {/* Шапка графика + легенда + интерактивный бейдж ховера */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span
            className="text-[18px] font-semibold"
            style={{
              color: theme.colors.textPrimary,
              fontFamily: theme.typography.headingFontFamily,
            }}
          >
            {el.title}
          </span>
          {el.unit && (
            <span
              className="text-[12px] font-medium"
              style={{ color: theme.colors.textMuted }}
            >
              ({el.unit})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {hoveredInfo && (
            <div
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-semibold tabular-nums"
              style={{
                backgroundColor: theme.colors.surfaceAltBg,
                color: theme.colors.textPrimary,
                border: `1px solid ${theme.colors.borderColor}`,
              }}
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: hoveredInfo.color }}
              />
              <span>
                {hoveredInfo.label} · {hoveredInfo.seriesName}:{" "}
                {hoveredInfo.value}
                {el.unit ? ` ${el.unit}` : ""}
              </span>
            </div>
          )}

          {el.showLegend && !isRadial && (
            <div className="flex items-center gap-3.5">
              {series.map((s, idx) => {
                const color = s.color || palette[idx % palette.length];
                return (
                  <div
                    key={s.id}
                    className="flex items-center gap-1.5 text-[13px]"
                  >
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
      </div>

      {/* Векторное полотно графика */}
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="mt-2 overflow-visible"
        onMouseLeave={() => setHoveredInfo(null)}
      >
        {isRadial ? (
          (() => {
            const primarySeries = series[0];
            const values = categories.map((_, i) =>
              Math.max(0, Number(primarySeries.values[i] ?? 0))
            );
            const total = Math.max(
              0.0001,
              values.reduce((acc, v) => acc + v, 0)
            );
            const outerR = Math.min(svgW * 0.27, svgH * 0.43);
            const innerR = el.chartType === "donut" ? outerR * 0.56 : 0;
            const cx = svgW * 0.34;
            const cy = svgH * 0.5;

            let cursorAngle = 0;

            return (
              <g>
                {values.map((val, idx) => {
                  const angleSpan = (val / total) * 360;
                  const startA = cursorAngle;
                  const endA = cursorAngle + angleSpan;
                  cursorAngle = endA;
                  const color = palette[idx % palette.length];
                  const pathD = describeArcSlice(
                    cx,
                    cy,
                    outerR,
                    innerR,
                    startA,
                    Math.max(startA + 0.5, endA)
                  );
                  return (
                    <path
                      key={`${categories[idx]}-${idx}`}
                      d={pathD}
                      fill={color}
                      stroke={theme.colors.surfaceBg}
                      strokeWidth={2}
                      className="cursor-pointer transition-opacity hover:opacity-85"
                      onMouseEnter={() =>
                        setHoveredInfo({
                          label: categories[idx],
                          seriesName: primarySeries.name,
                          value: val,
                          color,
                        })
                      }
                    />
                  );
                })}

                {el.chartType === "donut" && (
                  <g>
                    <text
                      x={cx}
                      y={cy - 4}
                      textAnchor="middle"
                      fontSize="22"
                      fontWeight="700"
                      fill={theme.colors.textPrimary}
                    >
                      {Math.round(total * 10) / 10}
                    </text>
                    <text
                      x={cx}
                      y={cy + 16}
                      textAnchor="middle"
                      fontSize="11"
                      fill={theme.colors.textMuted}
                    >
                      {el.unit || "ИТОГО"}
                    </text>
                  </g>
                )}

                {/* Правая векторная легенда секторов с долями % */}
                {categories.slice(0, 7).map((cat, idx) => {
                  const val = values[idx] ?? 0;
                  const pct = Math.round((val / total) * 100);
                  const color = palette[idx % palette.length];
                  const rowY =
                    cy -
                    (Math.min(7, categories.length) * 26) / 2 +
                    idx * 26 +
                    12;
                  const legX = svgW * 0.63;

                  return (
                    <g
                      key={`leg-${idx}`}
                      className="cursor-pointer"
                      onMouseEnter={() =>
                        setHoveredInfo({
                          label: cat,
                          seriesName: primarySeries.name,
                          value: val,
                          color,
                        })
                      }
                    >
                      <rect
                        x={legX}
                        y={rowY - 9}
                        width={11}
                        height={11}
                        rx={2}
                        fill={color}
                      />
                      <text
                        x={legX + 18}
                        y={rowY + 1}
                        fontSize="13"
                        fill={theme.colors.textSecondary}
                      >
                        {cat.slice(0, 18)}
                      </text>
                      <text
                        x={svgW - 10}
                        y={rowY + 1}
                        textAnchor="end"
                        fontSize="13"
                        fontWeight="600"
                        fill={theme.colors.textPrimary}
                      >
                        {val} ({pct}%)
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })()
        ) : (
          <g>
            <defs>
              {series.map((s, sIdx) => {
                const color = s.color || palette[sIdx % palette.length];
                return (
                  <linearGradient
                    key={s.id}
                    id={`${gradPrefix}-area-${sIdx}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor={color} stopOpacity={0.32} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                  </linearGradient>
                );
              })}
            </defs>

            {/* Горизонтальная сетка и ось Y */}
            {gridTicks.map((t, idx) => {
              const y = padTop + plotH - t * plotH;
              const valLabel = Math.round(t * niceMax);
              return (
                <g key={idx}>
                  {el.showGrid && (
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={padLeft + plotW}
                      y2={y}
                      stroke={theme.colors.borderColor}
                      strokeDasharray={idx === 0 ? undefined : "4 4"}
                      strokeWidth={1}
                    />
                  )}
                  <text
                    x={padLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="12"
                    fill={theme.colors.textMuted}
                  >
                    {valLabel}
                  </text>
                </g>
              );
            })}

            {/* Подписи категорий по оси X */}
            {categories.map((cat, cIdx) => {
              const stepW = plotW / categories.length;
              const centerX =
                el.chartType === "bar"
                  ? padLeft + cIdx * stepW + stepW / 2
                  : categories.length === 1
                  ? padLeft + plotW / 2
                  : padLeft + (cIdx / (categories.length - 1)) * plotW;

              return (
                <text
                  key={`cat-${cIdx}`}
                  x={centerX}
                  y={padTop + plotH + 24}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="500"
                  fill={theme.colors.textSecondary}
                >
                  {cat.slice(0, 14)}
                </text>
              );
            })}

            {/* Столбчатая диаграмма (Bar) */}
            {el.chartType === "bar" &&
              categories.map((cat, cIdx) => {
                const groupW = plotW / categories.length;
                const innerGroupW = groupW * 0.68;
                const barGap = 6;
                const barW = Math.max(
                  8,
                  Math.min(
                    44,
                    (innerGroupW - barGap * (series.length - 1)) / series.length
                  )
                );
                const totalBarsW =
                  barW * series.length + barGap * (series.length - 1);
                const startX =
                  padLeft + cIdx * groupW + (groupW - totalBarsW) / 2;

                return (
                  <g key={`bargroup-${cIdx}`}>
                    {series.map((s, sIdx) => {
                      const val = Math.max(0, Number(s.values[cIdx] ?? 0));
                      const barH = Math.max(3, (val / niceMax) * plotH);
                      const x = startX + sIdx * (barW + barGap);
                      const y = padTop + plotH - barH;
                      const color = s.color || palette[sIdx % palette.length];
                      const r = theme.geometry.cardRadius > 6 ? 4 : 0;

                      return (
                        <g key={`${s.id}-${cIdx}`}>
                          <rect
                            x={x}
                            y={y}
                            width={barW}
                            height={barH}
                            rx={r}
                            fill={color}
                            className="cursor-pointer transition-opacity hover:opacity-80"
                            onMouseEnter={() =>
                              setHoveredInfo({
                                label: cat,
                                seriesName: s.name,
                                value: val,
                                color,
                              })
                            }
                          />
                          {barH > 22 && categories.length <= 6 && (
                            <text
                              x={x + barW / 2}
                              y={y - 6}
                              textAnchor="middle"
                              fontSize="11"
                              fontWeight="600"
                              fill={theme.colors.textSecondary}
                            >
                              {val}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })}

            {/* Линейная и Area-диаграмма */}
            {(el.chartType === "line" || el.chartType === "area") &&
              series.map((s, sIdx) => {
                const color = s.color || palette[sIdx % palette.length];
                const pts = categories.map((cat, cIdx) => {
                  const val = Math.max(0, Number(s.values[cIdx] ?? 0));
                  const x =
                    categories.length === 1
                      ? padLeft + plotW / 2
                      : padLeft + (cIdx / (categories.length - 1)) * plotW;
                  const y = padTop + plotH - (val / niceMax) * plotH;
                  return { x, y, val, cat };
                });

                const linePoints = pts.map((p) => `${p.x},${p.y}`).join(" ");
                const baseLineY = padTop + plotH;
                const areaPath =
                  pts.length > 0
                    ? `M ${pts[0].x} ${baseLineY} ` +
                      pts.map((p) => `L ${p.x} ${p.y}`).join(" ") +
                      ` L ${pts[pts.length - 1].x} ${baseLineY} Z`
                    : "";

                return (
                  <g key={s.id}>
                    {el.chartType === "area" && areaPath && (
                      <path
                        d={areaPath}
                        fill={`url(#${gradPrefix}-area-${sIdx})`}
                      />
                    )}
                    <polyline
                      fill="none"
                      stroke={color}
                      strokeWidth={3}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={linePoints}
                    />
                    {pts.map((p, pIdx) => (
                      <g key={pIdx}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={6}
                          fill={theme.colors.surfaceBg}
                          stroke={color}
                          strokeWidth={3}
                          className="cursor-pointer"
                          onMouseEnter={() =>
                            setHoveredInfo({
                              label: p.cat,
                              seriesName: s.name,
                              value: p.val,
                              color,
                            })
                          }
                        />
                        <text
                          x={p.x}
                          y={p.y - 11}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill={theme.colors.textSecondary}
                        >
                          {p.val}
                        </text>
                      </g>
                    ))}
                  </g>
                );
              })}
          </g>
        )}
      </svg>
    </div>
  );
}

"use client";

import React from "react";
import type { DesignThemeTokens, DiagramElement } from "@/types/presentation";

interface DiagramElementRendererProps {
  el: DiagramElement;
  theme: DesignThemeTokens;
}

export function DiagramElementRenderer({
  el,
  theme,
}: DiagramElementRendererProps) {
  const nodes = el.nodes.length > 0 ? el.nodes : [];
  const cardShadow =
    theme.geometry.cardShadow === "hard-offset"
      ? `4px 4px 0px ${theme.colors.borderStrong}`
      : theme.geometry.cardShadow === "soft"
      ? "0 8px 24px rgba(15, 23, 42, 0.05)"
      : "none";

  const borderSpec = `${theme.geometry.cardBorderWidth}px solid ${
    theme.geometry.cardBorderWidth > 1
      ? theme.colors.borderStrong
      : theme.colors.borderColor
  }`;

  // 1. Таймлайн / Дорожная карта на единой оси
  if (el.variant === "timeline") {
    return (
      <div className="relative flex h-full w-full flex-col justify-center">
        <div
          className="relative mb-6 flex items-center justify-between px-10"
        >
          <div
            className="absolute right-12 left-12 h-[2px]"
            style={{ backgroundColor: theme.colors.borderStrong }}
          />
          {nodes.map((node, idx) => (
            <div
              key={node.id}
              className="relative z-10 flex h-10 w-10 items-center justify-center text-[13px] font-bold tabular-nums"
              style={{
                backgroundColor: theme.colors.accentPrimary,
                color: "#FFFFFF",
                borderRadius:
                  theme.geometry.cardRadius > 4 ? "999px" : "0px",
                fontFamily: theme.typography.monoFontFamily,
              }}
            >
              {node.step || `0${idx + 1}`}
            </div>
          ))}
        </div>

        <div
          className="grid flex-1 gap-4"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, nodes.length)}, minmax(0, 1fr))`,
          }}
        >
          {nodes.map((node) => (
            <div
              key={node.id}
              className="flex flex-col justify-start p-5"
              style={{
                backgroundColor: theme.colors.surfaceBg,
                borderRadius: theme.geometry.cardRadius,
                border: borderSpec,
                boxShadow: cardShadow,
              }}
            >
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
                  className="mt-2 text-[15px] leading-snug"
                  style={{ color: theme.colors.textSecondary }}
                >
                  {node.description}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 2. Воронка (Funnel) со ступенчатым сужением
  if (el.variant === "funnel") {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3">
        {nodes.map((node, idx) => {
          const widthPct = Math.max(46, 100 - idx * 14);
          return (
            <div
              key={node.id}
              className="flex items-center justify-between gap-4 px-6 py-3.5"
              style={{
                width: `${widthPct}%`,
                backgroundColor:
                  idx === 0 ? theme.colors.accentSoft : theme.colors.surfaceBg,
                borderRadius: theme.geometry.cardRadius,
                border:
                  idx === 0
                    ? `${theme.geometry.cardBorderWidth}px solid ${theme.colors.accentPrimary}`
                    : borderSpec,
                boxShadow: cardShadow,
              }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="text-[13px] font-bold tabular-nums"
                  style={{
                    color: theme.colors.accentPrimary,
                    fontFamily: theme.typography.monoFontFamily,
                  }}
                >
                  {node.step || `0${idx + 1}`}
                </span>
                <span
                  className="text-[18px] font-semibold"
                  style={{
                    color: theme.colors.textPrimary,
                    fontFamily: theme.typography.headingFontFamily,
                  }}
                >
                  {node.title}
                </span>
              </div>
              {node.description && (
                <span
                  className="max-w-[55%] truncate text-right text-[14px]"
                  style={{ color: theme.colors.textSecondary }}
                >
                  {node.description}
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // 3. Иерархия (корневой узел сверху + дочерние ветви снизу)
  if (el.variant === "hierarchy" && nodes.length >= 2) {
    const root = nodes[0];
    const children = nodes.slice(1);
    return (
      <div className="flex h-full w-full flex-col items-center justify-between py-2">
        <div
          className="flex w-2/5 flex-col items-center justify-center px-6 py-4 text-center"
          style={{
            backgroundColor: theme.colors.accentSoft,
            borderRadius: theme.geometry.cardRadius,
            border: `${theme.geometry.cardBorderWidth}px solid ${theme.colors.accentPrimary}`,
            boxShadow: cardShadow,
          }}
        >
          <span
            className="text-[11px] font-bold tracking-wider uppercase"
            style={{ color: theme.colors.accentPrimary }}
          >
            {root.step || "УРОВЕНЬ 01"}
          </span>
          <div
            className="mt-1 text-[20px] font-bold"
            style={{
              color: theme.colors.textPrimary,
              fontFamily: theme.typography.headingFontFamily,
            }}
          >
            {root.title}
          </div>
        </div>

        {/* Соединительные векторные линии */}
        <div className="relative flex h-10 w-4/5 items-center justify-center">
          <div
            className="h-full w-[2px]"
            style={{ backgroundColor: theme.colors.borderStrong }}
          />
          <div
            className="absolute top-1/2 right-12 left-12 h-[2px]"
            style={{ backgroundColor: theme.colors.borderStrong }}
          />
        </div>

        <div
          className="grid w-full flex-1 gap-4"
          style={{
            gridTemplateColumns: `repeat(${children.length}, minmax(0, 1fr))`,
          }}
        >
          {children.map((child, idx) => (
            <div
              key={child.id}
              className="flex flex-col justify-start p-5"
              style={{
                backgroundColor: theme.colors.surfaceBg,
                borderRadius: theme.geometry.cardRadius,
                border: borderSpec,
                boxShadow: cardShadow,
              }}
            >
              <span
                className="text-[12px] font-semibold"
                style={{
                  color: theme.colors.accentPrimary,
                  fontFamily: theme.typography.monoFontFamily,
                }}
              >
                {child.step || `1.${idx + 1}`}
              </span>
              <div
                className="mt-1 text-[18px] font-semibold"
                style={{
                  color: theme.colors.textPrimary,
                  fontFamily: theme.typography.headingFontFamily,
                }}
              >
                {child.title}
              </div>
              {child.description && (
                <div
                  className="mt-1.5 text-[14px] leading-snug"
                  style={{ color: theme.colors.textSecondary }}
                >
                  {child.description}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 4. Схема процесса со стрелками (process) или матрица сравнения (comparison)
  return (
    <div className="flex h-full w-full items-stretch gap-3">
      {nodes.map((node, idx) => (
        <React.Fragment key={node.id}>
          <div
            className="flex flex-1 flex-col justify-between p-5"
            style={{
              backgroundColor:
                el.variant === "comparison" && idx === nodes.length - 1
                  ? theme.colors.accentSoft
                  : theme.colors.surfaceBg,
              borderRadius: theme.geometry.cardRadius,
              border: borderSpec,
              borderTop:
                el.variant === "comparison"
                  ? `4px solid ${
                      idx === nodes.length - 1
                        ? theme.colors.accentPrimary
                        : theme.colors.borderStrong
                    }`
                  : undefined,
              boxShadow: cardShadow,
            }}
          >
            <span
              className="text-[13px] font-bold tabular-nums"
              style={{
                color: theme.colors.accentPrimary,
                fontFamily: theme.typography.monoFontFamily,
              }}
            >
              {node.step || `0${idx + 1}`}
            </span>
            <div>
              <div
                className="text-[20px] font-semibold"
                style={{
                  color: theme.colors.textPrimary,
                  fontFamily: theme.typography.headingFontFamily,
                }}
              >
                {node.title}
              </div>
              {node.description && (
                <div
                  className="mt-2 text-[15px] leading-snug"
                  style={{ color: theme.colors.textSecondary }}
                >
                  {node.description}
                </div>
              )}
            </div>
          </div>

          {el.variant === "process" && idx < nodes.length - 1 && (
            <div className="flex shrink-0 items-center justify-center">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 12H19M19 12L13 6M19 12L13 18"
                  stroke={theme.colors.accentPrimary}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

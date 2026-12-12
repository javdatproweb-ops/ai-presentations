"use client";

import React from "react";
import type { DesignThemeTokens, TableElement } from "@/types/presentation";

interface TableElementRendererProps {
  el: TableElement;
  theme: DesignThemeTokens;
}

export function TableElementRenderer({ el, theme }: TableElementRendererProps) {
  const cardShadow =
    theme.geometry.cardShadow === "hard-offset"
      ? `4px 4px 0px ${theme.colors.borderStrong}`
      : theme.geometry.cardShadow === "soft"
      ? "0 8px 24px rgba(15, 23, 42, 0.05)"
      : "none";

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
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
      {el.title && (
        <div
          className="px-5 py-3 text-[16px] font-semibold"
          style={{
            borderBottom: `1px solid ${theme.colors.borderColor}`,
            color: theme.colors.textPrimary,
            fontFamily: theme.typography.headingFontFamily,
          }}
        >
          {el.title}
        </div>
      )}
      <div className="flex-1 overflow-hidden">
        <table className="h-full w-full border-collapse text-left text-[16px]">
          <thead>
            <tr
              style={{
                backgroundColor: el.highlightHeader
                  ? theme.colors.surfaceAltBg
                  : "transparent",
                borderBottom: `1.5px solid ${theme.colors.borderStrong}`,
              }}
            >
              {el.headers.map((h, i) => (
                <th
                  key={i}
                  className="px-5 py-3 font-semibold"
                  style={{
                    color: theme.colors.textPrimary,
                    fontFamily: theme.typography.headingFontFamily,
                  }}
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
                  borderBottom:
                    rIdx < el.rows.length - 1
                      ? `1px solid ${theme.colors.borderColor}`
                      : "none",
                }}
              >
                {el.headers.map((_, cIdx) => (
                  <td
                    key={cIdx}
                    className="px-5 py-2.5 tabular-nums"
                    style={{
                      color:
                        cIdx === 0
                          ? theme.colors.textPrimary
                          : theme.colors.textSecondary,
                      fontWeight: cIdx === 0 ? 500 : 400,
                      fontFamily: theme.typography.bodyFontFamily,
                    }}
                  >
                    {row[cIdx] ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

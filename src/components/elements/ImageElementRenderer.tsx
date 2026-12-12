"use client";

import React from "react";
import type { DesignThemeTokens, ImageElement } from "@/types/presentation";

interface ImageElementRendererProps {
  el: ImageElement;
  theme: DesignThemeTokens;
}

export function ImageElementRenderer({ el, theme }: ImageElementRendererProps) {
  const cardShadow =
    theme.geometry.cardShadow === "hard-offset"
      ? `4px 4px 0px ${theme.colors.borderStrong}`
      : theme.geometry.cardShadow === "soft"
      ? "0 8px 24px rgba(15, 23, 42, 0.05)"
      : "none";

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden"
      style={{
        borderRadius: el.borderRadius,
        backgroundColor: theme.colors.surfaceAltBg,
        border: `${theme.geometry.cardBorderWidth}px solid ${theme.colors.borderColor}`,
        boxShadow: cardShadow,
      }}
    >
      <div className="relative flex-1 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={el.src}
          alt={el.alt}
          className="h-full w-full"
          style={{ objectFit: el.objectFit }}
        />
      </div>
      {el.caption && (
        <div
          className="px-4 py-2 text-[13px]"
          style={{
            backgroundColor: theme.colors.surfaceBg,
            color: theme.colors.textSecondary,
            borderTop: `1px solid ${theme.colors.borderColor}`,
            fontFamily: theme.typography.bodyFontFamily,
          }}
        >
          {el.caption}
        </div>
      )}
    </div>
  );
}

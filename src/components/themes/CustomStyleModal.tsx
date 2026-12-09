"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Loader2,
  Palette,
  Sparkles,
  Trash2,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { SlidePreviewSurface } from "@/components/slides/SlidePreviewSurface";
import { useAiPreferencesStore } from "@/store/useAiPreferencesStore";
import { getContrastRatio } from "@/lib/themes/themeValidator";
import type { DesignThemeTokens, Slide } from "@/types/presentation";

interface CustomStyleModalProps {
  open: boolean;
  onClose: () => void;
  customThemes: DesignThemeTokens[];
  previewSlide?: Slide;
  onStyleSaved: (theme: DesignThemeTokens) => void;
  onStyleDeleted: (themeId: string) => void;
  onStyleApply?: (theme: DesignThemeTokens) => void;
}

const SAMPLE_PREVIEW_SLIDE: Slide = {
  id: "style-preview-slide",
  layoutId: "big-metrics",
  title: "Визуальная проба типографики и сетки",
  sectionTag: "01 / ДИЗАЙН-СИСТЕМА",
  elements: [
    {
      id: "sp-1",
      kind: "text",
      role: "kicker",
      content: "АРХИТЕКТУРА СТИЛЯ",
      x: 72,
      y: 96,
      w: 700,
      h: 32,
      fontSize: 15,
      fontWeight: 600,
    },
    {
      id: "sp-2",
      kind: "text",
      role: "heading",
      content: "Контрастная кириллица и чистая модульная иерархия",
      x: 72,
      y: 138,
      w: 1050,
      h: 96,
      fontSize: 40,
      fontWeight: 700,
      lineHeight: 1.15,
    },
    {
      id: "sp-3",
      kind: "text",
      role: "metricValue",
      content: "+42.8%",
      x: 72,
      y: 274,
      w: 360,
      h: 156,
      fontSize: 62,
      fontWeight: 700,
      cardVariant: "surface",
    },
    {
      id: "sp-4",
      kind: "text",
      role: "body",
      content: "Читаемость основного набора и автоматическая проверка контраста WCAG AA",
      listStyle: "bullet",
      listItems: [
        "Собственная шрифтовая пара для заголовков и аналитических выводов.",
        "Геометрия углов, рамок и колонтитулов под характер бренда.",
      ],
      x: 468,
      y: 274,
      w: 740,
      h: 330,
      fontSize: 21,
      lineHeight: 1.48,
      cardVariant: "surface",
    },
  ],
};

const QUICK_STYLE_PROMPTS = [
  "Скандинавское архитектурное бюро: светлый камень, глубокий шалфей, антиква в заголовках и тонкие линейки",
  "Строгий финтех-терминал: тёмный графит, бирюзовый и янтарный акцент данных, чёткие рамки",
  "Журнальная классика в духе Monocle: кремовая бумага, терракотовый акцент, засечки PT Serif",
  "Конструктивизм и промышленный дизайн: геометрический гротеск, жёсткие рамки 2px, кобальт и охра",
];

export function CustomStyleModal({
  open,
  onClose,
  customThemes,
  previewSlide,
  onStyleSaved,
  onStyleDeleted,
  onStyleApply,
}: CustomStyleModalProps) {
  const { selectedModel, recordExecution } = useAiPreferencesStore();
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [draftTheme, setDraftTheme] = useState<DesignThemeTokens | null>(null);
  const [aiBadge, setAiBadge] = useState<{
    modelUsed: string;
    fallbackTriggered: boolean;
    latencyMs: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/ai/style", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          modelSelection: selectedModel,
          saveImmediately: false,
        }),
      });

      const payload = (await res.json()) as {
        theme?: DesignThemeTokens;
        error?: string;
        aiMeta?: {
          providerUsed: "gemini" | "groq" | "local-fallback";
          modelUsed: string;
          fallbackTriggered: boolean;
          fallbackReason?: string;
          latencyMs: number;
        };
      };

      if (!res.ok || !payload.theme) {
        throw new Error(payload.error || "Ошибка генерации стиля");
      }

      setDraftTheme(payload.theme);
      if (payload.aiMeta) {
        setAiBadge({
          modelUsed: payload.aiMeta.modelUsed,
          fallbackTriggered: payload.aiMeta.fallbackTriggered,
          latencyMs: payload.aiMeta.latencyMs,
        });
        recordExecution(payload.aiMeta);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Не удалось сгенерировать стиль"
      );
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSaveAndUse() {
    if (!draftTheme || isSaving) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/styles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: draftTheme }),
      });
      if (!res.ok) throw new Error("Не удалось сохранить стиль");
      const { theme } = (await res.json()) as { theme: DesignThemeTokens };
      onStyleSaved(theme);
      if (onStyleApply) {
        onStyleApply(theme);
      }
      setDraftTheme(null);
      setPrompt("");
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Ошибка сохранения стиля"
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteSavedStyle(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/styles?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        onStyleDeleted(id);
        if (draftTheme?.id === id) {
          setDraftTheme(null);
        }
      }
    } finally {
      setDeletingId(null);
    }
  }

  const activePreviewTheme = draftTheme ?? customThemes[0] ?? null;
  const contrastScore = activePreviewTheme
    ? getContrastRatio(
        activePreviewTheme.colors.textPrimary,
        activePreviewTheme.colors.canvasBg
      ).toFixed(1)
    : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.16 }}
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E3E2DD] bg-white shadow-2xl"
          >
            {/* Шапка модалки */}
            <div className="flex items-center justify-between border-b border-[#EFEFED] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#141413] text-white">
                  <Palette className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-[16px] font-semibold tracking-tight">
                    AI-студия пользовательских стилей
                  </h2>
                  <p className="text-[12px] text-[#5F5E5A]">
                    Опишите атмосферу, бренд или отрасль — AI подберёт шрифтовую пару, палитру WCAG AA, рамки и колонтитулы
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Закрыть студию стилей"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#5F5E5A] hover:bg-[#F6F6F4] hover:text-[#141413]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Контент: форма генерации слева + живое превью и библиотека справа */}
            <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <form onSubmit={handleGenerate} className="space-y-3">
                  <label className="block text-[13px] font-semibold">
                    Описание нового стиля
                  </label>
                  <textarea
                    rows={4}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Например: Минималистичное медицинское исследование, чистый мятно-белый фон, глубокий графитовый текст, строгие карточки..."
                    className="w-full resize-none rounded-xl border border-[#E3E2DD] p-3 text-[13px] leading-relaxed outline-none transition focus:border-[#141413]"
                  />

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-[#5F5E5A]">
                      Быстрые примеры промптов:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_STYLE_PROMPTS.map((sample, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPrompt(sample)}
                          className="rounded-md border border-[#E3E2DD] bg-[#F6F6F4] px-2 py-1 text-left text-[11px] text-[#141413] transition hover:border-[#141413]"
                        >
                          {sample.split(":")[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isGenerating || prompt.trim().length < 3}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#141413] px-4 py-2.5 text-[13px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Проектирование дизайн-токенов...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-4 w-4" />
                        <span>Сгенерировать стиль</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Список сохранённых пользовательских стилей */}
                <div className="border-t border-[#EFEFED] pt-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[12px] font-semibold">
                      Сохранённые стили ({customThemes.length})
                    </span>
                  </div>

                  {customThemes.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#E3E2DD] p-3 text-[12px] text-[#5F5E5A]">
                      У вас пока нет сохранённых пользовательских стилей. Сгенерируйте стиль по промпту и сохраните его в библиотеку.
                    </p>
                  ) : (
                    <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                      {customThemes.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => setDraftTheme(item)}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E3E2DD] p-2.5 transition hover:border-[#141413]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="inline-block h-6 w-6 shrink-0 rounded-md border"
                              style={{
                                backgroundColor: item.colors.canvasBg,
                                borderColor: item.colors.accentPrimary,
                              }}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[12px] font-semibold">
                                {item.name}
                              </div>
                              <div className="truncate text-[11px] text-[#5F5E5A]">
                                {item.tagline}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {onStyleApply && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onStyleApply(item);
                                  onClose();
                                }}
                                className="rounded-md bg-[#F6F6F4] px-2 py-1 text-[11px] font-medium hover:bg-[#E3E2DD]"
                              >
                                Применить
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Удалить стиль ${item.name}`}
                              disabled={deletingId === item.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteSavedStyle(item.id);
                              }}
                              className="rounded-md p-1.5 text-[#5F5E5A] hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Правая колонка: живое превью 1280x720 */}
              <div className="flex flex-col justify-between lg:col-span-7">
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#5F5E5A]">
                      Живой предпросмотр на слайде 16:9
                    </span>
                    {aiBadge && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F6F4] px-2.5 py-0.5 text-[11px] font-medium text-[#141413]">
                        {aiBadge.fallbackTriggered ? (
                          <Zap className="h-3 w-3 text-amber-600" />
                        ) : (
                          <Sparkles className="h-3 w-3 text-emerald-600" />
                        )}
                        <span>{aiBadge.modelUsed}</span>
                        {aiBadge.fallbackTriggered && (
                          <span className="text-amber-700">(Fallback)</span>
                        )}
                        <span className="text-[#5F5E5A] tabular-nums">
                          · {aiBadge.latencyMs} мс
                        </span>
                      </span>
                    )}
                  </div>

                  {activePreviewTheme ? (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-xl border border-[#D8D7D2] shadow-md">
                        <SlidePreviewSurface
                          slide={previewSlide || SAMPLE_PREVIEW_SLIDE}
                          theme={activePreviewTheme}
                          slideIndex={0}
                          totalSlides={5}
                          deckTitle={activePreviewTheme.name}
                        />
                      </div>

                      <div className="rounded-xl border border-[#E3E2DD] bg-[#F6F6F4] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-[14px] font-semibold">
                              {activePreviewTheme.name}
                            </div>
                            <div className="text-[12px] text-[#5F5E5A]">
                              {activePreviewTheme.description}
                            </div>
                          </div>
                          <span className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-emerald-700 tabular-nums">
                            Контраст WCAG {contrastScore}:1 ✓
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#5F5E5A]">
                          {[
                            activePreviewTheme.colors.canvasBg,
                            activePreviewTheme.colors.surfaceBg,
                            activePreviewTheme.colors.textPrimary,
                            activePreviewTheme.colors.accentPrimary,
                            activePreviewTheme.colors.accentSecondary,
                          ].map((hex, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1.5 rounded border border-[#E3E2DD] bg-white px-2 py-0.5 font-mono"
                            >
                              <span
                                className="inline-block h-2.5 w-2.5 rounded-xs border border-black/10"
                                style={{ backgroundColor: hex }}
                              />
                              {hex}
                            </span>
                          ))}
                          <span className="rounded border border-[#E3E2DD] bg-white px-2 py-0.5">
                            Радиус {activePreviewTheme.geometry.cardRadius}px
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#C8C6BE] bg-[#F6F6F4] p-6 text-center">
                      <Sparkles className="mb-2 h-7 w-7 text-[#5F5E5A]" />
                      <div className="text-[14px] font-semibold">
                        Предпросмотр нового стиля
                      </div>
                      <p className="mt-1 max-w-sm text-[12px] text-[#5F5E5A]">
                        Введите описание слева и нажмите «Сгенерировать стиль», чтобы увидеть живую композицию на холсте.
                      </p>
                    </div>
                  )}
                </div>

                {draftTheme && (
                  <div className="mt-4 flex items-center justify-end gap-2.5 border-t border-[#EFEFED] pt-4">
                    <button
                      type="button"
                      onClick={() => setDraftTheme(null)}
                      className="rounded-lg border border-[#E3E2DD] px-3.5 py-2 text-[13px] font-medium text-[#5F5E5A] hover:bg-[#F6F6F4]"
                    >
                      Сбросить
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={handleSaveAndUse}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#141413] px-4 py-2 text-[13px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      <span>
                        {isSaving
                          ? "Сохранение..."
                          : onStyleApply
                          ? "Сохранить и применить к презентации"
                          : "Сохранить в библиотеку стилей"}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

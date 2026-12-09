"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { nanoid } from "nanoid";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Palette,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  BUILTIN_THEMES,
  DEFAULT_THEME_ID,
  getThemeById,
} from "@/lib/themes/builtinThemes";
import { SlidePreviewSurface } from "@/components/slides/SlidePreviewSurface";
import { ModelSelectorDropdown } from "@/components/ai/ModelSelectorDropdown";
import { CustomStyleModal } from "@/components/themes/CustomStyleModal";
import { GenerationWizardModal } from "@/components/dashboard/GenerationWizardModal";
import { cacheDeckLocally } from "@/lib/clientCache";
import {
  consumePendingStreamJob,
  streamDeckGeneration,
  type StreamGenerationJob,
} from "@/lib/sseClient";
import { useAiPreferencesStore } from "@/store/useAiPreferencesStore";
import { cn } from "@/lib/utils";
import type {
  DesignThemeTokens,
  PresentationDocument,
  Slide,
} from "@/types/presentation";

interface WorkspaceShellProps {
  initialProject: PresentationDocument;
  initialCustomThemes: DesignThemeTokens[];
}

export function WorkspaceShell({
  initialProject,
  initialCustomThemes,
}: WorkspaceShellProps) {
  const { recordExecution } = useAiPreferencesStore();
  const [doc, setDoc] = useState<PresentationDocument>(initialProject);
  const [customThemes, setCustomThemes] =
    useState<DesignThemeTokens[]>(initialCustomThemes);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isStyleModalOpen, setIsStyleModalOpen] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty">(
    "saved"
  );

  // Потоковая SSE-генерация
  const [streamState, setStreamState] = useState<{
    active: boolean;
    plannedTotal: number;
    receivedCount: number;
    modelUsed?: string;
    fallbackTriggered?: boolean;
    overflowGuardHits: number;
    error?: string;
  } | null>(null);
  const abortStreamRef = useRef<AbortController | null>(null);

  const mergedCustomThemes = useMemo(() => {
    if (
      doc.customThemeTokens &&
      !customThemes.some((t) => t.id === doc.customThemeTokens?.id)
    ) {
      return [doc.customThemeTokens, ...customThemes];
    }
    return customThemes;
  }, [customThemes, doc.customThemeTokens]);

  const allThemes = useMemo(
    () => [...BUILTIN_THEMES, ...mergedCustomThemes],
    [mergedCustomThemes]
  );

  const activeTheme = getThemeById(doc.themeId, mergedCustomThemes);
  const safeIndex = Math.min(
    Math.max(0, activeSlideIndex),
    Math.max(0, doc.slides.length - 1)
  );
  const activeSlide = doc.slides[safeIndex];

  useEffect(() => {
    void cacheDeckLocally(doc);
  }, [doc]);

  // Автозапуск SSE-потока, если проект только что создан через мастер генерации
  useEffect(() => {
    const job = consumePendingStreamJob(initialProject.id);
    if (!job) return;

    const controller = new AbortController();
    abortStreamRef.current = controller;

    async function executeJob(streamJob: StreamGenerationJob) {
      setStreamState({
        active: true,
        plannedTotal: streamJob.slideCount,
        receivedCount: 0,
        overflowGuardHits: 0,
      });

      const incomingSlides: Slide[] = [];

      try {
        await streamDeckGeneration(
          streamJob,
          {
            onOutline: ({ deckTitle, outline, aiMeta }) => {
              recordExecution(aiMeta);
              setStreamState((prev) => ({
                active: true,
                plannedTotal: outline.length,
                receivedCount: prev?.receivedCount ?? 0,
                modelUsed: aiMeta.modelUsed,
                fallbackTriggered: aiMeta.fallbackTriggered,
                overflowGuardHits: prev?.overflowGuardHits ?? 0,
              }));
              setDoc((prev) => ({
                ...prev,
                title: deckTitle,
                themeId: streamJob.themeId,
                sourceType: streamJob.sourceType,
                processingMode: streamJob.processingMode,
              }));
            },
            onSlide: ({ slide, overflowAdjusted }) => {
              incomingSlides.push(slide);
              const snapshot = [...incomingSlides];
              setDoc((prev) => ({
                ...prev,
                slides: snapshot,
                updatedAt: Date.now(),
              }));
              setActiveSlideIndex(snapshot.length - 1);
              setStreamState((prev) => ({
                active: true,
                plannedTotal: Math.max(
                  prev?.plannedTotal ?? snapshot.length,
                  snapshot.length
                ),
                receivedCount: snapshot.length,
                modelUsed: prev?.modelUsed,
                fallbackTriggered: prev?.fallbackTriggered,
                overflowGuardHits:
                  (prev?.overflowGuardHits ?? 0) + (overflowAdjusted ? 1 : 0),
              }));
            },
            onDone: ({ project, aiMeta }) => {
              recordExecution(aiMeta);
              setDoc(project);
              setActiveSlideIndex(0);
              setSaveState("saved");
              setStreamState((prev) =>
                prev
                  ? {
                      ...prev,
                      active: false,
                      receivedCount: project.slides.length,
                      plannedTotal: project.slides.length,
                    }
                  : null
              );
            },
            onError: (errMessage) => {
              setStreamState((prev) =>
                prev ? { ...prev, active: false, error: errMessage } : null
              );
            },
          },
          controller.signal
        );
      } catch (err) {
        if (controller.signal.aborted) {
          setStreamState((prev) =>
            prev ? { ...prev, active: false } : null
          );
          return;
        }
        setStreamState((prev) =>
          prev
            ? {
                ...prev,
                active: false,
                error:
                  err instanceof Error
                    ? err.message
                    : "Поток генерации прерван",
              }
            : null
        );
      }
    }

    void executeJob(job);

    return () => {
      controller.abort();
    };
  }, [initialProject.id, recordExecution]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowRight") {
        setActiveSlideIndex((i) => Math.min(doc.slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setActiveSlideIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [doc.slides.length]);

  async function persistDocument(nextDoc: PresentationDocument) {
    setSaveState("saving");
    await cacheDeckLocally(nextDoc);
    try {
      const res = await fetch(`/api/projects/${nextDoc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: nextDoc.title,
          themeId: nextDoc.themeId,
          document: nextDoc,
        }),
      });
      setSaveState(res.ok ? "saved" : "dirty");
    } catch {
      setSaveState("dirty");
    }
  }

  function handleThemeChange(themeId: string) {
    const customMatch = mergedCustomThemes.find((t) => t.id === themeId);
    const updated: PresentationDocument = {
      ...doc,
      themeId,
      customThemeTokens: customMatch,
      updatedAt: Date.now(),
    };
    setDoc(updated);
    void persistDocument(updated);
  }

  function handleAddSlide() {
    const num = doc.slides.length + 1;
    const newSlide: Slide = {
      id: nanoid(8),
      layoutId: "two-column-editorial",
      title: `Новый слайд ${num}`,
      sectionTag: `0${num} / РАЗДЕЛ`,
      elements: [
        {
          id: nanoid(8),
          kind: "text",
          role: "heading",
          content: `Новый слайд ${num}`,
          x: 72,
          y: 78,
          w: 1136,
          h: 64,
          fontSize: 36,
          fontWeight: 700,
        },
        {
          id: nanoid(8),
          kind: "text",
          role: "body",
          content: "Ключевая мысль или аргумент",
          listStyle: "bullet",
          listItems: [
            "Добавьте тезис или запустите AI-команду для наполнения слайда.",
            "Все изменения автоматически сохраняются в локальной базе SQLite.",
          ],
          x: 72,
          y: 180,
          w: 1136,
          h: 420,
          fontSize: 21,
          lineHeight: 1.5,
          cardVariant: "surface",
        },
      ],
    };

    const updated: PresentationDocument = {
      ...doc,
      slides: [...doc.slides, newSlide],
      updatedAt: Date.now(),
    };
    setDoc(updated);
    setActiveSlideIndex(updated.slides.length - 1);
    void persistDocument(updated);
  }

  function handleRemoveCurrentSlide() {
    if (doc.slides.length <= 1) return;
    const nextSlides = doc.slides.filter((_, idx) => idx !== safeIndex);
    const updated: PresentationDocument = {
      ...doc,
      slides: nextSlides,
      updatedAt: Date.now(),
    };
    setDoc(updated);
    setActiveSlideIndex(Math.max(0, safeIndex - 1));
    void persistDocument(updated);
  }

  function handleDownloadJson() {
    const blob = new Blob([JSON.stringify(doc, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${doc.title || "presentation"}.slidecraft.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#EFEFED] text-[#141413]">
      {/* Верхняя панель управления проектом */}
      <header className="sticky top-0 z-30 border-b border-[#E3E2DD] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3E2DD] px-2.5 py-1.5 text-[13px] font-medium text-[#141413] transition hover:bg-[#F6F6F4]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Все проекты</span>
            </Link>

            <input
              type="text"
              aria-label="Название презентации"
              value={doc.title}
              onChange={(e) => {
                setDoc({ ...doc, title: e.target.value });
                setSaveState("dirty");
              }}
              onBlur={() => void persistDocument(doc)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="min-w-[140px] max-w-sm flex-1 truncate rounded-md border border-transparent px-2.5 py-1 text-[15px] font-semibold tracking-tight outline-none transition hover:border-[#E3E2DD] focus:border-[#141413] focus:bg-white"
            />

            <span className="hidden items-center gap-1.5 text-[12px] text-[#5F5E5A] xl:inline-flex">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              {saveState === "saving"
                ? "Сохранение..."
                : saveState === "dirty"
                ? "Есть несохранённые правки"
                : "Сохранено локально"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ModelSelectorDropdown />

            <button
              type="button"
              onClick={() => setIsWizardOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3E2DD] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#141413] transition hover:border-[#141413]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Новая генерация / Импорт</span>
            </button>

            <div className="flex items-center gap-1.5 rounded-lg border border-[#E3E2DD] bg-[#F6F6F4] px-2.5 py-1.5 text-[12px]">
              <Palette className="h-3.5 w-3.5 text-[#5F5E5A]" />
              <select
                aria-label="Стиль презентации"
                value={doc.themeId}
                onChange={(e) => handleThemeChange(e.target.value)}
                className="max-w-[155px] bg-transparent font-medium text-[#141413] outline-none"
              >
                <optgroup label="Встроенные стили (5)">
                  {BUILTIN_THEMES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
                {mergedCustomThemes.length > 0 && (
                  <optgroup label="Пользовательские AI / PPTX стили">
                    {mergedCustomThemes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setIsStyleModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3E2DD] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#141413] transition hover:border-[#141413]"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">AI-стиль</span>
            </button>

            <button
              type="button"
              onClick={() => void persistDocument(doc)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3E2DD] bg-white px-3 py-1.5 text-[13px] font-medium transition hover:bg-[#F6F6F4]"
            >
              <Save className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Сохранить</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadJson}
              title="Скачать резервную JSON-копию"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#141413] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Копия JSON</span>
            </button>
          </div>
        </div>

        {/* Полоса статуса потоковой SSE-генерации */}
        <AnimatePresence>
          {streamState && (streamState.active || streamState.error) && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-[#E3E2DD] bg-[#141413] text-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-[12px] sm:px-6">
                <div className="flex items-center gap-2.5">
                  {streamState.active ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                  ) : null}
                  <span className="font-medium">
                    {streamState.error
                      ? `Ошибка потока: ${streamState.error}`
                      : `Потоковая генерация слайдов: ${streamState.receivedCount} из ${streamState.plannedTotal}`}
                  </span>
                  {streamState.modelUsed && (
                    <span className="rounded bg-white/15 px-2 py-0.5 text-[11px]">
                      {streamState.modelUsed}
                      {streamState.fallbackTriggered ? " · Fallback" : ""}
                    </span>
                  )}
                  {streamState.overflowGuardHits > 0 && (
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] text-emerald-300">
                      OverflowGuard: адаптировано {streamState.overflowGuardHits} сл.
                    </span>
                  )}
                </div>

                {streamState.active && (
                  <button
                    type="button"
                    onClick={() => abortStreamRef.current?.abort()}
                    className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 text-[11px] font-medium hover:bg-white/25"
                  >
                    <Square className="h-3 w-3" />
                    <span>Остановить</span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Рабочая область: лента слайдов + центральный холст 1280x720 */}
      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Левая лента слайдов с пружинной анимацией появления новых слайдов */}
        <aside className="flex w-full shrink-0 flex-row gap-3 overflow-x-auto border-b border-[#E3E2DD] bg-white p-3 lg:w-64 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:border-r lg:border-b-0">
          <div className="hidden items-center justify-between px-1 pb-1 text-[12px] font-semibold text-[#5F5E5A] lg:flex">
            <span>Слайды ({doc.slides.length})</span>
            <button
              type="button"
              onClick={handleAddSlide}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[#141413] hover:bg-[#F6F6F4]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Слайд</span>
            </button>
          </div>

          {doc.slides.map((slide, idx) => {
            const isSelected = idx === safeIndex;
            return (
              <motion.button
                key={slide.id}
                layout
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  type: "spring",
                  stiffness: 360,
                  damping: 28,
                }}
                type="button"
                onClick={() => setActiveSlideIndex(idx)}
                className={cn(
                  "group relative w-44 shrink-0 overflow-hidden rounded-lg border text-left transition lg:w-full",
                  isSelected
                    ? "border-[#141413] ring-2 ring-[#141413]/15"
                    : "border-[#E3E2DD] hover:border-[#C8C6BE]"
                )}
              >
                <SlidePreviewSurface
                  slide={slide}
                  theme={activeTheme}
                  slideIndex={idx}
                  totalSlides={doc.slides.length}
                  deckTitle={doc.title}
                />
                <div className="flex items-center justify-between bg-white px-2.5 py-1.5 text-[11px]">
                  <span className="font-semibold tabular-nums text-[#5F5E5A]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="ml-2 truncate font-medium text-[#141413]">
                    {slide.title}
                  </span>
                </div>
              </motion.button>
            );
          })}

          <button
            type="button"
            onClick={handleAddSlide}
            className="flex min-h-[84px] w-36 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#C8C6BE] text-[12px] font-medium text-[#5F5E5A] transition hover:border-[#141413] hover:text-[#141413] lg:w-full"
          >
            <Plus className="h-4 w-4" />
            <span>Добавить слайд</span>
          </button>
        </aside>

        {/* Центральный масштабируемый холст 16:9 с анимацией смены/появления слайда */}
        <main className="flex flex-1 flex-col items-center justify-between p-4 sm:p-8">
          <div className="flex w-full max-w-5xl flex-1 items-center justify-center">
            {activeSlide && (
              <motion.div
                key={activeSlide.id}
                initial={{ opacity: 0, y: 10, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.22 }}
                className="w-full overflow-hidden rounded-xl border border-[#D8D7D2] bg-white shadow-lg"
              >
                <SlidePreviewSurface
                  slide={activeSlide}
                  theme={activeTheme}
                  slideIndex={safeIndex}
                  totalSlides={doc.slides.length}
                  deckTitle={doc.title}
                />
              </motion.div>
            )}
          </div>

          {/* Нижняя панель навигации по слайдам */}
          <div className="mt-5 flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E3E2DD] bg-white px-4 py-2.5 text-[13px]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => setActiveSlideIndex((i) => Math.max(0, i - 1))}
                className="rounded-md border border-[#E3E2DD] p-1.5 hover:bg-[#F6F6F4] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 font-medium tabular-nums">
                Слайд {safeIndex + 1} из {doc.slides.length}
              </span>
              <button
                type="button"
                disabled={safeIndex >= doc.slides.length - 1}
                onClick={() =>
                  setActiveSlideIndex((i) =>
                    Math.min(doc.slides.length - 1, i + 1)
                  )
                }
                className="rounded-md border border-[#E3E2DD] p-1.5 hover:bg-[#F6F6F4] disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 text-[12px] text-[#5F5E5A]">
              <span>Активный стиль: {activeTheme.name}</span>
              {doc.slides.length > 1 && (
                <button
                  type="button"
                  onClick={handleRemoveCurrentSlide}
                  className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Удалить слайд</span>
                </button>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Мастер потоковой генерации / импорта */}
      <GenerationWizardModal
        open={isWizardOpen}
        initialTab="prompt"
        initialThemeId={doc.themeId}
        allThemes={allThemes}
        onClose={() => setIsWizardOpen(false)}
        onOpenCustomStyleStudio={() => setIsStyleModalOpen(true)}
      />

      {/* AI-студия пользовательских стилей с живым превью текущего слайда */}
      <CustomStyleModal
        open={isStyleModalOpen}
        onClose={() => setIsStyleModalOpen(false)}
        customThemes={mergedCustomThemes}
        previewSlide={activeSlide}
        onStyleSaved={(saved) => {
          setCustomThemes((prev) => [
            saved,
            ...prev.filter((item) => item.id !== saved.id),
          ]);
        }}
        onStyleDeleted={(deletedId) => {
          setCustomThemes((prev) => prev.filter((item) => item.id !== deletedId));
          if (doc.themeId === deletedId) {
            const fallbackDoc: PresentationDocument = {
              ...doc,
              themeId: DEFAULT_THEME_ID,
              customThemeTokens: undefined,
              updatedAt: Date.now(),
            };
            setDoc(fallbackDoc);
            void persistDocument(fallbackDoc);
          }
        }}
        onStyleApply={(appliedTheme) => {
          const nextDoc: PresentationDocument = {
            ...doc,
            themeId: appliedTheme.id,
            customThemeTokens: appliedTheme,
            updatedAt: Date.now(),
          };
          setDoc(nextDoc);
          void persistDocument(nextDoc);
        }}
      />
    </div>
  );
}

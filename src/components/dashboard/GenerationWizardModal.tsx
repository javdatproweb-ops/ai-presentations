"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlignLeft,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Layers,
  Loader2,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { cacheDeckLocally } from "@/lib/clientCache";
import { savePendingStreamJob } from "@/lib/sseClient";
import { useAiPreferencesStore } from "@/store/useAiPreferencesStore";
import { cn } from "@/lib/utils";
import type {
  DesignThemeTokens,
  PresentationDocument,
  PresentationSourceType,
  TextProcessingMode,
} from "@/types/presentation";

interface GenerationWizardModalProps {
  open: boolean;
  initialTab?: WizardTab;
  initialThemeId: string;
  allThemes: DesignThemeTokens[];
  onClose: () => void;
  onOpenCustomStyleStudio: () => void;
}

export type WizardTab = "prompt" | "text" | "import" | "blank";

const SAMPLE_PROMPTS = [
  "Стратегия выхода финтех-продукта на рынок Центральной Азии: рынок, unit-экономика, дорожная карта 2027 и риски",
  "Архитектура корпоративной AI-платформы: безопасность данных, пайплайн внедрения, ROI и метрики SLA",
  "Годовой операционный отчёт логистического холдинга: рост грузооборота, автоматизация складов и план инвестиций",
];

export function GenerationWizardModal({
  open,
  initialTab = "prompt",
  initialThemeId,
  allThemes,
  onClose,
  onOpenCustomStyleStudio,
}: GenerationWizardModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { selectedModel } = useAiPreferencesStore();

  const [activeTab, setActiveTab] = useState<WizardTab>(initialTab);
  const [title, setTitle] = useState("");
  const [promptInput, setPromptInput] = useState("");
  const [rawTextInput, setRawTextInput] = useState("");
  const [slideCount, setSlideCount] = useState<number>(6);
  const [processingMode, setProcessingMode] =
    useState<TextProcessingMode>("enhance");
  const [themeId, setThemeId] = useState<string>(initialThemeId);

  // Импорт файлов DOCX / PDF / PPTX
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [pptxImportMode, setPptxImportMode] = useState<
    "preserve-design" | "ai-rebuild"
  >("preserve-design");
  const [extractedDocText, setExtractedDocText] = useState("");
  const [extractedSourceType, setExtractedSourceType] =
    useState<Exclude<PresentationSourceType, "manual">>("docx");
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isPptxSelected =
    uploadedFile?.name.toLowerCase().endsWith(".pptx") ?? false;

  async function handleFileSelected(file: File) {
    setUploadedFile(file);
    setErrorMsg(null);
    const cleanName = file.name.replace(/\.(pptx|docx|pdf|txt|md)$/i, "").trim();
    if (!title.trim() && cleanName) {
      setTitle(cleanName);
    }

    const lower = file.name.toLowerCase();
    if (lower.endsWith(".pptx")) {
      setExtractedSourceType("pptx");
      // Если пользователь захочет пересобрать через AI, мы извлечём текст при старте или переключении режима
      setExtractedDocText("");
      return;
    }

    // Парсим DOCX / PDF / TXT сразу на сервере для предпросмотра материала
    setIsParsingFile(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/import/doc", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        sourceType?: Exclude<PresentationSourceType, "manual">;
        title?: string;
        extractedText?: string;
        error?: string;
      };
      if (!res.ok || !data.extractedText) {
        throw new Error(data.error || "Не удалось извлечь текст из документа");
      }
      setExtractedSourceType(data.sourceType || "docx");
      setExtractedDocText(data.extractedText);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Ошибка чтения документа"
      );
      setUploadedFile(null);
    } finally {
      setIsParsingFile(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting || isParsingFile) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      // Сценарий 1: Прямой импорт PPTX с сохранением исходного дизайна и вёрстки 1:1
      if (
        activeTab === "import" &&
        isPptxSelected &&
        uploadedFile &&
        pptxImportMode === "preserve-design"
      ) {
        const fd = new FormData();
        fd.append("file", uploadedFile);
        fd.append("mode", "preserve-design");
        const res = await fetch("/api/import/pptx", {
          method: "POST",
          body: fd,
        });
        const payload = (await res.json()) as {
          project?: PresentationDocument;
          error?: string;
        };
        if (!res.ok || !payload.project) {
          throw new Error(payload.error || "Не удалось импортировать PPTX");
        }
        await cacheDeckLocally(payload.project);
        onClose();
        router.push(`/editor/${payload.project.id}`);
        return;
      }

      // Сценарий 2: Пустой каркас вручную
      if (activeTab === "blank") {
        const res = await fetch("/api/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim() || "Новая презентация",
            themeId,
            slideCount,
          }),
        });
        if (!res.ok) throw new Error("Не удалось создать проект");
        const { project } = (await res.json()) as {
          project: PresentationDocument;
        };
        await cacheDeckLocally(project);
        onClose();
        router.push(`/editor/${project.id}`);
        return;
      }

      // Сценарий 3: Потоковая AI-генерация (по промпту, исходному тексту или импортированному файлу)
      let contentToGenerate = "";
      let sourceType: Exclude<PresentationSourceType, "manual"> = "prompt";

      if (activeTab === "prompt") {
        contentToGenerate = promptInput.trim();
        sourceType = "prompt";
        if (contentToGenerate.length < 3) {
          throw new Error("Введите тему или описание презентации");
        }
      } else if (activeTab === "text") {
        contentToGenerate = rawTextInput.trim();
        sourceType = "text";
        if (contentToGenerate.length < 10) {
          throw new Error("Вставьте исходный текст для упаковки в слайды");
        }
      } else if (activeTab === "import") {
        if (!uploadedFile) {
          throw new Error("Выберите файл PPTX, DOCX или PDF");
        }
        if (isPptxSelected) {
          const fd = new FormData();
          fd.append("file", uploadedFile);
          fd.append("mode", "extract-only");
          const res = await fetch("/api/import/pptx", {
            method: "POST",
            body: fd,
          });
          const data = (await res.json()) as {
            extractedPlainText?: string;
            error?: string;
          };
          if (!res.ok || !data.extractedPlainText) {
            throw new Error(
              data.error || "Не удалось извлечь текст из файла PPTX"
            );
          }
          contentToGenerate = data.extractedPlainText;
          sourceType = "pptx";
        } else {
          contentToGenerate = extractedDocText.trim();
          sourceType = extractedSourceType;
          if (!contentToGenerate) {
            throw new Error("Извлечённый текст документа пуст");
          }
        }
      }

      // Создаём проект-контейнер и запускаем потоковую генерацию прямо на холсте редактора
      const createRes = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title:
            title.trim() ||
            contentToGenerate.split("\n")[0]?.slice(0, 64) ||
            "AI Презентация",
          themeId,
          slideCount: 3,
        }),
      });
      if (!createRes.ok) {
        throw new Error("Ошибка инициализации проекта в базе");
      }
      const { project } = (await createRes.json()) as {
        project: PresentationDocument;
      };

      savePendingStreamJob({
        projectId: project.id,
        title: title.trim() || undefined,
        inputContent: contentToGenerate,
        sourceType,
        slideCount,
        processingMode,
        themeId,
        modelSelection: selectedModel,
      });

      onClose();
      router.push(`/editor/${project.id}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Не удалось запустить создание"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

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
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E3E2DD] bg-white shadow-2xl"
          >
            {/* Заголовок */}
            <div className="flex items-center justify-between border-b border-[#EFEFED] px-6 py-4">
              <div>
                <h2 className="text-[18px] font-semibold tracking-tight">
                  Создание и импорт презентации
                </h2>
                <p className="text-[12px] text-[#5F5E5A]">
                  Потоковая AI-раскадровка с контролем переполнения или точный импорт вёрстки PPTX
                </p>
              </div>
              <button
                type="button"
                aria-label="Закрыть мастер"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#5F5E5A] hover:bg-[#F6F6F4] hover:text-[#141413]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Переключатель источников */}
            <div className="grid grid-cols-2 gap-1.5 border-b border-[#EFEFED] bg-[#F6F6F4] px-6 py-2.5 sm:grid-cols-4">
              {(
                [
                  { id: "prompt", label: "По промпту", icon: Wand2 },
                  { id: "text", label: "Исходный текст", icon: AlignLeft },
                  {
                    id: "import",
                    label: "DOCX / PDF / PPTX",
                    icon: FileUp,
                  },
                  { id: "blank", label: "Пустой каркас", icon: Layers },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`wizard-tab-${tab.id}`}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setErrorMsg(null);
                    }}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-[12px] font-semibold transition",
                      active
                        ? "bg-white text-[#141413] shadow-xs"
                        : "text-[#5F5E5A] hover:text-[#141413]"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex-1 space-y-5 overflow-y-auto p-6"
            >
              {/* Вкладка 1: По промпту */}
              {activeTab === "prompt" && (
                <div className="space-y-3">
                  <label className="block text-[13px] font-semibold">
                    Тема, цель и аудитория презентации
                  </label>
                  <textarea
                    rows={4}
                    autoFocus
                    data-testid="wizard-prompt-textarea"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder="Опишите тему, ключевые акценты, целевую аудиторию или показатели, которые нужно отразить..."
                    className="w-full resize-none rounded-xl border border-[#E3E2DD] p-3.5 text-[14px] leading-relaxed outline-none focus:border-[#141413]"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_PROMPTS.map((sp, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPromptInput(sp)}
                        className="rounded-lg border border-[#E3E2DD] bg-[#F6F6F4] px-2.5 py-1 text-left text-[11px] text-[#141413] transition hover:border-[#141413]"
                      >
                        {sp.split(":")[0]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Вкладка 2: Исходный текст */}
              {activeTab === "text" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[13px] font-semibold">
                      Исходный текст, конспект, статья или отчёт
                    </label>
                    <span className="text-[11px] text-[#5F5E5A] tabular-nums">
                      {rawTextInput.length} симв.
                    </span>
                  </div>
                  <textarea
                    rows={6}
                    autoFocus
                    data-testid="wizard-rawtext-textarea"
                    value={rawTextInput}
                    onChange={(e) => setRawTextInput(e.target.value)}
                    placeholder="Вставьте сюда готовый текст или тезисы. Выберите ниже режим «Сохранить исходные формулировки» или «AI-переработка»..."
                    className="w-full rounded-xl border border-[#E3E2DD] p-3.5 text-[13px] leading-relaxed outline-none focus:border-[#141413]"
                  />
                </div>
              )}

              {/* Вкладка 3: Импорт DOCX / PDF / PPTX */}
              {activeTab === "import" && (
                <div className="space-y-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pptx,.docx,.pdf,.txt,.md"
                    data-testid="wizard-file-input"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileSelected(f);
                    }}
                  />

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) void handleFileSelected(f);
                    }}
                    className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#C8C6BE] bg-[#F6F6F4]/70 px-6 py-7 text-center transition hover:border-[#141413] hover:bg-[#F6F6F4]"
                  >
                    {isParsingFile ? (
                      <>
                        <Loader2 className="mb-2 h-7 w-7 animate-spin text-[#141413]" />
                        <div className="text-[13px] font-semibold">
                          Извлечение структуры документа...
                        </div>
                      </>
                    ) : uploadedFile ? (
                      <>
                        <CheckCircle2 className="mb-2 h-7 w-7 text-emerald-600" />
                        <div className="text-[14px] font-semibold text-[#141413]">
                          {uploadedFile.name}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#5F5E5A]">
                          {(uploadedFile.size / 1024).toFixed(1)} КБ · Нажмите,
                          чтобы заменить файл
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="mb-2 flex items-center gap-2 text-[#5F5E5A]">
                          <FileSpreadsheet className="h-6 w-6" />
                          <FileText className="h-6 w-6" />
                        </div>
                        <div className="text-[14px] font-semibold">
                          Перетащите файл сюда или нажмите для выбора
                        </div>
                        <div className="mt-1 text-[12px] text-[#5F5E5A]">
                          Поддерживаются презентации <strong>PPTX</strong>,
                          документы <strong>DOCX</strong> и <strong>PDF</strong>
                        </div>
                      </>
                    )}
                  </div>

                  {isPptxSelected && (
                    <div className="rounded-xl border border-[#E3E2DD] bg-[#F6F6F4] p-3.5">
                      <div className="mb-2 text-[12px] font-semibold">
                        Режим импорта презентации PPTX:
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setPptxImportMode("preserve-design")}
                          className={cn(
                            "rounded-lg border p-3 text-left transition",
                            pptxImportMode === "preserve-design"
                              ? "border-[#141413] bg-white ring-1 ring-[#141413]"
                              : "border-[#E3E2DD] bg-white/60"
                          )}
                        >
                          <div className="text-[12px] font-semibold">
                            Сохранить исходный дизайн и вёрстку
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#5F5E5A]">
                            Отдельный модуль OpenXML переносит тему, шрифты, координаты, таблицы, графики и изображения 1:1
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPptxImportMode("ai-rebuild")}
                          className={cn(
                            "rounded-lg border p-3 text-left transition",
                            pptxImportMode === "ai-rebuild"
                              ? "border-[#141413] bg-white ring-1 ring-[#141413]"
                              : "border-[#E3E2DD] bg-white/60"
                          )}
                        >
                          <div className="text-[12px] font-semibold">
                            AI-пересборка в новом стиле
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#5F5E5A]">
                            Извлекает текст и таблицы из PPTX и строит новую раскадровку
                          </div>
                        </button>
                      </div>
                    </div>
                  )}

                  {!isPptxSelected && extractedDocText && (
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[12px]">
                        <span className="font-semibold">
                          Извлечённый материал документа (можно скорректировать):
                        </span>
                        <span className="text-[#5F5E5A] tabular-nums">
                          {extractedDocText.length} симв.
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        value={extractedDocText}
                        onChange={(e) => setExtractedDocText(e.target.value)}
                        className="w-full rounded-xl border border-[#E3E2DD] p-3 text-[12px] leading-relaxed outline-none focus:border-[#141413]"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Общие параметры (если не прямой 1:1 импорт PPTX) */}
              {!(
                activeTab === "import" &&
                isPptxSelected &&
                pptxImportMode === "preserve-design"
              ) && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-[12px] font-semibold">
                        Заголовок презентации (необязательно)
                      </label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Определится автоматически по теме"
                        className="w-full rounded-lg border border-[#E3E2DD] px-3 py-2 text-[13px] outline-none focus:border-[#141413]"
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[12px]">
                        <label className="font-semibold">
                          Количество слайдов
                        </label>
                        <span
                          data-testid="wizard-slide-count-value"
                          className="rounded bg-[#F6F6F4] px-2 py-0.5 font-semibold tabular-nums"
                        >
                          {slideCount} сл.
                        </span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={20}
                        data-testid="wizard-slide-count-slider"
                        value={slideCount}
                        onChange={(e) => setSlideCount(Number(e.target.value))}
                        className="mt-1.5 w-full accent-[#141413]"
                      />
                      <div className="flex justify-between text-[10px] text-[#5F5E5A] tabular-nums">
                        <span>3</span>
                        <span>10</span>
                        <span>20</span>
                      </div>
                    </div>
                  </div>

                  {activeTab !== "blank" && (
                    <div>
                      <label className="mb-2 block text-[12px] font-semibold">
                        Режим обработки материалов
                      </label>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <button
                          type="button"
                          data-testid="mode-enhance"
                          onClick={() => setProcessingMode("enhance")}
                          className={cn(
                            "rounded-xl border p-3 text-left transition",
                            processingMode === "enhance"
                              ? "border-[#141413] bg-[#F6F6F4] ring-1 ring-[#141413]"
                              : "border-[#E3E2DD] hover:border-[#C8C6BE]"
                          )}
                        >
                          <div className="text-[13px] font-semibold">
                            AI-переработка и упаковка
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#5F5E5A]">
                            Структурирование в тезисы, выделение крупных цифр, подбор графиков, сравнений и таймлайнов
                          </div>
                        </button>

                        <button
                          type="button"
                          data-testid="mode-preserve"
                          onClick={() => setProcessingMode("preserve")}
                          className={cn(
                            "rounded-xl border p-3 text-left transition",
                            processingMode === "preserve"
                              ? "border-[#141413] bg-[#F6F6F4] ring-1 ring-[#141413]"
                              : "border-[#E3E2DD] hover:border-[#C8C6BE]"
                          )}
                        >
                          <div className="text-[13px] font-semibold">
                            Сохранение исходных формулировок
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#5F5E5A]">
                            Бережная раскладка оригинального авторского текста по слайдам без переписывания смысла
                          </div>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Выбор дизайн-стиля */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <label className="text-[12px] font-semibold">
                        Дизайн-стиль ({allThemes.length})
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenCustomStyleStudio();
                        }}
                        className="text-[12px] font-medium text-[#0B57D0] hover:underline"
                      >
                        + Сгенерировать свой стиль по промпту
                      </button>
                    </div>
                    <div className="grid max-h-44 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                      {allThemes.map((theme) => {
                        const active = themeId === theme.id;
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => setThemeId(theme.id)}
                            className={cn(
                              "flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition",
                              active
                                ? "border-[#141413] bg-[#F6F6F4] ring-1 ring-[#141413]"
                                : "border-[#E3E2DD] hover:border-[#C8C6BE]"
                            )}
                          >
                            <div
                              className="flex h-8 w-8 shrink-0 items-center justify-center text-[11px] font-bold"
                              style={{
                                backgroundColor: theme.colors.canvasBg,
                                color: theme.colors.textPrimary,
                                border: `1.5px solid ${theme.colors.accentPrimary}`,
                                borderRadius: Math.min(
                                  6,
                                  theme.geometry.cardRadius
                                ),
                                fontFamily: theme.typography.headingFontFamily,
                              }}
                            >
                              Aa
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-[12px] font-semibold">
                                {theme.name}
                              </div>
                              <div className="truncate text-[10px] text-[#5F5E5A]">
                                {theme.tagline}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] font-medium text-red-700">
                  {errorMsg}
                </div>
              )}

              {/* Футер */}
              <div className="flex items-center justify-end gap-2.5 border-t border-[#EFEFED] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[#E3E2DD] px-4 py-2 text-[13px] font-medium text-[#5F5E5A] hover:bg-[#F6F6F4]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  data-testid="wizard-submit-btn"
                  disabled={isSubmitting || isParsingFile}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#141413] px-5 py-2 text-[13px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Подготовка проекта...</span>
                    </>
                  ) : activeTab === "import" &&
                    isPptxSelected &&
                    pptxImportMode === "preserve-design" ? (
                    <>
                      <FileUp className="h-4 w-4" />
                      <span>Импортировать с сохранением дизайна</span>
                    </>
                  ) : activeTab === "blank" ? (
                    <>
                      <Layers className="h-4 w-4" />
                      <span>Создать пустой проект</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Сгенерировать потоково ({slideCount} сл.)</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

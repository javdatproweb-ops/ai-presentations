"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpDown,
  Check,
  Copy,
  Download,
  FileUp,
  FolderOpen,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import {
  BUILTIN_THEMES,
  DEFAULT_THEME_ID,
  getThemeById,
} from "@/lib/themes/builtinThemes";
import { SlidePreviewSurface } from "@/components/slides/SlidePreviewSurface";
import { ModelSelectorDropdown } from "@/components/ai/ModelSelectorDropdown";
import { CustomStyleModal } from "@/components/themes/CustomStyleModal";
import { cacheDeckLocally, removeCachedDeck } from "@/lib/clientCache";
import { cn, formatRelativeDate } from "@/lib/utils";
import type {
  DesignThemeTokens,
  PresentationDocument,
  ProjectSummary,
  Slide,
} from "@/types/presentation";

interface ProjectsDashboardProps {
  initialProjects: ProjectSummary[];
  initialCustomThemes: DesignThemeTokens[];
}

type SortOption = "updated" | "title" | "slides";

const FALLBACK_PREVIEW_SLIDE: Slide = {
  id: "fallback",
  layoutId: "hero-title",
  title: "Презентация",
  sectionTag: "ОБЗОР",
  elements: [
    {
      id: "t1",
      kind: "text",
      role: "title",
      content: "Без названия",
      x: 72,
      y: 200,
      w: 960,
      h: 160,
      fontSize: 52,
      fontWeight: 700,
    },
  ],
};

export function ProjectsDashboard({
  initialProjects,
  initialCustomThemes,
}: ProjectsDashboardProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [projects, setProjects] = useState<ProjectSummary[]>(initialProjects);
  const [customThemes, setCustomThemes] =
    useState<DesignThemeTokens[]>(initialCustomThemes);
  const [searchQuery, setSearchQuery] = useState("");
  const [themeFilter, setThemeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("updated");

  // Модальные окна
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isStyleModalOpen, setIsStyleModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newThemeId, setNewThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [newSlideCount, setNewSlideCount] = useState<number>(6);
  const [isCreating, setIsCreating] = useState(false);

  // Переименование и удаление
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const allThemes = useMemo(
    () => [...BUILTIN_THEMES, ...customThemes],
    [customThemes]
  );

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projects.filter((item) => {
      const matchesQuery = !q || item.title.toLowerCase().includes(q);
      const matchesTheme =
        themeFilter === "all" || item.themeId === themeFilter;
      return matchesQuery && matchesTheme;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title, "ru");
      if (sortBy === "slides") return b.slideCount - a.slideCount;
      return b.updatedAt - a.updatedAt;
    });
  }, [projects, searchQuery, themeFilter, sortBy]);

  async function refreshList() {
    const res = await fetch("/api/projects", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { projects: ProjectSummary[] };
      setProjects(data.projects);
    }
  }

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (isCreating) return;
    setIsCreating(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim() || "Новая презентация",
          themeId: newThemeId,
          slideCount: newSlideCount,
        }),
      });
      if (!res.ok) throw new Error("Ошибка создания");
      const { project } = (await res.json()) as {
        project: PresentationDocument;
      };
      await cacheDeckLocally(project);
      setIsCreateOpen(false);
      setNewTitle("");
      router.push(`/editor/${project.id}`);
    } catch {
      showNotice("Не удалось создать презентацию");
    } finally {
      setIsCreating(false);
    }
  }

  function startRename(project: ProjectSummary) {
    setRenamingId(project.id);
    setRenameDraft(project.title);
  }

  async function commitRename(id: string) {
    const clean = renameDraft.trim();
    setRenamingId(null);
    if (!clean) return;

    const prev = projects;
    setProjects((items) =>
      items.map((p) =>
        p.id === id ? { ...p, title: clean, updatedAt: Date.now() } : p
      )
    );

    const res = await fetch(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: clean }),
    });

    if (res.ok) {
      const { project } = (await res.json()) as {
        project: PresentationDocument;
      };
      await cacheDeckLocally(project);
      showNotice("Название сохранено");
    } else {
      setProjects(prev);
      showNotice("Ошибка при переименовании");
    }
  }

  async function handleDuplicate(id: string) {
    setBusyProjectId(id);
    try {
      const res = await fetch(`/api/projects/${id}/duplicate`, {
        method: "POST",
      });
      if (res.ok) {
        const { project } = (await res.json()) as {
          project: PresentationDocument;
        };
        await cacheDeckLocally(project);
        await refreshList();
        showNotice("Создана копия презентации");
      }
    } finally {
      setBusyProjectId(null);
    }
  }

  async function handleExportJson(id: string, fallbackTitle: string) {
    setBusyProjectId(id);
    try {
      const res = await fetch(`/api/projects/${id}`, { cache: "no-store" });
      if (!res.ok) return;
      const { project } = (await res.json()) as {
        project: PresentationDocument;
      };
      await cacheDeckLocally(project);
      const blob = new Blob([JSON.stringify(project, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = (project.title || fallbackTitle)
        .replace(/[^\p{L}\p{N}_-]+/gu, "-")
        .replace(/^-+|-+$/g, "");
      a.download = `${safeName || "presentation"}.slidecraft.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotice("Локальная резервная копия сохранена");
    } finally {
      setBusyProjectId(null);
    }
  }

  async function handleImportJsonFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as PresentationDocument;
      if (!parsed || !Array.isArray(parsed.slides)) {
        showNotice("Файл не является проектом SlideCraft");
        return;
      }
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importedDocument: parsed }),
      });
      if (res.ok) {
        const { project } = (await res.json()) as {
          project: PresentationDocument;
        };
        await cacheDeckLocally(project);
        await refreshList();
        showNotice("Проект успешно загружен в библиотеку");
      }
    } catch {
      showNotice("Не удалось прочитать JSON-файл проекта");
    }
  }

  async function handleDelete(id: string) {
    setBusyProjectId(id);
    try {
      const res = await fetch(`/api/projects/${id}`, { method: "DELETE" });
      if (res.ok) {
        await removeCachedDeck(id);
        setProjects((items) => items.filter((p) => p.id !== id));
        setConfirmDeleteId(null);
        showNotice("Презентация удалена");
      }
    } finally {
      setBusyProjectId(null);
    }
  }

  async function handleDeleteCustomThemeDirect(themeId: string) {
    const res = await fetch(`/api/styles?id=${encodeURIComponent(themeId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setCustomThemes((prev) => prev.filter((t) => t.id !== themeId));
      if (themeFilter === themeId) setThemeFilter("all");
      if (newThemeId === themeId) setNewThemeId(DEFAULT_THEME_ID);
      showNotice("Пользовательский стиль удалён");
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F6F4] text-[#141413]">
      {/* Верхняя навигационная панель */}
      <header className="sticky top-0 z-30 border-b border-[#E3E2DD] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#141413] text-white">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[16px] font-semibold tracking-tight">
                  SlideCraft AI
                </span>
                <span className="rounded border border-[#E3E2DD] bg-[#F6F6F4] px-1.5 py-0.5 text-[11px] font-medium text-[#5F5E5A]">
                  Local Studio
                </span>
              </div>
              <p className="hidden text-[12px] text-[#5F5E5A] sm:block">
                Презентации уровня редакции без авторизации и шаблонных клише
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ModelSelectorDropdown />

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportJsonFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E3E2DD] bg-white px-3.5 py-2 text-[13px] font-medium text-[#141413] transition hover:border-[#C8C6BE] hover:bg-[#F6F6F4]"
            >
              <FileUp className="h-4 w-4 text-[#5F5E5A]" />
              <span className="hidden md:inline">Загрузить JSON</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#141413] px-4 py-2 text-[13px] font-medium text-white transition hover:bg-zinc-800 active:scale-[0.99]"
            >
              <Plus className="h-4 w-4" />
              <span>Новая презентация</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Витрина 5 встроенных + пользовательских дизайн-стилей */}
        <section className="mb-10">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold tracking-tight text-[#141413]">
                Дизайн-системы и стили оформления
              </h2>
              <p className="text-[12px] text-[#5F5E5A]">
                5 встроенных архитектурных стилей + генерация авторских стилей по промпту
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsStyleModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3E2DD] bg-white px-3 py-1.5 text-[12px] font-medium text-[#141413] transition hover:border-[#141413]"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Создать стиль по промпту</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {allThemes.map((theme) => (
              <div
                key={theme.id}
                onClick={() => {
                  setNewThemeId(theme.id);
                  setIsCreateOpen(true);
                }}
                className="group relative flex cursor-pointer flex-col justify-between rounded-xl border border-[#E3E2DD] bg-white p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#141413] hover:shadow-sm"
              >
                {!theme.isBuiltin && (
                  <button
                    type="button"
                    aria-label={`Удалить пользовательский стиль ${theme.name}`}
                    title="Удалить пользовательский стиль"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteCustomThemeDirect(theme.id);
                    }}
                    className="absolute top-2.5 right-2.5 z-10 rounded-md bg-white/90 p-1 text-[#5F5E5A] shadow-xs transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <div>
                  <div
                    className="mb-3 flex h-20 w-full flex-col justify-between overflow-hidden p-3"
                    style={{
                      backgroundColor: theme.colors.canvasBg,
                      borderRadius: Math.min(10, theme.geometry.cardRadius + 4),
                      border: `${theme.geometry.cardBorderWidth}px solid ${
                        theme.geometry.cardBorderWidth > 1
                          ? theme.colors.borderStrong
                          : theme.colors.borderColor
                      }`,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="text-[10px] font-semibold tracking-wider uppercase"
                        style={{
                          color: theme.colors.accentPrimary,
                          fontFamily: theme.typography.monoFontFamily,
                        }}
                      >
                        {theme.isBuiltin ? "01 / СЕТКА" : "AI / CUSTOM"}
                      </span>
                      <span
                        className="h-2 w-2"
                        style={{
                          backgroundColor: theme.colors.accentPrimary,
                          borderRadius:
                            theme.geometry.cardRadius > 6 ? "999px" : "0px",
                        }}
                      />
                    </div>
                    <div
                      className="truncate text-[15px]"
                      style={{
                        color: theme.colors.textPrimary,
                        fontFamily: theme.typography.headingFontFamily,
                        fontWeight: theme.typography.headingWeight,
                        letterSpacing: theme.typography.headingTracking,
                      }}
                    >
                      Типографика Aa Яя
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-semibold text-[#141413] group-hover:underline">
                      {theme.name}
                    </span>
                    {!theme.isBuiltin && (
                      <span className="shrink-0 rounded bg-[#F6F6F4] px-1.5 py-0.5 text-[10px] font-medium text-[#5F5E5A]">
                        AI
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-[#5F5E5A]">
                    {theme.tagline}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#EFEFED] pt-2 text-[11px] font-medium text-[#5F5E5A]">
                  <span>Создать в стиле</span>
                  <Sparkles className="h-3.5 w-3.5 transition group-hover:text-[#141413]" />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Панель поиска, фильтрации и сортировки */}
        <section>
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <h1 className="text-[20px] font-semibold tracking-tight">
                Все презентации
              </h1>
              <span className="rounded-full bg-[#EFEFED] px-2.5 py-0.5 text-[12px] font-medium text-[#5F5E5A] tabular-nums">
                {filteredProjects.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5F5E5A]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск по названию..."
                  className="w-full rounded-lg border border-[#E3E2DD] bg-white py-1.5 pr-3 pl-9 text-[13px] text-[#141413] outline-none transition focus:border-[#141413]"
                />
              </div>

              <select
                aria-label="Фильтр по стилю"
                value={themeFilter}
                onChange={(e) => setThemeFilter(e.target.value)}
                className="rounded-lg border border-[#E3E2DD] bg-white px-3 py-1.5 text-[13px] text-[#141413] outline-none transition focus:border-[#141413]"
              >
                <option value="all">Все стили ({allThemes.length})</option>
                {allThemes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3E2DD] bg-white px-2.5 py-1.5 text-[13px]">
                <ArrowUpDown className="h-3.5 w-3.5 text-[#5F5E5A]" />
                <select
                  aria-label="Сортировка проектов"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="bg-transparent text-[#141413] outline-none"
                >
                  <option value="updated">По дате изменения</option>
                  <option value="title">По алфавиту</option>
                  <option value="slides">По числу слайдов</option>
                </select>
              </div>
            </div>
          </div>

          {/* Сетка проектов */}
          {filteredProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#C8C6BE] bg-white px-6 py-16 text-center">
              <FolderOpen className="mb-3 h-9 w-9 text-[#5F5E5A]" />
              <h3 className="text-[16px] font-semibold">
                Презентации не найдены
              </h3>
              <p className="mt-1 max-w-md text-[13px] text-[#5F5E5A]">
                Создайте новую презентацию с нуля или сбросьте параметры фильтрации.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setThemeFilter("all");
                  setIsCreateOpen(true);
                }}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#141413] px-4 py-2 text-[13px] font-medium text-white hover:bg-zinc-800"
              >
                <Plus className="h-4 w-4" />
                <span>Создать презентацию</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((project) => {
                const theme = getThemeById(project.themeId, customThemes);
                const isRenaming = renamingId === project.id;
                const isConfirmingDelete = confirmDeleteId === project.id;
                const isBusy = busyProjectId === project.id;

                return (
                  <motion.article
                    key={project.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#E3E2DD] bg-white transition hover:border-[#C8C6BE] hover:shadow-md"
                  >
                    {/* Живое превью первого слайда 1280x720 */}
                    <div
                      onClick={() => router.push(`/editor/${project.id}`)}
                      className="relative cursor-pointer border-b border-[#EFEFED]"
                    >
                      <SlidePreviewSurface
                        slide={project.firstSlide || FALLBACK_PREVIEW_SLIDE}
                        theme={theme}
                        slideIndex={0}
                        totalSlides={project.slideCount}
                        deckTitle={project.title}
                      />
                      <div className="pointer-events-none absolute inset-0 bg-black/0 transition group-hover:bg-black/[0.03]" />
                      <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white tabular-nums backdrop-blur-xs">
                        <span>{project.slideCount} сл.</span>
                      </div>
                    </div>

                    {/* Метаданные и действия */}
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        {isRenaming ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitRename(project.id);
                                if (e.key === "Escape") setRenamingId(null);
                              }}
                              className="w-full rounded-md border border-[#141413] px-2.5 py-1 text-[14px] font-medium outline-none"
                            />
                            <button
                              type="button"
                              aria-label="Сохранить название"
                              onClick={() => commitRename(project.id)}
                              className="rounded-md bg-[#141413] p-1.5 text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Отменить переименование"
                              onClick={() => setRenamingId(null)}
                              className="rounded-md border border-[#E3E2DD] p-1.5 text-[#5F5E5A]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <h3
                              onDoubleClick={() => startRename(project)}
                              onClick={() =>
                                router.push(`/editor/${project.id}`)
                              }
                              title="Двойной клик для переименования"
                              className="line-clamp-1 cursor-pointer text-[15px] font-semibold tracking-tight text-[#141413] hover:underline"
                            >
                              {project.title}
                            </h3>
                            <button
                              type="button"
                              aria-label="Переименовать"
                              onClick={() => startRename(project)}
                              className="shrink-0 rounded p-1 text-[#5F5E5A] transition hover:bg-[#F6F6F4] hover:text-[#141413]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-[#5F5E5A]">
                          <span className="inline-flex items-center gap-1.5 rounded bg-[#F6F6F4] px-2 py-0.5 font-medium text-[#141413]">
                            <span
                              className="inline-block h-2 w-2 rounded-full"
                              style={{
                                backgroundColor: theme.colors.accentPrimary,
                              }}
                            />
                            {theme.name}
                          </span>
                          <span>•</span>
                          <span>Изм. {formatRelativeDate(project.updatedAt)}</span>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[#EFEFED] pt-3">
                        {isConfirmingDelete ? (
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="text-[12px] font-medium text-red-700">
                              Удалить проект?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDelete(project.id)}
                                className="rounded-md bg-red-600 px-2.5 py-1 text-[12px] font-medium text-white hover:bg-red-700"
                              >
                                Да, удалить
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-md border border-[#E3E2DD] px-2.5 py-1 text-[12px] text-[#5F5E5A] hover:bg-[#F6F6F4]"
                              >
                                Отмена
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                router.push(`/editor/${project.id}`)
                              }
                              className="inline-flex items-center gap-1.5 rounded-md bg-[#F6F6F4] px-3 py-1.5 text-[12px] font-medium text-[#141413] transition hover:bg-[#E3E2DD]"
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                              <span>Открыть</span>
                            </button>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                title="Дублировать презентацию"
                                aria-label="Дублировать презентацию"
                                onClick={() => handleDuplicate(project.id)}
                                className="rounded-md p-1.5 text-[#5F5E5A] transition hover:bg-[#F6F6F4] hover:text-[#141413]"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                title="Сохранить локальную копию (.json)"
                                aria-label="Сохранить локальную копию"
                                onClick={() =>
                                  handleExportJson(project.id, project.title)
                                }
                                className="rounded-md p-1.5 text-[#5F5E5A] transition hover:bg-[#F6F6F4] hover:text-[#141413]"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                title="Удалить презентацию"
                                aria-label="Удалить презентацию"
                                onClick={() => setConfirmDeleteId(project.id)}
                                className="rounded-md p-1.5 text-[#5F5E5A] transition hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Модальное окно создания новой презентации */}
      <AnimatePresence>
        {isCreateOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.16 }}
              className="w-full max-w-xl rounded-2xl border border-[#E3E2DD] bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-[#EFEFED] pb-4">
                <div>
                  <h2 className="text-[18px] font-semibold tracking-tight">
                    Новая презентация
                  </h2>
                  <p className="text-[12px] text-[#5F5E5A]">
                    Выберите тему оформления и стартовое количество слайдов (3–20)
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Закрыть"
                  onClick={() => setIsCreateOpen(false)}
                  className="rounded-lg p-1.5 text-[#5F5E5A] hover:bg-[#F6F6F4] hover:text-[#141413]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCreateProject} className="mt-5 space-y-5">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">
                    Название проекта
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Например: Продуктовая стратегия на 2027 год"
                    className="w-full rounded-lg border border-[#E3E2DD] px-3.5 py-2 text-[14px] outline-none focus:border-[#141413]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[13px]">
                    <label className="font-medium">Количество слайдов</label>
                    <span className="rounded bg-[#F6F6F4] px-2 py-0.5 font-semibold tabular-nums">
                      {newSlideCount} слайдов
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={20}
                    value={newSlideCount}
                    onChange={(e) => setNewSlideCount(Number(e.target.value))}
                    className="w-full accent-[#141413]"
                  />
                  <div className="flex justify-between text-[11px] text-[#5F5E5A] tabular-nums">
                    <span>3 мин.</span>
                    <span>10</span>
                    <span>20 макс.</span>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-[13px] font-medium">
                      Дизайн-стиль ({allThemes.length})
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreateOpen(false);
                        setIsStyleModalOpen(true);
                      }}
                      className="text-[12px] font-medium text-[#0B57D0] hover:underline"
                    >
                      + Сгенерировать стиль по промпту
                    </button>
                  </div>
                  <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {allThemes.map((theme) => {
                      const active = newThemeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setNewThemeId(theme.id)}
                          className={cn(
                            "flex items-center gap-3 rounded-xl border p-3 text-left transition",
                            active
                              ? "border-[#141413] bg-[#F6F6F4] ring-1 ring-[#141413]"
                              : "border-[#E3E2DD] hover:border-[#C8C6BE]"
                          )}
                        >
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center text-[12px] font-bold"
                            style={{
                              backgroundColor: theme.colors.canvasBg,
                              color: theme.colors.textPrimary,
                              border: `1.5px solid ${theme.colors.accentPrimary}`,
                              borderRadius: Math.min(
                                8,
                                theme.geometry.cardRadius
                              ),
                              fontFamily: theme.typography.headingFontFamily,
                            }}
                          >
                            Aa
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold">
                              {theme.name}
                            </div>
                            <div className="truncate text-[11px] text-[#5F5E5A]">
                              {theme.tagline}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-[#EFEFED] pt-4">
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(false)}
                    className="rounded-lg border border-[#E3E2DD] px-4 py-2 text-[13px] font-medium text-[#5F5E5A] hover:bg-[#F6F6F4]"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    disabled={isCreating}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#141413] px-5 py-2 text-[13px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {isCreating ? "Создание..." : "Создать и открыть"}
                    </span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI-студия пользовательских стилей */}
      <CustomStyleModal
        open={isStyleModalOpen}
        onClose={() => setIsStyleModalOpen(false)}
        customThemes={customThemes}
        onStyleSaved={(saved) => {
          setCustomThemes((prev) => [
            saved,
            ...prev.filter((item) => item.id !== saved.id),
          ]);
          setNewThemeId(saved.id);
          showNotice(`Стиль «${saved.name}» сохранён в библиотеку`);
        }}
        onStyleDeleted={(deletedId) => {
          setCustomThemes((prev) => prev.filter((item) => item.id !== deletedId));
          if (themeFilter === deletedId) setThemeFilter("all");
          if (newThemeId === deletedId) setNewThemeId(DEFAULT_THEME_ID);
          showNotice("Стиль удалён");
        }}
      />

      {/* Уведомление об операциях */}
      <AnimatePresence>
        {statusNotice && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed right-5 bottom-5 z-50 rounded-xl bg-[#141413] px-4 py-2.5 text-[13px] font-medium text-white shadow-lg"
          >
            {statusNotice}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

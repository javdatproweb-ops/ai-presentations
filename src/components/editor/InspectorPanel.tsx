"use client";

import React, { useRef, useState } from "react";
import { nanoid } from "nanoid";
import {
  BarChart3,
  GitBranch,
  Image as ImageIcon,
  LayoutGrid,
  Plus,
  SlidersHorizontal,
  Table as TableIcon,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import { LAYOUT_GALLERY } from "@/lib/layouts/layoutRegistry";
import { convertSlideToLayout } from "@/lib/layouts/layoutConverter";
import { cn } from "@/lib/utils";
import type {
  ChartElement,
  DesignThemeTokens,
  DiagramElement,
  ImageElement,
  Slide,
  SlideElement,
  SlideLayoutId,
  TableElement,
} from "@/types/presentation";

interface InspectorPanelProps {
  slide: Slide;
  slideIndex: number;
  theme: DesignThemeTokens;
  selectedElementId: string | null;
  onSelectElement: (id: string | null) => void;
  onUpdateSlide: (updatedSlide: Slide) => void;
}

type InspectorTab = "layouts" | "data";

function makeDefaultPlaceholderSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480" viewBox="0 0 720 480">
    <rect width="720" height="480" fill="#ECEFF3"/>
    <rect x="72" y="72" width="576" height="336" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
    <circle cx="240" cy="210" r="38" fill="#0F172A" opacity="0.12"/>
    <path d="M140 348 L275 232 L385 318 L470 256 L580 348 Z" fill="#0F172A" opacity="0.14"/>
    <text x="360" y="384" font-family="sans-serif" font-size="15" font-weight="600" fill="#475569" text-anchor="middle">Загрузите изображение или вставьте URL</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function InspectorPanel({
  slide,
  slideIndex,
  theme,
  selectedElementId,
  onSelectElement,
  onUpdateSlide,
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>("layouts");
  const imgFileRef = useRef<HTMLInputElement | null>(null);

  const selectedElement =
    slide.elements.find((e) => e.id === selectedElementId) ??
    slide.elements.find(
      (e) =>
        e.kind === "chart" ||
        e.kind === "table" ||
        e.kind === "diagram" ||
        e.kind === "image"
    ) ??
    slide.elements[0] ??
    null;

  function patchElement(elementId: string, updater: (el: SlideElement) => SlideElement) {
    onUpdateSlide({
      ...slide,
      elements: slide.elements.map((el) =>
        el.id === elementId ? updater(el) : el
      ),
    });
  }

  function removeElement(elementId: string) {
    onUpdateSlide({
      ...slide,
      elements: slide.elements.filter((el) => el.id !== elementId),
    });
    onSelectElement(null);
  }

  function insertNewElement(kind: "chart" | "table" | "diagram" | "image" | "text") {
    let created: SlideElement;
    if (kind === "chart") {
      created = {
        id: nanoid(8),
        kind: "chart",
        chartType: "bar",
        title: "Показатели по периодам",
        unit: "млн",
        categories: ["Q1", "Q2", "Q3", "Q4"],
        series: [
          { id: nanoid(6), name: "Факт", values: [38, 54, 72, 91] },
          { id: nanoid(6), name: "План", values: [35, 48, 64, 82] },
        ],
        showLegend: true,
        showGrid: true,
        x: 96,
        y: 184,
        w: 680,
        h: 430,
      };
    } else if (kind === "table") {
      created = {
        id: nanoid(8),
        kind: "table",
        title: "Сводная таблица метрик",
        headers: ["Показатель", "База", "Цель"],
        rows: [
          ["Конверсия", "3.4%", "5.1%"],
          ["Средний чек", "12 400", "15 800"],
          ["Удержание", "84%", "92%"],
        ],
        zebra: true,
        highlightHeader: true,
        x: 96,
        y: 196,
        w: 980,
        h: 390,
      };
    } else if (kind === "diagram") {
      created = {
        id: nanoid(8),
        kind: "diagram",
        variant: "process",
        nodes: [
          { id: nanoid(6), step: "01", title: "Аудит", description: "Сбор входных данных" },
          { id: nanoid(6), step: "02", title: "Разработка", description: "Запуск решения" },
          { id: nanoid(6), step: "03", title: "Масштаб", description: "Рост метрик" },
        ],
        x: 72,
        y: 210,
        w: 1136,
        h: 360,
      };
    } else if (kind === "image") {
      created = {
        id: nanoid(8),
        kind: "image",
        src: makeDefaultPlaceholderSvg(),
        alt: "Иллюстрация слайда",
        objectFit: "cover",
        borderRadius: theme.geometry.cardRadius,
        caption: "Подпись к иллюстрации",
        x: 680,
        y: 180,
        w: 520,
        h: 440,
      };
    } else {
      created = {
        id: nanoid(8),
        kind: "text",
        role: "body",
        content: "Новый текстовый блок",
        x: 120,
        y: 220,
        w: 520,
        h: 160,
        fontSize: 22,
        cardVariant: "surface",
      };
    }

    onUpdateSlide({
      ...slide,
      elements: [...slide.elements, created],
    });
    onSelectElement(created.id);
    setActiveTab("data");
  }

  function handleSelectLayout(layoutId: Exclude<SlideLayoutId, "freeform">) {
    const converted = convertSlideToLayout(slide, layoutId, slideIndex + 1);
    onUpdateSlide(converted);
    onSelectElement(null);
  }

  function handleImageFileUpload(
    el: ImageElement,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        patchElement(el.id, () => ({
          ...el,
          src: reader.result as string,
          alt: file.name,
        }));
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <aside className="flex w-full shrink-0 flex-col border-t border-[#E3E2DD] bg-white lg:w-84 lg:border-t-0 lg:border-l xl:w-92">
      {/* Переключатель вкладок инспектора */}
      <div className="grid grid-cols-2 gap-1 border-b border-[#EFEFED] bg-[#F6F6F4] p-2">
        <button
          type="button"
          data-testid="inspector-tab-layouts"
          onClick={() => setActiveTab("layouts")}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-semibold transition",
            activeTab === "layouts"
              ? "bg-white text-[#141413] shadow-xs"
              : "text-[#5F5E5A] hover:text-[#141413]"
          )}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>Макеты (12)</span>
        </button>

        <button
          type="button"
          data-testid="inspector-tab-data"
          onClick={() => setActiveTab("data")}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-semibold transition",
            activeTab === "data"
              ? "bg-white text-[#141413] shadow-xs"
              : "text-[#5F5E5A] hover:text-[#141413]"
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>Данные и блоки</span>
        </button>
      </div>

      {/* Вкладка 1: Галерея 12 композиций */}
      {activeTab === "layouts" && (
        <div className="flex-1 overflow-y-auto p-3.5">
          <div className="mb-3">
            <div className="text-[12px] font-semibold text-[#141413]">
              Композиция текущего слайда
            </div>
            <p className="text-[11px] text-[#5F5E5A]">
              Переключение макета автоматически сохраняет и переупаковывает весь контент слайда
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {LAYOUT_GALLERY.map((layout) => {
              const isCurrent = slide.layoutId === layout.id;
              return (
                <button
                  key={layout.id}
                  type="button"
                  data-testid={`layout-option-${layout.id}`}
                  onClick={() => handleSelectLayout(layout.id)}
                  title={layout.description}
                  className={cn(
                    "group flex flex-col rounded-xl border p-2.5 text-left transition",
                    isCurrent
                      ? "border-[#141413] bg-[#F6F6F4] ring-1 ring-[#141413]"
                      : "border-[#E3E2DD] hover:border-[#141413]"
                  )}
                >
                  {/* Мини-чертёж сетки макета */}
                  <div className="relative mb-2 aspect-video w-full overflow-hidden rounded-md border border-[#E3E2DD] bg-white">
                    {layout.previewSlots.map((slot, sIdx) => (
                      <div
                        key={sIdx}
                        className="absolute rounded-[2px]"
                        style={{
                          left: `${slot.x}%`,
                          top: `${slot.y}%`,
                          width: `${slot.w}%`,
                          height: `${slot.h}%`,
                          backgroundColor: slot.accent
                            ? theme.colors.accentPrimary
                            : "#D4D4D8",
                          opacity: slot.accent ? 0.85 : 0.7,
                        }}
                      />
                    ))}
                  </div>
                  <span className="truncate text-[11.5px] font-semibold text-[#141413]">
                    {layout.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Вкладка 2: Вставка блоков и редактирование данных графиков/таблиц/схем/картинок */}
      {activeTab === "data" && (
        <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
          {/* Панель быстрой вставки элементов */}
          <div>
            <div className="mb-2 text-[11px] font-semibold tracking-wide text-[#5F5E5A] uppercase">
              Добавить элемент на слайд
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  { kind: "text", label: "Текст", icon: Type },
                  { kind: "chart", label: "График", icon: BarChart3 },
                  { kind: "table", label: "Таблица", icon: TableIcon },
                  { kind: "diagram", label: "Схема", icon: GitBranch },
                  { kind: "image", label: "Медиа", icon: ImageIcon },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    data-testid={`insert-block-${item.kind}`}
                    onClick={() => insertNewElement(item.kind)}
                    className="flex flex-col items-center justify-center gap-1 rounded-lg border border-[#E3E2DD] bg-[#F6F6F4]/60 py-2 text-[10.5px] font-medium text-[#141413] transition hover:border-[#141413] hover:bg-white"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Выбор элемента на слайде */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#5F5E5A] uppercase">
              Элементы слайда ({slide.elements.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {slide.elements.map((el, idx) => {
                const active = selectedElement?.id === el.id;
                const badge =
                  el.kind === "chart"
                    ? "График"
                    : el.kind === "table"
                    ? "Таблица"
                    : el.kind === "diagram"
                    ? "Схема"
                    : el.kind === "image"
                    ? "Картинка"
                    : el.kind === "shape"
                    ? "Фигура"
                    : `Текст #${idx + 1}`;
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => onSelectElement(el.id)}
                    className={cn(
                      "rounded-md border px-2 py-1 text-[11px] font-medium transition",
                      active
                        ? "border-[#141413] bg-[#141413] text-white"
                        : "border-[#E3E2DD] bg-white text-[#141413] hover:bg-[#F6F6F4]"
                    )}
                  >
                    {badge}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Редактор выбранного элемента */}
          {selectedElement && (
            <div className="space-y-3 border-t border-[#EFEFED] pt-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold">
                  Свойства выбранного блока
                </span>
                <button
                  type="button"
                  onClick={() => removeElement(selectedElement.id)}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Удалить</span>
                </button>
              </div>

              {/* 1. РЕДАКТОР ИНТЕРАКТИВНОЙ ДИАГРАММЫ */}
              {selectedElement.kind === "chart" && (
                <ChartDataEditor
                  chart={selectedElement}
                  onChange={(next) => patchElement(selectedElement.id, () => next)}
                />
              )}

              {/* 2. РЕДАКТОР ТАБЛИЦЫ */}
              {selectedElement.kind === "table" && (
                <TableDataEditor
                  table={selectedElement}
                  onChange={(next) => patchElement(selectedElement.id, () => next)}
                />
              )}

              {/* 3. РЕДАКТОР ВЕКТОРНОЙ СХЕМЫ */}
              {selectedElement.kind === "diagram" && (
                <DiagramDataEditor
                  diagram={selectedElement}
                  onChange={(next) => patchElement(selectedElement.id, () => next)}
                />
              )}

              {/* 4. РЕДАКТОР ИЗОБРАЖЕНИЯ */}
              {selectedElement.kind === "image" && (
                <div className="space-y-3">
                  <input
                    ref={imgFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageFileUpload(selectedElement, e)}
                  />
                  <button
                    type="button"
                    onClick={() => imgFileRef.current?.click()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#E3E2DD] bg-[#F6F6F4] px-3 py-2 text-[12px] font-medium hover:border-[#141413]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Загрузить изображение с диска</span>
                  </button>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
                      URL изображения
                    </label>
                    <input
                      type="text"
                      value={
                        selectedElement.src.startsWith("data:")
                          ? ""
                          : selectedElement.src
                      }
                      placeholder="https://..."
                      onChange={(e) =>
                        patchElement(selectedElement.id, () => ({
                          ...selectedElement,
                          src: e.target.value || makeDefaultPlaceholderSvg(),
                        }))
                      }
                      className="w-full rounded-lg border border-[#E3E2DD] px-2.5 py-1.5 text-[12px] outline-none focus:border-[#141413]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
                        Кадрирование
                      </label>
                      <select
                        value={selectedElement.objectFit}
                        onChange={(e) =>
                          patchElement(selectedElement.id, () => ({
                            ...selectedElement,
                            objectFit: e.target.value as "cover" | "contain",
                          }))
                        }
                        className="w-full rounded-lg border border-[#E3E2DD] px-2 py-1.5 text-[12px]"
                      >
                        <option value="cover">Заполнить (Cover)</option>
                        <option value="contain">Вписать (Contain)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
                        Скругление: {selectedElement.borderRadius}px
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={36}
                        value={selectedElement.borderRadius}
                        onChange={(e) =>
                          patchElement(selectedElement.id, () => ({
                            ...selectedElement,
                            borderRadius: Number(e.target.value),
                          }))
                        }
                        className="mt-2 w-full accent-[#141413]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
                      Подпись под изображением
                    </label>
                    <input
                      type="text"
                      value={selectedElement.caption ?? ""}
                      onChange={(e) =>
                        patchElement(selectedElement.id, () => ({
                          ...selectedElement,
                          caption: e.target.value || undefined,
                        }))
                      }
                      placeholder="Источник или комментарий..."
                      className="w-full rounded-lg border border-[#E3E2DD] px-2.5 py-1.5 text-[12px] outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
              )}

              {/* 5. БЫСТРАЯ ПРАВКА ТЕКСТОВОГО БЛОКА */}
              {selectedElement.kind === "text" && (
                <div className="space-y-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
                      Текст блока
                    </label>
                    <textarea
                      rows={3}
                      value={selectedElement.content}
                      onChange={(e) =>
                        patchElement(selectedElement.id, () => ({
                          ...selectedElement,
                          content: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-[#E3E2DD] p-2 text-[12px] outline-none focus:border-[#141413]"
                    />
                  </div>
                  {selectedElement.listItems && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
                        Пункты списка (по одному на строке)
                      </label>
                      <textarea
                        rows={4}
                        value={selectedElement.listItems.join("\n")}
                        onChange={(e) =>
                          patchElement(selectedElement.id, () => ({
                            ...selectedElement,
                            listItems: e.target.value
                              .split("\n")
                              .filter((line) => line.trim().length > 0),
                          }))
                        }
                        className="w-full rounded-lg border border-[#E3E2DD] p-2 text-[12px] outline-none focus:border-[#141413]"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

function ChartDataEditor({
  chart,
  onChange,
}: {
  chart: ChartElement;
  onChange: (next: ChartElement) => void;
}) {
  return (
    <div className="space-y-3 text-[12px]">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
            Тип диаграммы
          </label>
          <select
            aria-label="Тип диаграммы"
            value={chart.chartType}
            onChange={(e) =>
              onChange({
                ...chart,
                chartType: e.target.value as ChartElement["chartType"],
              })
            }
            className="w-full rounded-lg border border-[#E3E2DD] px-2 py-1.5 text-[12px]"
          >
            <option value="bar">Столбчатая (Bar)</option>
            <option value="line">Линейная (Line)</option>
            <option value="area">С областью (Area)</option>
            <option value="pie">Круговая (Pie)</option>
            <option value="donut">Кольцевая (Donut)</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
            Ед. измерения
          </label>
          <input
            type="text"
            value={chart.unit ?? ""}
            placeholder="%, млн ₽, шт."
            onChange={(e) =>
              onChange({ ...chart, unit: e.target.value || undefined })
            }
            className="w-full rounded-lg border border-[#E3E2DD] px-2.5 py-1.5 text-[12px]"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
          Заголовок графика
        </label>
        <input
          type="text"
          value={chart.title}
          onChange={(e) => onChange({ ...chart, title: e.target.value })}
          className="w-full rounded-lg border border-[#E3E2DD] px-2.5 py-1.5 text-[12px]"
        />
      </div>

      {/* Табличный редактор категорий и числовых рядов */}
      <div className="space-y-2 rounded-xl border border-[#E3E2DD] bg-[#F6F6F4] p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold">Данные диаграммы</span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...chart,
                  categories: [
                    ...chart.categories,
                    `П${chart.categories.length + 1}`,
                  ],
                  series: chart.series.map((s) => ({
                    ...s,
                    values: [...s.values, 50],
                  })),
                })
              }
              className="rounded border border-[#E3E2DD] bg-white px-2 py-0.5 text-[10.5px] font-medium hover:border-[#141413]"
            >
              + Категория
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...chart,
                  series: [
                    ...chart.series,
                    {
                      id: nanoid(6),
                      name: `Ряд ${chart.series.length + 1}`,
                      values: chart.categories.map(() => 40),
                    },
                  ],
                })
              }
              className="rounded border border-[#E3E2DD] bg-white px-2 py-0.5 text-[10.5px] font-medium hover:border-[#141413]"
            >
              + Ряд
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr>
                <th className="p-1 text-left text-[#5F5E5A]">Категория</th>
                {chart.series.map((s, sIdx) => (
                  <th key={s.id} className="p-1">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={s.name}
                        onChange={(e) => {
                          const nextSeries = chart.series.map((item, i) =>
                            i === sIdx ? { ...item, name: e.target.value } : item
                          );
                          onChange({ ...chart, series: nextSeries });
                        }}
                        className="w-18 rounded border border-[#E3E2DD] bg-white px-1.5 py-0.5 font-semibold"
                      />
                      {chart.series.length > 1 && (
                        <button
                          type="button"
                          aria-label="Удалить ряд"
                          onClick={() =>
                            onChange({
                              ...chart,
                              series: chart.series.filter((_, i) => i !== sIdx),
                            })
                          }
                          className="text-red-600"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chart.categories.map((cat, cIdx) => (
                <tr key={cIdx}>
                  <td className="p-1">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={cat}
                        onChange={(e) => {
                          const nextCats = chart.categories.map((c, i) =>
                            i === cIdx ? e.target.value : c
                          );
                          onChange({ ...chart, categories: nextCats });
                        }}
                        className="w-20 rounded border border-[#E3E2DD] bg-white px-1.5 py-0.5"
                      />
                      {chart.categories.length > 2 && (
                        <button
                          type="button"
                          aria-label="Удалить категорию"
                          onClick={() =>
                            onChange({
                              ...chart,
                              categories: chart.categories.filter(
                                (_, i) => i !== cIdx
                              ),
                              series: chart.series.map((s) => ({
                                ...s,
                                values: s.values.filter((_, i) => i !== cIdx),
                              })),
                            })
                          }
                          className="text-red-600"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </td>
                  {chart.series.map((s, sIdx) => (
                    <td key={s.id} className="p-1">
                      <input
                        type="number"
                        step="any"
                        value={s.values[cIdx] ?? 0}
                        onChange={(e) => {
                          const num = Number(e.target.value);
                          const nextSeries = chart.series.map((item, i) => {
                            if (i !== sIdx) return item;
                            const nextVals = [...item.values];
                            nextVals[cIdx] = Number.isFinite(num) ? num : 0;
                            return { ...item, values: nextVals };
                          });
                          onChange({ ...chart, series: nextSeries });
                        }}
                        className="w-16 rounded border border-[#E3E2DD] bg-white px-1.5 py-0.5 tabular-nums"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TableDataEditor({
  table,
  onChange,
}: {
  table: TableElement;
  onChange: (next: TableElement) => void;
}) {
  return (
    <div className="space-y-2.5 text-[12px]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[#5F5E5A]">
          Ячейки таблицы ({table.rows.length}×{table.headers.length})
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() =>
              onChange({
                ...table,
                rows: [...table.rows, table.headers.map(() => "Значение")],
              })
            }
            className="rounded border border-[#E3E2DD] bg-[#F6F6F4] px-2 py-0.5 text-[11px] font-medium hover:border-[#141413]"
          >
            + Строка
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...table,
                headers: [...table.headers, `Кол. ${table.headers.length + 1}`],
                rows: table.rows.map((r) => [...r, "—"]),
              })
            }
            className="rounded border border-[#E3E2DD] bg-[#F6F6F4] px-2 py-0.5 text-[11px] font-medium hover:border-[#141413]"
          >
            + Столбец
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E3E2DD] bg-[#F6F6F4] p-2">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr>
              {table.headers.map((h, cIdx) => (
                <th key={cIdx} className="p-1">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={h}
                      onChange={(e) => {
                        const nextHeaders = table.headers.map((item, i) =>
                          i === cIdx ? e.target.value : item
                        );
                        onChange({ ...table, headers: nextHeaders });
                      }}
                      className="w-22 rounded border border-[#141413]/30 bg-white px-1.5 py-0.5 font-semibold"
                    />
                    {table.headers.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...table,
                            headers: table.headers.filter((_, i) => i !== cIdx),
                            rows: table.rows.map((r) =>
                              r.filter((_, i) => i !== cIdx)
                            ),
                          })
                        }
                        className="text-red-600"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {table.headers.map((_, cIdx) => (
                  <td key={cIdx} className="p-1">
                    <input
                      type="text"
                      value={row[cIdx] ?? ""}
                      onChange={(e) => {
                        const nextRows = table.rows.map((r, ri) =>
                          ri === rIdx
                            ? r.map((cell, ci) =>
                                ci === cIdx ? e.target.value : cell
                              )
                            : r
                        );
                        onChange({ ...table, rows: nextRows });
                      }}
                      className="w-22 rounded border border-[#E3E2DD] bg-white px-1.5 py-0.5"
                    />
                  </td>
                ))}
                {table.rows.length > 1 && (
                  <td>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...table,
                          rows: table.rows.filter((_, i) => i !== rIdx),
                        })
                      }
                      className="px-1 text-red-600"
                    >
                      ×
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DiagramDataEditor({
  diagram,
  onChange,
}: {
  diagram: DiagramElement;
  onChange: (next: DiagramElement) => void;
}) {
  return (
    <div className="space-y-2.5 text-[12px]">
      <div>
        <label className="mb-1 block text-[11px] font-medium text-[#5F5E5A]">
          Вид векторной схемы
        </label>
        <select
          aria-label="Вид векторной схемы"
          value={diagram.variant}
          onChange={(e) =>
            onChange({
              ...diagram,
              variant: e.target.value as DiagramElement["variant"],
            })
          }
          className="w-full rounded-lg border border-[#E3E2DD] px-2.5 py-1.5 text-[12px]"
        >
          <option value="process">Цепочка процесса со стрелками</option>
          <option value="timeline">Таймлайн / Дорожная карта</option>
          <option value="funnel">Воронка этапов (Funnel)</option>
          <option value="hierarchy">Иерархия / Дерево</option>
          <option value="comparison">Сравнительные блоки</option>
        </select>
      </div>

      <div className="space-y-2">
        {diagram.nodes.map((node, idx) => (
          <div
            key={node.id}
            className="space-y-1.5 rounded-xl border border-[#E3E2DD] bg-[#F6F6F4] p-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={node.step ?? `0${idx + 1}`}
                onChange={(e) => {
                  const nextNodes = diagram.nodes.map((n, i) =>
                    i === idx ? { ...n, step: e.target.value } : n
                  );
                  onChange({ ...diagram, nodes: nextNodes });
                }}
                className="w-16 rounded border border-[#E3E2DD] bg-white px-2 py-0.5 text-[11px] font-bold"
              />
              {diagram.nodes.length > 2 && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...diagram,
                      nodes: diagram.nodes.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-[11px] text-red-600 hover:underline"
                >
                  Удалить узел
                </button>
              )}
            </div>
            <input
              type="text"
              value={node.title}
              onChange={(e) => {
                const nextNodes = diagram.nodes.map((n, i) =>
                  i === idx ? { ...n, title: e.target.value } : n
                );
                onChange({ ...diagram, nodes: nextNodes });
              }}
              placeholder="Заголовок узла"
              className="w-full rounded border border-[#E3E2DD] bg-white px-2 py-1 text-[12px] font-semibold"
            />
            <input
              type="text"
              value={node.description ?? ""}
              onChange={(e) => {
                const nextNodes = diagram.nodes.map((n, i) =>
                  i === idx ? { ...n, description: e.target.value } : n
                );
                onChange({ ...diagram, nodes: nextNodes });
              }}
              placeholder="Краткое описание"
              className="w-full rounded border border-[#E3E2DD] bg-white px-2 py-1 text-[11px]"
            />
          </div>
        ))}
      </div>

      {diagram.nodes.length < 6 && (
        <button
          type="button"
          onClick={() =>
            onChange({
              ...diagram,
              nodes: [
                ...diagram.nodes,
                {
                  id: nanoid(6),
                  step: `0${diagram.nodes.length + 1}`,
                  title: `Этап ${diagram.nodes.length + 1}`,
                  description: "Описание шага",
                },
              ],
            })
          }
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#C8C6BE] py-1.5 text-[11.5px] font-medium hover:border-[#141413]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Добавить узел схемы</span>
        </button>
      )}
    </div>
  );
}

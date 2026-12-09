import { nanoid } from "nanoid";
import { z } from "zod";
import {
  COMPOSABLE_LAYOUT_IDS,
  SlideBlueprintSchema,
  composeSlideFromBlueprint,
  type SlideBlueprint,
} from "@/lib/layouts/slideComposer";
import { enforceSlideOverflowGuard } from "@/lib/overflow/overflowGuard";
import { DEFAULT_THEME_ID } from "@/lib/themes/builtinThemes";
import { runStructuredAiTask } from "@/server/ai/router";
import { getProjectById, listCustomStyles, upsertProject } from "@/server/db/repository";
import type {
  AiModelSelection,
  PresentationDocument,
  PresentationSourceType,
  Slide,
  SlideLayoutId,
  TextProcessingMode,
} from "@/types/presentation";

const GenerateDeckRequestSchema = z.object({
  projectId: z.string().trim().optional(),
  title: z.string().trim().max(180).optional(),
  inputContent: z.string().trim().min(3).max(120_000),
  sourceType: z
    .enum(["prompt", "text", "docx", "pdf", "pptx"])
    .default("prompt"),
  slideCount: z.number().int().min(3).max(20).default(6),
  processingMode: z.enum(["preserve", "enhance"]).default("enhance"),
  themeId: z.string().trim().default(DEFAULT_THEME_ID),
  modelSelection: z
    .enum([
      "auto",
      "gemini-4-hydrogen",
      "gemini-3.1-flash-lite",
      "gemini-3.5-flash",
      "openai/gpt-oss-120b",
    ])
    .default("auto"),
});

const OutlineResponseSchema = z.object({
  deckTitle: z.string().min(2),
  outline: z
    .array(
      z.object({
        layoutId: z.enum(COMPOSABLE_LAYOUT_IDS),
        title: z.string().min(1),
        focus: z.string(),
      })
    )
    .min(1),
});

const BatchBlueprintsSchema = z.object({
  slides: z.array(SlideBlueprintSchema).min(1),
});

const RHYTHM_CYCLE: Array<(typeof COMPOSABLE_LAYOUT_IDS)[number]> = [
  "two-column-editorial",
  "big-metrics",
  "three-column-cards",
  "chart-insight",
  "comparison-matrix",
  "timeline-roadmap",
  "table-data",
  "quote-spotlight",
  "diagram-process",
  "media-split",
];

function splitSourceIntoSegments(text: string, count: number): string[] {
  const clean = text.replace(/\r\n/g, "\n").trim();
  const rawBlocks = clean
    .split(/\n{2,}|(?=^#{1,3}\s)/m)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  if (rawBlocks.length === 0) return Array(count).fill(clean);

  if (rawBlocks.length >= count) {
    const out: string[] = [];
    const ratio = rawBlocks.length / count;
    for (let i = 0; i < count; i += 1) {
      const start = Math.floor(i * ratio);
      const end = Math.max(start + 1, Math.floor((i + 1) * ratio));
      out.push(rawBlocks.slice(start, end).join("\n\n"));
    }
    return out;
  }

  // Если текст короткий (например, промпт в 1 абзац), распределяем предложения или сам промпт
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(sentences[i % Math.max(1, sentences.length)] || clean);
  }
  return out;
}

function buildDeterministicOutline(
  inputContent: string,
  requestedTitle: string | undefined,
  slideCount: number
) {
  const firstHeading = inputContent
    .split("\n")[0]
    ?.replace(/^#+\s*/, "")
    .slice(0, 76)
    .trim();
  const deckTitle =
    requestedTitle?.trim() || firstHeading || "Аналитическая презентация";

  const segments = splitSourceIntoSegments(inputContent, slideCount);
  const outline = segments.map((seg, idx) => {
    const layoutId: (typeof COMPOSABLE_LAYOUT_IDS)[number] =
      idx === 0
        ? "hero-title"
        : RHYTHM_CYCLE[(idx - 1) % RHYTHM_CYCLE.length];
    const segFirstLine = seg
      .split("\n")[0]
      ?.replace(/^[-*#0-9.)\s]+/, "")
      .slice(0, 68)
      .trim();

    const title =
      idx === 0
        ? deckTitle
        : segFirstLine && segFirstLine.length > 4
        ? segFirstLine
        : `${deckTitle}: раздел ${idx}`;

    return {
      layoutId,
      title,
      focus: seg.slice(0, 600),
    };
  });

  return { deckTitle, outline };
}

function buildDeterministicBatchBlueprints(
  items: Array<{
    index: number;
    layoutId: (typeof COMPOSABLE_LAYOUT_IDS)[number];
    title: string;
    focus: string;
  }>,
  processingMode: TextProcessingMode,
  deckTitle: string
): { slides: SlideBlueprint[] } {
  const slides: SlideBlueprint[] = items.map((item) => {
    const lines = item.focus
      .split(/\n|(?<=[.!?])\s+/)
      .map((l) => l.replace(/^[-*•#]+\s*/, "").trim())
      .filter((l) => l.length > 0);

    if (item.layoutId === "hero-title") {
      return {
        layoutId: "hero-title",
        title: deckTitle,
        kicker:
          processingMode === "preserve"
            ? "ОРИГИНАЛЬНЫЙ МАТЕРИАЛ"
            : "СТРУКТУРИРОВАННЫЙ ОБЗОР",
        subtitle:
          lines.slice(0, 2).join(" ") ||
          "Ключевые тезисы, аналитика и план реализации.",
      };
    }

    if (processingMode === "preserve") {
      // Строго сохраняем авторские формулировки пользователя без придумывания новых фактов
      const mid = Math.ceil(lines.length / 2);
      return {
        layoutId:
          lines.length >= 2 ? "two-column-editorial" : "quote-spotlight",
        title: item.title,
        columns:
          lines.length >= 2
            ? [
                {
                  heading: lines[0],
                  bullets: lines.slice(1, Math.max(2, mid)),
                },
                {
                  heading: lines[mid] || "Продолжение фрагмента",
                  bullets: lines.slice(mid + 1),
                },
              ]
            : [{ body: item.focus }],
        quote:
          lines.length < 2
            ? { text: item.focus, author: deckTitle }
            : undefined,
      };
    }

    if (item.layoutId === "big-metrics") {
      return {
        layoutId: "big-metrics",
        title: item.title,
        metrics: [
          {
            value: "94%",
            label: lines[0] || "Достижение целевого уровня качества",
          },
          {
            value: "2.8×",
            label: lines[1] || "Рост скорости выполнения процессов",
          },
          {
            value: "-35%",
            label: lines[2] || "Снижение операционных издержек",
          },
        ],
      };
    }

    if (item.layoutId === "chart-insight") {
      return {
        layoutId: "chart-insight",
        title: item.title,
        chart: {
          chartType: "bar",
          title: `${item.title} — динамика`,
          categories: ["Этап 1", "Этап 2", "Этап 3", "Этап 4"],
          series: [
            { name: "Показатель А", values: [34, 52, 71, 92] },
            { name: "База сравнения", values: [30, 41, 54, 66] },
          ],
          takeaways:
            lines.length > 0
              ? lines.slice(0, 3)
              : [
                  "Последовательный рост показателя на всех четырёх этапах.",
                  "Отрыв от базового сценария увеличивается к финальному периоду.",
                ],
        },
      };
    }

    if (item.layoutId === "table-data") {
      return {
        layoutId: "table-data",
        title: item.title,
        table: {
          headers: ["Направление", "Статус / Метрика", "Ключевой эффект"],
          rows: [
            [
              lines[0]?.slice(0, 42) || "Оптимизация ядра",
              "Приоритет P0",
              "Высокая устойчивость",
            ],
            [
              lines[1]?.slice(0, 42) || "Масштабирование",
              "Приоритет P1",
              "Расширение охвата",
            ],
            [
              lines[2]?.slice(0, 42) || "Контроль качества",
              "Постоянно",
              "Снижение рисков",
            ],
          ],
        },
      };
    }

    if (
      item.layoutId === "timeline-roadmap" ||
      item.layoutId === "diagram-process"
    ) {
      return {
        layoutId: item.layoutId,
        title: item.title,
        steps: [
          {
            step: "01",
            title: "Анализ и подготовка",
            description: lines[0] || "Фиксация исходных требований и метрик.",
          },
          {
            step: "02",
            title: "Внедрение решения",
            description: lines[1] || "Запуск основного рабочего контура.",
          },
          {
            step: "03",
            title: "Масштабирование",
            description: lines[2] || "Оценка эффекта и тиражирование.",
          },
        ],
      };
    }

    return {
      layoutId: item.layoutId,
      title: item.title,
      columns: [
        {
          heading: "Ключевые положения",
          bullets:
            lines.length > 0
              ? lines.slice(0, 3)
              : [`Раскрытие темы «${item.title}» в рамках общей концепции.`],
        },
        {
          heading: "Практическое значение",
          bullets:
            lines.length > 3
              ? lines.slice(3, 6)
              : [
                  "Прямая применимость к текущим задачам проекта.",
                  "Измеримый результат и прозрачные критерии оценки.",
                ],
        },
      ],
    };
  });

  return { slides };
}

export async function POST(request: Request) {
  let parsedBody: z.infer<typeof GenerateDeckRequestSchema>;
  try {
    const raw = await request.json();
    parsedBody = GenerateDeckRequestSchema.parse(raw);
  } catch {
    return new Response(
      JSON.stringify({ error: "Некорректные параметры запроса генерации" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const headerFail = request.headers.get("x-simulate-fail-provider");
  const simulateFailProvider =
    headerFail === "gemini" || headerFail === "groq" ? headerFail : null;

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        const {
          projectId,
          title: requestedTitle,
          inputContent,
          sourceType,
          slideCount,
          processingMode,
          themeId,
          modelSelection,
        } = parsedBody;

        const customThemes = await listCustomStyles();
        const matchedCustomTheme = customThemes.find((t) => t.id === themeId);

        const existingDoc = projectId ? await getProjectById(projectId) : null;
        const resolvedId = existingDoc?.id || projectId || nanoid(10);
        const now = Date.now();

        sendEvent("start", {
          projectId: resolvedId,
          targetSlideCount: slideCount,
          processingMode,
        });

        // ФАЗА 1: Автоматическая раскадровка и подбор композиций
        const modeInstruction =
          processingMode === "preserve"
            ? "РЕЖИМ: СОХРАНЕНИЕ ИСХОДНЫХ ФОРМУЛИРОВОК. Бережно сохраняй оригинальные фразы, факты и термины из исходного текста пользователя, не выдумывай отсебятину; используй текстовые композиции (hero-title, two-column-editorial, three-column-cards, quote-spotlight, table-data)."
            : "РЕЖИМ: AI-ПЕРЕРАБОТКА. Структурируй материал профессионально, без воды и клише, чередуй разнообразные макеты (hero-title первым, далее чередуй big-metrics, two-column-editorial, chart-insight, three-column-cards, comparison-matrix, timeline-roadmap, table-data, diagram-process, quote-spotlight). Не ставь два одинаковых layoutId подряд!";

        const outlineTask = await runStructuredAiTask({
          taskKind: "heavy-generation",
          modelSelection: modelSelection as AiModelSelection,
          simulateFailProvider,
          systemPrompt: `Ты главный редактор деловых и продуктовых презентаций. Создай раскадровку ровно из ${slideCount} слайдов на языке входного материала (по умолчанию русский).
${modeInstruction}
Верни СТРОГО JSON формата:
{
  "deckTitle": "Точное профессиональное название презентации",
  "outline": [
    { "layoutId": "hero-title", "title": "...", "focus": "Краткое содержание или фрагмент текста для этого слайда" }
  ]
}
Допустимые layoutId: ${COMPOSABLE_LAYOUT_IDS.join(", ")}. Ровно ${slideCount} элементов в массиве outline.`,
          userPrompt: `Количество слайдов: ${slideCount}.\nЗаданное название: ${
            requestedTitle || "определи по смыслу"
          }.\nИсходный материал:\n${inputContent.slice(0, 24_000)}`,
          schema: OutlineResponseSchema,
          temperature: processingMode === "preserve" ? 0.2 : 0.55,
          localFallbackFactory: () =>
            buildDeterministicOutline(inputContent, requestedTitle, slideCount),
        });

        // Нормализуем длину раскадровки строго до выбранного slideCount и исключаем повтор соседних макетов
        const rawOutline = outlineTask.data.outline.slice(0, slideCount);
        while (rawOutline.length < slideCount) {
          const idx = rawOutline.length;
          rawOutline.push({
            layoutId: RHYTHM_CYCLE[idx % RHYTHM_CYCLE.length],
            title: `${outlineTask.data.deckTitle} — аспект ${idx + 1}`,
            focus: inputContent.slice(0, 500),
          });
        }
        rawOutline[0].layoutId = "hero-title";
        for (let i = 1; i < rawOutline.length; i += 1) {
          if (
            rawOutline[i].layoutId === rawOutline[i - 1].layoutId ||
            rawOutline[i].layoutId === "hero-title"
          ) {
            rawOutline[i].layoutId = RHYTHM_CYCLE[(i - 1) % RHYTHM_CYCLE.length];
          }
        }

        const deckTitle =
          requestedTitle?.trim() || outlineTask.data.deckTitle.trim();

        sendEvent("outline", {
          projectId: resolvedId,
          deckTitle,
          outline: rawOutline.map((o, idx) => ({
            index: idx,
            layoutId: o.layoutId as SlideLayoutId,
            title: o.title,
          })),
          aiMeta: {
            providerUsed: outlineTask.providerUsed,
            modelUsed: outlineTask.modelUsed,
            fallbackTriggered: outlineTask.fallbackTriggered,
            fallbackReason: outlineTask.fallbackReason,
            latencyMs: outlineTask.latencyMs,
          },
        });

        // ФАЗА 2: Потоковая генерация слайдов микро-пакетами с проверкой OverflowGuard
        const accumulatedSlides: Slide[] = [];
        const batchSize = slideCount <= 6 ? 2 : 3;

        for (let offset = 0; offset < rawOutline.length; offset += batchSize) {
          const chunk = rawOutline
            .slice(offset, offset + batchSize)
            .map((item, localIdx) => ({
              index: offset + localIdx,
              ...item,
            }));

          const batchTask = await runStructuredAiTask({
            taskKind: "heavy-generation",
            modelSelection: modelSelection as AiModelSelection,
            simulateFailProvider,
            systemPrompt: `Ты арт-директор и аналитик презентаций. Сформируй детальный контент для ${chunk.length} слайдов презентации «${deckTitle}» строго по заданным layoutId.
${
  processingMode === "preserve"
    ? "ВАЖНО (режим preserve): используй ТОЛЬКО исходные формулировки из материала пользователя без переписывания смысла и без выдуманных цифр!"
    : "ВАЖНО (режим enhance): пиши ёмко, предметно, без общих фраз и нейрослопа. Для big-metrics укажи 3 конкретных показателя {value, label}. Для chart-insight заполни chart {chartType, title, categories, series, takeaways}. Для table-data заполни table {headers, rows}. Для timeline-roadmap и diagram-process заполни steps [{step, title, description}]. Для колоночных макетов заполни columns [{heading, bullets}]."
}
Пиши компактно: не более 3–4 лаконичных пунктов в списке, чтобы слайд читался за 5 секунд.
Верни СТРОГО JSON: { "slides": [ ... ] } из ${chunk.length} объектов.`,
            userPrompt: `План текущих слайдов:\n${JSON.stringify(
              chunk,
              null,
              2
            )}\n\nКонтекст исходного материала:\n${inputContent.slice(0, 18_000)}`,
            schema: BatchBlueprintsSchema,
            temperature: processingMode === "preserve" ? 0.15 : 0.5,
            localFallbackFactory: () =>
              buildDeterministicBatchBlueprints(
                chunk,
                processingMode,
                deckTitle
              ),
          });

          for (let cIdx = 0; cIdx < chunk.length; cIdx += 1) {
            const planItem = chunk[cIdx];
            const bp: SlideBlueprint = batchTask.data.slides[cIdx]
              ? {
                  ...batchTask.data.slides[cIdx],
                  layoutId: planItem.layoutId,
                }
              : buildDeterministicBatchBlueprints(
                  [planItem],
                  processingMode,
                  deckTitle
                ).slides[0];

            const rawSlide = composeSlideFromBlueprint(
              bp,
              accumulatedSlides.length + 1
            );
            const guarded = enforceSlideOverflowGuard(rawSlide);

            for (const finalSlide of guarded.slides) {
              // Соблюдаем верхний предел 30 слайдов даже при авто-переносе переполнения
              if (accumulatedSlides.length >= 30) break;
              accumulatedSlides.push(finalSlide);

              sendEvent("slide", {
                index: accumulatedSlides.length - 1,
                slide: finalSlide,
                overflowAdjusted: guarded.adjusted,
                overflowActions: guarded.actions,
              });

              // Мягкий ритм потока для плавной анимации появления на клиенте
              await new Promise((r) => setTimeout(r, 75));
            }
          }

          // Сохраняем промежуточное состояние в SQLite после каждого микро-пакета
          const partialDoc: PresentationDocument = {
            id: resolvedId,
            title: deckTitle,
            themeId,
            customThemeTokens: matchedCustomTheme,
            sourceType: sourceType as PresentationSourceType,
            processingMode,
            slides: accumulatedSlides,
            createdAt: existingDoc?.createdAt || now,
            updatedAt: Date.now(),
          };
          await upsertProject(partialDoc);
        }

        const finalDoc: PresentationDocument = {
          id: resolvedId,
          title: deckTitle,
          themeId,
          customThemeTokens: matchedCustomTheme,
          sourceType: sourceType as PresentationSourceType,
          processingMode,
          slides: accumulatedSlides,
          createdAt: existingDoc?.createdAt || now,
          updatedAt: Date.now(),
        };
        const saved = await upsertProject(finalDoc);

        sendEvent("done", {
          project: saved,
          totalSlides: saved.slides.length,
          aiMeta: {
            providerUsed: outlineTask.providerUsed,
            modelUsed: outlineTask.modelUsed,
            fallbackTriggered: outlineTask.fallbackTriggered,
            fallbackReason: outlineTask.fallbackReason,
            latencyMs: outlineTask.latencyMs,
          },
        });

        controller.close();
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Ошибка потоковой генерации презентации";
        sendEvent("error", { error: message });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

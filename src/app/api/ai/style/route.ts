import { NextResponse } from "next/server";
import { z } from "zod";
import { runStructuredAiTask } from "@/server/ai/router";
import {
  GeneratedStyleRawSchema,
  buildLocalFallbackStyleFromPrompt,
  normalizeAndValidateCustomTheme,
} from "@/lib/themes/themeValidator";
import { saveCustomStyle } from "@/server/db/repository";
import type { AiModelSelection } from "@/types/presentation";

const GenerateStyleRequestSchema = z.object({
  prompt: z.string().trim().min(3).max(600),
  modelSelection: z
    .enum([
      "auto",
      "gemini-4-hydrogen",
      "gemini-3.1-flash-lite",
      "gemini-3.5-flash",
      "openai/gpt-oss-120b",
    ])
    .optional(),
  saveImmediately: z.boolean().optional(),
});

const STYLE_SYSTEM_PROMPT = `Ты арт-директор презентаций мирового уровня (швейцарская типографика, Apple Keynote, Financial Times, McKinsey).
По описанию пользователя создай уникальный профессиональный дизайн-стиль презентации БЕЗ "нейрослопа" (избегай кислотных фиолетово-розовых неоновых градиентов; используй благородные, читаемые, выверенные оттенки с высоким контрастом текста >= 4.5:1).

Верни СТРОГО валидный JSON со следующими полями:
{
  "name": "Короткое выразительное название стиля на русском или английском (до 36 символов)",
  "tagline": "Характеристика эстетики в 3-5 словах на русском",
  "description": "Краткое описание типографики, композиции и палитры на русском (1 предложение)",
  "headingFont": "inter" | "jakarta" | "ibm-sans" | "pt-serif" | "unbounded" | "onest",
  "bodyFont": "inter" | "jakarta" | "ibm-sans" | "pt-serif" | "onest",
  "headingWeight": 600 | 700,
  "kickerUppercase": true | false,
  "canvasBg": "#HEX (6 символов)",
  "surfaceBg": "#HEX (6 символов, фон карточек на слайде)",
  "surfaceAltBg": "#HEX (6 символов, вторичный фон таблиц/плашек)",
  "textPrimary": "#HEX (высококонтрастный цвет основного текста)",
  "textSecondary": "#HEX (вторичный читаемый текст)",
  "accentPrimary": "#HEX (главный акцентный цвет для цифр, маркеров и графиков)",
  "accentSecondary": "#HEX (второй цвет для графиков и сравнений)",
  "borderColor": "#HEX (цвет разделительных линий и рамок карточек)",
  "cardRadius": число от 0 до 24 (0 для строгой модернистской/архитектурной сетки, 14-20 для мягкого продуктового стиля),
  "cardBorderWidth": 1 или 2,
  "cardShadow": "none" | "soft" | "hard-offset",
  "chromeStyle": "swiss-grid" | "minimal-clean" | "terminal-header" | "editorial-rules" | "bauhaus-frame"
}`;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = GenerateStyleRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Опишите желаемый стиль минимум в 3 символах" },
        { status: 400 }
      );
    }

    const { prompt, saveImmediately } = parsed.data;
    const modelSelection: AiModelSelection =
      parsed.data.modelSelection ?? "auto";

    const headerFail = request.headers.get("x-simulate-fail-provider");
    const simulateFailProvider =
      headerFail === "gemini" || headerFail === "groq" ? headerFail : null;

    const aiResult = await runStructuredAiTask({
      taskKind: "style-design",
      modelSelection,
      simulateFailProvider,
      systemPrompt: STYLE_SYSTEM_PROMPT,
      userPrompt: `Создай полноценный дизайн-стиль презентации по запросу пользователя: "${prompt}"`,
      schema: GeneratedStyleRawSchema,
      temperature: 0.65,
      maxOutputTokens: 1200,
      localFallbackFactory: () => buildLocalFallbackStyleFromPrompt(prompt),
    });

    const theme = normalizeAndValidateCustomTheme(aiResult.data, prompt);

    if (saveImmediately) {
      await saveCustomStyle(theme);
    }

    return NextResponse.json({
      theme,
      saved: Boolean(saveImmediately),
      aiMeta: {
        providerUsed: aiResult.providerUsed,
        modelUsed: aiResult.modelUsed,
        fallbackTriggered: aiResult.fallbackTriggered,
        fallbackReason: aiResult.fallbackReason,
        attemptedChain: aiResult.attemptedChain,
        latencyMs: aiResult.latencyMs,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Не удалось сгенерировать дизайн-стиль";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

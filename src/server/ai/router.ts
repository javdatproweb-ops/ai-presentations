import type { z } from "zod";
import type { AiModelSelection } from "@/types/presentation";
import {
  buildGeminiModelCascade,
  callGeminiWithCascade,
  getConfiguredGeminiModel,
  isGeminiConfigured,
} from "./geminiProvider";
import {
  callGroqCompletion,
  getConfiguredGroqBaseUrl,
  getConfiguredGroqModel,
  isGroqConfigured,
} from "./groqProvider";
import { AiProviderError, extractJsonFromLlmText } from "./jsonUtils";

export type AiTaskKind = "heavy-generation" | "fast-edit" | "style-design";

export interface SelectableModelOption {
  id: AiModelSelection;
  label: string;
  provider: "auto" | "gemini" | "groq";
  badge: string;
  description: string;
}

export const SELECTABLE_MODELS: SelectableModelOption[] = [
  {
    id: "auto",
    label: "Авто (Gemini + Groq)",
    provider: "auto",
    badge: "Smart Routing",
    description:
      "Gemini 4 Hydrogen для генерации и структуры, Groq GPT-OSS-120B для мгновенных правок + взаимный fallback.",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    provider: "gemini",
    badge: "Google Primary",
    description:
      "Основная модель раскадровки, композиций и графиков (с резервом на 3.1 Flash Lite / 3.5 Flash и Groq).",
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash Lite",
    provider: "gemini",
    badge: "Google Fast",
    description: "Быстрая и лёгкая модель Google Gemini с высокой пропускной способностью.",
  },
  {
    id: "gemini-3.5-flash",
    label: "Gemini 3.5 Flash",
    provider: "gemini",
    badge: "Google Balanced",
    description: "Сбалансированная модель Gemini 3.5 для структурирования документов и слайдов.",
  },
  {
    id: "openai/gpt-oss-120b",
    label: "Groq GPT-OSS-120B",
    provider: "groq",
    badge: "~500 tok/s",
    description:
      "Сверхбыстрая MoE-модель на LPU Groq для моментальных правок текста, слайдов и резервной генерации.",
  },
];

export interface StructuredAiTaskInput<T> {
  taskKind: AiTaskKind;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  modelSelection?: AiModelSelection;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  simulateFailProvider?: "gemini" | "groq" | null;
  localFallbackFactory?: () => T;
}

export interface StructuredAiTaskOutput<T> {
  data: T;
  providerUsed: "gemini" | "groq" | "local-fallback";
  modelUsed: string;
  fallbackTriggered: boolean;
  fallbackReason?: string;
  attemptedChain: string[];
  latencyMs: number;
}

type ProviderStep =
  | { provider: "gemini"; preferredModel?: string }
  | { provider: "groq"; preferredModel?: string };

function resolveProviderPlan(
  taskKind: AiTaskKind,
  selection: AiModelSelection = "auto"
): ProviderStep[] {
  if (selection === "openai/gpt-oss-120b") {
    return [
      { provider: "groq", preferredModel: "openai/gpt-oss-120b" },
      { provider: "gemini", preferredModel: getConfiguredGeminiModel() },
    ];
  }

  if (
    selection === "gemini-4-hydrogen" ||
    selection === "gemini-3.1-flash-lite" ||
    selection === "gemini-3.5-flash"
  ) {
    return [
      { provider: "gemini", preferredModel: selection },
      { provider: "groq", preferredModel: getConfiguredGroqModel() },
    ];
  }

  // Режим "auto"
  if (taskKind === "fast-edit") {
    return [
      { provider: "groq", preferredModel: getConfiguredGroqModel() },
      { provider: "gemini", preferredModel: getConfiguredGeminiModel() },
    ];
  }

  return [
    { provider: "gemini", preferredModel: getConfiguredGeminiModel() },
    { provider: "groq", preferredModel: getConfiguredGroqModel() },
  ];
}

export async function runStructuredAiTask<T>(
  input: StructuredAiTaskInput<T>
): Promise<StructuredAiTaskOutput<T>> {
  const startedAt = Date.now();
  const plan = resolveProviderPlan(
    input.taskKind,
    input.modelSelection ?? "auto"
  );

  const attemptedChain: string[] = [];
  const errors: string[] = [];

  for (let stepIdx = 0; stepIdx < plan.length; stepIdx += 1) {
    const step = plan[stepIdx];

    try {
      if (input.simulateFailProvider === step.provider) {
        attemptedChain.push(
          `${step.provider}:${step.preferredModel || "default"} (simulated-fail)`
        );
        throw new AiProviderError({
          provider: step.provider,
          model: step.preferredModel || step.provider,
          statusCode: 503,
          message: `Симуляция отказа провайдера ${step.provider} для проверки автоматического fallback`,
          retryable: true,
        });
      }

      if (step.provider === "gemini") {
        const res = await callGeminiWithCascade({
          systemPrompt: input.systemPrompt,
          userPrompt: input.userPrompt,
          preferredModel: step.preferredModel,
          temperature: input.temperature,
          maxOutputTokens: input.maxOutputTokens,
          timeoutMs: input.timeoutMs,
          jsonMode: true,
        });

        for (const m of res.attemptedModels) {
          attemptedChain.push(`gemini:${m}`);
        }

        const rawJson = extractJsonFromLlmText(res.text);
        const validated = input.schema.parse(rawJson);

        const internalFallback =
          Boolean(step.preferredModel) && res.modelUsed !== step.preferredModel;
        const crossProviderFallback = stepIdx > 0;

        return {
          data: validated,
          providerUsed: "gemini",
          modelUsed: res.modelUsed,
          fallbackTriggered: crossProviderFallback || internalFallback,
          fallbackReason:
            errors.length > 0
              ? errors.join(" | ")
              : internalFallback
              ? `Переключение внутри каскада Gemini с ${step.preferredModel} на ${res.modelUsed}`
              : undefined,
          attemptedChain,
          latencyMs: Date.now() - startedAt,
        };
      }

      // Провайдер Groq
      const groqModel = step.preferredModel || getConfiguredGroqModel();
      attemptedChain.push(`groq:${groqModel}`);

      const res = await callGroqCompletion({
        systemPrompt: input.systemPrompt,
        userPrompt: input.userPrompt,
        preferredModel: groqModel,
        temperature: input.temperature,
        maxOutputTokens: input.maxOutputTokens,
        timeoutMs: input.timeoutMs,
        jsonMode: true,
      });

      const rawJson = extractJsonFromLlmText(res.text);
      const validated = input.schema.parse(rawJson);

      return {
        data: validated,
        providerUsed: "groq",
        modelUsed: res.modelUsed,
        fallbackTriggered: stepIdx > 0,
        fallbackReason: errors.length > 0 ? errors.join(" | ") : undefined,
        attemptedChain,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Неизвестная ошибка LLM-провайдера";
      errors.push(msg);
    }
  }

  // Если оба внешних провайдера недоступны (например, в .env ещё не прописаны ключи), используем детерминированный локальный резерв при его наличии
  if (input.localFallbackFactory) {
    const data = input.schema.parse(input.localFallbackFactory());
    return {
      data,
      providerUsed: "local-fallback",
      modelUsed: "local-deterministic-engine",
      fallbackTriggered: true,
      fallbackReason:
        errors.join(" | ") ||
        "API-ключи Gemini и Groq не настроены или недоступны",
      attemptedChain: [...attemptedChain, "local:deterministic-engine"],
      latencyMs: Date.now() - startedAt,
    };
  }

  throw new Error(
    `Не удалось выполнить AI-запрос ни через один провайдер. Детали: ${errors.join(
      " ; "
    )}`
  );
}

export function getAiSystemStatus() {
  const geminiReady = isGeminiConfigured();
  const groqReady = isGroqConfigured();
  const primaryGemini = getConfiguredGeminiModel();
  const primaryGroq = getConfiguredGroqModel();

  return {
    providers: {
      gemini: {
        configured: geminiReady,
        primaryModel: primaryGemini,
        cascade: buildGeminiModelCascade(primaryGemini),
      },
      groq: {
        configured: groqReady,
        primaryModel: primaryGroq,
        baseUrl: getConfiguredGroqBaseUrl(),
      },
    },
    anyCloudConfigured: geminiReady || groqReady,
    selectableModels: SELECTABLE_MODELS,
  };
}

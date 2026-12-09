import { AiProviderError } from "./jsonUtils";

export interface GeminiCallOptions {
  systemPrompt: string;
  userPrompt: string;
  preferredModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}

export interface GeminiCallResult {
  text: string;
  modelUsed: string;
  attemptedModels: string[];
}

export function getConfiguredGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== "your_gemini_api_key_here");
}

/**
 * Формирует упорядоченную цепочку моделей Gemini без дубликатов:
 * приоритетная модель (по умолчанию gemini-4-hydrogen) -> gemini-3.1-flash-lite -> gemini-3.5-flash.
 */
export function buildGeminiModelCascade(preferredModel?: string): string[] {
  const primary = preferredModel?.trim() || getConfiguredGeminiModel();
  const candidates = [
    primary,
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite",
    "gemini-3.1-flash-lite-preview",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
  ];

  const unique: string[] = [];
  for (const m of candidates) {
    if (m && !unique.includes(m)) {
      unique.push(m);
    }
  }
  return unique;
}

export async function callGeminiWithCascade(
  options: GeminiCallOptions
): Promise<GeminiCallResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new AiProviderError({
      provider: "gemini",
      model: options.preferredModel || getConfiguredGeminiModel(),
      message: "GEMINI_API_KEY не задан в переменных окружения (.env)",
      retryable: true,
    });
  }

  const cascade = buildGeminiModelCascade(options.preferredModel);
  const attemptedModels: string[] = [];
  let lastError: AiProviderError | null = null;

  for (const model of cascade) {
    attemptedModels.push(model);
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      options.timeoutMs ?? 38_000
    );

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: options.systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: options.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: options.temperature ?? 0.5,
            maxOutputTokens: options.maxOutputTokens ?? 8192,
            ...(options.jsonMode !== false
              ? { responseMimeType: "application/json" }
              : {}),
          },
        }),
      });

      clearTimeout(timer);

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        lastError = new AiProviderError({
          provider: "gemini",
          model,
          statusCode: response.status,
          message: `Gemini (${model}) HTTP ${response.status}: ${errBody.slice(
            0,
            240
          )}`,
          retryable: true,
        });
        // При 401/403 с невалидным ключом нет смысла перебирать остальные модели Gemini — сразу отдаём в межпровайдерский fallback
        if (response.status === 401 || response.status === 403) {
          throw lastError;
        }
        continue;
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const text =
        payload.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("")
          .trim() ?? "";

      if (!text) {
        lastError = new AiProviderError({
          provider: "gemini",
          model,
          message: `Gemini (${model}) вернул пустой ответ`,
          retryable: true,
        });
        continue;
      }

      return {
        text,
        modelUsed: model,
        attemptedModels,
      };
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof AiProviderError && (err.statusCode === 401 || err.statusCode === 403)) {
        throw err;
      }
      lastError =
        err instanceof AiProviderError
          ? err
          : new AiProviderError({
              provider: "gemini",
              model,
              message:
                err instanceof Error
                  ? err.message
                  : `Сбой соединения с Gemini (${model})`,
              retryable: true,
            });
    }
  }

  throw (
    lastError ??
    new AiProviderError({
      provider: "gemini",
      model: cascade[0] || "gemini-4-hydrogen",
      message: "Все модели каскада Gemini оказались недоступны",
      retryable: true,
    })
  );
}

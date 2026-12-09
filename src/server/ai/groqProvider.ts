import { AiProviderError } from "./jsonUtils";

export interface GroqCallOptions {
  systemPrompt: string;
  userPrompt: string;
  preferredModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}

export interface GroqCallResult {
  text: string;
  modelUsed: string;
}

export function getConfiguredGroqModel(): string {
  return process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
}

export function getConfiguredGroqBaseUrl(): string {
  const raw =
    process.env.GROQ_BASE_URL?.trim() || "https://api.groq.com/openai/v1";
  return raw.replace(/\/+$/, "");
}

export function isGroqConfigured(): boolean {
  const key = process.env.GROQ_API_KEY?.trim();
  return Boolean(key && key !== "your_groq_api_key_here");
}

export async function callGroqCompletion(
  options: GroqCallOptions
): Promise<GroqCallResult> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  const model = options.preferredModel?.trim() || getConfiguredGroqModel();

  if (!apiKey || apiKey === "your_groq_api_key_here") {
    throw new AiProviderError({
      provider: "groq",
      model,
      message: "GROQ_API_KEY не задан в переменных окружения (.env)",
      retryable: true,
    });
  }

  const baseUrl = getConfiguredGroqBaseUrl();
  const endpoint = `${baseUrl}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 30_000
  );

  try {
    const requestBody: Record<string, unknown> = {
      model,
      messages: [
        { role: "system", content: options.systemPrompt },
        { role: "user", content: options.userPrompt },
      ],
      temperature: options.temperature ?? 0.4,
      max_completion_tokens: options.maxOutputTokens ?? 8192,
    };

    if (options.jsonMode !== false) {
      requestBody.response_format = { type: "json_object" };
    }

    let response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify(requestBody),
    });

    // Некоторые OpenAI-совместимые прокси или режимы reasoning отклоняют response_format: json_object с HTTP 400 — делаем мгновенный повтор без response_format
    if (!response.ok && response.status === 400 && options.jsonMode !== false) {
      delete requestBody.response_format;
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify(requestBody),
      });
    }

    clearTimeout(timer);

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new AiProviderError({
        provider: "groq",
        model,
        statusCode: response.status,
        message: `Groq (${model}) HTTP ${response.status}: ${errText.slice(
          0,
          240
        )}`,
        retryable: true,
      });
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        message?: { content?: string | null };
      }>;
    };

    const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) {
      throw new AiProviderError({
        provider: "groq",
        model,
        message: `Groq (${model}) вернул пустой ответ`,
        retryable: true,
      });
    }

    return {
      text,
      modelUsed: model,
    };
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof AiProviderError) throw err;
    throw new AiProviderError({
      provider: "groq",
      model,
      message:
        err instanceof Error
          ? err.message
          : `Ошибка сетевого запроса к Groq (${model})`,
      retryable: true,
    });
  }
}

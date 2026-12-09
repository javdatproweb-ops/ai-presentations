/**
 * Безопасное извлечение JSON-объекта или массива из текста ответа LLM
 * (очищает блоки <think>...</think> у reasoning-моделей и markdown-ограждения ```json).
 */
export function extractJsonFromLlmText(rawText: string): unknown {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

  const fencedMatch = withoutThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fencedMatch ? fencedMatch[1] : withoutThink).trim();

  try {
    return JSON.parse(candidate);
  } catch {
    // Попробуем вырезать внешний JSON-объект {...} или массив [...]
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const sliceObj = candidate.slice(firstBrace, lastBrace + 1);
      return JSON.parse(sliceObj);
    }

    const firstBracket = candidate.indexOf("[");
    const lastBracket = candidate.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      const sliceArr = candidate.slice(firstBracket, lastBracket + 1);
      return JSON.parse(sliceArr);
    }

    throw new Error("Ответ модели не содержит валидного JSON");
  }
}

export class AiProviderError extends Error {
  public readonly provider: "gemini" | "groq";
  public readonly model: string;
  public readonly statusCode?: number;
  public readonly retryable: boolean;

  constructor(params: {
    message: string;
    provider: "gemini" | "groq";
    model: string;
    statusCode?: number;
    retryable?: boolean;
  }) {
    super(params.message);
    this.name = "AiProviderError";
    this.provider = params.provider;
    this.model = params.model;
    this.statusCode = params.statusCode;
    this.retryable = params.retryable ?? true;
  }
}

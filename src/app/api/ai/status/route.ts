import { NextResponse } from "next/server";
import { z } from "zod";
import { getAiSystemStatus, runStructuredAiTask } from "@/server/ai/router";
import type { AiModelSelection } from "@/types/presentation";

const PingRequestSchema = z.object({
  modelSelection: z
    .enum([
      "auto",
      "gemini-4-hydrogen",
      "gemini-3.1-flash-lite",
      "gemini-3.5-flash",
      "openai/gpt-oss-120b",
    ])
    .optional(),
  simulateFailProvider: z.enum(["gemini", "groq"]).nullable().optional(),
});

const PingResponseSchema = z.object({
  ok: z.boolean(),
  echo: z.string(),
});

export async function GET() {
  return NextResponse.json(getAiSystemStatus());
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = PingRequestSchema.safeParse(body);
    const modelSelection: AiModelSelection = parsed.success
      ? parsed.data.modelSelection ?? "auto"
      : "auto";

    const headerFail = request.headers.get("x-simulate-fail-provider");
    const simulateFailProvider =
      headerFail === "gemini" || headerFail === "groq"
        ? headerFail
        : parsed.success
        ? parsed.data.simulateFailProvider ?? null
        : null;

    const result = await runStructuredAiTask({
      taskKind: "fast-edit",
      modelSelection,
      simulateFailProvider,
      systemPrompt:
        'Ты сервис проверки соединения. Верни строго JSON-объект {"ok": true, "echo": "ready"} без дополнительного текста.',
      userPrompt: 'Верни {"ok": true, "echo": "ready"}',
      schema: PingResponseSchema,
      temperature: 0,
      maxOutputTokens: 120,
      timeoutMs: 15_000,
      localFallbackFactory: () => ({
        ok: true,
        echo: "local-ready",
      }),
    });

    return NextResponse.json({
      status: "ok",
      providerUsed: result.providerUsed,
      modelUsed: result.modelUsed,
      fallbackTriggered: result.fallbackTriggered,
      fallbackReason: result.fallbackReason,
      attemptedChain: result.attemptedChain,
      latencyMs: result.latencyMs,
      system: getAiSystemStatus(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка проверки AI-провайдеров";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

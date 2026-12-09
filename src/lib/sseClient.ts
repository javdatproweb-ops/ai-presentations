import type {
  AiModelSelection,
  PresentationDocument,
  PresentationSourceType,
  Slide,
  SlideLayoutId,
  TextProcessingMode,
} from "@/types/presentation";

export interface StreamGenerationJob {
  projectId: string;
  title?: string;
  inputContent: string;
  sourceType: Exclude<PresentationSourceType, "manual">;
  slideCount: number;
  processingMode: TextProcessingMode;
  themeId: string;
  modelSelection: AiModelSelection;
}

export interface StreamAiMeta {
  providerUsed: "gemini" | "groq" | "local-fallback";
  modelUsed: string;
  fallbackTriggered: boolean;
  fallbackReason?: string;
  latencyMs: number;
}

export interface StreamCallbacks {
  onOutline?: (payload: {
    deckTitle: string;
    outline: Array<{ index: number; layoutId: SlideLayoutId; title: string }>;
    aiMeta: StreamAiMeta;
  }) => void;
  onSlide?: (payload: {
    index: number;
    slide: Slide;
    overflowAdjusted: boolean;
    overflowActions: string[];
  }) => void;
  onDone?: (payload: {
    project: PresentationDocument;
    totalSlides: number;
    aiMeta: StreamAiMeta;
  }) => void;
  onError?: (message: string) => void;
}

const STREAM_JOB_KEY_PREFIX = "slidecraft:pending-stream:";

export function savePendingStreamJob(job: StreamGenerationJob): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(
    `${STREAM_JOB_KEY_PREFIX}${job.projectId}`,
    JSON.stringify(job)
  );
}

export function consumePendingStreamJob(
  projectId: string
): StreamGenerationJob | null {
  if (typeof window === "undefined") return null;
  const key = `${STREAM_JOB_KEY_PREFIX}${projectId}`;
  const raw = window.sessionStorage.getItem(key);
  if (!raw) return null;
  window.sessionStorage.removeItem(key);
  try {
    return JSON.parse(raw) as StreamGenerationJob;
  } catch {
    return null;
  }
}

/**
 * Читает SSE-поток /api/ai/generate через ReadableStream и вызывает колбэки по мере прихода слайдов.
 */
export async function streamDeckGeneration(
  job: StreamGenerationJob,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch("/api/ai/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(job),
    signal,
  });

  if (!response.ok || !response.body) {
    const errPayload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(
      errPayload.error || `Ошибка запуска генерации (HTTP ${response.status})`
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      const lines = block.split("\n");
      let eventName = "message";
      let dataStr = "";

      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventName = line.slice("event:".length).trim();
        } else if (line.startsWith("data:")) {
          dataStr += line.slice("data:".length).trim();
        }
      }

      if (!dataStr) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }

      if (eventName === "outline" && callbacks.onOutline) {
        callbacks.onOutline(
          parsed as Parameters<NonNullable<StreamCallbacks["onOutline"]>>[0]
        );
      } else if (eventName === "slide" && callbacks.onSlide) {
        callbacks.onSlide(
          parsed as Parameters<NonNullable<StreamCallbacks["onSlide"]>>[0]
        );
      } else if (eventName === "done" && callbacks.onDone) {
        callbacks.onDone(
          parsed as Parameters<NonNullable<StreamCallbacks["onDone"]>>[0]
        );
      } else if (eventName === "error" && callbacks.onError) {
        const errObj = parsed as { error?: string };
        callbacks.onError(errObj.error || "Ошибка потока генерации");
      }
    }
  }
}

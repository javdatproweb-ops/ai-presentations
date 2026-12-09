"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AiModelSelection } from "@/types/presentation";

export interface LastAiExecutionMeta {
  providerUsed: "gemini" | "groq" | "local-fallback";
  modelUsed: string;
  fallbackTriggered: boolean;
  fallbackReason?: string;
  latencyMs: number;
  timestamp: number;
}

interface AiPreferencesState {
  selectedModel: AiModelSelection;
  lastExecution: LastAiExecutionMeta | null;
  setSelectedModel: (model: AiModelSelection) => void;
  recordExecution: (meta: Omit<LastAiExecutionMeta, "timestamp">) => void;
}

export const useAiPreferencesStore = create<AiPreferencesState>()(
  persist(
    (set) => ({
      selectedModel: "auto",
      lastExecution: null,
      setSelectedModel: (selectedModel) => set({ selectedModel }),
      recordExecution: (meta) =>
        set({
          lastExecution: {
            ...meta,
            timestamp: Date.now(),
          },
        }),
    }),
    {
      name: "slidecraft:ai-preferences",
    }
  )
);

"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  Cpu,
  RefreshCw,
  Zap,
} from "lucide-react";
import { useAiPreferencesStore } from "@/store/useAiPreferencesStore";
import { cn } from "@/lib/utils";
import type { AiModelSelection } from "@/types/presentation";

interface ModelOptionItem {
  id: AiModelSelection;
  label: string;
  provider: "auto" | "gemini" | "groq";
  badge: string;
  description: string;
}

interface AiSystemStatusPayload {
  providers: {
    gemini: {
      configured: boolean;
      primaryModel: string;
      cascade: string[];
    };
    groq: {
      configured: boolean;
      primaryModel: string;
      baseUrl: string;
    };
  };
  anyCloudConfigured: boolean;
  selectableModels: ModelOptionItem[];
}

const DEFAULT_OPTIONS: ModelOptionItem[] = [
  {
    id: "auto",
    label: "Авто (Gemini + Groq)",
    provider: "auto",
    badge: "Smart",
    description:
      "Gemini 4 Hydrogen для генерации и стилей, Groq GPT-OSS-120B для быстрых правок + авто-fallback.",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    provider: "gemini",
    badge: "Primary",
    description: "Основная модель Google Gemini с резервом на 3.1 Flash Lite / 3.5 Flash.",
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash Lite",
    provider: "gemini",
    badge: "Fast",
    description: "Быстрая модель Gemini 3.1 с низкими задержками.",
  },
  {
    id: "gemini-3.5-flash",
    label: "Gemini 3.5 Flash",
    provider: "gemini",
    badge: "Balanced",
    description: "Сбалансированная модель линейки Gemini 3.5.",
  },
  {
    id: "openai/gpt-oss-120b",
    label: "Groq GPT-OSS-120B",
    provider: "groq",
    badge: "LPU",
    description: "Сверхбыстрая генерация правок через Groq (~500 tok/s).",
  },
];

export function ModelSelectorDropdown() {
  const { selectedModel, setSelectedModel, lastExecution, recordExecution } =
    useAiPreferencesStore();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AiSystemStatusPayload | null>(null);
  const [pingLoading, setPingLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    async function loadStatus() {
      try {
        const res = await fetch("/api/ai/status", { cache: "no-store" });
        if (res.ok && active) {
          const data = (await res.json()) as AiSystemStatusPayload;
          setStatus(data);
        }
      } catch {
        // ignore network hiccup on mount
      }
    }
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const options = status?.selectableModels ?? DEFAULT_OPTIONS;
  const currentOption =
    options.find((o) => o.id === selectedModel) ?? options[0];

  async function handleDiagnosticPing() {
    if (pingLoading) return;
    setPingLoading(true);
    try {
      const res = await fetch("/api/ai/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelSelection: selectedModel }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          providerUsed: "gemini" | "groq" | "local-fallback";
          modelUsed: string;
          fallbackTriggered: boolean;
          fallbackReason?: string;
          latencyMs: number;
          system: AiSystemStatusPayload;
        };
        setStatus(data.system);
        recordExecution({
          providerUsed: data.providerUsed,
          modelUsed: data.modelUsed,
          fallbackTriggered: data.fallbackTriggered,
          fallbackReason: data.fallbackReason,
          latencyMs: data.latencyMs,
        });
      }
    } finally {
      setPingLoading(false);
    }
  }

  const cloudReady = status?.anyCloudConfigured ?? false;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="ai-model-selector-trigger"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-lg border border-[#E3E2DD] bg-white px-3 py-1.5 text-[12px] font-medium text-[#141413] transition hover:border-[#C8C6BE] hover:bg-[#F6F6F4]"
      >
        <span
          className={cn(
            "inline-block h-2 w-2 rounded-full",
            cloudReady ? "bg-emerald-500" : "bg-amber-500"
          )}
        />
        <Cpu className="h-3.5 w-3.5 text-[#5F5E5A]" />
        <span className="max-w-[148px] truncate">{currentOption.label}</span>
        <ChevronDown className="h-3.5 w-3.5 text-[#5F5E5A]" />
      </button>

      {open && (
        <div
          data-testid="ai-model-selector-menu"
          className="absolute right-0 z-50 mt-2 w-84 rounded-xl border border-[#E3E2DD] bg-white p-2.5 shadow-xl sm:w-92"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#EFEFED] px-2 pb-2">
            <div>
              <div className="text-[12px] font-semibold text-[#141413]">
                Выбор LLM-модели и роутинг
              </div>
              <div className="text-[11px] text-[#5F5E5A]">
                Автоматический fallback при ошибках и лимитах
              </div>
            </div>
            <button
              type="button"
              onClick={handleDiagnosticPing}
              disabled={pingLoading}
              className="inline-flex items-center gap-1 rounded-md border border-[#E3E2DD] bg-[#F6F6F4] px-2 py-1 text-[11px] font-medium text-[#141413] hover:border-[#141413] disabled:opacity-50"
            >
              <RefreshCw
                className={cn("h-3 w-3", pingLoading && "animate-spin")}
              />
              <span>Проверить</span>
            </button>
          </div>

          <div className="space-y-1">
            {options.map((opt) => {
              const isSelected = opt.id === selectedModel;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`ai-model-option-${opt.id}`}
                  onClick={() => {
                    setSelectedModel(opt.id);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-start justify-between gap-2 rounded-lg p-2 text-left transition",
                    isSelected
                      ? "bg-[#141413] text-white"
                      : "hover:bg-[#F6F6F4] text-[#141413]"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-semibold">
                        {opt.label}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] font-medium",
                          isSelected
                            ? "bg-white/15 text-white"
                            : "bg-[#EFEFED] text-[#5F5E5A]"
                        )}
                      >
                        {opt.badge}
                      </span>
                    </div>
                    <p
                      className={cn(
                        "mt-0.5 text-[11px] leading-snug",
                        isSelected ? "text-zinc-300" : "text-[#5F5E5A]"
                      )}
                    >
                      {opt.description}
                    </p>
                  </div>
                  {isSelected && <Check className="mt-0.5 h-4 w-4 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Статус ключей .env */}
          {status && (
            <div className="mt-2.5 rounded-lg bg-[#F6F6F4] p-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#5F5E5A]">Google Gemini (.env):</span>
                <span
                  className={cn(
                    "font-medium",
                    status.providers.gemini.configured
                      ? "text-emerald-700"
                      : "text-amber-700"
                  )}
                >
                  {status.providers.gemini.configured
                    ? `Активен (${status.providers.gemini.primaryModel})`
                    : "Ключ не задан"}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-[#5F5E5A]">Groq LPU (.env):</span>
                <span
                  className={cn(
                    "font-medium",
                    status.providers.groq.configured
                      ? "text-emerald-700"
                      : "text-amber-700"
                  )}
                >
                  {status.providers.groq.configured
                    ? `Активен (${status.providers.groq.primaryModel})`
                    : "Ключ не задан"}
                </span>
              </div>

              {!status.anyCloudConfigured && (
                <div className="mt-2 flex items-start gap-1.5 border-t border-[#E3E2DD] pt-1.5 text-[10.5px] text-amber-800">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Добавьте GEMINI_API_KEY и GROQ_API_KEY в .env (пошаговая
                    инструкция в SPEC.md). Пока включён локальный резервный движок.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Последний зафиксированный вызов модели */}
          {lastExecution && (
            <div className="mt-2 flex items-center justify-between rounded-lg border border-[#E3E2DD] px-2.5 py-1.5 text-[11px] text-[#5F5E5A]">
              <span className="inline-flex items-center gap-1.5 truncate">
                {lastExecution.fallbackTriggered ? (
                  <Zap className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                ) : (
                  <Activity className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                )}
                <span className="truncate font-medium text-[#141413]">
                  {lastExecution.modelUsed}
                </span>
                {lastExecution.fallbackTriggered && (
                  <span className="rounded bg-amber-100 px-1 text-[10px] font-medium text-amber-800">
                    Fallback
                  </span>
                )}
              </span>
              <span className="shrink-0 tabular-nums">
                {lastExecution.latencyMs} мс
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  DEFAULT_MODELS,
  loadAiSettings,
  saveAiSettings,
  type AiProviderId,
  type AiSettings,
} from "@/lib/ai-engine";
import { Check, KeyRound, Loader2, ShieldCheck, Sparkles, X } from "lucide-react";
import CommandPalette from "./CommandPalette";

interface AppContextValue {
  theme: "light" | "dark";
  toggleTheme: () => void;
  aiSettings: AiSettings;
  updateAiSettings: (next: AiSettings) => void;
  serverAiConfigured: boolean;
  serverAiLabel: string | null;
  openAiModal: () => void;
  openSearch: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used inside AppProviders");
  return ctx;
}

const PROVIDER_OPTIONS: Array<{
  id: AiProviderId;
  label: string;
  desc: string;
  placeholder: string;
}> = [
  {
    id: "local",
    label: "Built-in Local AI (Free)",
    desc: "Runs 100% offline in your browser with zero API key needed.",
    placeholder: "",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    desc: "Fast, free-tier available at Google AI Studio.",
    placeholder: "AIza...",
  },
  {
    id: "openai",
    label: "OpenAI",
    desc: "GPT-4o mini / GPT-4.1 mini high-accuracy reasoning.",
    placeholder: "sk-...",
  },
  {
    id: "groq",
    label: "Groq (Ultra-Fast)",
    desc: "Llama 3.3 70B with free developer tier.",
    placeholder: "gsk_...",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    desc: "Use hundreds of models with one key.",
    placeholder: "sk-or-...",
  },
];

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [aiSettings, setAiSettings] = useState<AiSettings>({
    provider: "local",
    apiKey: "",
    model: DEFAULT_MODELS.local,
  });
  const [serverAiConfigured, setServerAiConfigured] = useState(false);
  const [serverAiLabel, setServerAiLabel] = useState<string | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Draft state inside modal
  const [draft, setDraft] = useState<AiSettings>(aiSettings);
  const [testState, setTestState] = useState<"idle" | "testing" | "ok" | "error">("idle");
  const [testMessage, setTestMessage] = useState("");

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const isDark = document.documentElement.classList.contains("dark");
      setTheme(isDark ? "dark" : "light");
      const saved = loadAiSettings();
      setAiSettings(saved);
      setDraft(saved);
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {

    fetch("/api/ai")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.serverConfigured) {
          setServerAiConfigured(true);
          setServerAiLabel(data.serverProviderLabel || "Cloud AI");
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((open) => !open);
      } else if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem("alloffice_theme_v1", next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const updateAiSettings = useCallback((next: AiSettings) => {
    setAiSettings(next);
    saveAiSettings(next);
  }, []);

  const openAiModal = useCallback(() => {
    setDraft(aiSettings);
    setTestState("idle");
    setTestMessage("");
    setAiModalOpen(true);
  }, [aiSettings]);

  const handleSave = () => {
    updateAiSettings({
      ...draft,
      model: draft.model.trim() || DEFAULT_MODELS[draft.provider],
    });
    setAiModalOpen(false);
  };

  const handleTest = async () => {
    if (draft.provider === "local") {
      setTestState("ok");
      setTestMessage("Built-in Local AI runs directly in your browser — ready right now.");
      return;
    }
    setTestState("testing");
    setTestMessage("");
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: draft.provider,
          apiKey: draft.apiKey || undefined,
          model: draft.model || DEFAULT_MODELS[draft.provider],
          prompt: "Reply with the single word: Ready",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTestState("error");
        setTestMessage(data?.error || "Could not connect to provider.");
      } else {
        setTestState("ok");
        setTestMessage(`Connected to ${data.providerLabel || draft.provider} (${data.model || draft.model}).`);
      }
    } catch {
      setTestState("error");
      setTestMessage("Network error while testing API connection.");
    }
  };

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        aiSettings,
        updateAiSettings,
        serverAiConfigured,
        serverAiLabel,
        openAiModal,
        openSearch: () => setSearchOpen(true),
      }}
    >
      {children}
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />

      {aiModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => setAiModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-settings-title"
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h2 id="ai-settings-title" className="font-semibold text-slate-900 dark:text-slate-100">
                    AI Engine Settings
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Keys stay in your browser localStorage and are never saved on our server.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAiModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close AI settings"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {serverAiConfigured && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                  <ShieldCheck size={16} className="shrink-0" />
                  <span>
                    Server-side <strong>{serverAiLabel}</strong> is active on this deployment — you can use AI immediately without adding a key.
                  </span>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Select AI Provider
                </label>
                <div className="grid gap-2">
                  {PROVIDER_OPTIONS.map((opt) => {
                    const active = draft.provider === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setDraft({
                            provider: opt.id,
                            apiKey: opt.id === draft.provider ? draft.apiKey : "",
                            model: DEFAULT_MODELS[opt.id],
                          });
                          setTestState("idle");
                          setTestMessage("");
                        }}
                        className={`w-full text-left rounded-xl border px-3.5 py-2.5 transition-colors flex items-start justify-between gap-3 ${
                          active
                            ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500"
                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {opt.label}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {opt.desc}
                          </div>
                        </div>
                        {active && (
                          <Check size={16} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {draft.provider !== "local" && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      API Key <span className="text-slate-400">(optional if server key is configured)</span>
                    </label>
                    <div className="relative">
                      <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="password"
                        value={draft.apiKey}
                        onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                        placeholder={
                          PROVIDER_OPTIONS.find((p) => p.id === draft.provider)?.placeholder
                        }
                        className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Model Name
                    </label>
                    <input
                      type="text"
                      value={draft.model}
                      onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                      className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}

              {testMessage && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs ${
                    testState === "ok"
                      ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900"
                      : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900"
                  }`}
                >
                  {testMessage}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
              <button
                type="button"
                onClick={handleTest}
                disabled={testState === "testing"}
                className="btn-secondary text-sm py-2"
              >
                {testState === "testing" && <Loader2 size={14} className="animate-spin" />}
                Test Connection
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAiModalOpen(false)}
                  className="px-3.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  Cancel
                </button>
                <button type="button" onClick={handleSave} className="btn-primary text-sm py-2">
                  Save Settings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
}

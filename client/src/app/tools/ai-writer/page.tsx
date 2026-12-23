"use client";

import React, { useState } from "react";
import { Check, Copy, Loader2, Settings2, Sparkles } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import MarkdownView from "@/components/MarkdownView";
import { useAppContext } from "@/components/AppProviders";
import { getToolById } from "@/lib/tools";
import { callCloudAi, localWriterTemplate } from "@/lib/ai-engine";

const MODES = [
  { id: "email", label: "Professional Email", prompt: "Draft a clear, concise professional email based on the user's request." },
  { id: "cover-letter", label: "Cover Letter", prompt: "Write a tailored, compelling job or internship cover letter." },
  { id: "minutes", label: "Meeting Minutes", prompt: "Structure the notes into clean Meeting Minutes with Discussion Points, Decisions, and Action Items." },
  { id: "outline", label: "Assignment Outline", prompt: "Build a well-structured academic report or assignment outline." },
  { id: "polish", label: "Grammar & Rewrite", prompt: "Fix grammar, clarity, and conciseness while preserving the author's meaning." },
  { id: "translate", label: "Translate (EN ↔ BN / Any)", prompt: "Translate the text accurately into the target language requested (default: Bengali if English, or English if Bengali/other)." },
];

const TONES = ["Professional", "Friendly", "Formal Academic", "Concise & Direct", "Persuasive"];

export default function AiWriterPage() {
  const tool = getToolById("ai-writer")!;
  const { aiSettings, serverAiConfigured, openAiModal } = useAppContext();
  const [mode, setMode] = useState("email");
  const [tone, setTone] = useState("Professional");
  const [targetLang, setTargetLang] = useState("Bangla (বাংলা)");
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [providerUsed, setProviderUsed] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async () => {
    if (!input.trim()) return;
    setLoading(true);
    setOutput("");
    const activeMode = MODES.find((m) => m.id === mode)!;

    const cloud = await callCloudAi({
      settings: aiSettings,
      useServerFallback: serverAiConfigured,
      systemPrompt: `You are an expert writing assistant for students and office staff. Use a ${tone} tone. Return clean Markdown.`,
      prompt: `${activeMode.prompt}${mode === "translate" ? ` Target language: ${targetLang}.` : ""}\n\nUser input:\n${input}`,
    });

    if (cloud && cloud.usedCloud && cloud.text) {
      setOutput(cloud.text);
      setProviderUsed(cloud.providerLabel);
    } else {
      setOutput(localWriterTemplate(mode, input, tone));
      setProviderUsed("Built-in Template Mode");
    }
    setLoading(false);
  };

  return (
    <ToolShell tool={tool}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Writing Task</h2>
            <button type="button" onClick={openAiModal} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <Settings2 size={13} />
              {aiSettings.provider === "local" ? "Add AI Key for Full LLM" : aiSettings.provider}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  mode === m.id
                    ? "bg-blue-600 text-white border-blue-600"
                    : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Tone
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {TONES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            {mode === "translate" && (
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Target Language
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option>Bangla (বাংলা)</option>
                  <option>English</option>
                  <option>Hindi</option>
                  <option>Arabic</option>
                  <option>Spanish</option>
                  <option>French</option>
                </select>
              </label>
            )}
          </div>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={8}
            placeholder={
              mode === "polish"
                ? "Paste your draft text to fix grammar and polish..."
                : mode === "translate"
                  ? "Paste text to translate..."
                  : "Describe what you need written (topic, key facts, deadline, audience)..."
            }
            className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || !input.trim()}
            className="btn-primary w-full py-3"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            <span>{loading ? "Writing..." : "Generate Draft"}</span>
          </button>
        </div>

        <div className="surface-card p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              Output {providerUsed ? `· ${providerUsed}` : ""}
            </span>
            {output && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(output);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="btn-secondary text-xs py-1.5"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? "Copied" : "Copy"}
              </button>
            )}
          </div>
          {output ? (
            <MarkdownView content={output} className="flex-1 overflow-y-auto" />
          ) : (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400 text-center py-12">
              Your generated email, outline, minutes, or polished text will appear here.
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
}

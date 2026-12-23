"use client";

import React, { useEffect, useState } from "react";
import { Brain, Check, Copy, Loader2, Settings2, Sparkles } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import MarkdownView from "@/components/MarkdownView";
import { useAppContext } from "@/components/AppProviders";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { extractErrorMessage } from "@/lib/format";
import { extractTextFromAnyDocument } from "@/lib/office-ops";
import {
  callCloudAi,
  computeDocStats,
  localSummarize,
  type DocumentStats,
  type SummaryStyle,
} from "@/lib/ai-engine";

const STYLES: Array<{ id: SummaryStyle; label: string; promptHint: string }> = [
  { id: "executive", label: "Executive Summary", promptHint: "Write a clear 1-paragraph executive summary followed by key themes." },
  { id: "bullets", label: "Bullet Points", promptHint: "Summarize as 6–8 crisp, informative bullet points." },
  { id: "takeaways", label: "Key Takeaways", promptHint: "List the top numbered takeaways with bold lead-ins and topic tags." },
  { id: "eli5", label: "Explain Simply", promptHint: "Explain the document in plain, student-friendly language." },
  { id: "actions", label: "Action Items", promptHint: "Extract action items, deadlines, decisions, and next steps as a checklist." },
];

export default function SummarizePage() {
  const tool = getToolById("summarize")!;
  const { aiSettings, serverAiConfigured, openAiModal } = useAppContext();
  const [inputMode, setInputMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [style, setStyle] = useState<SummaryStyle>("executive");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [stats, setStats] = useState<DocumentStats | null>(null);
  const [providerUsed, setProviderUsed] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf" || f.name.endsWith(".docx") || f.type.startsWith("text/"));
    if (handed) {
      setFile(handed);
      setInputMode("file");
    }
  }, []);

  const handleSummarize = async () => {
    setIsLoading(true);
    setError(null);
    setNotice(null);
    setSummary(null);

    try {
      let text = "";
      if (inputMode === "file") {
        if (!file) throw new Error("Upload a PDF, Word (.docx), Excel, or text file first.");
        const extracted = await extractTextFromAnyDocument(file);
        text = extracted.fullText.trim();
        if (!text) {
          throw new Error("No embedded text found (this PDF may be scanned). Run it through OCR PDF first!");
        }
      } else {
        text = pastedText.trim();
        if (!text) throw new Error("Paste some text or notes to summarize.");
      }

      const docStats = computeDocStats(text);
      setStats(docStats);

      const styleMeta = STYLES.find((s) => s.id === style)!;
      const cloudRes = await callCloudAi({
        settings: aiSettings,
        useServerFallback: serverAiConfigured,
        systemPrompt: "You are an expert academic and office document analyst. Output clean Markdown. Be faithful to the source text.",
        prompt: `${styleMeta.promptHint}\n\nDocument content:\n${text.slice(0, 40000)}`,
      });

      if (cloudRes && cloudRes.usedCloud && cloudRes.text) {
        setSummary(cloudRes.text);
        setProviderUsed(cloudRes.providerLabel);
      } else {
        const local = localSummarize(text, style);
        setSummary(local.output);
        setProviderUsed("Built-in Local AI");
        if (cloudRes?.fallbackNotice) setNotice(cloudRes.fallbackNotice);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ToolShell tool={tool}>
      <div className="space-y-6">
        <div className="surface-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium">
              <button
                type="button"
                onClick={() => setInputMode("file")}
                className={`px-3.5 py-1.5 rounded-lg ${inputMode === "file" ? "bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}
              >
                Upload Document
              </button>
              <button
                type="button"
                onClick={() => setInputMode("text")}
                className={`px-3.5 py-1.5 rounded-lg ${inputMode === "text" ? "bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}
              >
                Paste Text / Notes
              </button>
            </div>
            <button type="button" onClick={openAiModal} className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
              <Settings2 size={14} />
              AI Provider: {aiSettings.provider === "local" ? "Built-in Local (Click to upgrade)" : aiSettings.provider}
            </button>
          </div>

          {inputMode === "file" ? (
            <FileDropzone
              files={file ? [file] : []}
              onFilesSelected={(f) => setFile(f[0])}
              onRemoveFile={() => setFile(null)}
              accept={{
                "application/pdf": [".pdf"],
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
                "text/plain": [".txt", ".md", ".csv"],
              }}
              title="Drop PDF, Word (.docx), Excel, or TXT file"
              subtitle="Extracts text privately in your browser"
            />
          ) : (
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={7}
              placeholder="Paste an article, meeting transcript, lecture notes, or report text..."
              className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          )}

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Summary Style
            </p>
            <div className="flex flex-wrap gap-2">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStyle(s.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    style === s.id
                      ? "bg-blue-600 text-white border-blue-600"
                      : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSummarize}
            disabled={isLoading || (inputMode === "file" ? !file : !pastedText.trim())}
            className="btn-primary w-full py-3"
          >
            {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Brain size={18} />}
            <span>{isLoading ? "Analyzing document..." : "Generate AI Summary"}</span>
          </button>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
        </div>

        {summary && (
          <div className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-semibold">
                  <Sparkles size={12} />
                  {providerUsed}
                </span>
                {stats && (
                  <span className="text-slate-500 dark:text-slate-400">
                    {stats.words.toLocaleString()} words · ~{stats.readingTimeMin} min read
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(summary);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="btn-secondary text-xs py-1.5"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            {notice && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                {notice}
              </div>
            )}

            <MarkdownView content={summary} />

            {stats && stats.keywords.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
                {stats.keywords.slice(0, 8).map((kw) => (
                  <span
                    key={kw}
                    className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    #{kw}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, Send, Settings2, Sparkles, Trash2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import MarkdownView from "@/components/MarkdownView";
import { useAppContext } from "@/components/AppProviders";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { extractErrorMessage } from "@/lib/format";
import { extractTextFromAnyDocument, type ExtractedDocument } from "@/lib/office-ops";
import { callCloudAi, localAnswerQuestion } from "@/lib/ai-engine";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  provider?: string;
}

const SUGGESTED_QUESTIONS = [
  "Give me a concise overview of this document.",
  "What are the most important dates, numbers, or deadlines?",
  "List the main conclusions or recommendations.",
  "What terms or concepts should I focus on studying?",
];

export default function ChatPdfPage() {
  const tool = getToolById("chat-pdf")!;
  const { aiSettings, serverAiConfigured, openAiModal } = useAppContext();
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<ExtractedDocument | null>(null);
  const [isIndexing, setIsIndexing] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadDocument = async (selected: File) => {
    setFile(selected);
    setDoc(null);
    setMessages([]);
    setError(null);
    setIsIndexing(true);
    try {
      const extracted = await extractTextFromAnyDocument(selected);
      if (!extracted.fullText.trim()) {
        throw new Error("No embedded text found in this document. Run OCR PDF first to extract text from scans.");
      }
      setDoc(extracted);
      setMessages([
        {
          role: "assistant",
          content: `Indexed **${selected.name}** (${extracted.pageCount} page${extracted.pageCount > 1 ? "s" : ""}, ${extracted.fullText.split(/\s+/).filter(Boolean).length.toLocaleString()} words). Ask me anything about it!`,
          provider: "Ready",
        },
      ]);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsIndexing(false);
    }
  };

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf" || f.name.endsWith(".docx"));
    if (handed) loadDocument(handed);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  const askQuestion = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || !doc || isThinking) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setIsThinking(true);

    try {
      const pageContext = doc.pages
        .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
        .join("\n\n")
        .slice(0, 42000);

      const cloud = await callCloudAi({
        settings: aiSettings,
        useServerFallback: serverAiConfigured,
        systemPrompt:
          "You answer questions strictly based on the provided document. Cite page numbers like (p. 2) whenever possible. Output crisp Markdown.",
        prompt: `Document:\n${pageContext}\n\nQuestion: ${q}`,
      });

      if (cloud && cloud.usedCloud && cloud.text) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: cloud.text, provider: cloud.providerLabel },
        ]);
      } else {
        const local = localAnswerQuestion(doc.pages, q);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: local.answer, provider: "Local Retrieval AI" },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: extractErrorMessage(err), provider: "Error" },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  return (
    <ToolShell tool={tool}>
      <div className="space-y-5">
        {!doc ? (
          <div className="surface-card p-6 space-y-4">
            <FileDropzone
              files={file ? [file] : []}
              onFilesSelected={(f) => loadDocument(f[0])}
              onRemoveFile={() => {
                setFile(null);
                setDoc(null);
              }}
              accept={{
                "application/pdf": [".pdf"],
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
                "text/plain": [".txt", ".md"],
              }}
              title="Upload a PDF, Word, or text document to chat with"
              subtitle="Indexed locally in your browser with page-level citations"
            />
            {isIndexing && (
              <div className="flex items-center justify-center gap-2 text-sm text-blue-600">
                <Loader2 size={16} className="animate-spin" />
                Indexing document pages...
              </div>
            )}
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}
          </div>
        ) : (
          <div className="surface-card overflow-hidden flex flex-col h-[640px]">
            {/* Top bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {file?.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {doc.pageCount} page{doc.pageCount > 1 ? "s" : ""} indexed
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={openAiModal} className="btn-secondary text-xs py-1.5 px-2.5">
                  <Settings2 size={13} />
                  {aiSettings.provider === "local" ? "Local AI" : aiSettings.provider}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    setDoc(null);
                    setMessages([]);
                  }}
                  className="btn-secondary text-xs py-1.5 px-2.5 text-rose-600 dark:text-rose-400"
                >
                  <Trash2 size={13} />
                  New Doc
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                      m.role === "user"
                        ? "bg-blue-700 text-white"
                        : "bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100"
                    }`}
                  >
                    {m.role === "assistant" && m.provider && (
                      <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400 mb-1">
                        <Sparkles size={10} />
                        {m.provider}
                      </div>
                    )}
                    {m.role === "assistant" ? (
                      <MarkdownView content={m.content} />
                    ) : (
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    )}
                  </div>
                </div>
              ))}
              {isThinking && (
                <div className="flex justify-start">
                  <div className="rounded-2xl px-4 py-3 bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-500 flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin" />
                    Searching document...
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Suggested prompts */}
            {messages.length <= 1 && (
              <div className="px-5 pb-2 flex flex-wrap gap-1.5">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => askQuestion(q)}
                    className="text-xs px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-600 dark:text-slate-300 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                askQuestion(input);
              }}
              className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question about this document..."
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={!input.trim() || isThinking}
                className="btn-primary px-4 py-2.5"
                aria-label="Send question"
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        )}
      </div>
    </ToolShell>
  );
}

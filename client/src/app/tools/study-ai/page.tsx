"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, GraduationCap, HelpCircle, Loader2, RotateCw, XCircle } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import { useAppContext } from "@/components/AppProviders";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { extractErrorMessage } from "@/lib/format";
import { extractTextFromAnyDocument } from "@/lib/office-ops";
import { callCloudAi, localGenerateStudyKit, type StudyKit } from "@/lib/ai-engine";

export default function StudyAiPage() {
  const tool = getToolById("study-ai")!;
  const { aiSettings, serverAiConfigured } = useAppContext();
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const [mode, setMode] = useState<"file" | "text">("file");
  const [kit, setKit] = useState<StudyKit | null>(null);
  const [tab, setTab] = useState<"flashcards" | "quiz" | "glossary">("flashcards");
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf" || f.name.endsWith(".docx"));
    if (handed) {
      setFile(handed);
      setMode("file");
    }
  }, []);

  const generate = async () => {
    setLoading(true);
    setError(null);
    setKit(null);
    setFlipped({});
    setAnswers({});

    try {
      let text = "";
      if (mode === "file") {
        if (!file) throw new Error("Upload lecture notes, slides, or a PDF.");
        const res = await extractTextFromAnyDocument(file);
        text = res.fullText.trim();
        if (!text) throw new Error("No embedded text found. Try OCR PDF first for scanned handouts.");
      } else {
        text = notes.trim();
        if (!text) throw new Error("Paste lecture notes or textbook content first.");
      }

      const cloud = await callCloudAi({
        settings: aiSettings,
        useServerFallback: serverAiConfigured,
        systemPrompt:
          "Return ONLY valid JSON matching: {\"flashcards\":[{\"front\":string,\"back\":string}],\"quiz\":[{\"question\":string,\"options\":[string,string,string,string],\"correctIndex\":number,\"explanation\":string}],\"glossary\":[{\"term\":string,\"definition\":string}]}. No markdown fences.",
        prompt: `Create 6 flashcards, 5 multiple-choice questions, and 6 glossary items from these study notes:\n\n${text.slice(0, 30000)}`,
      });

      if (cloud && cloud.usedCloud && cloud.text) {
        try {
          const cleaned = cloud.text.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
          const parsed = JSON.parse(cleaned) as StudyKit;
          if (Array.isArray(parsed.flashcards) && Array.isArray(parsed.quiz)) {
            setKit(parsed);
            return;
          }
        } catch {
          // Fall back gracefully to local generator
        }
      }

      setKit(localGenerateStudyKit(text));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const quizScore = kit
    ? kit.quiz.reduce((acc, q, i) => (answers[i] === q.correctIndex ? acc + 1 : acc), 0)
    : 0;

  return (
    <ToolShell tool={tool}>
      <div className="space-y-6">
        <div className="surface-card p-6 space-y-5">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium">
            <button
              type="button"
              onClick={() => setMode("file")}
              className={`px-3.5 py-1.5 rounded-lg ${mode === "file" ? "bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}
            >
              Upload Lecture PDF / DOCX
            </button>
            <button
              type="button"
              onClick={() => setMode("text")}
              className={`px-3.5 py-1.5 rounded-lg ${mode === "text" ? "bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}
            >
              Paste Study Notes
            </button>
          </div>

          {mode === "file" ? (
            <FileDropzone
              files={file ? [file] : []}
              onFilesSelected={(f) => setFile(f[0])}
              onRemoveFile={() => setFile(null)}
              accept={{
                "application/pdf": [".pdf"],
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
                "text/plain": [".txt", ".md"],
              }}
              title="Drop lecture PDF, DOCX, or TXT notes"
              subtitle="Generates flashcards, MCQ quiz & key term glossary"
            />
          ) : (
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={7}
              placeholder="Paste your chapter notes, definitions, or lecture summary..."
              className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          )}

          <button
            type="button"
            onClick={generate}
            disabled={loading || (mode === "file" ? !file : !notes.trim())}
            className="btn-primary w-full py-3"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : <GraduationCap size={18} />}
            <span>{loading ? "Building study kit..." : "Generate Flashcards, Quiz & Glossary"}</span>
          </button>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
        </div>

        {kit && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: "flashcards" as const, label: `Flashcards (${kit.flashcards.length})`, icon: RotateCw },
                { id: "quiz" as const, label: `MCQ Quiz (${kit.quiz.length})`, icon: HelpCircle },
                { id: "glossary" as const, label: `Glossary (${kit.glossary.length})`, icon: BookOpen },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${
                      tab === item.id
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Icon size={15} />
                    {item.label}
                  </button>
                );
              })}
            </div>

            {tab === "flashcards" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {kit.flashcards.length === 0 ? (
                  <p className="text-sm text-slate-500">Provide longer notes to generate richer flashcards.</p>
                ) : (
                  kit.flashcards.map((card, i) => {
                    const showBack = Boolean(flipped[i]);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setFlipped((prev) => ({ ...prev, [i]: !prev[i] }))}
                        className={`surface-card p-6 text-left min-h-[160px] flex flex-col justify-between transition-colors ${
                          showBack ? "border-emerald-400 dark:border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20" : "hover:border-blue-400"
                        }`}
                      >
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Card {i + 1} · {showBack ? "Answer" : "Question"} (click to flip)
                        </span>
                        <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                          {showBack ? card.back : card.front}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {tab === "quiz" && (
              <div className="space-y-4">
                {kit.quiz.length > 0 && Object.keys(answers).length === kit.quiz.length && (
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                    Quiz Complete! Score: {quizScore} / {kit.quiz.length}
                  </div>
                )}
                {kit.quiz.map((q, qi) => {
                  const chosen = answers[qi];
                  const answered = chosen !== undefined;
                  return (
                    <div key={qi} className="surface-card p-5 space-y-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white whitespace-pre-line">
                        {qi + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oi) => {
                          const isCorrect = oi === q.correctIndex;
                          const isChosen = oi === chosen;
                          let cls = "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60";
                          if (answered && isCorrect) {
                            cls = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200";
                          } else if (answered && isChosen && !isCorrect) {
                            cls = "border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200";
                          }
                          return (
                            <button
                              key={oi}
                              type="button"
                              onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                              className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-xs font-medium transition-colors ${cls}`}
                            >
                              <span>{opt}</span>
                              {answered && isCorrect && <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />}
                              {answered && isChosen && !isCorrect && <XCircle size={14} className="text-rose-600 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                          <strong>Context:</strong> {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === "glossary" && (
              <div className="surface-card divide-y divide-slate-200 dark:divide-slate-800">
                {kit.glossary.map((g, i) => (
                  <div key={i} className="p-4">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{g.term}</h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{g.definition}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
}

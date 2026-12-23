"use client";

import React, { useEffect, useState } from "react";
import { FileStack, Loader2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName } from "@/lib/format";
import { getPdfPageCount } from "@/lib/pdfjs";
import { mergePdfs } from "@/lib/pdf-ops";

export default function MergePage() {
  const tool = getToolById("merge")!;
  const [files, setFiles] = useState<File[]>([]);
  const [pageCounts, setPageCounts] = useState<Record<number, string>>({});
  const [outputName, setOutputName] = useState("merged-document");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; originalSize: number; pages: number } | null>(null);

  const inspectCounts = async (list: File[]) => {
    const nextMeta: Record<number, string> = {};
    for (let i = 0; i < list.length; i++) {
      try {
        const count = await getPdfPageCount(list[i]);
        nextMeta[i] = `${count} page${count === 1 ? "" : "s"}`;
      } catch {
        nextMeta[i] = "Encrypted / unreadable";
      }
    }
    setPageCounts(nextMeta);
  };

  const addFiles = (newFiles: File[]) => {
    setFiles((prev) => {
      const next = [...prev, ...newFiles];
      void inspectCounts(next);
      return next;
    });
    setError(null);
    setResult(null);
  };

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) addFiles([handed]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReorder = (from: number, to: number) => {
    setFiles((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      void inspectCounts(next);
      return next;
    });
  };

  const handleRemove = (idx: number) => {
    setFiles((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      void inspectCounts(next);
      return next;
    });
  };

  const handleMerge = async () => {
    if (files.length < 2) {
      setError("Please add at least 2 PDF files to merge.");
      return;
    }
    setIsProcessing(true);
    setProgress(5);
    setError(null);
    try {
      const bytes = await mergePdfs(files, setProgress);
      const blob = bytesToPdfBlob(bytes);
      const totalSize = files.reduce((s, f) => s + f.size, 0);
      const totalPages = await getPdfPageCount(new File([blob], "merged.pdf", { type: "application/pdf" })).catch(() => 0);
      setResult({
        blob,
        filename: `${safeFileName(outputName, "merged-document")}.pdf`,
        originalSize: totalSize,
        pages: totalPages,
      });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell tool={tool}>
      {result ? (
        <ResultCard
          currentToolId="merge"
          currentToolName="Merge PDF"
          title="PDFs Merged!"
          blob={result.blob}
          filename={result.filename}
          originalSize={result.originalSize}
          extraMeta={result.pages ? `${result.pages} total pages` : undefined}
          onReset={() => {
            setFiles([]);
            setPageCounts({});
            setResult(null);
          }}
          resetLabel="Merge more PDFs"
        />
      ) : (
        <div className="surface-card p-6 space-y-5">
          <FileDropzone
            files={files}
            onFilesSelected={addFiles}
            onRemoveFile={handleRemove}
            onReorder={handleReorder}
            multiple
            metaByIndex={pageCounts}
            title="Drop 2 or more PDFs to combine"
            subtitle="Use the arrow buttons to set the exact merge order"
          />

          {files.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end pt-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Output Filename
                <input
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>

              <button
                type="button"
                onClick={handleMerge}
                disabled={isProcessing || files.length < 2}
                className="btn-primary py-2.5 w-full"
              >
                {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <FileStack size={18} />}
                <span>{isProcessing ? `Merging (${progress}%)...` : `Merge ${files.length} PDFs`}</span>
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
        </div>
      )}
    </ToolShell>
  );
}

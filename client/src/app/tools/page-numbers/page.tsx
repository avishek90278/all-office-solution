"use client";

import React, { useEffect, useState } from "react";
import { FileDigit, Loader2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import { addPageNumbers, type PageNumberFormat, type PageNumberPosition } from "@/lib/pdf-ops";

const POSITIONS: Array<{ id: PageNumberPosition; label: string }> = [
  { id: "top-left", label: "Top Left" },
  { id: "top-center", label: "Top Center" },
  { id: "top-right", label: "Top Right" },
  { id: "bottom-left", label: "Bottom Left" },
  { id: "bottom-center", label: "Bottom Center" },
  { id: "bottom-right", label: "Bottom Right" },
];

export default function PageNumbersPage() {
  const tool = getToolById("page-numbers")!;
  const [file, setFile] = useState<File | null>(null);
  const [position, setPosition] = useState<PageNumberPosition>("bottom-center");
  const [format, setFormat] = useState<PageNumberFormat>("page-of-total");
  const [startNumber, setStartNumber] = useState(1);
  const [skipFirstPage, setSkipFirstPage] = useState(false);
  const [fontSize, setFontSize] = useState(11);
  const [color, setColor] = useState("#334155");
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) setFile(handed);
  }, []);

  const handleApply = async () => {
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    try {
      const bytes = await addPageNumbers(file, {
        position,
        format,
        startNumber,
        skipFirstPage,
        fontSize,
        margin: 22,
        color,
      });
      setResult({
        blob: bytesToPdfBlob(bytes),
        filename: `${safeFileName(stripExtension(file.name))}-numbered.pdf`,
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
          currentToolId="page-numbers"
          currentToolName="Page Numbers"
          title="Page Numbers Added!"
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
          onReset={() => {
            setFile(null);
            setResult(null);
          }}
        />
      ) : (
        <div className="surface-card p-6 space-y-5">
          <FileDropzone
            files={file ? [file] : []}
            onFilesSelected={(f) => setFile(f[0])}
            onRemoveFile={() => setFile(null)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">Position</p>
              <div className="grid grid-cols-3 gap-1.5">
                {POSITIONS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPosition(p.id)}
                    className={`px-2 py-2 rounded-xl border text-xs font-medium ${
                      position === p.id
                        ? "border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200"
                        : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Number Format
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as PageNumberFormat)}
                  className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="page-of-total">Page 1 of 10</option>
                  <option value="num-of-total">1 / 10</option>
                  <option value="page-num">Page 1</option>
                  <option value="num-only">1</option>
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="text-xs text-slate-600 dark:text-slate-400">
                  Start #
                  <input
                    type="number"
                    min={1}
                    value={startNumber}
                    onChange={(e) => setStartNumber(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 w-full px-2 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="text-xs text-slate-600 dark:text-slate-400">
                  Size
                  <input
                    type="number"
                    min={7}
                    max={24}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value) || 11)}
                    className="mt-1 w-full px-2 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="text-xs text-slate-600 dark:text-slate-400">
                  Color
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="mt-1 w-full h-8 rounded-lg border border-slate-300 dark:border-slate-700"
                  />
                </label>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={skipFirstPage}
              onChange={(e) => setSkipFirstPage(e.target.checked)}
              className="accent-amber-600"
            />
            Skip cover page (start numbering on page 2 — great for assignments &amp; theses)
          </label>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <button type="button" onClick={handleApply} disabled={!file || isProcessing} className="btn-primary w-full py-3">
            {isProcessing ? <Loader2 size={16} className="animate-spin" /> : <FileDigit size={16} />}
            Add Page Numbers &amp; Download
          </button>
        </div>
      )}
    </ToolShell>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { FileImage, Loader2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName } from "@/lib/format";
import { imagesToPdf } from "@/lib/pdf-ops";

export default function ImgToPdfPage() {
  const tool = getToolById("img-to-pdf")!;
  const [files, setFiles] = useState<File[]>([]);
  const [pageSize, setPageSize] = useState<"a4" | "letter" | "fit">("a4");
  const [orientation, setOrientation] = useState<"auto" | "portrait" | "landscape">("auto");
  const [marginPt, setMarginPt] = useState(18);
  const [outputName, setOutputName] = useState("images-to-pdf");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; originalSize: number; pages: number } | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type.startsWith("image/"));
    if (handed) setFiles([handed]);
  }, []);

  const handleConvert = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setProgress(5);
    setError(null);
    try {
      const bytes = await imagesToPdf(
        files.map((f) => ({ blob: f, name: f.name })),
        { pageSize, orientation, marginPt, jpegQuality: 0.9 },
        setProgress
      );
      setResult({
        blob: bytesToPdfBlob(bytes),
        filename: `${safeFileName(outputName, "images-to-pdf")}.pdf`,
        originalSize: files.reduce((s, f) => s + f.size, 0),
        pages: files.length,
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
          currentToolId="img-to-pdf"
          currentToolName="Images to PDF"
          title="Images Converted to PDF!"
          blob={result.blob}
          filename={result.filename}
          originalSize={result.originalSize}
          extraMeta={`${result.pages} page${result.pages === 1 ? "" : "s"} · ${pageSize.toUpperCase()}`}
          onReset={() => {
            setFiles([]);
            setResult(null);
          }}
        />
      ) : (
        <div className="surface-card p-6 space-y-5">
          <FileDropzone
            files={files}
            onFilesSelected={(incoming) => setFiles((prev) => [...prev, ...incoming])}
            onRemoveFile={(idx) => setFiles((prev) => prev.filter((_, i) => i !== idx))}
            onReorder={(from, to) =>
              setFiles((prev) => {
                const next = [...prev];
                const [item] = next.splice(from, 1);
                next.splice(to, 0, item);
                return next;
              })
            }
            multiple
            enablePaste
            accept={{ "image/*": [".jpg", ".jpeg", ".png", ".webp"] }}
            title="Drop JPG, PNG, or WebP images"
            subtitle="Reorder photos into your exact page order"
          />

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Page Size
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as "a4" | "letter" | "fit")}
                className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
                <option value="fit">Fit to Image</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Orientation
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as "auto" | "portrait" | "landscape")}
                className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="auto">Auto</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Margin (pt)
              <input
                type="number"
                min={0}
                max={72}
                value={marginPt}
                onChange={(e) => setMarginPt(Math.max(0, Math.min(72, Number(e.target.value) || 0)))}
                className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Filename
              <input
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <button
            type="button"
            onClick={handleConvert}
            disabled={files.length === 0 || isProcessing}
            className="btn-primary w-full py-3"
          >
            {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <FileImage size={18} />}
            <span>{isProcessing ? `Converting (${progress}%)...` : `Convert ${files.length || ""} Image${files.length === 1 ? "" : "s"} to PDF`}</span>
          </button>
        </div>
      )}
    </ToolShell>
  );
}

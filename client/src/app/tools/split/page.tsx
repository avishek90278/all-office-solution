"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Scissors } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import {
  bytesToPdfBlob,
  extractErrorMessage,
  parsePageRanges,
  safeFileName,
  stripExtension,
} from "@/lib/format";
import { loadPdfProxy, renderPdfPageThumbnailDataUrl } from "@/lib/pdfjs";
import { splitPdfExtract, splitPdfToZip } from "@/lib/pdf-ops";

export default function SplitPage() {
  const tool = getToolById("split")!;
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<"extract" | "zip">("extract");
  const [rangeStr, setRangeStr] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; extraMeta: string } | null>(null);

  const loadFile = async (selectedFile: File) => {
    setFile(selectedFile);
    setError(null);
    setResult(null);
    setThumbs([]);
    setSelected(new Set());
    try {
      const pdf = await loadPdfProxy(selectedFile);
      setPageCount(pdf.numPages);
      setRangeStr(pdf.numPages > 1 ? `1-${Math.min(2, pdf.numPages)}` : "1");
      const previewLimit = Math.min(pdf.numPages, 24);
      const urls: string[] = [];
      for (let i = 1; i <= previewLimit; i++) {
        urls.push(await renderPdfPageThumbnailDataUrl(pdf, i, 180));
      }
      setThumbs(urls);
      await pdf.destroy();
    } catch (err) {
      setError(extractErrorMessage(err, "Could not read PDF file."));
    }
  };

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) loadFile(handed);
  }, []);

  const toggleThumb = (idx: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      const sorted = Array.from(next).sort((a, b) => a - b);
      setRangeStr(sorted.map((n) => n + 1).join(", "));
      return next;
    });
  };

  const applyPreset = (type: "all" | "odd" | "even") => {
    const list: number[] = [];
    for (let i = 0; i < pageCount; i++) {
      if (type === "all") list.push(i);
      else if (type === "odd" && (i + 1) % 2 === 1) list.push(i);
      else if (type === "even" && (i + 1) % 2 === 0) list.push(i);
    }
    setSelected(new Set(list));
    setRangeStr(list.map((n) => n + 1).join(", "));
  };

  const handleSplit = async () => {
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    try {
      const base = safeFileName(stripExtension(file.name), "document");
      const indices =
        mode === "zip" && !rangeStr.trim()
          ? Array.from({ length: pageCount }, (_, i) => i)
          : parsePageRanges(rangeStr, pageCount, { preserveOrder: false, deduplicate: true });

      if (mode === "extract") {
        const bytes = await splitPdfExtract(file, indices);
        setResult({
          blob: bytesToPdfBlob(bytes),
          filename: `${base}-extracted.pdf`,
          extraMeta: `${indices.length} page${indices.length === 1 ? "" : "s"} extracted`,
        });
      } else {
        const zipBlob = await splitPdfToZip(file, indices);
        setResult({
          blob: zipBlob,
          filename: `${base}-split-pages.zip`,
          extraMeta: `${indices.length} PDF files in ZIP`,
        });
      }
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
          currentToolId="split"
          currentToolName="Split PDF"
          title="PDF Split Complete!"
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
          extraMeta={result.extraMeta}
          onReset={() => {
            setFile(null);
            setThumbs([]);
            setResult(null);
            setPageCount(0);
          }}
        />
      ) : (
        <div className="space-y-6">
          <div className="surface-card p-6 space-y-5">
            {!file ? (
              <FileDropzone files={[]} onFilesSelected={(f) => loadFile(f[0])} />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                    <p className="text-xs text-slate-500">{pageCount} pages total</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      setThumbs([]);
                    }}
                    className="text-xs font-medium text-rose-600 hover:underline"
                  >
                    Change file
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setMode("extract")}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                      mode === "extract"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    Extract into 1 PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("zip")}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                      mode === "zip"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    Split into Individual PDFs (ZIP)
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Pages or Ranges (e.g. 1-3, 5, 8-10)
                    </label>
                    <div className="flex gap-1.5">
                      {(["all", "odd", "even"] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => applyPreset(p)}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 capitalize"
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={rangeStr}
                    onChange={(e) => setRangeStr(e.target.value)}
                    placeholder="e.g. 1-3, 5"
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                {thumbs.length > 0 && (
                  <div>
                    <p className="text-xs text-slate-500 mb-2">
                      Click pages to select / deselect{pageCount > 24 ? " (showing first 24 previews)" : ""}:
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                      {thumbs.map((src, idx) => {
                        const isSel = selected.has(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => toggleThumb(idx)}
                            className={`relative rounded-xl border-2 overflow-hidden transition-all ${
                              isSel
                                ? "border-blue-600 ring-2 ring-blue-500/30"
                                : "border-slate-200 dark:border-slate-800 hover:border-slate-400"
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={src} alt={`Page ${idx + 1}`} className="w-full aspect-[3/4] object-contain bg-white" />
                            <div className={`py-1 text-[11px] font-semibold ${isSel ? "bg-blue-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`}>
                              Page {idx + 1}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button type="button" onClick={handleSplit} disabled={isProcessing} className="btn-primary w-full py-3">
                  {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <Scissors size={18} />}
                  <span>{isProcessing ? "Splitting PDF..." : mode === "zip" ? "Split & Download ZIP" : "Extract Selected Pages"}</span>
                </button>
              </>
            )}

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}
          </div>
        </div>
      )}
    </ToolShell>
  );
}

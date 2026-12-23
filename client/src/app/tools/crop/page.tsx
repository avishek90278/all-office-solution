"use client";

import React, { useEffect, useState } from "react";
import { Crop, Loader2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import { loadPdfProxy, renderPdfPageToCanvas } from "@/lib/pdfjs";
import { cropPdf } from "@/lib/pdf-ops";

export default function CropPage() {
  const tool = getToolById("crop")!;
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [margins, setMargins] = useState({ top: 5, right: 5, bottom: 5, left: 5 });
  const [applyToAll, setApplyToAll] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null);

  const loadFile = async (selected: File) => {
    setFile(selected);
    setError(null);
    setResult(null);
    try {
      const pdf = await loadPdfProxy(selected);
      setPageCount(pdf.numPages);
      const canvas = await renderPdfPageToCanvas(pdf, 1, { maxWidth: 680, scale: 1.3 });
      setPreviewUrl(canvas.toDataURL("image/jpeg", 0.85));
      await pdf.destroy();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) loadFile(handed);
  }, []);

  const handleCrop = async () => {
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    try {
      const bytes = await cropPdf(file, margins, applyToAll ? undefined : [0]);
      setResult({
        blob: bytesToPdfBlob(bytes),
        filename: `${safeFileName(stripExtension(file.name))}-cropped.pdf`,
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
          currentToolId="crop"
          currentToolName="Crop PDF"
          title="PDF Cropped!"
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
          extraMeta={applyToAll ? `All ${pageCount} pages` : "Page 1 only"}
          onReset={() => {
            setFile(null);
            setPreviewUrl("");
            setResult(null);
          }}
        />
      ) : !file ? (
        <div className="surface-card p-6">
          <FileDropzone files={[]} onFilesSelected={(f) => loadFile(f[0])} />
          {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 surface-card p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
            {previewUrl && (
              <div className="relative inline-block shadow-lg bg-white overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="Crop preview" className="block max-h-[540px] w-auto" />
                {/* Darkened outer margins overlay */}
                <div
                  className="pointer-events-none absolute inset-0 border-2 border-teal-500"
                  style={{
                    top: `${margins.top}%`,
                    right: `${margins.right}%`,
                    bottom: `${margins.bottom}%`,
                    left: `${margins.left}%`,
                    boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.45)",
                  }}
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-5 surface-card p-6 space-y-5 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Crop Margins (%)</h2>
            {(["top", "bottom", "left", "right"] as const).map((side) => (
              <label key={side} className="block text-xs">
                <div className="flex justify-between mb-1 capitalize text-slate-600 dark:text-slate-400">
                  <span>{side} Margin</span>
                  <span className="font-mono font-semibold">{margins[side]}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={margins[side]}
                  onChange={(e) => setMargins((prev) => ({ ...prev, [side]: Number(e.target.value) }))}
                  className="w-full accent-teal-600"
                />
              </label>
            ))}

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={applyToAll}
                onChange={(e) => setApplyToAll(e.target.checked)}
                className="accent-teal-600"
              />
              Apply crop to all {pageCount} pages
            </label>

            {error && <p className="text-xs text-rose-600">{error}</p>}

            <button type="button" onClick={handleCrop} disabled={isProcessing} className="btn-primary w-full py-3">
              {isProcessing ? <Loader2 size={16} className="animate-spin" /> : <Crop size={16} />}
              Crop &amp; Download PDF
            </button>
          </div>
        </div>
      )}
    </ToolShell>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import JSZip from "jszip";
import { Download, FolderArchive, ImageDown, Loader2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import {
  canvasToBlob,
  extractErrorMessage,
  safeFileName,
  stripExtension,
  triggerBlobDownload,
} from "@/lib/format";
import { loadPdfProxy, renderPdfPageToCanvas } from "@/lib/pdfjs";

interface RenderedPage {
  pageNumber: number;
  url: string;
  blob: Blob;
  filename: string;
}

export default function PdfToJpgPage() {
  const tool = getToolById("pdf-to-jpg")!;
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<"jpeg" | "png">("jpeg");
  const [scale, setScale] = useState(2);
  const [quality, setQuality] = useState(0.9);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rendered, setRendered] = useState<RenderedPage[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) setFile(handed);
  }, []);

  const handleConvert = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress(2);
    setError(null);
    rendered.forEach((r) => URL.revokeObjectURL(r.url));
    setRendered([]);

    try {
      const pdf = await loadPdfProxy(file);
      const base = safeFileName(stripExtension(file.name), "page");
      const ext = format === "png" ? "png" : "jpg";
      const out: RenderedPage[] = [];

      for (let i = 1; i <= pdf.numPages; i++) {
        const canvas = await renderPdfPageToCanvas(pdf, i, { scale, maxWidth: 2400 });
        const blob = await canvasToBlob(canvas, format === "png" ? "image/png" : "image/jpeg", quality);
        out.push({
          pageNumber: i,
          url: URL.createObjectURL(blob),
          blob,
          filename: `${base}_page_${String(i).padStart(3, "0")}.${ext}`,
        });
        setProgress(Math.round((i / pdf.numPages) * 100));
      }
      await pdf.destroy();
      setRendered(out);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadZip = async () => {
    if (rendered.length === 0) return;
    const zip = new JSZip();
    rendered.forEach((r) => zip.file(r.filename, r.blob));
    const blob = await zip.generateAsync({ type: "blob" });
    triggerBlobDownload(blob, `${safeFileName(stripExtension(file?.name || "pdf"))}-images.zip`);
  };

  return (
    <ToolShell tool={tool} maxWidthClass="max-w-6xl">
      <div className="space-y-6">
        <div className="surface-card p-6 space-y-5">
          <FileDropzone
            files={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0]);
              setRendered([]);
            }}
            onRemoveFile={() => {
              setFile(null);
              setRendered([]);
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Output Format
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as "jpeg" | "png")}
                className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="jpeg">JPG (Smaller Size)</option>
                <option value="png">PNG (Lossless Sharp)</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Resolution
              <select
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value={1}>Standard (1×)</option>
                <option value={1.5}>High (1.5×)</option>
                <option value={2}>Crisp (2×)</option>
                <option value={3}>Print (3×)</option>
              </select>
            </label>
            {format === "jpeg" && (
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                JPG Quality ({Math.round(quality * 100)}%)
                <input
                  type="range"
                  min={0.5}
                  max={1}
                  step={0.05}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="mt-2.5 w-full accent-sky-600"
                />
              </label>
            )}
          </div>

          <button type="button" onClick={handleConvert} disabled={!file || isProcessing} className="btn-primary w-full py-3">
            {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <ImageDown size={18} />}
            <span>{isProcessing ? `Rendering (${progress}%)...` : `Convert PDF to ${format.toUpperCase()}`}</span>
          </button>

          {error && <p className="text-xs text-rose-600">{error}</p>}
        </div>

        {rendered.length > 0 && (
          <div className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {rendered.length} page{rendered.length === 1 ? "" : "s"} rendered
              </h2>
              {rendered.length > 1 && (
                <button type="button" onClick={downloadZip} className="btn-primary text-xs py-2">
                  <FolderArchive size={14} />
                  Download All as ZIP
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {rendered.map((item) => (
                <div key={item.pageNumber} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.url} alt={`Page ${item.pageNumber}`} className="w-full h-44 object-contain bg-slate-50" />
                  <div className="p-2.5 flex items-center justify-between text-xs border-t border-slate-100 dark:border-slate-800">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Page {item.pageNumber}</span>
                    <button
                      type="button"
                      onClick={() => triggerBlobDownload(item.blob, item.filename)}
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <Download size={12} /> Save
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
}

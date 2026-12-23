"use client";

import React, { useEffect, useState } from "react";
import { FileArchive, Loader2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import {
  bytesToPdfBlob,
  canvasToBlob,
  extractErrorMessage,
  safeFileName,
  stripExtension,
} from "@/lib/format";
import { loadPdfProxy, renderPdfPageToCanvas } from "@/lib/pdfjs";
import { compressPdfStructural, imagesToPdf } from "@/lib/pdf-ops";

type Level = "lossless" | "balanced" | "strong" | "extreme";

const LEVELS: Array<{ id: Level; label: string; desc: string; scale?: number; quality?: number }> = [
  { id: "lossless", label: "Lossless Optimize", desc: "Keeps crisp selectable text & vectors; strips bloat." },
  { id: "balanced", label: "Balanced (Recommended)", desc: "Re-encodes pages at ~140 DPI · great quality & smaller size.", scale: 1.45, quality: 0.72 },
  { id: "strong", label: "Strong Compression", desc: "Re-encodes at ~110 DPI · ideal for email attachments.", scale: 1.15, quality: 0.58 },
  { id: "extreme", label: "Extreme (Smallest)", desc: "Re-encodes at ~85 DPI · smallest upload for portals.", scale: 0.9, quality: 0.44 },
];

export default function CompressPage() {
  const tool = getToolById("compress")!;
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<Level>("balanced");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; extraMeta: string } | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) setFile(handed);
  }, []);

  const handleCompress = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress(4);
    setError(null);
    try {
      const cfg = LEVELS.find((l) => l.id === level)!;
      let outputBlob: Blob;

      if (level === "lossless") {
        const bytes = await compressPdfStructural(file);
        outputBlob = bytesToPdfBlob(bytes);
        setProgress(100);
      } else {
        const pdf = await loadPdfProxy(file);
        const pageBlobs: Array<{ blob: Blob }> = [];
        for (let p = 1; p <= pdf.numPages; p++) {
          const canvas = await renderPdfPageToCanvas(pdf, p, {
            scale: cfg.scale ?? 1.4,
            maxWidth: 1600,
          });
          const jpeg = await canvasToBlob(canvas, "image/jpeg", cfg.quality ?? 0.7);
          pageBlobs.push({ blob: jpeg });
          setProgress(Math.round((p / pdf.numPages) * 85));
        }
        await pdf.destroy();

        const bytes = await imagesToPdf(
          pageBlobs,
          { pageSize: "fit", orientation: "auto", marginPt: 0, jpegQuality: 0.96 },
          (pct) => setProgress(85 + Math.round(pct * 0.15))
        );
        outputBlob = bytesToPdfBlob(bytes);

        // If rasterized version actually got bigger than structural optimization, offer the smaller one
        const structural = bytesToPdfBlob(await compressPdfStructural(file));
        if (structural.size < outputBlob.size) {
          outputBlob = structural;
        }
      }

      setResult({
        blob: outputBlob,
        filename: `${safeFileName(stripExtension(file.name))}-compressed.pdf`,
        extraMeta: cfg.label,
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
          currentToolId="compress"
          currentToolName="Compress PDF"
          title="PDF Compressed!"
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
          extraMeta={result.extraMeta}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLevel(l.id)}
                className={`text-left p-4 rounded-xl border transition-colors ${
                  level === l.id
                    ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40"
                    : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                }`}
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{l.label}</div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{l.desc}</div>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCompress}
            disabled={!file || isProcessing}
            className="btn-primary w-full py-3"
          >
            {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <FileArchive size={18} />}
            <span>{isProcessing ? `Compressing (${progress}%)...` : "Compress PDF"}</span>
          </button>

          {isProcessing && (
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-600 transition-all" style={{ width: `${progress}%` }} />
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

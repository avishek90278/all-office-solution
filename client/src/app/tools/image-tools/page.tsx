"use client";

import React, { useEffect, useState } from "react";
import { Download, Loader2, SlidersHorizontal } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import {
  calcSavingsPercent,
  canvasToBlob,
  extractErrorMessage,
  formatBytes,
  safeFileName,
  stripExtension,
  triggerBlobDownload,
} from "@/lib/format";

const PRESETS = [
  { id: "custom", label: "Custom", width: 0, height: 0, targetKb: 0 },
  { id: "portal-photo", label: "Job/Exam Photo (300×300, ≤100 KB)", width: 300, height: 300, targetKb: 95 },
  { id: "portal-sig", label: "Signature (300×80, ≤60 KB)", width: 300, height: 80, targetKb: 55 },
  { id: "passport", label: "Passport (600×600, ≤200 KB)", width: 600, height: 600, targetKb: 190 },
  { id: "hd", label: "Web HD (1280px wide)", width: 1280, height: 0, targetKb: 0 },
];

export default function ImageToolsPage() {
  const tool = getToolById("image-tools")!;
  const [file, setFile] = useState<File | null>(null);
  const [natSize, setNatSize] = useState<{ w: number; h: number } | null>(null);
  const [format, setFormat] = useState<"image/jpeg" | "image/webp" | "image/png">("image/jpeg");
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [quality, setQuality] = useState(0.82);
  const [targetKb, setTargetKb] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{ blob: Blob; url: string; filename: string; w: number; h: number } | null>(null);

  const loadFile = (f: File) => {
    setFile(f);
    setOutput(null);
    setError(null);
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      setNatSize({ w: img.naturalWidth, h: img.naturalHeight });
      setWidth(img.naturalWidth);
      setHeight(img.naturalHeight);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type.startsWith("image/"));
    if (handed) loadFile(handed);
  }, []);

  const applyPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p || !natSize) return;
    if (p.id === "custom") {
      setWidth(natSize.w);
      setHeight(natSize.h);
      setTargetKb(0);
    } else {
      setWidth(p.width);
      setHeight(p.height || Math.round((natSize.h / Math.max(1, natSize.w)) * p.width));
      setTargetKb(p.targetKb);
      if (p.targetKb > 0) setFormat("image/jpeg");
    }
  };

  const process = async () => {
    if (!file || !natSize) return;
    setIsProcessing(true);
    setError(null);
    if (output?.url) URL.revokeObjectURL(output.url);

    try {
      const srcUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not decode image."));
        el.src = srcUrl;
      });
      URL.revokeObjectURL(srcUrl);

      const outW = Math.max(16, width || natSize.w);
      const outH = Math.max(16, height || Math.round((natSize.h / Math.max(1, natSize.w)) * outW));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");
      if (format === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, outW, outH);
      }

      // Cover-crop neatly if aspect ratio changed significantly (e.g. 300x300 / 300x80 portal presets)
      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      const targetRatio = outW / Math.max(1, outH);
      if (Math.abs(imgRatio - targetRatio) > 0.08 && width > 0 && height > 0) {
        let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
        if (imgRatio > targetRatio) {
          sw = img.naturalHeight * targetRatio;
          sx = (img.naturalWidth - sw) / 2;
        } else {
          sh = img.naturalWidth / targetRatio;
          sy = (img.naturalHeight - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
      } else {
        ctx.drawImage(img, 0, 0, outW, outH);
      }

      let bestBlob: Blob;
      if (targetKb > 0 && format !== "image/png") {
        // Binary search JPEG/WebP quality to hit target KB accurately
        let lo = 0.08;
        let hi = 0.96;
        bestBlob = await canvasToBlob(canvas, format, lo);
        for (let iter = 0; iter < 8; iter++) {
          const mid = (lo + hi) / 2;
          const candidate = await canvasToBlob(canvas, format, mid);
          if (candidate.size <= targetKb * 1024) {
            bestBlob = candidate;
            lo = mid;
          } else {
            hi = mid;
          }
        }
      } else {
        bestBlob = await canvasToBlob(canvas, format, quality);
      }

      const ext = format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
      setOutput({
        blob: bestBlob,
        url: URL.createObjectURL(bestBlob),
        filename: `${safeFileName(stripExtension(file.name))}-${outW}x${outH}.${ext}`,
        w: outW,
        h: outH,
      });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell tool={tool}>
      <div className="space-y-6">
        <div className="surface-card p-6 space-y-5">
          <FileDropzone
            files={file ? [file] : []}
            onFilesSelected={(f) => loadFile(f[0])}
            onRemoveFile={() => {
              setFile(null);
              setNatSize(null);
              setOutput(null);
            }}
            enablePaste
            accept={{ "image/*": [".jpg", ".jpeg", ".png", ".webp"] }}
            title="Drop JPG, PNG, or WebP image"
            subtitle="Great for exact KB limits on job, visa, and university portals"
          />

          {natSize && (
            <>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-300"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <label className="text-slate-600 dark:text-slate-400">
                  Width (px)
                  <input
                    type="number"
                    min={16}
                    value={width}
                    onChange={(e) => setWidth(Number(e.target.value) || 0)}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="text-slate-600 dark:text-slate-400">
                  Height (px)
                  <input
                    type="number"
                    min={16}
                    value={height}
                    onChange={(e) => setHeight(Number(e.target.value) || 0)}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="text-slate-600 dark:text-slate-400">
                  Format
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as "image/jpeg" | "image/webp" | "image/png")}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="image/jpeg">JPG</option>
                    <option value="image/webp">WebP</option>
                    <option value="image/png">PNG</option>
                  </select>
                </label>
                <label className="text-slate-600 dark:text-slate-400">
                  Max KB (0 = auto)
                  <input
                    type="number"
                    min={0}
                    value={targetKb}
                    onChange={(e) => setTargetKb(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
              </div>

              {format !== "image/png" && targetKb === 0 && (
                <label className="block text-xs text-slate-600 dark:text-slate-400">
                  Quality: <span className="font-mono font-semibold">{Math.round(quality * 100)}%</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="mt-1 w-full accent-emerald-600"
                  />
                </label>
              )}

              <button type="button" onClick={process} disabled={isProcessing} className="btn-primary w-full py-3">
                {isProcessing ? <Loader2 size={16} className="animate-spin" /> : <SlidersHorizontal size={16} />}
                Compress / Resize Image
              </button>
            </>
          )}

          {error && <p className="text-xs text-rose-600">{error}</p>}
        </div>

        {output && file && (
          <div className="surface-card p-6 flex flex-col sm:flex-row items-center gap-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={output.url} alt="Processed result" className="w-40 h-40 object-contain rounded-xl border border-slate-200 dark:border-slate-800 bg-white" />
            <div className="flex-1 text-center sm:text-left space-y-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{output.filename}</h2>
              <p className="text-xs text-slate-500">
                {output.w}×{output.h} px · {formatBytes(file.size)} → <strong>{formatBytes(output.blob.size)}</strong>
                {calcSavingsPercent(file.size, output.blob.size) > 0 && (
                  <span className="ml-2 text-emerald-600 font-semibold">
                    ({calcSavingsPercent(file.size, output.blob.size)}% smaller)
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={() => triggerBlobDownload(output.blob, output.filename)}
                className="btn-primary text-sm py-2.5 mt-2"
              >
                <Download size={16} />
                Download Image
              </button>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
}

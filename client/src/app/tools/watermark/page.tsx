"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Stamp } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import { loadPdfProxy, renderPdfPageToCanvas } from "@/lib/pdfjs";
import { watermarkPdf, type WatermarkOptions } from "@/lib/pdf-ops";

export default function WatermarkPage() {
  const tool = getToolById("watermark")!;
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [mode, setMode] = useState<"text" | "image">("text");
  const [text, setText] = useState("CONFIDENTIAL");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("");
  const [color, setColor] = useState("#64748b");
  const [opacity, setOpacity] = useState(0.28);
  const [fontSize, setFontSize] = useState(44);
  const [rotation, setRotation] = useState(45);
  const [position, setPosition] = useState<WatermarkOptions["position"]>("center");
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null);

  const loadFile = async (selected: File) => {
    setFile(selected);
    setError(null);
    setResult(null);
    try {
      const pdf = await loadPdfProxy(selected);
      const canvas = await renderPdfPageToCanvas(pdf, 1, { maxWidth: 640, scale: 1.2 });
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

  const handleWatermark = async () => {
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    try {
      let imageBytes: Uint8Array | undefined;
      if (mode === "image") {
        if (!imageFile) throw new Error("Upload a logo/stamp image first.");
        imageBytes = new Uint8Array(await imageFile.arrayBuffer());
      } else if (!text.trim()) {
        throw new Error("Enter watermark text.");
      }

      const bytes = await watermarkPdf(file, {
        mode,
        text,
        imageBytes,
        imageMime: imageFile?.type,
        color,
        opacity,
        fontSize,
        rotation,
        position,
      });
      setResult({
        blob: bytesToPdfBlob(bytes),
        filename: `${safeFileName(stripExtension(file.name))}-watermarked.pdf`,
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
          currentToolId="watermark"
          currentToolName="Watermark PDF"
          title="Watermark Applied!"
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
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
                <img src={previewUrl} alt="Watermark preview" className="block max-h-[540px] w-auto" />
                <div
                  className={`pointer-events-none absolute inset-0 flex overflow-hidden p-6 ${
                    position === "top-left"
                      ? "items-start justify-start"
                      : position === "top-right"
                        ? "items-start justify-end"
                        : position === "bottom-left"
                          ? "items-end justify-start"
                          : position === "bottom-right"
                            ? "items-end justify-end"
                            : "items-center justify-center"
                  }`}
                >
                  {mode === "text" ? (
                    <span
                      style={{
                        color,
                        opacity,
                        fontSize: `${Math.max(14, fontSize * 0.65)}px`,
                        transform: `rotate(${-rotation}deg)`,
                      }}
                      className="font-bold whitespace-nowrap select-none"
                    >
                      {text || "WATERMARK"}
                    </span>
                  ) : (
                    imagePreview && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={imagePreview}
                        alt="Watermark logo"
                        style={{ opacity, transform: `rotate(${-rotation}deg)` }}
                        className="w-1/3 max-w-[180px] object-contain"
                      />
                    )
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 surface-card p-6 space-y-4 h-fit">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium">
              <button
                type="button"
                onClick={() => setMode("text")}
                className={`py-1.5 rounded-lg ${mode === "text" ? "bg-white dark:bg-slate-900 shadow-xs" : "text-slate-500"}`}
              >
                Text Stamp
              </button>
              <button
                type="button"
                onClick={() => setMode("image")}
                className={`py-1.5 rounded-lg ${mode === "image" ? "bg-white dark:bg-slate-900 shadow-xs" : "text-slate-500"}`}
              >
                Image Logo
              </button>
            </div>

            {mode === "text" ? (
              <>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Watermark Text
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Color
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="mt-1 w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                    />
                  </label>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Size ({fontSize}pt)
                    <input
                      type="range"
                      min={16}
                      max={88}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="mt-2.5 w-full accent-rose-600"
                    />
                  </label>
                </div>
              </>
            ) : (
              <label className="block py-5 px-4 text-center rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 cursor-pointer text-xs text-slate-600 dark:text-slate-300">
                {imageFile ? imageFile.name : "Click to upload PNG or JPG stamp"}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setImageFile(f);
                      setImagePreview(URL.createObjectURL(f));
                    }
                  }}
                />
              </label>
            )}

            <label className="block text-xs text-slate-600 dark:text-slate-400">
              Position
              <select
                value={position}
                onChange={(e) => setPosition(e.target.value as WatermarkOptions["position"])}
                className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="center">Center</option>
                <option value="tile">Tiled Grid (All Over)</option>
                <option value="top-left">Top Left</option>
                <option value="top-right">Top Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="bottom-right">Bottom Right</option>
              </select>
            </label>

            <label className="block text-xs text-slate-600 dark:text-slate-400">
              <div className="flex justify-between mb-1">
                <span>Opacity</span>
                <span className="font-mono">{Math.round(opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.9}
                step={0.02}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="w-full accent-rose-600"
              />
            </label>

            <label className="block text-xs text-slate-600 dark:text-slate-400">
              <div className="flex justify-between mb-1">
                <span>Rotation</span>
                <span className="font-mono">{rotation}°</span>
              </div>
              <input
                type="range"
                min={-90}
                max={90}
                value={rotation}
                onChange={(e) => setRotation(Number(e.target.value))}
                className="w-full accent-rose-600"
              />
            </label>

            {error && <p className="text-xs text-rose-600">{error}</p>}

            <button type="button" onClick={handleWatermark} disabled={isProcessing} className="btn-primary w-full py-3">
              {isProcessing ? <Loader2 size={16} className="animate-spin" /> : <Stamp size={16} />}
              Apply Watermark
            </button>
          </div>
        </div>
      )}
    </ToolShell>
  );
}

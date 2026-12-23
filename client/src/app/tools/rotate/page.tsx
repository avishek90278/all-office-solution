"use client";

import React, { useEffect, useState } from "react";
import { Loader2, RotateCcw, RotateCw } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import { loadPdfProxy, renderPdfPageThumbnailDataUrl } from "@/lib/pdfjs";
import { rotatePdf } from "@/lib/pdf-ops";

export default function RotatePage() {
  const tool = getToolById("rotate")!;
  const [file, setFile] = useState<File | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null);

  const loadFile = async (selected: File) => {
    setFile(selected);
    setError(null);
    setResult(null);
    setRotations({});
    setIsLoading(true);
    try {
      const pdf = await loadPdfProxy(selected);
      const urls: string[] = [];
      for (let i = 1; i <= Math.min(pdf.numPages, 40); i++) {
        urls.push(await renderPdfPageThumbnailDataUrl(pdf, i, 200));
      }
      setThumbs(urls);
      await pdf.destroy();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) loadFile(handed);
  }, []);

  const rotateAll = (delta: number) => {
    setRotations((prev) => {
      const next: Record<number, number> = {};
      thumbs.forEach((_, i) => {
        next[i] = ((prev[i] || 0) + delta + 3600) % 360;
      });
      return next;
    });
  };

  const rotateOne = (idx: number, delta: number) => {
    setRotations((prev) => ({
      ...prev,
      [idx]: ((prev[idx] || 0) + delta + 3600) % 360,
    }));
  };

  const save = async () => {
    if (!file) return;
    setIsSaving(true);
    setError(null);
    try {
      const bytes = await rotatePdf(file, rotations);
      setResult({
        blob: bytesToPdfBlob(bytes),
        filename: `${safeFileName(stripExtension(file.name))}-rotated.pdf`,
      });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ToolShell tool={tool} maxWidthClass="max-w-6xl">
      {result ? (
        <ResultCard
          currentToolId="rotate"
          currentToolName="Rotate PDF"
          title="PDF Rotated!"
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
          onReset={() => {
            setFile(null);
            setThumbs([]);
            setResult(null);
          }}
        />
      ) : !file ? (
        <div className="surface-card p-6">
          <FileDropzone files={[]} onFilesSelected={(f) => loadFile(f[0])} />
          {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => rotateAll(-90)} className="btn-secondary text-xs py-2">
                <RotateCcw size={14} /> Rotate All Left
              </button>
              <button type="button" onClick={() => rotateAll(90)} className="btn-secondary text-xs py-2">
                <RotateCw size={14} /> Rotate All Right
              </button>
              <button type="button" onClick={() => rotateAll(180)} className="btn-secondary text-xs py-2">
                180° All
              </button>
            </div>
            <button type="button" onClick={save} disabled={isSaving} className="btn-primary text-xs py-2 px-5">
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <RotateCw size={14} />}
              Apply &amp; Download
            </button>
          </div>

          {isLoading ? (
            <div className="surface-card py-16 text-center text-sm text-slate-500">
              <Loader2 size={24} className="animate-spin mx-auto mb-2 text-blue-600" />
              Loading previews...
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {thumbs.map((src, idx) => (
                <div key={idx} className="surface-card overflow-hidden">
                  <div className="h-44 bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`Page ${idx + 1}`}
                      className="max-h-full max-w-full object-contain shadow-xs transition-transform duration-200"
                      style={{ transform: `rotate(${rotations[idx] || 0}deg)` }}
                    />
                  </div>
                  <div className="px-2 py-2 flex items-center justify-between text-xs border-t border-slate-100 dark:border-slate-800">
                    <span className="font-medium text-slate-600 dark:text-slate-300">P.{idx + 1}</span>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => rotateOne(idx, -90)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                        <RotateCcw size={13} />
                      </button>
                      <button type="button" onClick={() => rotateOne(idx, 90)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                        <RotateCw size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && <p className="text-sm text-rose-600">{error}</p>}
        </div>
      )}
    </ToolShell>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Copy, FilePlus2, LayoutGrid, Loader2, RotateCw, Trash2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import { loadPdfProxy, renderPdfPageThumbnailDataUrl } from "@/lib/pdfjs";
import { organizePdf } from "@/lib/pdf-ops";

interface PageCard {
  uid: string;
  sourceIndex: number; // -1 for blank
  rotation: number;
  thumb: string;
  label: string;
}

export default function OrganizePage() {
  const tool = getToolById("organize")!;
  const [file, setFile] = useState<File | null>(null);
  const [cards, setCards] = useState<PageCard[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; extraMeta: string } | null>(null);

  const loadFile = async (selected: File) => {
    setFile(selected);
    setError(null);
    setResult(null);
    setIsLoading(true);
    try {
      const pdf = await loadPdfProxy(selected);
      const next: PageCard[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const thumb = i <= 40 ? await renderPdfPageThumbnailDataUrl(pdf, i, 200) : "";
        next.push({
          uid: `p-${i}-${Math.random().toString(36).slice(2, 6)}`,
          sourceIndex: i - 1,
          rotation: 0,
          thumb,
          label: `Page ${i}`,
        });
      }
      setCards(next);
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

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= cards.length) return;
    setCards((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const rotateCard = (uid: string) => {
    setCards((prev) =>
      prev.map((c) => (c.uid === uid ? { ...c, rotation: (c.rotation + 90) % 360 } : c))
    );
  };

  const duplicateCard = (idx: number) => {
    setCards((prev) => {
      const orig = prev[idx];
      const clone: PageCard = {
        ...orig,
        uid: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label: `${orig.label} (copy)`,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
  };

  const addBlank = () => {
    setCards((prev) => [
      ...prev,
      {
        uid: `blank-${Date.now()}`,
        sourceIndex: -1,
        rotation: 0,
        thumb: "",
        label: "Blank Page",
      },
    ]);
  };

  const save = async () => {
    if (!file || cards.length === 0) return;
    setIsSaving(true);
    setError(null);
    try {
      const bytes = await organizePdf(
        file,
        cards.map((c) => ({ sourceIndex: c.sourceIndex, rotation: c.rotation }))
      );
      setResult({
        blob: bytesToPdfBlob(bytes),
        filename: `${safeFileName(stripExtension(file.name))}-organized.pdf`,
        extraMeta: `${cards.length} pages`,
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
          currentToolId="organize"
          currentToolName="Organize PDF"
          title="PDF Reorganized!"
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
          extraMeta={result.extraMeta}
          onReset={() => {
            setFile(null);
            setCards([]);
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
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
              <p className="text-xs text-slate-500">{cards.length} page{cards.length === 1 ? "" : "s"} in output</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={addBlank} className="btn-secondary text-xs py-2">
                <FilePlus2 size={14} />
                Add Blank Page
              </button>
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setCards([]);
                }}
                className="btn-secondary text-xs py-2"
              >
                Change File
              </button>
              <button type="button" onClick={save} disabled={isSaving || cards.length === 0} className="btn-primary text-xs py-2 px-4">
                {isSaving ? <Loader2 size={14} className="animate-spin" /> : <LayoutGrid size={14} />}
                Save Organized PDF
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="surface-card py-16 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
              <Loader2 size={24} className="animate-spin text-blue-600" />
              Rendering page thumbnails...
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {cards.map((card, idx) => (
                <div key={card.uid} className="surface-card overflow-hidden flex flex-col">
                  <div className="relative bg-slate-100 dark:bg-slate-950 h-44 flex items-center justify-center p-2 overflow-hidden">
                    {card.sourceIndex === -1 ? (
                      <div className="w-24 h-32 bg-white border border-dashed border-slate-400 flex items-center justify-center text-[11px] text-slate-400">
                        Blank
                      </div>
                    ) : card.thumb ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={card.thumb}
                        alt={card.label}
                        className="max-h-full max-w-full object-contain shadow-xs transition-transform"
                        style={{ transform: `rotate(${card.rotation}deg)` }}
                      />
                    ) : (
                      <div className="text-xs text-slate-400">{card.label}</div>
                    )}
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-semibold">
                      #{idx + 1}
                    </span>
                  </div>
                  <div className="px-2 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate border-t border-slate-100 dark:border-slate-800 text-center">
                    {card.label}
                  </div>
                  <div className="px-1.5 py-1.5 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex gap-0.5">
                      <button type="button" disabled={idx === 0} onClick={() => move(idx, -1)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30" title="Move left">
                        <ArrowLeft size={13} />
                      </button>
                      <button type="button" disabled={idx === cards.length - 1} onClick={() => move(idx, 1)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30" title="Move right">
                        <ArrowRight size={13} />
                      </button>
                    </div>
                    <div className="flex gap-0.5">
                      <button type="button" onClick={() => rotateCard(card.uid)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700" title="Rotate 90°">
                        <RotateCw size={13} />
                      </button>
                      <button type="button" onClick={() => duplicateCard(idx)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700" title="Duplicate">
                        <Copy size={13} />
                      </button>
                      <button type="button" onClick={() => setCards((prev) => prev.filter((c) => c.uid !== card.uid))} className="p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-950 text-rose-600" title="Delete">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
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

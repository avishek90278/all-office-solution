"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eraser, Loader2, PenTool, Type, Upload } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import { loadPdfProxy, renderPdfPageToCanvas } from "@/lib/pdfjs";
import { signPdf } from "@/lib/pdf-ops";

const SIG_COLORS = ["#0f172a", "#1d4ed8", "#991b1b"];

export default function SignPage() {
  const tool = getToolById("sign")!;
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pagePreview, setPagePreview] = useState<string>("");

  // Signature creation mode
  const [sigMode, setSigMode] = useState<"draw" | "type" | "upload">("draw");
  const [sigColor, setSigColor] = useState(SIG_COLORS[0]);
  const [typedName, setTypedName] = useState("Your Name");
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const [sigPngBytes, setSigPngBytes] = useState<Uint8Array | null>(null);
  const [addDate, setAddDate] = useState(true);

  // Interactive placement on preview
  const [xPct, setXPct] = useState(0.55);
  const [yPct, setYPct] = useState(0.76);
  const [widthPct, setWidthPct] = useState(0.28);
  const [dragging, setDragging] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null);

  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pdfCacheRef = useRef<Awaited<ReturnType<typeof loadPdfProxy>> | null>(null);

  const renderPage = async (num: number) => {
    const pdf = pdfCacheRef.current;
    if (!pdf) return;
    const canvas = await renderPdfPageToCanvas(pdf, num, { maxWidth: 820, scale: 1.4 });
    setPagePreview(canvas.toDataURL("image/jpeg", 0.88));
  };

  const loadFile = async (selected: File) => {
    setFile(selected);
    setError(null);
    setResult(null);
    try {
      if (pdfCacheRef.current) await pdfCacheRef.current.destroy();
      const pdf = await loadPdfProxy(selected);
      pdfCacheRef.current = pdf;
      setPageCount(pdf.numPages);
      setPageNum(pdf.numPages);
      await renderPage(pdf.numPages);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) loadFile(handed);
    return () => {
      if (pdfCacheRef.current) {
        pdfCacheRef.current.destroy().catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Generate typed signature PNG
  useEffect(() => {
    if (sigMode !== "type") return;
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 140;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = "italic 62px 'Georgia', 'Times New Roman', serif";
    ctx.fillStyle = sigColor;
    ctx.textBaseline = "middle";
    ctx.fillText(typedName || "Signature", 18, 72);
    const dataUrl = canvas.toDataURL("image/png");
    setSigDataUrl(dataUrl);
    canvas.toBlob(async (b) => {
      if (b) setSigPngBytes(new Uint8Array(await b.arrayBuffer()));
    }, "image/png");
  }, [sigMode, typedName, sigColor]);

  // Draw canvas helpers
  const clearPad = () => {
    const c = drawCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    ctx?.clearRect(0, 0, c.width, c.height);
    setSigDataUrl(null);
    setSigPngBytes(null);
  };

  const getPadCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = drawCanvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = true;
    const ctx = drawCanvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPadCoords(e);
    ctx.strokeStyle = sigColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = drawCanvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPadCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const c = drawCanvasRef.current;
    if (!c) return;
    setSigDataUrl(c.toDataURL("image/png"));
    c.toBlob(async (b) => {
      if (b) setSigPngBytes(new Uint8Array(await b.arrayBuffer()));
    }, "image/png");
  };

  const handleUploadSig = async (f: File) => {
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = async () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d")?.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      setSigDataUrl(c.toDataURL("image/png"));
      c.toBlob(async (b) => {
        if (b) setSigPngBytes(new Uint8Array(await b.arrayBuffer()));
      }, "image/png");
    };
    img.src = url;
  };

  // Drag placement over rendered page
  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const nx = Math.max(0.02, Math.min(0.95 - widthPct, (e.clientX - rect.left) / rect.width - widthPct / 2));
      const ny = Math.max(0.02, Math.min(0.9, (e.clientY - rect.top) / rect.height - 0.04));
      setXPct(nx);
      setYPct(ny);
    };
    const onUp = () => setDragging(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging, widthPct]);

  const handleApplySign = async () => {
    if (!file || !sigPngBytes) {
      setError("Please draw, type, or upload your signature first.");
      return;
    }
    setIsProcessing(true);
    setError(null);
    try {
      const bytes = await signPdf(file, [
        {
          pageIndex: pageNum - 1,
          xPct,
          yPct,
          widthPct,
          signaturePngBytes: sigPngBytes,
          dateStamp: addDate ? new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : undefined,
        },
      ]);
      setResult({
        blob: bytesToPdfBlob(bytes),
        filename: `${safeFileName(stripExtension(file.name))}-signed.pdf`,
      });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell tool={tool} maxWidthClass="max-w-7xl">
      {result ? (
        <ResultCard
          currentToolId="sign"
          currentToolName="Sign PDF"
          title="PDF Signed!"
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
          extraMeta={`Signed on page ${pageNum}`}
          onReset={() => {
            setFile(null);
            setResult(null);
            setPagePreview("");
          }}
        />
      ) : !file ? (
        <div className="surface-card p-6">
          <FileDropzone files={[]} onFilesSelected={(f) => loadFile(f[0])} />
          {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Interactive Page Preview */}
          <div className="lg:col-span-8 surface-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Drag your signature directly onto the document
              </span>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={pageNum <= 1}
                  onClick={() => {
                    const next = pageNum - 1;
                    setPageNum(next);
                    renderPage(next);
                  }}
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="font-mono">
                  {pageNum} / {pageCount}
                </span>
                <button
                  type="button"
                  disabled={pageNum >= pageCount}
                  onClick={() => {
                    const next = pageNum + 1;
                    setPageNum(next);
                    renderPage(next);
                  }}
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-100 dark:bg-slate-950 flex justify-center">
              {pagePreview && (
                <div ref={stageRef} className="relative inline-block max-w-full shadow-lg bg-white touch-none select-none">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pagePreview} alt={`PDF Page ${pageNum}`} className="block max-h-[640px] w-auto" draggable={false} />
                  {sigDataUrl && (
                    <div
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      style={{
                        left: `${xPct * 100}%`,
                        top: `${yPct * 100}%`,
                        width: `${widthPct * 100}%`,
                      }}
                      className="absolute border-2 border-dashed border-blue-500 bg-blue-500/5 rounded cursor-move p-1"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={sigDataUrl} alt="Placed signature" className="w-full h-auto pointer-events-none" draggable={false} />
                      {addDate && (
                        <div className="text-[10px] font-sans text-slate-600 leading-none">
                          {new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Signature Studio Controls */}
          <div className="lg:col-span-4 space-y-4">
            <div className="surface-card p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Create Signature</h2>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium">
                {[
                  { id: "draw" as const, label: "Draw", icon: PenTool },
                  { id: "type" as const, label: "Type", icon: Type },
                  { id: "upload" as const, label: "Upload", icon: Upload },
                ].map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSigMode(m.id)}
                      className={`py-1.5 rounded-lg inline-flex items-center justify-center gap-1 ${
                        sigMode === m.id ? "bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white" : "text-slate-500"
                      }`}
                    >
                      <Icon size={13} />
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {sigMode !== "upload" && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500">Ink:</span>
                  {SIG_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSigColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-6 h-6 rounded-full border-2 ${sigColor === c ? "border-blue-500 scale-110" : "border-white"}`}
                      aria-label={`Ink color ${c}`}
                    />
                  ))}
                </div>
              )}

              {sigMode === "draw" && (
                <div className="space-y-2">
                  <canvas
                    ref={drawCanvasRef}
                    width={460}
                    height={160}
                    onPointerDown={startDraw}
                    onPointerMove={moveDraw}
                    onPointerUp={endDraw}
                    onPointerLeave={endDraw}
                    className="w-full h-36 rounded-xl border border-slate-300 dark:border-slate-700 bg-white touch-none cursor-crosshair"
                  />
                  <button type="button" onClick={clearPad} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600">
                    <Eraser size={12} /> Clear pad
                  </button>
                </div>
              )}

              {sigMode === "type" && (
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Type full name"
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              )}

              {sigMode === "upload" && (
                <label className="block w-full py-6 px-4 text-center rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 cursor-pointer hover:border-blue-500 text-xs text-slate-600 dark:text-slate-300">
                  Click to choose PNG or JPG signature
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadSig(f);
                    }}
                  />
                </label>
              )}

              <label className="block text-xs">
                <div className="flex justify-between mb-1 text-slate-600 dark:text-slate-400">
                  <span>Signature Size</span>
                  <span className="font-mono">{Math.round(widthPct * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.12}
                  max={0.55}
                  step={0.01}
                  value={widthPct}
                  onChange={(e) => setWidthPct(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={addDate}
                  onChange={(e) => setAddDate(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                Include today&apos;s date stamp below signature
              </label>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={isProcessing || !sigPngBytes}
                onClick={handleApplySign}
                className="btn-primary w-full py-3"
              >
                {isProcessing ? <Loader2 size={16} className="animate-spin" /> : <PenTool size={16} />}
                Apply Signature &amp; Download
              </button>
            </div>
          </div>
        </div>
      )}
    </ToolShell>
  );
}

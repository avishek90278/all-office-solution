"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Copy,
  CreditCard,
  Crop,
  Download,
  FileText,
  FolderArchive,
  Loader2,
  Plus,
  RotateCw,
  ScanText,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import JSZip from "jszip";
import ToolShell from "@/components/ToolShell";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import {
  bytesToPdfBlob,
  canvasToBlob,
  extractErrorMessage,
  safeFileName,
  triggerBlobDownload,
} from "@/lib/format";
import {
  applyScanFilter,
  defaultQuadCorners,
  detectDocumentCorners,
  fileOrBlobToCanvas,
  rotateCanvas90,
  warpPerspective,
  type Point,
  type QuadCorners,
  type ScanFilterId,
} from "@/lib/scanner-cv";
import { buildSearchablePdf, idCardPairToA4Pdf, imagesToPdf } from "@/lib/pdf-ops";

interface ScanPage {
  id: string;
  name: string;
  sourceCanvas: HTMLCanvasElement;
  corners: QuadCorners;
  filter: ScanFilterId;
  brightness: number;
  contrast: number;
  rotation: number; // quarter turns 0..3
  viewMode: "enhance" | "crop";
  outputUrl: string;
  outputBlob: Blob | null;
  sourceUrl: string;
  ocrText?: string;
}

const FILTERS: Array<{ id: ScanFilterId; label: string; hint: string }> = [
  { id: "magic", label: "Magic Color", hint: "Removes shadows & boosts ink" },
  { id: "bw", label: "B&W Crisp", hint: "Sharp printable document" },
  { id: "lighten", label: "Lighten", hint: "Clean white paper, eco-print" },
  { id: "grayscale", label: "Grayscale", hint: "Balanced neutral tones" },
  { id: "sharpen", label: "Sharpen", hint: "Crisper text edges" },
  { id: "original", label: "Original", hint: "Unfiltered camera photo" },
];

function renderProcessedPage(
  sourceCanvas: HTMLCanvasElement,
  corners: QuadCorners,
  rotation: number,
  filter: ScanFilterId,
  brightness: number,
  contrast: number
): HTMLCanvasElement {
  const rotated = rotation % 4 === 0 ? sourceCanvas : rotateCanvas90(sourceCanvas, rotation);
  const warped = warpPerspective(rotated, corners, 1800);
  return applyScanFilter(warped, filter, { brightness, contrast });
}

export default function ScannerPage() {
  const tool = getToolById("scanner")!;
  const [scanMode, setScanMode] = useState<"batch" | "idcard">("batch");
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<"a4" | "letter" | "fit">("a4");
  const [docName, setDocName] = useState("Scanned-Document");
  const [result, setResult] = useState<{ blob: Blob; filename: string; extraMeta?: string } | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrLang, setOcrLang] = useState("eng");
  const [ocrCopied, setOcrCopied] = useState(false);

  // Camera modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const [draggingCorner, setDraggingCorner] = useState<keyof QuadCorners | null>(null);

  const activePage = pages.find((p) => p.id === activeId) || pages[0] || null;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  const startCamera = useCallback(
    async (facing: "environment" | "user" = cameraFacing) => {
      setError(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access is not supported in this browser. Upload or paste photos instead.");
        }
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        streamRef.current = stream;
        setCameraFacing(facing);
        setCameraOpen(true);
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        }, 50);
      } catch (err) {
        setError(extractErrorMessage(err, "Unable to open camera. Check browser permissions or upload a photo."));
      }
    },
    [cameraFacing]
  );

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const buildPageFromBlob = useCallback(async (blob: Blob, name: string): Promise<ScanPage> => {
    const sourceCanvas = await fileOrBlobToCanvas(blob, 2000);
    const detected = detectDocumentCorners(sourceCanvas);
    const sourceUrl = sourceCanvas.toDataURL("image/jpeg", 0.85);
    const processed = renderProcessedPage(sourceCanvas, detected, 0, "magic", 0, 0);
    const outBlob = await canvasToBlob(processed, "image/jpeg", 0.88);
    const outputUrl = URL.createObjectURL(outBlob);

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      sourceCanvas,
      corners: detected,
      filter: "magic",
      brightness: 0,
      contrast: 0,
      rotation: 0,
      viewMode: "enhance",
      outputUrl,
      outputBlob: outBlob,
      sourceUrl,
    };
  }, []);

  const addFiles = useCallback(
    async (blobs: Array<{ blob: Blob; name: string }>) => {
      if (blobs.length === 0) return;
      setError(null);
      setIsProcessing(true);
      setStatusMsg(`Detecting edges & enhancing ${blobs.length} page${blobs.length > 1 ? "s" : ""}...`);
      try {
        const added: ScanPage[] = [];
        for (const item of blobs) {
          added.push(await buildPageFromBlob(item.blob, item.name));
        }
        setPages((prev) => {
          const next = scanMode === "idcard" ? [...prev, ...added].slice(0, 2) : [...prev, ...added];
          return next;
        });
        setActiveId(added[added.length - 1].id);
        setResult(null);
      } catch (err) {
        setError(extractErrorMessage(err, "Could not process image."));
      } finally {
        setIsProcessing(false);
        setStatusMsg(null);
      }
    },
    [buildPageFromBlob, scanMode]
  );

  // Consume handoff image from another tool if present
  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type.startsWith("image/"));
    if (handed) {
      addFiles([{ blob: handed, name: handed.name }]);
    }
  }, [addFiles]);

  // Clipboard paste support (Ctrl+V screenshot)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const imgs: Array<{ blob: Blob; name: string }> = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) imgs.push({ blob: f, name: `Pasted-${imgs.length + 1}.png` });
        }
      }
      if (imgs.length > 0) addFiles(imgs);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  const capturePhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
    await addFiles([{ blob, name: `Scan-${pages.length + 1}.jpg` }]);
    if (scanMode === "idcard" && pages.length >= 1) {
      stopCamera();
    }
  };

  const reprocessPage = useCallback(
    async (pageId: string, updater: (p: ScanPage) => ScanPage) => {
      let updatedTarget: ScanPage | null = null;
      setPages((prev) =>
        prev.map((p) => {
          if (p.id !== pageId) return p;
          updatedTarget = updater(p);
          return updatedTarget;
        })
      );
      if (!updatedTarget) return;
      const p: ScanPage = updatedTarget;
      try {
        const processed = renderProcessedPage(
          p.sourceCanvas,
          p.corners,
          p.rotation,
          p.filter,
          p.brightness,
          p.contrast
        );
        const blob = await canvasToBlob(processed, "image/jpeg", 0.88);
        const newUrl = URL.createObjectURL(blob);
        setPages((prev) =>
          prev.map((item) => {
            if (item.id !== pageId) return item;
            if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
            return { ...item, outputBlob: blob, outputUrl: newUrl };
          })
        );
      } catch (err) {
        setError(extractErrorMessage(err));
      }
    },
    []
  );

  // Rotate also updates sourceUrl for accurate crop overlay
  const rotateActivePage = async () => {
    if (!activePage) return;
    const nextRot = (activePage.rotation + 1) % 4;
    const rotated = rotateCanvas90(activePage.sourceCanvas, 1);
    const newCorners = detectDocumentCorners(rotated);
    const sourceUrl = rotated.toDataURL("image/jpeg", 0.85);
    const processed = renderProcessedPage(
      rotated,
      newCorners,
      0,
      activePage.filter,
      activePage.brightness,
      activePage.contrast
    );
    const blob = await canvasToBlob(processed, "image/jpeg", 0.88);
    const outputUrl = URL.createObjectURL(blob);

    setPages((prev) =>
      prev.map((item) => {
        if (item.id !== activePage.id) return item;
        if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
        return {
          ...item,
          sourceCanvas: rotated,
          sourceUrl,
          rotation: 0,
          corners: newCorners,
          outputBlob: blob,
          outputUrl,
          ocrText: undefined,
        };
      })
    );
    void nextRot;
  };

  // Dragging 4 corners on the crop canvas
  const updateCornerFromPointer = useCallback(
    (clientX: number, clientY: number, cornerKey: keyof QuadCorners) => {
      if (!cropStageRef.current || !activePage) return;
      const rect = cropStageRef.current.getBoundingClientRect();
      const nx = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width));
      const ny = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height));
      setPages((prev) =>
        prev.map((p) =>
          p.id === activePage.id
            ? { ...p, corners: { ...p.corners, [cornerKey]: { x: nx, y: ny } as Point } }
            : p
        )
      );
    },
    [activePage]
  );

  useEffect(() => {
    if (!draggingCorner) return;
    const onMove = (e: PointerEvent) => updateCornerFromPointer(e.clientX, e.clientY, draggingCorner);
    const onUp = () => setDraggingCorner(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [draggingCorner, updateCornerFromPointer]);

  const applyCropAndEnhance = async () => {
    if (!activePage) return;
    setIsProcessing(true);
    setStatusMsg("Applying perspective flatten & filter...");
    try {
      await reprocessPage(activePage.id, (p) => ({ ...p, viewMode: "enhance" }));
    } finally {
      setIsProcessing(false);
      setStatusMsg(null);
    }
  };

  const runAutoDetect = () => {
    if (!activePage) return;
    const detected = detectDocumentCorners(activePage.sourceCanvas);
    setPages((prev) =>
      prev.map((p) => (p.id === activePage.id ? { ...p, corners: detected, viewMode: "crop" } : p))
    );
  };

  const resetFullFrame = () => {
    if (!activePage) return;
    setPages((prev) =>
      prev.map((p) =>
        p.id === activePage.id ? { ...p, corners: defaultQuadCorners(0.01), viewMode: "crop" } : p
      )
    );
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const deletePage = (id: string) => {
    setPages((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      const next = prev.filter((p) => p.id !== id);
      if (activeId === id) setActiveId(next[0]?.id ?? null);
      return next;
    });
  };

  const runPageOcr = async () => {
    if (!activePage?.outputBlob) return;
    setOcrLoading(true);
    setError(null);
    try {
      const Tesseract = await import("tesseract.js");
      const worker = await Tesseract.createWorker(ocrLang);
      const { data } = await worker.recognize(activePage.outputBlob);
      await worker.terminate();
      setPages((prev) =>
        prev.map((p) => (p.id === activePage.id ? { ...p, ocrText: data.text.trim() } : p))
      );
    } catch (err) {
      setError(extractErrorMessage(err, "OCR failed. Check your connection for language model download."));
    } finally {
      setOcrLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (pages.length === 0) return;
    setIsProcessing(true);
    setError(null);
    try {
      if (scanMode === "idcard") {
        setStatusMsg("Generating printable A4 ID card sheet...");
        const front = pages[0]?.outputBlob;
        const back = pages[1]?.outputBlob || null;
        if (!front) throw new Error("Capture or upload the front side first.");
        const pdfBytes = await idCardPairToA4Pdf(front, back, { showCutGuide: true });
        setResult({
          blob: bytesToPdfBlob(pdfBytes),
          filename: `${safeFileName(docName, "ID-Card")}-A4.pdf`,
          extraMeta: back ? "Front + Back on A4" : "Single Side on A4",
        });
      } else {
        const hasOcr = pages.some((p) => Boolean(p.ocrText));
        if (hasOcr) {
          setStatusMsg("Building searchable PDF with text layer...");
          const ocrPages = [];
          for (const p of pages) {
            if (!p.outputBlob) continue;
            const jpegBytes = new Uint8Array(await p.outputBlob.arrayBuffer());
            const img = await fileOrBlobToCanvas(p.outputBlob, 1800);
            ocrPages.push({
              jpegBytes,
              width: img.width,
              height: img.height,
              fullText: p.ocrText,
            });
          }
          const pdfBytes = await buildSearchablePdf(ocrPages);
          setResult({
            blob: bytesToPdfBlob(pdfBytes),
            filename: `${safeFileName(docName, "Scanned")}-searchable.pdf`,
            extraMeta: `${pages.length} page${pages.length > 1 ? "s" : ""} · Searchable OCR`,
          });
        } else {
          setStatusMsg("Building crisp PDF document...");
          const pdfBytes = await imagesToPdf(
            pages
              .filter((p) => p.outputBlob)
              .map((p) => ({ blob: p.outputBlob!, name: p.name })),
            { pageSize, orientation: "auto", marginPt: pageSize === "fit" ? 0 : 18, jpegQuality: 0.88 }
          );
          setResult({
            blob: bytesToPdfBlob(pdfBytes),
            filename: `${safeFileName(docName, "Scanned-Document")}.pdf`,
            extraMeta: `${pages.length} page${pages.length > 1 ? "s" : ""} · ${pageSize.toUpperCase()}`,
          });
        }
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsProcessing(false);
      setStatusMsg(null);
    }
  };

  const handleExportZip = async () => {
    if (pages.length === 0) return;
    setIsProcessing(true);
    try {
      const zip = new JSZip();
      pages.forEach((p, idx) => {
        if (p.outputBlob) {
          zip.file(`${safeFileName(docName, "scan")}_page_${String(idx + 1).padStart(2, "0")}.jpg`, p.outputBlob);
        }
      });
      const blob = await zip.generateAsync({ type: "blob" });
      triggerBlobDownload(blob, `${safeFileName(docName, "scans")}.zip`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell tool={tool} maxWidthClass="max-w-7xl">
      {/* Mode switcher */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => {
              setScanMode("batch");
              setResult(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              scanMode === "batch"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <FileText size={15} />
            Document Batch Scan
          </button>
          <button
            type="button"
            onClick={() => {
              setScanMode("idcard");
              setResult(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              scanMode === "idcard"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <CreditCard size={15} />
            ID / NID Card (Front + Back A4)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple={scanMode === "batch"}
            className="hidden"
            onChange={(e) => {
              const list = Array.from(e.target.files || []);
              addFiles(list.map((f) => ({ blob: f, name: f.name })));
              e.target.value = "";
            }}
          />
          <button type="button" onClick={() => startCamera("environment")} className="btn-primary text-sm py-2">
            <Camera size={16} />
            <span>Open Camera</span>
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-secondary text-sm py-2">
            <Upload size={16} />
            <span>Upload Photo{scanMode === "batch" ? "s" : ""}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {statusMsg && (
        <div className="mb-5 flex items-center gap-2.5 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 text-sm text-blue-700 dark:text-blue-300">
          <Loader2 size={16} className="animate-spin shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {result ? (
        <ResultCard
          currentToolId="scanner"
          currentToolName="CamScanner Studio"
          title="Scan Export Ready!"
          blob={result.blob}
          filename={result.filename}
          extraMeta={result.extraMeta}
          onReset={() => setResult(null)}
          resetLabel="Back to scanner pages"
        />
      ) : pages.length === 0 ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="surface-card border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 p-12 sm:p-16 text-center cursor-pointer transition-colors"
        >
          <div className="w-16 h-16 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-4">
            {scanMode === "idcard" ? <CreditCard size={32} /> : <Camera size={32} />}
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {scanMode === "idcard"
              ? "Capture or upload Front & Back of your ID / NID Card"
              : "Scan notes, receipts, contracts, or whiteboards"}
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
            {scanMode === "idcard"
              ? "Auto-flattens perspective, removes glare & shadows, and places both sides onto one printable A4 sheet at true card scale."
              : "Automatic document edge detection, draggable 4-corner perspective warp, Magic Color shadow removal, OCR, and multi-page PDF export — or press Ctrl+V to paste a photo."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startCamera("environment");
              }}
              className="btn-primary text-sm"
            >
              <Camera size={16} />
              Launch Camera
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="btn-secondary text-sm"
            >
              <Upload size={16} />
              {scanMode === "idcard" ? "Select Front & Back" : "Select Images"}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main editor canvas */}
          <div className="lg:col-span-8 space-y-4">
            {activePage && (
              <div className="surface-card overflow-hidden">
                {/* Editor toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70">
                  <div className="inline-flex p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() =>
                        setPages((prev) =>
                          prev.map((p) => (p.id === activePage.id ? { ...p, viewMode: "enhance" } : p))
                        )
                      }
                      className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1 ${
                        activePage.viewMode === "enhance"
                          ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Sparkles size={13} />
                      Enhanced Preview
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPages((prev) =>
                          prev.map((p) => (p.id === activePage.id ? { ...p, viewMode: "crop" } : p))
                        )
                      }
                      className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1 ${
                        activePage.viewMode === "crop"
                          ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Crop size={13} />
                      Adjust 4 Corners
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {activePage.viewMode === "crop" ? (
                      <>
                        <button type="button" onClick={runAutoDetect} className="btn-secondary text-xs py-1.5 px-2.5">
                          <Wand2 size={13} />
                          Auto Detect
                        </button>
                        <button type="button" onClick={resetFullFrame} className="btn-secondary text-xs py-1.5 px-2.5">
                          Full
                        </button>
                        <button type="button" onClick={applyCropAndEnhance} className="btn-primary text-xs py-1.5 px-3">
                          <Check size={13} />
                          Apply Warp
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={rotateActivePage} className="btn-secondary text-xs py-1.5 px-2.5" title="Rotate 90°">
                          <RotateCw size={13} />
                          Rotate
                        </button>
                        {activePage.outputBlob && (
                          <button
                            type="button"
                            onClick={() =>
                              triggerBlobDownload(
                                activePage.outputBlob!,
                                `${safeFileName(docName, "scan")}-page-${pages.indexOf(activePage) + 1}.jpg`
                              )
                            }
                            className="btn-secondary text-xs py-1.5 px-2.5"
                          >
                            <Download size={13} />
                            JPG
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Viewport */}
                <div className="p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center min-h-[380px] sm:min-h-[480px]">
                  {activePage.viewMode === "crop" ? (
                    <div
                      ref={cropStageRef}
                      className="relative inline-block select-none touch-none max-w-full"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activePage.sourceUrl}
                        alt="Document corners editor"
                        className="block max-h-[520px] w-auto rounded shadow"
                        draggable={false}
                      />
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                      >
                        <polygon
                          points={`${activePage.corners.tl.x * 100},${activePage.corners.tl.y * 100} ${activePage.corners.tr.x * 100},${activePage.corners.tr.y * 100} ${activePage.corners.br.x * 100},${activePage.corners.br.y * 100} ${activePage.corners.bl.x * 100},${activePage.corners.bl.y * 100}`}
                          fill="rgba(13, 148, 136, 0.14)"
                          stroke="#0d9488"
                          strokeWidth="0.7"
                        />
                      </svg>
                      {(["tl", "tr", "br", "bl"] as const).map((key) => {
                        const pt = activePage.corners[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            onPointerDown={(e) => {
                              e.preventDefault();
                              setDraggingCorner(key);
                            }}
                            style={{
                              left: `${pt.x * 100}%`,
                              top: `${pt.y * 100}%`,
                            }}
                            className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-teal-600 border-[3px] border-white shadow-lg cursor-grab active:cursor-grabbing hover:scale-110 transition-transform"
                            aria-label={`Drag ${key.toUpperCase()} corner`}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={activePage.outputUrl}
                      alt={`Scanned page ${pages.indexOf(activePage) + 1}`}
                      className="max-h-[520px] w-auto rounded shadow-md border border-slate-200 dark:border-slate-800"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Page strip */}
            <div className="surface-card p-3">
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {pages.map((p, idx) => {
                  const isActive = p.id === activePage?.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setActiveId(p.id)}
                      className={`shrink-0 group relative w-24 rounded-xl border-2 overflow-hidden cursor-pointer transition-all ${
                        isActive
                          ? "border-teal-600 shadow-sm"
                          : "border-slate-200 dark:border-slate-800 opacity-80 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.outputUrl} alt={`Thumb ${idx + 1}`} className="w-full h-28 object-cover bg-white" />
                      <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-semibold">
                        {scanMode === "idcard" ? (idx === 0 ? "Front" : "Back") : `#${idx + 1}`}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePage(p.id);
                        }}
                        className="absolute top-1 right-1 p-1 rounded bg-rose-600 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        aria-label="Delete scanned page"
                      >
                        <Trash2 size={11} />
                      </button>
                      <div className="flex items-center justify-between bg-slate-900/70 px-1 py-0.5 text-white">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            movePage(idx, -1);
                          }}
                          className="p-0.5 disabled:opacity-30"
                          aria-label="Move left"
                        >
                          <ArrowLeft size={11} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pages.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            movePage(idx, 1);
                          }}
                          className="p-0.5 disabled:opacity-30"
                          aria-label="Move right"
                        >
                          <ArrowRight size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {(scanMode === "batch" || pages.length < 2) && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="shrink-0 w-24 h-[138px] rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-teal-600 text-xs font-medium"
                  >
                    <Plus size={20} />
                    <span>Add Page</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Controls Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            {/* Filters */}
            {activePage && (
              <div className="surface-card p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Scan Filter &amp; Enhancement
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  {FILTERS.map((f) => {
                    const active = activePage.filter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          reprocessPage(activePage.id, (p) => ({
                            ...p,
                            filter: f.id,
                            viewMode: "enhance",
                          }))
                        }
                        className={`text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                          active
                            ? "border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 font-semibold"
                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <div>{f.label}</div>
                        <div className="text-[10px] opacity-75 font-normal truncate">{f.hint}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-xs">
                    <div className="flex justify-between mb-1 text-slate-600 dark:text-slate-400">
                      <span>Brightness</span>
                      <span className="font-mono">{activePage.brightness}</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      value={activePage.brightness}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        reprocessPage(activePage.id, (p) => ({ ...p, brightness: val }));
                      }}
                      className="w-full accent-teal-600"
                    />
                  </label>
                  <label className="block text-xs">
                    <div className="flex justify-between mb-1 text-slate-600 dark:text-slate-400">
                      <span>Contrast</span>
                      <span className="font-mono">{activePage.contrast}</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      value={activePage.contrast}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        reprocessPage(activePage.id, (p) => ({ ...p, contrast: val }));
                      }}
                      className="w-full accent-teal-600"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Quick OCR */}
            {activePage && (
              <div className="surface-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ScanText size={15} className="text-amber-600" />
                    Extract Text (OCR)
                  </h2>
                  <select
                    value={ocrLang}
                    onChange={(e) => setOcrLang(e.target.value)}
                    className="text-xs px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="eng">English</option>
                    <option value="ben">Bangla (বাংলা)</option>
                    <option value="hin">Hindi</option>
                    <option value="ara">Arabic</option>
                    <option value="spa">Spanish</option>
                    <option value="fra">French</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={runPageOcr}
                  disabled={ocrLoading}
                  className="btn-secondary w-full text-xs py-2"
                >
                  {ocrLoading ? <Loader2 size={14} className="animate-spin" /> : <ScanText size={14} />}
                  {ocrLoading ? "Reading text..." : "Run OCR on This Page"}
                </button>
                {activePage.ocrText && (
                  <div className="space-y-2">
                    <textarea
                      readOnly
                      value={activePage.ocrText}
                      rows={4}
                      className="w-full p-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(activePage.ocrText || "");
                        setOcrCopied(true);
                        setTimeout(() => setOcrCopied(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400"
                    >
                      {ocrCopied ? <Check size={12} /> : <Copy size={12} />}
                      {ocrCopied ? "Copied!" : "Copy text"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Export Panel */}
            <div className="surface-card p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Export Scan
              </h2>
              <label className="block text-xs">
                <span className="text-slate-500 dark:text-slate-400">Document Name</span>
                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>

              {scanMode === "batch" && (
                <label className="block text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Page Size</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(e.target.value as "a4" | "letter" | "fit")}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="a4">A4 (Standard Print)</option>
                    <option value="letter">US Letter</option>
                    <option value="fit">Fit to Image Size</option>
                  </select>
                </label>
              )}

              <button
                type="button"
                disabled={isProcessing}
                onClick={handleExportPdf}
                className="btn-primary w-full py-2.5 text-sm"
              >
                {isProcessing ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
                {scanMode === "idcard"
                  ? "Export A4 ID Card Sheet PDF"
                  : `Export ${pages.length}-Page PDF`}
              </button>

              {pages.length > 1 && scanMode === "batch" && (
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleExportZip}
                  className="btn-secondary w-full py-2 text-xs"
                >
                  <FolderArchive size={14} />
                  Download All Pages as JPG ZIP
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Live Camera Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 text-white">
            <span className="text-sm font-semibold">
              {scanMode === "idcard"
                ? `ID Card · Capture ${pages.length === 0 ? "Front" : "Back"}`
                : `CamScanner · ${pages.length} page${pages.length === 1 ? "" : "s"} captured`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startCamera(cameraFacing === "environment" ? "user" : "environment")}
                className="px-3 py-1.5 rounded-lg bg-white/15 text-xs font-medium"
              >
                Flip Camera
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="p-1.5 rounded-lg bg-white/15"
                aria-label="Close camera"
              >
                <X size={18} />
              </button>
            </div>
          </div>
          <div className="flex-1 flex items-center justify-center overflow-hidden bg-black relative">
            <video ref={videoRef} playsInline muted className="max-w-full max-h-full object-contain" />
            <div className="pointer-events-none absolute inset-10 border-2 border-dashed border-white/50 rounded-2xl" />
          </div>
          <div className="py-5 flex items-center justify-center gap-6 bg-black/90">
            <button
              type="button"
              onClick={capturePhoto}
              className="w-16 h-16 rounded-full bg-white border-4 border-teal-500 shadow-lg active:scale-95 transition-transform"
              aria-label="Capture photo"
            />
            {pages.length > 0 && (
              <button
                type="button"
                onClick={stopCamera}
                className="px-4 py-2 rounded-full bg-teal-600 text-white text-sm font-semibold"
              >
                Done ({pages.length})
              </button>
            )}
          </div>
        </div>
      )}
    </ToolShell>
  );
}

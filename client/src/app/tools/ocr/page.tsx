"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Download, FileText, Loader2, ScanText } from "lucide-react";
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
  triggerBlobDownload,
} from "@/lib/format";
import { loadPdfProxy, renderPdfPageToCanvas } from "@/lib/pdfjs";
import { buildSearchablePdf } from "@/lib/pdf-ops";
import { pdfToEditableDocx } from "@/lib/office-ops";

const LANGUAGES = [
  { code: "eng", label: "English" },
  { code: "ben", label: "Bangla / Bengali (বাংলা)" },
  { code: "hin", label: "Hindi (हिन्दी)" },
  { code: "ara", label: "Arabic (العربية)" },
  { code: "spa", label: "Spanish" },
  { code: "fra", label: "French" },
  { code: "deu", label: "German" },
  { code: "chi_sim", label: "Chinese (Simplified)" },
  { code: "jpn", label: "Japanese" },
  { code: "por", label: "Portuguese" },
];

export default function OcrPage() {
  const tool = getToolById("ocr")!;
  const [file, setFile] = useState<File | null>(null);
  const [lang, setLang] = useState("eng");
  const [maxPages, setMaxPages] = useState(15);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pagesText, setPagesText] = useState<Array<{ pageNumber: number; text: string }>>([]);
  const [fullText, setFullText] = useState("");
  const [searchablePdf, setSearchablePdf] = useState<Blob | null>(null);
  const [copied, setCopied] = useState(false);
  const [exportedResult, setExportedResult] = useState<{ blob: Blob; filename: string } | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf" || f.type.startsWith("image/"));
    if (handed) setFile(handed);
  }, []);

  const runOcr = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress(2);
    setError(null);
    setPagesText([]);
    setFullText("");
    setSearchablePdf(null);
    setExportedResult(null);

    try {
      setStatus("Loading OCR engine...");
      const Tesseract = await import("tesseract.js");
      const worker = await Tesseract.createWorker(lang, undefined, {
        logger: (m) => {
          if (m.status === "recognizing text" && typeof m.progress === "number") {
            setStatus(`Recognizing text (${Math.round(m.progress * 100)}%)...`);
          }
        },
      });

      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const extractedPages: Array<{ pageNumber: number; text: string }> = [];
      const searchableInput: Array<{
        jpegBytes: Uint8Array;
        width: number;
        height: number;
        words?: Array<{ text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }>;
        fullText?: string;
      }> = [];

      if (isPdf) {
        const pdf = await loadPdfProxy(file);
        const total = Math.min(pdf.numPages, maxPages);
        for (let p = 1; p <= total; p++) {
          setStatus(`Rendering & scanning page ${p} of ${total}...`);
          const canvas = await renderPdfPageToCanvas(pdf, p, { scale: 1.8, maxWidth: 1650 });
          const blob = await canvasToBlob(canvas, "image/jpeg", 0.88);
          const { data } = await worker.recognize(blob);
          const pageText = (data.text || "").trim();
          extractedPages.push({ pageNumber: p, text: pageText });

          searchableInput.push({
            jpegBytes: new Uint8Array(await blob.arrayBuffer()),
            width: canvas.width,
            height: canvas.height,
            fullText: pageText,
          });
          setProgress(Math.round((p / total) * 95));
        }
        await pdf.destroy();
      } else {
        setStatus("Scanning image...");
        const url = URL.createObjectURL(file);
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not load image."));
          img.src = url;
        });
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);

        const blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
        const { data } = await worker.recognize(blob);
        const text = (data.text || "").trim();
        extractedPages.push({ pageNumber: 1, text });
        searchableInput.push({
          jpegBytes: new Uint8Array(await blob.arrayBuffer()),
          width: canvas.width,
          height: canvas.height,
          fullText: text,
        });
        setProgress(90);
      }

      await worker.terminate();
      setPagesText(extractedPages);
      setFullText(extractedPages.map((p) => (extractedPages.length > 1 ? `--- Page ${p.pageNumber} ---\n${p.text}` : p.text)).join("\n\n"));

      setStatus("Building searchable PDF layer...");
      const pdfBytes = await buildSearchablePdf(searchableInput);
      setSearchablePdf(bytesToPdfBlob(pdfBytes));
      setProgress(100);
      setStatus("Done!");
    } catch (err) {
      setError(extractErrorMessage(err, "OCR failed. Ensure your browser is online to download the language model once."));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([fullText], { type: "text/plain;charset=utf-8" });
    triggerBlobDownload(blob, `${safeFileName(stripExtension(file?.name || "ocr"))}-text.txt`);
  };

  const handleDownloadDocx = async () => {
    if (!file || pagesText.length === 0) return;
    const { blob } = await pdfToEditableDocx(file, pagesText);
    triggerBlobDownload(blob, `${safeFileName(stripExtension(file.name))}-ocr.docx`);
  };

  const handleUseSearchablePdf = () => {
    if (!searchablePdf || !file) return;
    setExportedResult({
      blob: searchablePdf,
      filename: `${safeFileName(stripExtension(file.name))}-searchable.pdf`,
    });
  };

  return (
    <ToolShell tool={tool}>
      {exportedResult ? (
        <ResultCard
          currentToolId="ocr"
          currentToolName="OCR PDF & Image"
          title="Searchable PDF Ready!"
          blob={exportedResult.blob}
          filename={exportedResult.filename}
          originalSize={file?.size}
          extraMeta={`${pagesText.length} page${pagesText.length > 1 ? "s" : ""} · ${lang.toUpperCase()}`}
          onReset={() => setExportedResult(null)}
          resetLabel="Back to extracted text"
        />
      ) : (
        <div className="space-y-6">
          <div className="surface-card p-6 space-y-5">
            <FileDropzone
              files={file ? [file] : []}
              onFilesSelected={(f) => {
                setFile(f[0]);
                setError(null);
                setFullText("");
                setPagesText([]);
              }}
              onRemoveFile={() => {
                setFile(null);
                setFullText("");
                setPagesText([]);
              }}
              enablePaste
              accept={{
                "application/pdf": [".pdf"],
                "image/*": [".png", ".jpg", ".jpeg", ".webp"],
              }}
              title="Drop a scanned PDF or image"
              subtitle="Supports PDF, JPG, PNG, WebP · English, Bangla, Hindi, Arabic & more"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Document Language
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Max PDF Pages to Scan
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={maxPages}
                  onChange={(e) => setMaxPages(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="mt-1.5 w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={runOcr}
              disabled={!file || isProcessing}
              className="btn-primary w-full py-3"
            >
              {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <ScanText size={18} />}
              <span>{isProcessing ? status || "Scanning..." : "Run OCR & Extract Text"}</span>
            </button>

            {isProcessing && (
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}
          </div>

          {fullText && (
            <div className="surface-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Extracted Text</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {pagesText.length} page{pagesText.length > 1 ? "s" : ""} · {fullText.split(/\s+/).filter(Boolean).length.toLocaleString()} words
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(fullText);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="btn-secondary text-xs py-2"
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                  <button type="button" onClick={handleDownloadTxt} className="btn-secondary text-xs py-2">
                    <Download size={14} />
                    .TXT
                  </button>
                  <button type="button" onClick={handleDownloadDocx} className="btn-secondary text-xs py-2">
                    <FileText size={14} />
                    .DOCX
                  </button>
                  {searchablePdf && (
                    <button type="button" onClick={handleUseSearchablePdf} className="btn-primary text-xs py-2">
                      <Download size={14} />
                      Searchable PDF
                    </button>
                  )}
                </div>
              </div>

              <textarea
                value={fullText}
                onChange={(e) => setFullText(e.target.value)}
                rows={12}
                className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-800 dark:text-slate-200 font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}
        </div>
      )}
    </ToolShell>
  );
}

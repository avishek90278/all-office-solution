"use client";

import React, { useEffect, useState } from "react";
import { FileOutput, Loader2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { canvasToBlob, extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import { loadPdfProxy, renderPdfPageToCanvas } from "@/lib/pdfjs";
import { pdfToEditableDocx } from "@/lib/office-ops";

export default function PdfToWordPage() {
  const tool = getToolById("pdf-to-word")!;
  const [file, setFile] = useState<File | null>(null);
  const [useOcr, setUseOcr] = useState(false);
  const [ocrLang, setOcrLang] = useState("eng");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; extraMeta: string } | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) setFile(handed);
  }, []);

  const handleConvert = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress(5);
    setError(null);
    try {
      let overridePages: Array<{ pageNumber: number; text: string }> | undefined;

      if (useOcr) {
        setStatus("Running OCR for scanned PDF...");
        const Tesseract = await import("tesseract.js");
        const worker = await Tesseract.createWorker(ocrLang);
        const pdf = await loadPdfProxy(file);
        const total = Math.min(pdf.numPages, 20);
        overridePages = [];
        for (let p = 1; p <= total; p++) {
          setStatus(`Scanning page ${p} of ${total}...`);
          const canvas = await renderPdfPageToCanvas(pdf, p, { scale: 1.7, maxWidth: 1600 });
          const blob = await canvasToBlob(canvas, "image/jpeg", 0.88);
          const { data } = await worker.recognize(blob);
          overridePages.push({ pageNumber: p, text: (data.text || "").trim() });
          setProgress(Math.round((p / total) * 85));
        }
        await pdf.destroy();
        await worker.terminate();
      } else {
        setStatus("Extracting headings & paragraphs...");
      }

      const { blob, wordCount, pageCount } = await pdfToEditableDocx(
        file,
        overridePages,
        (pct) => setProgress(useOcr ? 85 + Math.round(pct * 0.15) : pct)
      );

      setResult({
        blob,
        filename: `${safeFileName(stripExtension(file.name))}.docx`,
        extraMeta: `${pageCount} pages · ${wordCount.toLocaleString()} words`,
      });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsProcessing(false);
      setStatus("");
    }
  };

  return (
    <ToolShell tool={tool}>
      {result ? (
        <ResultCard
          currentToolId="pdf-to-word"
          currentToolName="PDF to Word"
          title="Editable Word Document Ready!"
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
            title="Drop a PDF to convert to editable Word (.docx)"
            subtitle="Preserves headings, paragraphs & page breaks"
          />

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
              <input
                type="checkbox"
                checked={useOcr}
                onChange={(e) => setUseOcr(e.target.checked)}
                className="accent-indigo-600"
              />
              Enable OCR mode (for scanned image PDFs)
            </label>
            {useOcr && (
              <select
                value={ocrLang}
                onChange={(e) => setOcrLang(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="eng">English</option>
                <option value="ben">Bangla (বাংলা)</option>
                <option value="hin">Hindi</option>
                <option value="ara">Arabic</option>
              </select>
            )}
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <button type="button" onClick={handleConvert} disabled={!file || isProcessing} className="btn-primary w-full py-3">
            {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <FileOutput size={18} />}
            <span>{isProcessing ? `${status || "Converting"} (${progress}%)` : "Convert PDF to .DOCX"}</span>
          </button>
        </div>
      )}
    </ToolShell>
  );
}

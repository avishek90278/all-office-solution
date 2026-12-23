"use client";

import React, { useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import {
  docxToHtmlAndPdf,
  markdownToHtml,
  pptxToPdf,
  renderHtmlToPdfBlob,
  spreadsheetToPdf,
} from "@/lib/office-ops";

export default function OfficeToPdfPage() {
  const tool = getToolById("office-to-pdf")!;
  const [file, setFile] = useState<File | null>(null);
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("landscape");
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; extraMeta: string } | null>(null);

  const lowerName = file?.name.toLowerCase() || "";
  const isSpreadsheet = lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls") || lowerName.endsWith(".csv");

  const handleConvert = async () => {
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    try {
      const base = safeFileName(stripExtension(file.name), "office-document");
      let blob: Blob;
      let meta = "Converted in browser";

      if (lowerName.endsWith(".docx")) {
        const res = await docxToHtmlAndPdf(file);
        blob = res.pdfBlob;
        meta = "Word (.docx) → PDF";
      } else if (isSpreadsheet) {
        const res = await spreadsheetToPdf(file, { orientation });
        blob = res.blob;
        meta = `${res.sheetNames.length} sheet${res.sheetNames.length > 1 ? "s" : ""} → PDF`;
      } else if (lowerName.endsWith(".pptx")) {
        const res = await pptxToPdf(file);
        blob = res.blob;
        meta = `${res.slideCount} slides → PDF`;
      } else if (lowerName.endsWith(".md")) {
        const html = await markdownToHtml(await file.text());
        blob = await renderHtmlToPdfBlob(html, { title: file.name });
        meta = "Markdown → PDF";
      } else if (lowerName.endsWith(".txt")) {
        const text = await file.text();
        const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        blob = await renderHtmlToPdfBlob(`<pre>${escaped}</pre>`, { title: file.name });
        meta = "Text → PDF";
      } else {
        throw new Error(
          "Please upload a modern Office format (.docx, .xlsx, .xls, .csv, .pptx, .md, or .txt). Legacy .doc/.ppt files should be re-saved as .docx/.pptx first."
        );
      }

      setResult({
        blob,
        filename: `${base}.pdf`,
        extraMeta: meta,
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
          currentToolId="office-to-pdf"
          currentToolName="Office to PDF"
          title="Converted to PDF!"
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
            onFilesSelected={(f) => {
              setFile(f[0]);
              setError(null);
            }}
            onRemoveFile={() => setFile(null)}
            accept={{
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
              "application/vnd.ms-excel": [".xls"],
              "text/csv": [".csv"],
              "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
              "text/markdown": [".md"],
              "text/plain": [".txt"],
            }}
            title="Drop Word (.docx), Excel (.xlsx/.csv), PowerPoint (.pptx), MD or TXT"
            subtitle="Pure browser conversion — no LibreOffice or server upload required"
          />

          {isSpreadsheet && (
            <div className="flex items-center gap-3 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">Sheet Orientation:</span>
              <button
                type="button"
                onClick={() => setOrientation("landscape")}
                className={`px-3 py-1.5 rounded-lg border font-medium ${orientation === "landscape" ? "border-blue-600 bg-blue-50 dark:bg-blue-950 text-blue-700" : "border-slate-200 dark:border-slate-700"}`}
              >
                Landscape (Recommended)
              </button>
              <button
                type="button"
                onClick={() => setOrientation("portrait")}
                className={`px-3 py-1.5 rounded-lg border font-medium ${orientation === "portrait" ? "border-blue-600 bg-blue-50 dark:bg-blue-950 text-blue-700" : "border-slate-200 dark:border-slate-700"}`}
              >
                Portrait
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <button type="button" onClick={handleConvert} disabled={!file || isProcessing} className="btn-primary w-full py-3">
            {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <FileSpreadsheet size={18} />}
            <span>{isProcessing ? "Converting to PDF..." : "Convert to PDF"}</span>
          </button>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Note: Word text/tables/headings, Excel multi-sheet tables, and PowerPoint slide text convert cleanly client-side. Complex PowerPoint animations/vector diagrams are simplified into structured slide decks.
          </p>
        </div>
      )}
    </ToolShell>
  );
}

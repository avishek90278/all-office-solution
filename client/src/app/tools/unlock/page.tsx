"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Unlock } from "lucide-react";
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
import { imagesToPdf, unlockPdfLossless } from "@/lib/pdf-ops";

export default function UnlockPage() {
  const tool = getToolById("unlock")!;
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [useRenderFallback, setUseRenderFallback] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; extraMeta: string } | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) setFile(handed);
  }, []);

  const handleUnlock = async () => {
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    try {
      const base = safeFileName(stripExtension(file.name), "document");
      if (!useRenderFallback) {
        const { bytes, wasEncrypted } = await unlockPdfLossless(file, password);
        setResult({
          blob: bytesToPdfBlob(bytes),
          filename: `${base}-unlocked.pdf`,
          extraMeta: wasEncrypted ? "Lossless decryption" : "File was not encrypted",
        });
      } else {
        const pdf = await loadPdfProxy(file, password);
        const blobs: Array<{ blob: Blob }> = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const canvas = await renderPdfPageToCanvas(pdf, i, { scale: 2, maxWidth: 2000 });
          blobs.push({ blob: await canvasToBlob(canvas, "image/jpeg", 0.92) });
        }
        await pdf.destroy();
        const bytes = await imagesToPdf(blobs, {
          pageSize: "fit",
          orientation: "auto",
          marginPt: 0,
          jpegQuality: 0.95,
        });
        setResult({
          blob: bytesToPdfBlob(bytes),
          filename: `${base}-unlocked.pdf`,
          extraMeta: "Unlocked via high-DPI render",
        });
      }
    } catch (err) {
      const msg = extractErrorMessage(err, "Wrong password or unsupported encryption.");
      if (/aes-128|aesv2|object stream/i.test(msg)) {
        setError(`${msg} Enable "Use high-DPI render fallback" below to unlock AES-128 / compressed PDFs.`);
        setUseRenderFallback(true);
      } else {
        setError(msg);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell tool={tool}>
      {result ? (
        <ResultCard
          currentToolId="unlock"
          currentToolName="Unlock PDF"
          title="PDF Unlocked!"
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
          extraMeta={result.extraMeta}
          onReset={() => {
            setFile(null);
            setPassword("");
            setResult(null);
          }}
        />
      ) : (
        <div className="surface-card p-6 space-y-5 max-w-2xl mx-auto">
          <FileDropzone
            files={file ? [file] : []}
            onFilesSelected={(f) => setFile(f[0])}
            onRemoveFile={() => setFile(null)}
            title="Drop a password-protected PDF"
            subtitle="Requires the valid password for files you own or are authorized to open"
          />

          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Document Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter PDF password"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={useRenderFallback}
              onChange={(e) => setUseRenderFallback(e.target.checked)}
              className="accent-emerald-600"
            />
            Use high-DPI render fallback (for legacy AES-128 or compressed object stream PDFs)
          </label>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleUnlock}
            disabled={!file || isProcessing}
            className="btn-primary w-full py-3"
          >
            {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <Unlock size={18} />}
            <span>{isProcessing ? "Decrypting PDF..." : "Unlock & Download PDF"}</span>
          </button>
        </div>
      )}
    </ToolShell>
  );
}

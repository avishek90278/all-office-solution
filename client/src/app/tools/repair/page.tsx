"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Wrench } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import { repairPdf } from "@/lib/pdf-ops";

export default function RepairPage() {
  const tool = getToolById("repair")!;
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; extraMeta: string } | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) setFile(handed);
  }, []);

  const handleRepair = async () => {
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    try {
      const { bytes, pageCount, recoveredPages } = await repairPdf(file);
      setResult({
        blob: bytesToPdfBlob(bytes),
        filename: `${safeFileName(stripExtension(file.name))}-repaired.pdf`,
        extraMeta: `Recovered ${recoveredPages}/${pageCount} pages`,
      });
    } catch (err) {
      setError(extractErrorMessage(err, "This PDF is severely corrupted and could not be recovered."));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell tool={tool}>
      {result ? (
        <ResultCard
          currentToolId="repair"
          currentToolName="Repair PDF"
          title="PDF Rebuilt & Recovered!"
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
            title="Drop a damaged or stubborn PDF"
            subtitle="Rebuilds cross-reference tables & skips unreadable objects"
          />

          <button
            type="button"
            onClick={handleRepair}
            disabled={!file || isProcessing}
            className="btn-primary w-full py-3"
          >
            {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <Wrench size={18} />}
            <span>{isProcessing ? "Rebuilding PDF structure..." : "Repair PDF"}</span>
          </button>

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

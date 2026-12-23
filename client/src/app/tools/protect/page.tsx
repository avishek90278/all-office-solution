"use client";

import React, { useEffect, useState } from "react";
import { Eye, EyeOff, FileLock2, Loader2, ShieldCheck } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import FileDropzone from "@/components/FileDropzone";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { consumeHandoffFile } from "@/lib/file-handoff";
import { bytesToPdfBlob, extractErrorMessage, safeFileName, stripExtension } from "@/lib/format";
import { protectPdf } from "@/lib/pdf-ops";

export default function ProtectPage() {
  const tool = getToolById("protect")!;
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [algo, setAlgo] = useState<"aes256" | "rc4">("aes256");
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null);

  useEffect(() => {
    const handed = consumeHandoffFile((f) => f.type === "application/pdf");
    if (handed) setFile(handed);
  }, []);

  const strength =
    password.length >= 12
      ? { label: "Strong", color: "bg-emerald-500", pct: "100%" }
      : password.length >= 7
        ? { label: "Good", color: "bg-amber-500", pct: "65%" }
        : password.length > 0
          ? { label: "Weak", color: "bg-rose-500", pct: "30%" }
          : null;

  const handleProtect = async () => {
    if (!file) return;
    if (!password) {
      setError("Please enter a password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setIsProcessing(true);
    setError(null);
    try {
      const bytes = await protectPdf(file, password, algo);
      setResult({
        blob: bytesToPdfBlob(bytes),
        filename: `${safeFileName(stripExtension(file.name))}-protected.pdf`,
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
          currentToolId="protect"
          currentToolName="Protect PDF"
          title="PDF Encrypted & Protected!"
          description={`Locked with ${algo === "aes256" ? "AES-256 (PDF 2.0 /V5 /R6)" : "RC4-128 (Legacy)"} encryption`}
          blob={result.blob}
          filename={result.filename}
          originalSize={file?.size}
          extraMeta={algo === "aes256" ? "AES-256 Encrypted" : "RC4 Legacy"}
          onReset={() => {
            setFile(null);
            setPassword("");
            setConfirmPassword("");
            setResult(null);
          }}
        />
      ) : (
        <div className="surface-card p-6 space-y-5 max-w-2xl mx-auto">
          <FileDropzone
            files={file ? [file] : []}
            onFilesSelected={(f) => setFile(f[0])}
            onRemoveFile={() => setFile(null)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Password
              <div className="relative mt-1.5">
                <input
                  type={showPwd ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter strong password"
                  className="w-full pl-3 pr-10 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  aria-label="Toggle password visibility"
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {strength && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className={`h-full ${strength.color} transition-all`} style={{ width: strength.pct }} />
                  </div>
                  <span className="text-[11px] font-semibold">{strength.label}</span>
                </div>
              )}
            </label>

            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Confirm Password
              <input
                type={showPwd ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="mt-1.5 w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <button
              type="button"
              onClick={() => setAlgo("aes256")}
              className={`text-left p-3 rounded-xl border ${algo === "aes256" ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40" : "border-slate-200 dark:border-slate-800"}`}
            >
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-600" />
                AES-256 (Recommended)
              </div>
              <p className="mt-0.5 text-slate-500">Modern PDF 2.0 standard via WebCrypto.</p>
            </button>
            <button
              type="button"
              onClick={() => setAlgo("rc4")}
              className={`text-left p-3 rounded-xl border ${algo === "rc4" ? "border-amber-600 bg-amber-50/70 dark:bg-amber-950/40" : "border-slate-200 dark:border-slate-800"}`}
            >
              <div className="font-semibold text-slate-900 dark:text-white">RC4-128 (Legacy)</div>
              <p className="mt-0.5 text-slate-500">Only for very old viewers; weaker security.</p>
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleProtect}
            disabled={!file || !password || isProcessing}
            className="btn-primary w-full py-3"
          >
            {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <FileLock2 size={18} />}
            <span>{isProcessing ? "Encrypting PDF..." : "Encrypt & Download PDF"}</span>
          </button>
        </div>
      )}
    </ToolShell>
  );
}

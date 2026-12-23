"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Download, RotateCcw } from "lucide-react";
import { calcSavingsPercent, formatBytes, triggerBlobDownload } from "@/lib/format";
import { getFollowUpTools } from "@/lib/tools";
import { recordActivity, setHandoffFile } from "@/lib/file-handoff";

interface ResultCardProps {
  currentToolId: string;
  currentToolName: string;
  title?: string;
  description?: string;
  blob: Blob;
  filename: string;
  originalSize?: number;
  extraMeta?: string;
  onReset: () => void;
  resetLabel?: string;
}

export default function ResultCard({
  currentToolId,
  currentToolName,
  title = "Your file is ready",
  description,
  blob,
  filename,
  originalSize,
  extraMeta,
  onReset,
  resetLabel = "Process another file",
}: ResultCardProps) {
  const router = useRouter();
  const savings =
    typeof originalSize === "number" && originalSize > 0
      ? calcSavingsPercent(originalSize, blob.size)
      : null;

  const followUps = getFollowUpTools(currentToolId, blob.type || "application/pdf");

  const handleDownload = () => {
    triggerBlobDownload(blob, filename);
    recordActivity({
      toolName: currentToolName,
      fileName: filename,
      outputSize: blob.size,
      href: `/tools/${currentToolId}`,
    });
  };

  const handleHandoff = (href: string) => {
    const file = new File([blob], filename, { type: blob.type || "application/pdf" });
    setHandoffFile(file);
    router.push(href);
  };

  return (
    <div className="surface-card p-6 sm:p-8 text-center max-w-2xl mx-auto">
      <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center ring-1 ring-emerald-200 dark:ring-emerald-900/60">
        <CheckCircle2 size={30} />
      </div>

      <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h2>
      <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
        {description || filename}
      </p>

      {/* Metrics row */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs font-medium">
        {typeof originalSize === "number" && originalSize > 0 && (
          <span className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            Before: {formatBytes(originalSize)}
          </span>
        )}
        <span className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
          Output: {formatBytes(blob.size)}
        </span>
        {savings !== null && savings > 0 && (
          <span className="px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
            Saved {savings}%
          </span>
        )}
        {extraMeta && (
          <span className="px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
            {extraMeta}
          </span>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={handleDownload} className="btn-primary px-6 py-3">
          <Download size={18} />
          <span>Download File</span>
        </button>
        <button type="button" onClick={onReset} className="btn-secondary py-3">
          <RotateCcw size={16} />
          <span>{resetLabel}</span>
        </button>
      </div>

      {followUps.length > 0 && (
        <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 text-left">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 text-center">
            Continue working with this file
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {followUps.map((next) => {
              const Icon = next.icon;
              return (
                <button
                  key={next.id}
                  type="button"
                  onClick={() => handleHandoff(next.href)}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 bg-slate-50 dark:bg-slate-900/60 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <Icon size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="truncate">{next.shortName}</span>
                  <ArrowRight size={11} className="shrink-0 opacity-60" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

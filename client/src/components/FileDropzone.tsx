"use client";

import React, { useCallback, useEffect } from "react";
import { useDropzone, type Accept } from "react-dropzone";
import {
  ArrowDown,
  ArrowUp,
  File as FileIcon,
  FileImage,
  FileText,
  Upload,
  X,
} from "lucide-react";
import { formatBytes } from "@/lib/format";

interface FileDropzoneProps {
  files: File[];
  onFilesSelected: (files: File[]) => void;
  onRemoveFile?: (index: number) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void;
  multiple?: boolean;
  accept?: Accept;
  title?: string;
  subtitle?: string;
  enablePaste?: boolean;
  metaByIndex?: Record<number, string>;
  compact?: boolean;
}

export default function FileDropzone({
  files,
  onFilesSelected,
  onRemoveFile,
  onReorder,
  multiple = false,
  accept = { "application/pdf": [".pdf"] },
  title = "Drop files here, or click to browse",
  subtitle = "Supports PDF files · processed locally in your browser",
  enablePaste = false,
  metaByIndex,
  compact = false,
}: FileDropzoneProps) {
  const onDrop = useCallback(
    (accepted: File[]) => {
      if (accepted.length > 0) onFilesSelected(accepted);
    },
    [onFilesSelected]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple,
    accept,
  });

  useEffect(() => {
    if (!enablePaste) return;
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const pasted: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === "file") {
          const f = item.getAsFile();
          if (f) pasted.push(f);
        }
      }
      if (pasted.length > 0) {
        onFilesSelected(multiple ? pasted : [pasted[0]]);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [enablePaste, multiple, onFilesSelected]);

  const renderIcon = (file: File) => {
    if (file.type.startsWith("image/")) {
      return <FileImage size={18} className="text-amber-600 dark:text-amber-400" />;
    }
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      return <FileText size={18} className="text-rose-600 dark:text-rose-400" />;
    }
    return <FileIcon size={18} className="text-blue-600 dark:text-blue-400" />;
  };

  return (
    <div className="space-y-4">
      <div
        {...getRootProps()}
        className={`relative rounded-2xl border-2 border-dashed transition-all cursor-pointer text-center ${
          compact ? "p-6" : "p-10 sm:p-12"
        } ${
          isDragActive
            ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 scale-[1.005]"
            : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 dark:hover:border-blue-500 hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
        }`}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center justify-center gap-3">
          <div
            className={`rounded-2xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 ring-1 ring-blue-100 dark:ring-blue-900/60 ${
              compact ? "p-2.5" : "p-3.5"
            }`}
          >
            <Upload size={compact ? 22 : 28} strokeWidth={2} />
          </div>
          <div>
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isDragActive ? "Release to add files" : title}
            </p>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {subtitle}
              {enablePaste ? " · You can also press Ctrl+V to paste" : ""}
            </p>
          </div>
        </div>
      </div>

      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, idx) => (
            <li
              key={`${file.name}-${file.size}-${idx}`}
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
                  {renderIcon(file)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {file.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatBytes(file.size)}
                    {metaByIndex?.[idx] ? ` · ${metaByIndex[idx]}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onReorder && files.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onReorder(idx, idx - 1)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      title="Move up"
                      aria-label="Move file up"
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === files.length - 1}
                      onClick={() => onReorder(idx, idx + 1)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      title="Move down"
                      aria-label="Move file down"
                    >
                      <ArrowDown size={15} />
                    </button>
                  </>
                )}
                {onRemoveFile && (
                  <button
                    type="button"
                    onClick={() => onRemoveFile(idx)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    title="Remove file"
                    aria-label="Remove file"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

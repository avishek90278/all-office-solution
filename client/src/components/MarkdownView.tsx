"use client";

import React, { useMemo } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";

interface MarkdownViewProps {
  content: string;
  className?: string;
}

export default function MarkdownView({ content, className = "" }: MarkdownViewProps) {
  const html = useMemo(() => {
    const raw = marked.parse(content || "", { async: false });
    const str = typeof raw === "string" ? raw : String(raw);
    if (typeof window === "undefined") return str;
    return DOMPurify.sanitize(str);
  }, [content]);

  return (
    <div
      className={`ao-markdown text-sm text-slate-700 dark:text-slate-200 ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

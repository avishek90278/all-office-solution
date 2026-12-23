"use client";

import React, { useMemo, useState } from "react";
import DOMPurify from "dompurify";
import { Code2, Globe, Loader2, Printer } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import ResultCard from "@/components/ResultCard";
import { getToolById } from "@/lib/tools";
import { extractErrorMessage, safeFileName } from "@/lib/format";
import { markdownToHtml, renderHtmlToPdfBlob } from "@/lib/office-ops";

const TEMPLATES: Record<string, { label: string; mode: "markdown" | "html"; content: string }> = {
  resume: {
    label: "Resume / CV",
    mode: "markdown",
    content: `# Alex Rahman
**Software Engineer & Final-Year CS Student**
Dhaka, Bangladesh · alex@example.com · github.com/alexrahman

## Education
**B.Sc. in Computer Science & Engineering** — 2023–2027
CGPA: 3.85 / 4.00 · Relevant coursework: Algorithms, DBMS, AI, Web Engineering

## Experience
### Frontend Engineering Intern — Studio Labs (Summer 2026)
- Built responsive Next.js dashboards serving 12,000+ monthly active users.
- Reduced page load time by 42% through image optimization and code splitting.

## Key Skills
- **Languages:** TypeScript, JavaScript, Python, C++
- **Tools:** React, Next.js, Node.js, PostgreSQL, Git, Docker`,
  },
  invoice: {
    label: "Invoice",
    mode: "html",
    content: `<div style="font-family:Inter,sans-serif">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1d4ed8;padding-bottom:14px;margin-bottom:20px">
    <div>
      <h1 style="margin:0;border:none;color:#1d4ed8">INVOICE</h1>
      <p style="margin:4px 0 0;color:#64748b">Invoice #INV-2026-042</p>
    </div>
    <div style="text-align:right;font-size:13px">
      <strong>AllOffice Digital Services</strong><br/>
      billing@example.com<br/>
      Date: Dec 23, 2026
    </div>
  </div>
  <p><strong>Bill To:</strong> Acme Client Ltd. · Dhaka, Bangladesh</p>
  <table>
    <thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead>
    <tbody>
      <tr><td>Web Application UI &amp; Audit</td><td>1</td><td>$800.00</td><td>$800.00</td></tr>
      <tr><td>AI Document Integration</td><td>1</td><td>$450.00</td><td>$450.00</td></tr>
      <tr><td colspan="3" style="text-align:right"><strong>Total Due</strong></td><td><strong>$1,250.00</strong></td></tr>
    </tbody>
  </table>
  <p style="font-size:12px;color:#64748b;margin-top:20px">Payment due within 14 days. Thank you for your business.</p>
</div>`,
  },
  cover: {
    label: "Assignment Cover",
    mode: "html",
    content: `<div style="text-align:center;padding:60px 24px">
  <p style="letter-spacing:2px;color:#475569;font-size:12px;text-transform:uppercase">Department of Computer Science</p>
  <h1 style="font-size:30px;margin:28px 0 10px">Term Assignment Report</h1>
  <h3 style="color:#1d4ed8;font-weight:600">Course: CSE-312 · Software Engineering</h3>
  <hr style="width:90px;margin:32px auto;border:1px solid #cbd5e1"/>
  <p style="font-size:15px"><strong>Topic:</strong> Privacy-First Browser Document Processing Architectures</p>
  <div style="margin-top:64px;text-align:left;max-width:340px;margin-left:auto;margin-right:auto;border:1px solid #e2e8f0;padding:18px;border-radius:8px;font-size:13px">
    <p><strong>Submitted By:</strong> [Student Name]</p>
    <p><strong>Student ID:</strong> [2023-1-60-XXX]</p>
    <p><strong>Submitted To:</strong> [Instructor Name]</p>
    <p style="margin:0"><strong>Date:</strong> December 23, 2026</p>
  </div>
</div>`,
  },
  minutes: {
    label: "Meeting Minutes",
    mode: "markdown",
    content: `# Team Weekly Sync — Meeting Minutes

**Date:** December 23, 2026  
**Attendees:** Product, Engineering, Design

## Agenda & Notes
- Reviewed Q1 launch checklist and mobile CamScanner feedback.
- Finalized browser-local AES-256 PDF security milestone.

## Action Items
- [ ] Run end-to-end QA on OCR Bangla & English exports
- [ ] Publish v2 release notes and update documentation

## Next Meeting
Wednesday, December 30, 2026 · 10:00 AM`,
  },
};

export default function HtmlToPdfPage() {
  const tool = getToolById("html-to-pdf")!;
  const [mode, setMode] = useState<"markdown" | "html" | "url">("markdown");
  const [content, setContent] = useState(TEMPLATES.resume.content);
  const [urlInput, setUrlInput] = useState("");
  const [title, setTitle] = useState("Document");
  const [pageSize, setPageSize] = useState<"a4" | "letter">("a4");
  const [isFetching, setIsFetching] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      if (mode === "markdown") {
        const parsed = await markdownToHtml(content);
        if (!cancelled) setPreviewHtml(typeof window !== "undefined" ? DOMPurify.sanitize(parsed) : parsed);
      } else {
        if (!cancelled) setPreviewHtml(typeof window !== "undefined" ? DOMPurify.sanitize(content) : content);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [content, mode]);

  const sanitizedPreview = useMemo(() => previewHtml, [previewHtml]);

  const fetchUrl = async () => {
    if (!urlInput.trim()) return;
    setIsFetching(true);
    setError(null);
    try {
      const res = await fetch("/api/fetch-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not fetch URL.");
      setContent(data.html);
      setMode("html");
      setTitle(safeFileName(urlInput.replace(/^https?:\/\//, ""), "webpage"));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsFetching(false);
    }
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError(null);
    try {
      const html = mode === "markdown" ? await markdownToHtml(content) : content;
      const blob = await renderHtmlToPdfBlob(html, { pageSize, title });
      setResult({
        blob,
        filename: `${safeFileName(title, "document")}.pdf`,
      });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <ToolShell tool={tool} maxWidthClass="max-w-7xl">
      {result ? (
        <ResultCard
          currentToolId="html-to-pdf"
          currentToolName="HTML & Markdown to PDF"
          title="PDF Generated!"
          blob={result.blob}
          filename={result.filename}
          onReset={() => setResult(null)}
          resetLabel="Back to editor"
        />
      ) : (
        <div className="space-y-5">
          {/* Mode + templates bar */}
          <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium">
                {([
                  { id: "markdown" as const, label: "Markdown" },
                  { id: "html" as const, label: "HTML" },
                  { id: "url" as const, label: "Web URL" },
                ]).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`px-3 py-1.5 rounded-lg ${
                      mode === m.id ? "bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white" : "text-slate-500"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(TEMPLATES).map(([key, tpl]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setMode(tpl.mode);
                      setContent(tpl.content);
                      setTitle(tpl.label);
                    }}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-600 dark:text-slate-300"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as "a4" | "letter")}
                className="text-xs px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
              </select>
              <button type="button" onClick={() => window.print()} className="btn-secondary text-xs py-2">
                <Printer size={14} /> Print
              </button>
              <button type="button" onClick={handleGenerate} disabled={isGenerating} className="btn-primary text-xs py-2 px-4">
                {isGenerating ? <Loader2 size={14} className="animate-spin" /> : <Code2 size={14} />}
                Export PDF
              </button>
            </div>
          </div>

          {mode === "url" && (
            <div className="surface-card p-4 flex flex-wrap gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/article"
                className="flex-1 min-w-[220px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button type="button" onClick={fetchUrl} disabled={isFetching || !urlInput.trim()} className="btn-primary text-sm py-2">
                {isFetching ? <Loader2 size={15} className="animate-spin" /> : <Globe size={15} />}
                Fetch Page HTML
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="surface-card p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Editor ({mode === "markdown" ? "Markdown" : "HTML"})
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-40"
                  aria-label="Document title"
                />
              </div>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={20}
                className="w-full flex-1 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="surface-card p-6 bg-white text-slate-900 overflow-auto max-h-[540px]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Live Print Preview
              </div>
              <div
                className="ao-markdown text-sm text-slate-800"
                dangerouslySetInnerHTML={{ __html: sanitizedPreview }}
              />
            </div>
          </div>
        </div>
      )}
    </ToolShell>
  );
}

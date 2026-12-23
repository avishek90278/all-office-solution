"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Clock,
  GraduationCap,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  CATEGORIES,
  TOOLS,
  TONE_STYLES,
  type ToolCategory,
} from "@/lib/tools";
import {
  clearRecentActivity,
  getRecentActivity,
  type RecentActivityItem,
} from "@/lib/file-handoff";
import { formatBytes, formatTimeAgo } from "@/lib/format";

export default function ToolDirectory() {
  const [activeCategory, setActiveCategory] = useState<ToolCategory>("all");
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<RecentActivityItem[]>([]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setRecent(getRecentActivity());
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (activeCategory !== "all" && tool.category !== activeCategory) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q) ||
        tool.tags.some((tag) => tag.includes(q))
      );
    });
  }, [activeCategory, query]);

  const handleClearHistory = () => {
    clearRecentActivity();
    setRecent([]);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Editorial Hero */}
      <section className="pt-12 sm:pt-16 pb-10 text-center max-w-3xl mx-auto">
        <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.03em] text-slate-900 dark:text-white leading-[1.1]">
          Every PDF, scan, and AI office tool — right in your browser.
        </h1>
        <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed">
          Built for students and everyday office teams. Scan documents like CamScanner, extract text with Bangla &amp; English OCR, summarize and chat with AI, sign, encrypt with AES-256, and convert Office files privately with zero uploads.
        </p>

        {/* Search input */}
        <div className="mt-7 max-w-xl mx-auto relative">
          <Search
            size={18}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a tool (e.g., CamScanner, compress, Bangla OCR, NID, quiz)..."
            className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500 transition-shadow"
            aria-label="Filter tools"
          />
        </div>

        {/* Primary actions */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link href="/tools/scanner" className="btn-primary px-5 py-2.5 text-sm">
            <Camera size={16} />
            <span>Open CamScanner</span>
          </Link>
          <Link href="/tools/summarize" className="btn-secondary px-5 py-2.5 text-sm">
            <Sparkles size={16} className="text-blue-600 dark:text-blue-400" />
            <span>AI Document Studio</span>
          </Link>
        </div>

        {/* Quiet factual strip */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
            100% browser-local privacy
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Camera size={14} className="text-teal-600 dark:text-teal-400" />
            Edge detection &amp; Magic Color
          </span>
          <span className="inline-flex items-center gap-1.5">
            <GraduationCap size={14} className="text-indigo-600 dark:text-indigo-400" />
            No login · No watermarks
          </span>
        </div>
      </section>

      {/* Quick Start Packs */}
      {!query && activeCategory === "all" && (
        <section className="mb-10 grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/tools/scanner"
            className="group surface-card p-5 flex items-start gap-4 hover:border-teal-400 dark:hover:border-teal-600 transition-colors"
          >
            <div className="p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 shrink-0">
              <Camera size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                CamScanner &amp; ID Card Sheet
                <ArrowRight size={14} className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-teal-600" />
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Snap homework, receipts, or NID front &amp; back with perspective flattening and shadow removal.
              </p>
            </div>
          </Link>

          <Link
            href="/tools/study-ai"
            className="group surface-card p-5 flex items-start gap-4 hover:border-emerald-400 dark:hover:border-emerald-600 transition-colors"
          >
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0">
              <GraduationCap size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                Student Exam Prep Kit
                <ArrowRight size={14} className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-emerald-600" />
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Convert lecture PDFs into summaries, flashcards, MCQ practice quizzes, and clean study notes.
              </p>
            </div>
          </Link>

          <Link
            href="/tools/office-to-pdf"
            className="group surface-card p-5 flex items-start gap-4 hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
          >
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
              <Sparkles size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                Daily Office Conversions
                <ArrowRight size={14} className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-blue-600" />
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Word, Excel, PowerPoint, HTML, resumes &amp; invoices converted cleanly — plus PDF back to Word.
              </p>
            </div>
          </Link>
        </section>
      )}

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 no-scrollbar">
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          const count =
            cat.id === "all"
              ? TOOLS.length
              : TOOLS.filter((t) => t.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                active
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`text-[11px] font-mono ${
                  active ? "text-slate-300 dark:text-slate-600" : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tools Grid */}
      {filteredTools.length === 0 ? (
        <div className="surface-card py-14 text-center">
          <p className="text-slate-600 dark:text-slate-300 font-medium">
            No tools matched &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveCategory("all");
            }}
            className="mt-3 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            Reset search &amp; filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredTools.map((tool) => {
            const Icon = tool.icon;
            const tone = TONE_STYLES[tool.tone];
            return (
              <Link
                key={tool.id}
                href={tool.href}
                className="group surface-card p-5 flex flex-col hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md hover:-translate-y-0.5 transition-all duration-150"
              >
                <div className="flex items-start justify-between gap-2 mb-4">
                  <div
                    className={`p-2.5 rounded-xl ring-1 ${tone.bg} ${tone.text} ${tone.ring}`}
                  >
                    <Icon size={21} strokeWidth={2} />
                  </div>
                  {tool.badge && (
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        tool.badge === "AI"
                          ? "bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/70"
                          : tool.badge === "Popular"
                            ? "bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/70"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {tool.badge}
                    </span>
                  )}
                </div>

                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                  {tool.name}
                </h3>
                <p className="mt-1.5 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-3 flex-1">
                  {tool.description}
                </p>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  <span>
                    {tool.engine === "hybrid" ? "Local + Cloud AI" : "Private · Browser"}
                  </span>
                  <ArrowRight
                    size={13}
                    className="text-blue-600 dark:text-blue-400 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
                  />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Recent Local Activity */}
      {recent.length > 0 && (
        <section className="mt-12 surface-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock size={15} className="text-slate-400" />
              Recent Activity (saved only on this device)
            </h2>
            <button
              type="button"
              onClick={handleClearHistory}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
            >
              <Trash2 size={13} />
              Clear
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {recent.slice(0, 6).map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {item.fileName}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {item.toolName} · {formatBytes(item.outputSize)}
                  </p>
                </div>
                <span className="shrink-0 text-slate-400">{formatTimeAgo(item.timestamp)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

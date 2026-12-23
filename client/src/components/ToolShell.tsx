import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Sparkles } from "lucide-react";
import { TONE_STYLES, type ToolItem } from "@/lib/tools";

interface ToolShellProps {
  tool: ToolItem;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export default function ToolShell({
  tool,
  children,
  maxWidthClass = "max-w-5xl",
}: ToolShellProps) {
  const Icon = tool.icon;
  const tone = TONE_STYLES[tool.tone];

  return (
    <main className={`${maxWidthClass} mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10`}>
      <div className="mb-7">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            <ArrowLeft size={15} />
            <span>All Tools</span>
          </Link>

          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
              tool.engine === "hybrid"
                ? "border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                : "border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {tool.engine === "hybrid" ? (
              <>
                <Sparkles size={13} />
                <span>Hybrid AI · Local or API Key</span>
              </>
            ) : (
              <>
                <ShieldCheck size={13} />
                <span>100% Private · Processed in Browser</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-start gap-4">
          <div
            className={`p-3 rounded-2xl shrink-0 ring-1 ${tone.bg} ${tone.text} ${tone.ring}`}
          >
            <Icon size={26} strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {tool.name}
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              {tool.description}
            </p>
          </div>
        </div>
      </div>

      {children}
    </main>
  );
}

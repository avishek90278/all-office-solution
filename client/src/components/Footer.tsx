import Link from "next/link";
import { Layers, ShieldCheck } from "lucide-react";

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <Link href="/" className="inline-flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-700 dark:bg-blue-600 text-white flex items-center justify-center">
                <Layers size={15} />
              </div>
              <span className="font-bold text-slate-900 dark:text-white">AllOffice Studio</span>
            </Link>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
              Modern, privacy-first PDF, CamScanner, OCR, Office conversion, and AI document workspace built for students, researchers, and daily office teams.
            </p>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <ShieldCheck size={14} />
              <span>Your documents are processed directly in your browser.</span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100 mb-3">
              Popular Tools
            </h3>
            <ul className="space-y-2 text-sm text-slate-500 dark:text-slate-400">
              <li><Link href="/tools/scanner" className="hover:text-blue-600 dark:hover:text-blue-400">CamScanner Studio</Link></li>
              <li><Link href="/tools/ocr" className="hover:text-blue-600 dark:hover:text-blue-400">OCR PDF &amp; Image</Link></li>
              <li><Link href="/tools/merge" className="hover:text-blue-600 dark:hover:text-blue-400">Merge PDF</Link></li>
              <li><Link href="/tools/compress" className="hover:text-blue-600 dark:hover:text-blue-400">Compress PDF</Link></li>
              <li><Link href="/tools/sign" className="hover:text-blue-600 dark:hover:text-blue-400">Sign PDF</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100 mb-3">
              AI &amp; Office
            </h3>
            <ul className="space-y-2 text-sm text-slate-500 dark:text-slate-400">
              <li><Link href="/tools/summarize" className="hover:text-blue-600 dark:hover:text-blue-400">AI PDF Summarizer</Link></li>
              <li><Link href="/tools/chat-pdf" className="hover:text-blue-600 dark:hover:text-blue-400">AI Chat with PDF</Link></li>
              <li><Link href="/tools/study-ai" className="hover:text-blue-600 dark:hover:text-blue-400">AI Study &amp; Quiz Kit</Link></li>
              <li><Link href="/tools/office-to-pdf" className="hover:text-blue-600 dark:hover:text-blue-400">Office to PDF</Link></li>
              <li><Link href="/tools/pdf-to-word" className="hover:text-blue-600 dark:hover:text-blue-400">PDF to Word</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400 dark:text-slate-500">
          <span>© {new Date().getFullYear()} AllOffice Studio. Built for everyday productivity.</span>
          <span>Free · Zero Watermarks · No Sign-up Required</span>
        </div>
      </div>
    </footer>
  );
}

import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <main className="max-w-lg mx-auto px-6 py-24 text-center">
      <div className="w-14 h-14 mx-auto mb-5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
        <SearchX size={28} />
      </div>
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Page not found</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        That tool or page doesn&apos;t exist. Browse all 25 working tools from the home workspace.
      </p>
      <Link href="/" className="btn-primary mt-6 inline-flex text-sm">
        <ArrowLeft size={16} />
        Back to AllOffice Studio
      </Link>
    </main>
  );
}

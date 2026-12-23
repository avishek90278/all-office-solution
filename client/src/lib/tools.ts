import {
  Brain,
  Camera,
  Code2,
  Crop,
  FileArchive,
  FileDigit,
  FileImage,
  FileLock2,
  FileOutput,
  FileSpreadsheet,
  FileStack,
  FileText,
  GraduationCap,
  ImageDown,
  LayoutGrid,
  MessageSquareText,
  PenTool,
  QrCode,
  RotateCw,
  ScanText,
  Scissors,
  Sparkles,
  Stamp,
  Unlock,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type ToolCategory =
  | "all"
  | "scan"
  | "ai"
  | "organize"
  | "edit"
  | "convert"
  | "security"
  | "utility";

export interface CategoryMeta {
  id: ToolCategory;
  label: string;
  description: string;
}

export interface ToolItem {
  id: string;
  name: string;
  shortName: string;
  description: string;
  category: Exclude<ToolCategory, "all">;
  href: string;
  icon: LucideIcon;
  tone: "blue" | "indigo" | "emerald" | "amber" | "rose" | "slate" | "teal" | "sky";
  badge?: "Popular" | "AI" | "New" | "Pro";
  engine: "local" | "hybrid";
  tags: string[];
  acceptsPdf?: boolean;
  acceptsImage?: boolean;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: "all", label: "All Tools", description: "Everything students & office teams need daily." },
  { id: "scan", label: "Scan & OCR", description: "CamScanner, perspective warp, ID card & text extraction." },
  { id: "ai", label: "AI Studio", description: "Summarize, chat, quiz, write & translate documents." },
  { id: "organize", label: "Organize", description: "Merge, split, reorder, compress & repair PDFs." },
  { id: "edit", label: "Edit & Sign", description: "Sign, rotate, crop, watermark & number pages." },
  { id: "convert", label: "Convert", description: "Office, HTML, images & PDF cross-conversions." },
  { id: "security", label: "Security", description: "AES-256 encryption & password removal." },
  { id: "utility", label: "Office Utils", description: "Image compressor & QR code generator." },
];

export const TONE_STYLES: Record<
  ToolItem["tone"],
  { bg: string; text: string; ring: string }
> = {
  blue: {
    bg: "bg-blue-50 dark:bg-blue-950/60",
    text: "text-blue-600 dark:text-blue-400",
    ring: "ring-blue-100 dark:ring-blue-900/50",
  },
  indigo: {
    bg: "bg-indigo-50 dark:bg-indigo-950/60",
    text: "text-indigo-600 dark:text-indigo-400",
    ring: "ring-indigo-100 dark:ring-indigo-900/50",
  },
  emerald: {
    bg: "bg-emerald-50 dark:bg-emerald-950/60",
    text: "text-emerald-600 dark:text-emerald-400",
    ring: "ring-emerald-100 dark:ring-emerald-900/50",
  },
  amber: {
    bg: "bg-amber-50 dark:bg-amber-950/60",
    text: "text-amber-600 dark:text-amber-400",
    ring: "ring-amber-100 dark:ring-amber-900/50",
  },
  rose: {
    bg: "bg-rose-50 dark:bg-rose-950/60",
    text: "text-rose-600 dark:text-rose-400",
    ring: "ring-rose-100 dark:ring-rose-900/50",
  },
  slate: {
    bg: "bg-slate-100 dark:bg-slate-800/80",
    text: "text-slate-700 dark:text-slate-300",
    ring: "ring-slate-200 dark:ring-slate-700/60",
  },
  teal: {
    bg: "bg-teal-50 dark:bg-teal-950/60",
    text: "text-teal-600 dark:text-teal-400",
    ring: "ring-teal-100 dark:ring-teal-900/50",
  },
  sky: {
    bg: "bg-sky-50 dark:bg-sky-950/60",
    text: "text-sky-600 dark:text-sky-400",
    ring: "ring-sky-100 dark:ring-sky-900/50",
  },
};

export const TOOLS: ToolItem[] = [
  // Scan & OCR
  {
    id: "scanner",
    name: "CamScanner Studio",
    shortName: "CamScanner",
    description: "Scan docs with camera or photos, auto-detect edges, warp perspective, apply Magic Color & export PDF or ID sheet.",
    category: "scan",
    href: "/tools/scanner",
    icon: Camera,
    tone: "teal",
    badge: "Popular",
    engine: "local",
    tags: ["scan", "camscanner", "camera", "document", "nid", "id card", "perspective", "receipt", "homework", "notes"],
    acceptsImage: true,
  },
  {
    id: "ocr",
    name: "OCR PDF & Image",
    shortName: "OCR",
    description: "Extract editable text from scanned PDFs and photos in English, Bangla, Hindi, Arabic & more — or export searchable PDF.",
    category: "scan",
    href: "/tools/ocr",
    icon: ScanText,
    tone: "amber",
    badge: "Popular",
    engine: "local",
    tags: ["ocr", "text", "extract", "scanned", "bangla", "bengali", "searchable pdf", "tesseract", "handwriting"],
    acceptsPdf: true,
    acceptsImage: true,
  },

  // AI Studio
  {
    id: "summarize",
    name: "AI PDF Summarizer",
    shortName: "Summarize",
    description: "Turn long PDFs, DOCX files, or notes into executive summaries, bullet points, takeaways & action items.",
    category: "ai",
    href: "/tools/summarize",
    icon: Brain,
    tone: "indigo",
    badge: "AI",
    engine: "hybrid",
    tags: ["ai", "summary", "summarize", "notes", "thesis", "report", "tldr", "gemini", "openai"],
    acceptsPdf: true,
  },
  {
    id: "chat-pdf",
    name: "AI Chat with PDF",
    shortName: "Chat PDF",
    description: "Ask questions about any PDF or Word document and receive grounded answers with page citations.",
    category: "ai",
    href: "/tools/chat-pdf",
    icon: MessageSquareText,
    tone: "blue",
    badge: "AI",
    engine: "hybrid",
    tags: ["ai", "chat", "qa", "ask", "question", "citation", "research", "paper"],
    acceptsPdf: true,
  },
  {
    id: "study-ai",
    name: "AI Study & Quiz Kit",
    shortName: "Study Kit",
    description: "Generate interactive flashcards, multiple-choice quizzes & glossaries straight from lecture slides or notes.",
    category: "ai",
    href: "/tools/study-ai",
    icon: GraduationCap,
    tone: "emerald",
    badge: "New",
    engine: "hybrid",
    tags: ["student", "study", "flashcard", "quiz", "mcq", "exam", "revision", "glossary", "ai"],
    acceptsPdf: true,
  },
  {
    id: "ai-writer",
    name: "AI Office Writer",
    shortName: "AI Writer",
    description: "Draft emails, cover letters, meeting minutes & assignment outlines — polish grammar or translate English ↔ Bangla.",
    category: "ai",
    href: "/tools/ai-writer",
    icon: Sparkles,
    tone: "sky",
    badge: "AI",
    engine: "hybrid",
    tags: ["write", "email", "cover letter", "grammar", "translate", "bangla", "meeting minutes", "office", "resume"],
  },

  // Organize
  {
    id: "merge",
    name: "Merge PDF",
    shortName: "Merge",
    description: "Combine multiple PDFs into one file. Drag to reorder documents and inspect page counts before merging.",
    category: "organize",
    href: "/tools/merge",
    icon: FileStack,
    tone: "rose",
    badge: "Popular",
    engine: "local",
    tags: ["merge", "combine", "join", "pdf"],
    acceptsPdf: true,
  },
  {
    id: "split",
    name: "Split PDF",
    shortName: "Split",
    description: "Extract page ranges into a new PDF or split every page into individual files inside a downloadable ZIP.",
    category: "organize",
    href: "/tools/split",
    icon: Scissors,
    tone: "rose",
    engine: "local",
    tags: ["split", "extract", "separate", "range", "zip"],
    acceptsPdf: true,
  },
  {
    id: "organize",
    name: "Organize PDF",
    shortName: "Organize",
    description: "Visually reorder, rotate, duplicate, delete pages, or insert blank sheets with live thumbnail previews.",
    category: "organize",
    href: "/tools/organize",
    icon: LayoutGrid,
    tone: "indigo",
    engine: "local",
    tags: ["organize", "reorder", "sort", "delete", "pages", "rearrange"],
    acceptsPdf: true,
  },
  {
    id: "compress",
    name: "Compress PDF",
    shortName: "Compress",
    description: "Shrink PDF file size with lossless stream optimization or smart DPI recompression — see exact KB/MB saved.",
    category: "organize",
    href: "/tools/compress",
    icon: FileArchive,
    tone: "emerald",
    badge: "Popular",
    engine: "local",
    tags: ["compress", "reduce", "shrink", "size", "optimize", "email", "upload"],
    acceptsPdf: true,
  },
  {
    id: "repair",
    name: "Repair PDF",
    shortName: "Repair",
    description: "Rebuild damaged cross-reference tables, recover readable pages, and export a clean standards-compliant PDF.",
    category: "organize",
    href: "/tools/repair",
    icon: Wrench,
    tone: "slate",
    engine: "local",
    tags: ["repair", "fix", "corrupt", "broken", "recover"],
    acceptsPdf: true,
  },

  // Edit & Sign
  {
    id: "sign",
    name: "Sign PDF",
    shortName: "Sign",
    description: "Draw, type, or upload your signature — then drag and resize it directly onto any page with optional date stamp.",
    category: "edit",
    href: "/tools/sign",
    icon: PenTool,
    tone: "blue",
    badge: "Popular",
    engine: "local",
    tags: ["sign", "signature", "esign", "contract", "form", "date"],
    acceptsPdf: true,
  },
  {
    id: "rotate",
    name: "Rotate PDF",
    shortName: "Rotate",
    description: "Rotate individual pages or the whole PDF 90°, 180°, or 270° with instant visual confirmation.",
    category: "edit",
    href: "/tools/rotate",
    icon: RotateCw,
    tone: "sky",
    engine: "local",
    tags: ["rotate", "turn", "orientation", "landscape", "portrait"],
    acceptsPdf: true,
  },
  {
    id: "crop",
    name: "Crop PDF",
    shortName: "Crop",
    description: "Drag a visual crop box directly on your page preview or dial in exact margin percentages.",
    category: "edit",
    href: "/tools/crop",
    icon: Crop,
    tone: "teal",
    engine: "local",
    tags: ["crop", "trim", "margin", "cut", "borders"],
    acceptsPdf: true,
  },
  {
    id: "watermark",
    name: "Watermark PDF",
    shortName: "Watermark",
    description: "Stamp text or logo watermarks with live preview, custom opacity, rotation, color, and tiled grid option.",
    category: "edit",
    href: "/tools/watermark",
    icon: Stamp,
    tone: "rose",
    engine: "local",
    tags: ["watermark", "stamp", "confidential", "draft", "logo"],
    acceptsPdf: true,
  },
  {
    id: "page-numbers",
    name: "Page Numbers",
    shortName: "Page #",
    description: "Add thesis-ready page numbering with 6 positions, format templates, custom start number & skip cover page.",
    category: "edit",
    href: "/tools/page-numbers",
    icon: FileDigit,
    tone: "amber",
    engine: "local",
    tags: ["page numbers", "numbering", "footer", "header", "thesis", "report"],
    acceptsPdf: true,
  },

  // Convert
  {
    id: "img-to-pdf",
    name: "Images to PDF",
    shortName: "Img → PDF",
    description: "Convert JPG, PNG, and WebP photos into a clean PDF with A4/Letter sizing, orientation, margins & reordering.",
    category: "convert",
    href: "/tools/img-to-pdf",
    icon: FileImage,
    tone: "amber",
    engine: "local",
    tags: ["jpg", "jpeg", "png", "webp", "image", "photo", "pdf"],
    acceptsImage: true,
  },
  {
    id: "pdf-to-jpg",
    name: "PDF to JPG / PNG",
    shortName: "PDF → Img",
    description: "Render PDF pages into crisp JPG or PNG images at up to 3× resolution. Download singly or all as a ZIP.",
    category: "convert",
    href: "/tools/pdf-to-jpg",
    icon: ImageDown,
    tone: "sky",
    engine: "local",
    tags: ["pdf to jpg", "pdf to png", "convert", "images", "export", "zip"],
    acceptsPdf: true,
  },
  {
    id: "office-to-pdf",
    name: "Office to PDF",
    shortName: "Office → PDF",
    description: "Convert Word (.docx), Excel (.xlsx/.csv), PowerPoint (.pptx), Markdown & TXT into clean PDF documents.",
    category: "convert",
    href: "/tools/office-to-pdf",
    icon: FileSpreadsheet,
    tone: "blue",
    engine: "local",
    tags: ["word", "docx", "excel", "xlsx", "csv", "powerpoint", "pptx", "office", "pdf"],
  },
  {
    id: "pdf-to-word",
    name: "PDF to Word (.docx)",
    shortName: "PDF → Word",
    description: "Convert PDF documents into editable Microsoft Word (.docx) files with headings, paragraphs & OCR fallback.",
    category: "convert",
    href: "/tools/pdf-to-word",
    icon: FileOutput,
    tone: "indigo",
    engine: "local",
    tags: ["pdf to word", "docx", "editable", "doc", "convert"],
    acceptsPdf: true,
  },
  {
    id: "html-to-pdf",
    name: "HTML, Markdown & Docs",
    shortName: "HTML → PDF",
    description: "Design PDFs from HTML, Markdown, web URLs, or ready-made Resume, Invoice, Cover Letter & Report templates.",
    category: "convert",
    href: "/tools/html-to-pdf",
    icon: Code2,
    tone: "teal",
    badge: "New",
    engine: "hybrid",
    tags: ["html", "markdown", "url", "webpage", "resume", "cv", "invoice", "cover letter", "template"],
  },

  // Security
  {
    id: "protect",
    name: "Protect PDF",
    shortName: "Protect",
    description: "Encrypt PDFs with true AES-256 (PDF 2.0) password protection directly in your browser using WebCrypto.",
    category: "security",
    href: "/tools/protect",
    icon: FileLock2,
    tone: "slate",
    badge: "Pro",
    engine: "local",
    tags: ["protect", "encrypt", "password", "lock", "aes", "security", "private"],
    acceptsPdf: true,
  },
  {
    id: "unlock",
    name: "Unlock PDF",
    shortName: "Unlock",
    description: "Remove password restrictions from PDFs you own (AES-256 & RC4 lossless, plus render fallback for AES-128).",
    category: "security",
    href: "/tools/unlock",
    icon: Unlock,
    tone: "emerald",
    engine: "local",
    tags: ["unlock", "decrypt", "remove password", "open", "security"],
    acceptsPdf: true,
  },

  // Utilities
  {
    id: "image-tools",
    name: "Image Compressor & Resize",
    shortName: "Image Studio",
    description: "Compress images to an exact target KB for exam/job portals, resize dimensions, or convert JPG/PNG/WebP.",
    category: "utility",
    href: "/tools/image-tools",
    icon: FileText,
    tone: "emerald",
    badge: "New",
    engine: "local",
    tags: ["image", "compress", "kb", "passport", "photo", "resize", "webp", "job portal", "exam"],
    acceptsImage: true,
  },
  {
    id: "qr",
    name: "QR Code Studio",
    shortName: "QR Studio",
    description: "Create branded QR codes for URLs, office Wi-Fi, contact cards (vCard), or plain text. Export crisp PNG or SVG.",
    category: "utility",
    href: "/tools/qr",
    icon: QrCode,
    tone: "slate",
    engine: "local",
    tags: ["qr", "qrcode", "wifi", "vcard", "barcode", "link", "svg"],
  },
];

export function getToolById(id: string): ToolItem | undefined {
  return TOOLS.find((t) => t.id === id);
}

export function getFollowUpTools(currentId: string, mimeType: string): ToolItem[] {
  const isPdf = mimeType === "application/pdf";
  const isImg = mimeType.startsWith("image/");
  return TOOLS.filter((t) => {
    if (t.id === currentId) return false;
    if (isPdf) return Boolean(t.acceptsPdf);
    if (isImg) return Boolean(t.acceptsImage);
    return false;
  }).slice(0, 4);
}

# AllOffice Studio

**Modern, privacy-first AI PDF, CamScanner, OCR, and Office Suite for students and daily office teams.**

Live web app: **https://all-office-solution.vercel.app**
Native Android app (`mobile/`): **[Download APK from GitHub Releases](https://github.com/avishek90278/all-office-solution/releases/latest)**

---

## Why v2 Works Everywhere (Zero External Backend Required)

Earlier versions relied on a separate local Express server (`http://localhost:3001`) calling Windows-only CLI binaries (`gswin64c`, `soffice`), causing broken features on Vercel and failed builds (`reactCompiler: true` without its Babel plugin).

**v2 runs 100% natively in the browser + Vercel serverless API routes:**

- **Files never leave your device** for PDF, CamScanner, OCR, Image, QR, and Office conversions.
- **No external server required** — deploys straight to Vercel from `client/`.
- **Hybrid AI Studio** — works immediately with zero API keys using built-in local NLP (extractive summarization, page-cited Q&A retrieval, flashcards, MCQ quizzes, glossaries & templates), and seamlessly upgrades to **Google Gemini**, **OpenAI**, **Groq**, or **OpenRouter** when configured via Vercel env vars or the in-app **AI Settings** modal (stored locally in `localStorage`).

---

## Included Tools (25 Working Tools)

### Scan & OCR
- **CamScanner Studio** (`/tools/scanner`) — Live camera capture + multi-photo upload + `Ctrl+V` paste, automatic 4-corner document detection, draggable perspective warp (projective homography), **Magic Color** shadow removal (integral-image illumination flattening), Adaptive B&W, Lighten, Grayscale, Sharpen, **ID / NID Card Front+Back A4 Sheet**, OCR, PDF & ZIP export.
- **OCR PDF & Image** (`/tools/ocr`) — Scanned PDFs & images → editable text + **Searchable PDF**, `.txt`, `.docx`. Supports **English, Bangla (বাংলা), Hindi, Arabic, Spanish, French, German, Chinese, Japanese, Portuguese**.

### AI Studio
- **AI PDF Summarizer** (`/tools/summarize`) — Executive Summary, Bullet Points, Key Takeaways, Simple Explanation, Action Items.
- **AI Chat with PDF** (`/tools/chat-pdf`) — Grounded Q&A with page citations.
- **AI Study & Quiz Kit** (`/tools/study-ai`) — Flip flashcards, scored MCQ quiz, and key term glossary.
- **AI Office Writer** (`/tools/ai-writer`) — Emails, cover letters, meeting minutes, assignment outlines, grammar polish, and English ↔ Bangla translation.

### Organize PDF
- **Merge PDF** (`/tools/merge`) · **Split PDF** (`/tools/split`, extract or ZIP) · **Organize PDF** (`/tools/organize`, visual grid) · **Compress PDF** (`/tools/compress`, lossless + DPI modes with exact savings) · **Repair PDF** (`/tools/repair`)

### Edit & Sign
- **Sign PDF** (`/tools/sign`, draw/type/upload + drag-and-drop placement + date stamp) · **Rotate PDF** (`/tools/rotate`) · **Crop PDF** (`/tools/crop`, live overlay preview) · **Watermark PDF** (`/tools/watermark`, text/image/tiled) · **Page Numbers** (`/tools/page-numbers`, skip cover page toggle)

### Convert
- **Images to PDF** (`/tools/img-to-pdf`) · **PDF to JPG / PNG** (`/tools/pdf-to-jpg`, ZIP export) · **Office to PDF** (`/tools/office-to-pdf`, `.docx`, `.xlsx`, `.xls`, `.csv`, `.pptx`, `.md`, `.txt`) · **PDF to Word** (`/tools/pdf-to-word`, editable `.docx` + optional OCR) · **HTML, Markdown & Docs to PDF** (`/tools/html-to-pdf`, templates for Resume, Invoice, Assignment Cover, Meeting Minutes + SSRF-safe URL import)

### Security & Utilities
- **Protect PDF** (`/tools/protect`, real WebCrypto **AES-256 `/V5 /R6`** encryption + legacy RC4 option) · **Unlock PDF** (`/tools/unlock`, validated AES-256/RC4 + render fallback for AES-128) · **Image Compressor & Resize** (`/tools/image-tools`, exact target KB + job/exam portal presets) · **QR Code Studio** (`/tools/qr`, URL, Wi-Fi, vCard, Text → PNG/SVG)

---

## Local Development

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:3000`. The `predev` and `prebuild` scripts automatically sync `pdf.worker.min.mjs` from `pdfjs-dist` into `client/public/`.

### Optional Vercel Environment Variables

All AI tools work offline/keyless out of the box. To enable server-side cloud AI for all visitors, add any one of these in **Vercel Project Settings → Environment Variables**:

```env
GEMINI_API_KEY=...
OPENAI_API_KEY=...
GROQ_API_KEY=...
OPENROUTER_API_KEY=...
```

> **Vercel Root Directory**: Set Root Directory to `client` in Vercel project settings.

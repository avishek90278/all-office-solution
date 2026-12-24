# AllOffice Studio — Native Android App (Flutter)

A full native **Flutter 3.50** Android rewrite of **AllOffice Studio** (`com.alloffice.studio`) featuring **all 25 PDF, CamScanner, OCR, Office, Security & AI tools** running natively on-device.

## Key Native Upgrades
- **Google ML Kit Document Scanner** (`google_mlkit_document_scanner`) — Live camera edge tracking, auto-capture, shadow/stain removal, perspective crop, plus **ID / NID Card (Front + Back A4 sheet)** and off-main-thread Dart **Magic Color / Adaptive B&W** filters for gallery photos.
- **On-Device Google ML Kit OCR** (`google_mlkit_text_recognition`) — Offline text recognition on photos & scanned PDFs with bundled Latin, Devanagari, Chinese, Japanese, and Korean models, exporting UTF-8 `.txt`, editable `.docx`, and **Searchable PDF**. (For Bangla OCR, use the web app's Tesseract OCR tool.)
- **Native Dart PDF Engine** (`syncfusion_flutter_pdf` + `pdfx`) — Merge, Split (PDF or ZIP), Organize, Rotate, Crop, Watermark, Page Numbers, Sign (finger draw pad + date stamp), Compress (lossless + DPI), Repair, **AES-256 Revision 6 encryption & validated unlock**.
- **Native Office Conversions** — `.docx`, `.xlsx`, `.csv`, `.pptx`, `.md`, `.txt` → PDF, plus PDF → real editable OpenXML `.docx`, plus Resume/Invoice/Cover Page/Minutes templates.
- **Hybrid AI Studio** — Built-in offline NLP (Summarizer, page-cited Q&A, flip flashcards, diverse MCQ quiz, glossary, templates) plus direct HTTPS integration for **Google Gemini, OpenAI, Groq, and OpenRouter** (keys stored locally on device).
- **Saved Files & Native Share Sheet** — Every generated file is saved in-app and can be opened directly in Android PDF viewers or shared via WhatsApp, Email, Drive, etc.

## Build Locally

```bash
cd mobile
flutter pub get
flutter analyze --no-fatal-infos
flutter test
flutter build apk --release
```

Output APK: `mobile/build/app/outputs/flutter-apk/app-release.apk`

> **Release Signing Note**: The default build uses the debug signing key so it installs directly on any Android device. Before publishing to Google Play, configure a release keystore in `mobile/android/app/build.gradle.kts` (`signingConfigs.release`).

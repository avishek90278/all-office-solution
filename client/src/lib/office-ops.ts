"use client";

import JSZip from "jszip";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import DOMPurify from "dompurify";
import { marked } from "marked";
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import { extractPdfTextByPage } from "./pdfjs";

export interface ExtractedDocument {
  fullText: string;
  pageCount: number;
  pages: Array<{ pageNumber: number; text: string }>;
}

/**
 * Extracts text from PDF, DOCX, TXT, MD, or CSV files for AI tools & search.
 */
export async function extractTextFromAnyDocument(
  file: File,
  onProgress?: (pct: number) => void
): Promise<ExtractedDocument> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith(".pdf") || file.type === "application/pdf") {
    const res = await extractPdfTextByPage(file, onProgress);
    return {
      fullText: res.fullText,
      pageCount: res.pageCount,
      pages: res.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
    };
  }

  if (lower.endsWith(".docx")) {
    const ab = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: ab });
    onProgress?.(100);
    const text = result.value.trim();
    const chunks = chunkTextAsPseudoPages(text, 2200);
    return { fullText: text, pageCount: chunks.length, pages: chunks };
  }

  if (lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".csv")) {
    const ab = await file.arrayBuffer();
    const wb = XLSX.read(ab, { type: "array" });
    const pages = wb.SheetNames.map((name, idx) => {
      const sheet = wb.Sheets[name];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      return { pageNumber: idx + 1, text: `Sheet: ${name}\n${csv}` };
    });
    onProgress?.(100);
    return {
      fullText: pages.map((p) => p.text).join("\n\n"),
      pageCount: pages.length,
      pages,
    };
  }

  // Fallback plain text / markdown / html
  const raw = await file.text();
  const text = lower.endsWith(".html") || lower.endsWith(".htm")
    ? stripHtml(raw)
    : raw;
  onProgress?.(100);
  const chunks = chunkTextAsPseudoPages(text, 2200);
  return { fullText: text, pageCount: chunks.length, pages: chunks };
}

function chunkTextAsPseudoPages(text: string, charsPerPage: number) {
  if (!text.trim()) return [{ pageNumber: 1, text: "" }];
  const pages: Array<{ pageNumber: number; text: string }> = [];
  for (let i = 0; i < text.length; i += charsPerPage) {
    pages.push({
      pageNumber: pages.length + 1,
      text: text.slice(i, i + charsPerPage),
    });
  }
  return pages;
}

function stripHtml(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  doc.querySelectorAll("script, style").forEach((el) => el.remove());
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

/**
 * Renders sanitized HTML into a multi-page A4 or Letter PDF via html2canvas-pro + jsPDF.
 * html2canvas-pro supports modern CSS including oklch/lab colors cleanly.
 */
export async function renderHtmlToPdfBlob(
  htmlContent: string,
  options: {
    pageSize?: "a4" | "letter";
    orientation?: "portrait" | "landscape";
    marginMm?: number;
    title?: string;
  } = {}
): Promise<Blob> {
  const { default: html2canvas } = await import("html2canvas-pro");

  const pageSize = options.pageSize ?? "a4";
  const orientation = options.orientation ?? "portrait";
  const marginMm = options.marginMm ?? 12;

  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: pageSize,
    compress: true,
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const usableW = pageW - marginMm * 2;
  const usableH = pageH - marginMm * 2;

  // Build isolated offscreen print container with crisp editorial defaults
  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.left = "-99999px";
  container.style.top = "0";
  container.style.width = orientation === "landscape" ? "1040px" : "794px";
  container.style.background = "#ffffff";
  container.style.color = "#111827";
  container.style.padding = "32px 38px";
  container.style.fontFamily =
    "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  container.style.fontSize = "14px";
  container.style.lineHeight = "1.6";
  container.style.boxSizing = "border-box";

  const sanitized = DOMPurify.sanitize(htmlContent, {
    FORBID_TAGS: ["script", "iframe", "object", "embed"],
  });

  container.innerHTML = `
    <style>
      .ao-pdf-root h1 { font-size: 24px; font-weight: 700; margin: 0 0 12px; color: #0f172a; line-height: 1.25; }
      .ao-pdf-root h2 { font-size: 18px; font-weight: 700; margin: 18px 0 8px; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
      .ao-pdf-root h3 { font-size: 15px; font-weight: 600; margin: 14px 0 6px; color: #1e293b; }
      .ao-pdf-root p { margin: 0 0 10px; }
      .ao-pdf-root ul, .ao-pdf-root ol { margin: 0 0 12px 20px; padding: 0; }
      .ao-pdf-root li { margin-bottom: 4px; }
      .ao-pdf-root table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 13px; }
      .ao-pdf-root th, .ao-pdf-root td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
      .ao-pdf-root th { background: #f1f5f9; font-weight: 600; }
      .ao-pdf-root blockquote { border-left: 3px solid #2563eb; margin: 12px 0; padding: 6px 14px; color: #475569; background: #f8fafc; }
      .ao-pdf-root pre, .ao-pdf-root code { font-family: ui-monospace, SFMono-Regular, monospace; background: #f1f5f9; border-radius: 4px; }
      .ao-pdf-root code { padding: 1px 4px; font-size: 12.5px; }
      .ao-pdf-root pre { padding: 10px; overflow: hidden; white-space: pre-wrap; }
      .ao-pdf-root img { max-width: 100%; height: auto; border-radius: 4px; }
    </style>
    <div class="ao-pdf-root">${sanitized}</div>
  `;

  document.body.appendChild(container);
  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
    });

    const imgW = canvas.width;
    const imgH = canvas.height;
    const pxPerMm = imgW / usableW;
    const sliceHeightPx = Math.floor(usableH * pxPerMm);

    let yOffset = 0;
    let pageIdx = 0;
    while (yOffset < imgH) {
      const h = Math.min(sliceHeightPx, imgH - yOffset);
      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = imgW;
      sliceCanvas.height = h;
      const sctx = sliceCanvas.getContext("2d");
      if (!sctx) break;
      sctx.fillStyle = "#ffffff";
      sctx.fillRect(0, 0, imgW, h);
      sctx.drawImage(canvas, 0, yOffset, imgW, h, 0, 0, imgW, h);

      const sliceData = sliceCanvas.toDataURL("image/jpeg", 0.92);
      if (pageIdx > 0) pdf.addPage();
      pdf.addImage(sliceData, "JPEG", marginMm, marginMm, usableW, h / pxPerMm);

      yOffset += h;
      pageIdx++;
    }

    if (options.title) pdf.setProperties({ title: options.title });
    return pdf.output("blob");
  } finally {
    container.remove();
  }
}

export async function docxToHtmlAndPdf(file: File): Promise<{ html: string; pdfBlob: Blob }> {
  const ab = await file.arrayBuffer();
  const res = await mammoth.convertToHtml({ arrayBuffer: ab });
  const pdfBlob = await renderHtmlToPdfBlob(res.value || "<p>(Empty document)</p>", {
    title: file.name,
  });
  return { html: res.value, pdfBlob };
}

export async function markdownToHtml(md: string): Promise<string> {
  const parsed = await marked.parse(md, { async: false });
  return typeof parsed === "string" ? parsed : String(parsed);
}

export async function spreadsheetToPdf(
  file: File,
  options: { orientation?: "portrait" | "landscape"; sheetName?: string } = {}
): Promise<{ blob: Blob; sheetNames: string[] }> {
  const ab = await file.arrayBuffer();
  const wb = XLSX.read(ab, { type: "array" });
  const targetSheets = options.sheetName ? [options.sheetName] : wb.SheetNames;

  const pdf = new jsPDF({
    orientation: options.orientation ?? "landscape",
    unit: "mm",
    format: "a4",
  });

  targetSheets.forEach((name, idx) => {
    const sheet = wb.Sheets[name];
    if (!sheet) return;
    const rows = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(sheet, {
      header: 1,
      defval: "",
    });

    if (idx > 0) pdf.addPage();
    pdf.setFontSize(13);
    pdf.setTextColor(15, 23, 42);
    pdf.text(name, 14, 15);

    if (rows.length === 0) {
      pdf.setFontSize(10);
      pdf.text("(Empty sheet)", 14, 24);
      return;
    }

    const head = [rows[0].map((c) => String(c ?? ""))];
    const body = rows.slice(1).map((r) => r.map((c) => String(c ?? "")));

    autoTable(pdf, {
      head,
      body,
      startY: 20,
      styles: { fontSize: 8.5, cellPadding: 2.5, overflow: "linebreak" },
      headStyles: { fillColor: [30, 64, 175], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { top: 18, left: 12, right: 12, bottom: 14 },
    });
  });

  return { blob: pdf.output("blob"), sheetNames: wb.SheetNames };
}

export async function parseSpreadsheetPreview(file: File): Promise<{
  sheetNames: string[];
  rowsBySheet: Record<string, string[][]>;
}> {
  const ab = await file.arrayBuffer();
  const wb = XLSX.read(ab, { type: "array" });
  const rowsBySheet: Record<string, string[][]> = {};
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(wb.Sheets[name], {
      header: 1,
      defval: "",
    });
    rowsBySheet[name] = rows.slice(0, 60).map((r) => r.slice(0, 16).map((c) => String(c ?? "")));
  }
  return { sheetNames: wb.SheetNames, rowsBySheet };
}

/**
 * Extracts slides from a .pptx ZIP archive and renders them onto clean landscape PDF slides.
 */
export async function pptxToPdf(file: File): Promise<{ blob: Blob; slideCount: number }> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slideFiles = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
      return na - nb;
    });

  if (slideFiles.length === 0) {
    throw new Error("No slides found inside this PowerPoint file.");
  }

  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const parser = new DOMParser();

  for (let i = 0; i < slideFiles.length; i++) {
    const xmlStr = await zip.files[slideFiles[i]].async("string");
    const xml = parser.parseFromString(xmlStr, "application/xml");
    const paragraphs = Array.from(xml.getElementsByTagName("a:p"))
      .map((p) =>
        Array.from(p.getElementsByTagName("a:t"))
          .map((t) => t.textContent || "")
          .join("")
          .trim()
      )
      .filter(Boolean);

    if (i > 0) pdf.addPage();
    // Clean modern slide canvas frame
    pdf.setFillColor(248, 250, 252);
    pdf.rect(0, 0, pageW, pageH, "F");
    pdf.setFillColor(30, 64, 175);
    pdf.rect(0, 0, pageW, 12, "F");

    pdf.setFontSize(9);
    pdf.setTextColor(255, 255, 255);
    pdf.text(file.name, 14, 7.8);
    pdf.text(`Slide ${i + 1} / ${slideFiles.length}`, pageW - 32, 7.8);

    const title = paragraphs[0] || `Slide ${i + 1}`;
    const body = paragraphs.slice(1);

    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(22);
    const titleLines = pdf.splitTextToSize(title, pageW - 36);
    pdf.text(titleLines, 18, 34);

    let y = 34 + titleLines.length * 10 + 8;
    pdf.setFontSize(13);
    pdf.setTextColor(51, 65, 85);

    for (const para of body) {
      if (y > pageH - 18) break;
      const wrapped = pdf.splitTextToSize(`• ${para}`, pageW - 40);
      pdf.text(wrapped, 20, y);
      y += wrapped.length * 6.5 + 3;
    }
  }

  return { blob: pdf.output("blob"), slideCount: slideFiles.length };
}

/**
 * Converts a PDF file into a genuinely editable Microsoft Word (.docx) document.
 * Detects headings from larger font sizes relative to document median font size.
 */
export async function pdfToEditableDocx(
  file: File,
  overridePages?: Array<{ pageNumber: number; text: string }>,
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; wordCount: number; pageCount: number }> {
  let children: Paragraph[] = [];
  let totalWords = 0;
  let pageCount = 0;

  if (overridePages && overridePages.length > 0) {
    pageCount = overridePages.length;
    overridePages.forEach((p, idx) => {
      if (idx > 0) {
        children.push(
          new Paragraph({
            pageBreakBefore: true,
            children: [],
          })
        );
      }
      p.text.split(/\r?\n/).forEach((line) => {
        const clean = line.trim();
        if (!clean) return;
        totalWords += clean.split(/\s+/).length;
        children.push(
          new Paragraph({
            spacing: { after: 120 },
            children: [new TextRun({ text: clean, size: 22 })],
          })
        );
      });
    });
  } else {
    const extracted = await extractPdfTextByPage(file, onProgress);
    pageCount = extracted.pageCount;

    const allSizes: number[] = [];
    extracted.pages.forEach((p) => p.lines.forEach((l) => allSizes.push(l.fontSize)));
    allSizes.sort((a, b) => a - b);
    const medianSize = allSizes.length > 0 ? allSizes[Math.floor(allSizes.length / 2)] : 11;

    extracted.pages.forEach((p, idx) => {
      if (idx > 0) {
        children.push(new Paragraph({ pageBreakBefore: true, children: [] }));
      }
      if (p.lines.length === 0) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `[Page ${p.pageNumber}: no embedded text detected — try enabling OCR mode for scanned PDFs.]`,
                italics: true,
                color: "64748B",
                size: 20,
              }),
            ],
          })
        );
        return;
      }

      for (const line of p.lines) {
        totalWords += line.text.split(/\s+/).length;
        const isH1 = line.fontSize >= medianSize * 1.45 && line.text.length < 120;
        const isH2 = !isH1 && line.fontSize >= medianSize * 1.2 && line.text.length < 140;

        if (isH1) {
          children.push(
            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 180, after: 100 },
              children: [new TextRun({ text: line.text, bold: true })],
            })
          );
        } else if (isH2) {
          children.push(
            new Paragraph({
              heading: HeadingLevel.HEADING_2,
              spacing: { before: 140, after: 80 },
              children: [new TextRun({ text: line.text, bold: true })],
            })
          );
        } else {
          children.push(
            new Paragraph({
              spacing: { after: 100 },
              children: [new TextRun({ text: line.text, size: 22 })],
            })
          );
        }
      }
    });
  }

  if (children.length === 0) {
    children = [new Paragraph({ children: [new TextRun("No text content extracted.")] })];
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  const blob = await Packer.toBlob(doc);
  return { blob, wordCount: totalWords, pageCount };
}

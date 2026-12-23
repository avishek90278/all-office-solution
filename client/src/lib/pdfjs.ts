"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

export async function getPdfJs() {
  if (typeof window === "undefined") {
    throw new Error("PDF rendering is only available in the browser.");
  }
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((mod) => {
      // Serve worker from same origin (copied into /public by scripts/copy-pdf-worker.mjs)
      if (!mod.GlobalWorkerOptions.workerSrc) {
        mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      }
      return mod;
    });
  }
  return pdfjsPromise;
}

export async function loadPdfProxy(
  input: File | Uint8Array | ArrayBuffer,
  password?: string
): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfJs();
  let data: Uint8Array;
  if (input instanceof Uint8Array) {
    data = new Uint8Array(input);
  } else if (input instanceof ArrayBuffer) {
    data = new Uint8Array(input.slice(0));
  } else {
    const ab = await input.arrayBuffer();
    data = new Uint8Array(ab);
  }

  const task = pdfjs.getDocument({
    data,
    password: password || undefined,
    useSystemFonts: true,
  });

  return await task.promise;
}

export async function getPdfPageCount(file: File): Promise<number> {
  const doc = await loadPdfProxy(file);
  const count = doc.numPages;
  await doc.destroy();
  return count;
}

export async function renderPdfPageToCanvas(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  options: { scale?: number; maxWidth?: number; rotationOffset?: number } = {}
): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({
    scale: 1,
    rotation: ((page.rotate || 0) + (options.rotationOffset || 0)) % 360,
  });

  let scale = options.scale ?? 1.5;
  if (options.maxWidth && baseViewport.width > 0) {
    scale = Math.min(scale, options.maxWidth / baseViewport.width);
    if (options.maxWidth / baseViewport.width > 0 && !options.scale) {
      scale = options.maxWidth / baseViewport.width;
    }
  }

  const viewport = page.getViewport({
    scale: Math.max(0.2, scale),
    rotation: ((page.rotate || 0) + (options.rotationOffset || 0)) % 360,
  });

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not initialize canvas rendering context.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  page.cleanup();
  return canvas;
}

export async function renderPdfPageThumbnailDataUrl(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  targetWidth = 240,
  rotationOffset = 0
): Promise<string> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({
    scale: 1,
    rotation: ((page.rotate || 0) + rotationOffset) % 360,
  });
  const scale = targetWidth / Math.max(1, baseViewport.width);
  const viewport = page.getViewport({
    scale: Math.max(0.15, scale),
    rotation: ((page.rotate || 0) + rotationOffset) % 360,
  });

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;
  page.cleanup();
  return canvas.toDataURL("image/jpeg", 0.78);
}

export interface ExtractedPdfPage {
  pageNumber: number;
  text: string;
  lines: Array<{
    text: string;
    fontSize: number;
    y: number;
  }>;
}

export async function extractPdfTextByPage(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ pages: ExtractedPdfPage[]; fullText: string; pageCount: number }> {
  const pdf = await loadPdfProxy(file);
  const pages: ExtractedPdfPage[] = [];

  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();

      interface RawRun {
        str: string;
        x: number;
        y: number;
        fontSize: number;
      }

      const runs: RawRun[] = [];
      for (const item of content.items) {
        if ("str" in item && item.str) {
          const transform = item.transform || [12, 0, 0, 12, 0, 0];
          const fontSize = Math.hypot(transform[0], transform[1]) || Math.abs(transform[3]) || 12;
          runs.push({
            str: item.str,
            x: transform[4] ?? 0,
            y: transform[5] ?? 0,
            fontSize,
          });
        }
      }

      // Group text runs into visual lines (top to bottom)
      runs.sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));
      const lines: Array<{ text: string; fontSize: number; y: number }> = [];
      let currentY: number | null = null;
      let lineParts: RawRun[] = [];

      const flushLine = () => {
        if (lineParts.length === 0) return;
        lineParts.sort((a, b) => a.x - b.x);
        const text = lineParts
          .map((r) => r.str)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (text) {
          const maxFont = Math.max(...lineParts.map((r) => r.fontSize));
          lines.push({ text, fontSize: maxFont, y: currentY ?? 0 });
        }
        lineParts = [];
      };

      for (const run of runs) {
        if (currentY === null || Math.abs(run.y - currentY) <= Math.max(4, run.fontSize * 0.45)) {
          if (currentY === null) currentY = run.y;
          lineParts.push(run);
        } else {
          flushLine();
          currentY = run.y;
          lineParts.push(run);
        }
      }
      flushLine();

      pages.push({
        pageNumber: p,
        text: lines.map((l) => l.text).join("\n"),
        lines,
      });

      page.cleanup();
      onProgress?.(Math.round((p / pdf.numPages) * 100));
    }

    const fullText = pages
      .map((p) => p.text)
      .filter(Boolean)
      .join("\n\n");

    return { pages, fullText, pageCount: pdf.numPages };
  } finally {
    await pdf.destroy();
  }
}

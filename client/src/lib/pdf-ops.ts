import * as pdfLib from "pdf-lib";
import { configure as configureEncrypt, lock, unlockInPlace } from "pdf-lib-encrypt";
import JSZip from "jszip";
import { safeFileName, stripExtension } from "./format";

const { PDFDocument, StandardFonts, degrees, rgb } = pdfLib;

let encryptConfigured = false;
function ensureEncryptConfigured() {
  if (!encryptConfigured) {
    configureEncrypt(pdfLib);
    encryptConfigured = true;
  }
}

export async function mergePdfs(
  files: File[],
  onProgress?: (pct: number) => void
): Promise<Uint8Array> {
  if (files.length < 2) throw new Error("Please select at least 2 PDF files to merge.");
  const merged = await PDFDocument.create();

  for (let i = 0; i < files.length; i++) {
    const bytes = new Uint8Array(await files[i].arrayBuffer());
    let src: pdfLib.PDFDocument;
    try {
      src = await PDFDocument.load(bytes, { ignoreEncryption: false });
    } catch {
      throw new Error(`"${files[i].name}" is encrypted or corrupted. Unlock or repair it first.`);
    }
    const pages = await merged.copyPages(src, src.getPageIndices());
    for (const p of pages) merged.addPage(p);
    onProgress?.(Math.round(((i + 1) / files.length) * 100));
  }

  return await merged.save({ useObjectStreams: true });
}

export async function splitPdfExtract(
  file: File,
  zeroBasedIndices: number[]
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const valid = zeroBasedIndices.filter((i) => i >= 0 && i < src.getPageCount());
  if (valid.length === 0) throw new Error("No valid pages selected to extract.");
  const copied = await out.copyPages(src, valid);
  for (const p of copied) out.addPage(p);
  return await out.save({ useObjectStreams: true });
}

export async function splitPdfToZip(
  file: File,
  zeroBasedIndices?: number[],
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const src = await PDFDocument.load(bytes);
  const indices =
    zeroBasedIndices && zeroBasedIndices.length > 0
      ? zeroBasedIndices.filter((i) => i >= 0 && i < src.getPageCount())
      : src.getPageIndices();

  const zip = new JSZip();
  const base = safeFileName(stripExtension(file.name), "page");

  for (let idx = 0; idx < indices.length; idx++) {
    const pageIndex = indices[idx];
    const single = await PDFDocument.create();
    const [copied] = await single.copyPages(src, [pageIndex]);
    single.addPage(copied);
    const outBytes = await single.save({ useObjectStreams: true });
    zip.file(`${base}_page_${String(pageIndex + 1).padStart(3, "0")}.pdf`, outBytes);
    onProgress?.(Math.round(((idx + 1) / indices.length) * 100));
  }

  return await zip.generateAsync({ type: "blob" });
}

export interface OrganizePageSpec {
  sourceIndex: number; // -1 represents a blank page
  rotation: number; // extra degrees (0, 90, 180, 270)
}

export async function organizePdf(
  file: File,
  specs: OrganizePageSpec[]
): Promise<Uint8Array> {
  if (specs.length === 0) throw new Error("Keep at least one page in the document.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const defaultSize: [number, number] = src.getPageCount() > 0
    ? [src.getPage(0).getWidth(), src.getPage(0).getHeight()]
    : [595.28, 841.89];

  for (const spec of specs) {
    if (spec.sourceIndex === -1) {
      const blank = out.addPage(defaultSize);
      if (spec.rotation) blank.setRotation(degrees(spec.rotation % 360));
      continue;
    }
    if (spec.sourceIndex < 0 || spec.sourceIndex >= src.getPageCount()) continue;
    const [copied] = await out.copyPages(src, [spec.sourceIndex]);
    const currentRot = copied.getRotation().angle;
    copied.setRotation(degrees((currentRot + spec.rotation + 360) % 360));
    out.addPage(copied);
  }

  return await out.save({ useObjectStreams: true });
}

export async function rotatePdf(
  file: File,
  rotationsByIndex: Record<number, number>
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  pages.forEach((page, idx) => {
    const delta = rotationsByIndex[idx] ?? 0;
    if (delta !== 0) {
      const next = (page.getRotation().angle + delta + 3600) % 360;
      page.setRotation(degrees(next));
    }
  });
  return await doc.save({ useObjectStreams: true });
}

export interface CropMarginsPct {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export async function cropPdf(
  file: File,
  margins: CropMarginsPct,
  targetPageIndices?: number[]
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  const targetSet = targetPageIndices ? new Set(targetPageIndices) : null;

  pages.forEach((page, idx) => {
    if (targetSet && !targetSet.has(idx)) return;
    const box = page.getMediaBox();
    const left = Math.max(0, Math.min(45, margins.left)) / 100;
    const right = Math.max(0, Math.min(45, margins.right)) / 100;
    const top = Math.max(0, Math.min(45, margins.top)) / 100;
    const bottom = Math.max(0, Math.min(45, margins.bottom)) / 100;

    const newX = box.x + box.width * left;
    const newY = box.y + box.height * bottom;
    const newW = Math.max(20, box.width * (1 - left - right));
    const newH = Math.max(20, box.height * (1 - top - bottom));

    page.setCropBox(newX, newY, newW, newH);
    page.setTrimBox(newX, newY, newW, newH);
  });

  return await doc.save({ useObjectStreams: true });
}

function hexToRgbColor(hex: string) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

export interface WatermarkOptions {
  mode: "text" | "image";
  text: string;
  imageBytes?: Uint8Array;
  imageMime?: string;
  color: string;
  opacity: number; // 0.05..1
  fontSize: number;
  rotation: number; // degrees
  position: "center" | "top-left" | "top-right" | "bottom-left" | "bottom-right" | "tile";
  scale?: number; // image scale 0.1..1
}

export async function watermarkPdf(
  file: File,
  opts: WatermarkOptions
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);

  let embeddedImg: pdfLib.PDFImage | null = null;
  if (opts.mode === "image" && opts.imageBytes) {
    if (opts.imageMime?.includes("png")) {
      embeddedImg = await doc.embedPng(opts.imageBytes);
    } else {
      embeddedImg = await doc.embedJpg(opts.imageBytes);
    }
  }

  const color = hexToRgbColor(opts.color || "#64748b");

  for (const page of pages) {
    const { width, height } = page.getSize();

    if (opts.mode === "text") {
      const text = opts.text.trim();
      if (!text) continue;
      const textW = font.widthOfTextAtSize(text, opts.fontSize);
      const textH = opts.fontSize;

      const drawAt = (cx: number, cy: number) => {
        const rad = (opts.rotation * Math.PI) / 180;
        const dx = (textW / 2) * Math.cos(rad) - (textH / 3) * Math.sin(rad);
        const dy = (textW / 2) * Math.sin(rad) + (textH / 3) * Math.cos(rad);
        page.drawText(text, {
          x: cx - dx,
          y: cy - dy,
          size: opts.fontSize,
          font,
          color,
          opacity: opts.opacity,
          rotate: degrees(opts.rotation),
        });
      };

      if (opts.position === "tile") {
        const stepX = Math.max(160, textW * 1.45);
        const stepY = Math.max(120, opts.fontSize * 3.6);
        for (let y = 60; y < height; y += stepY) {
          for (let x = 60; x < width; x += stepX) {
            drawAt(x, y);
          }
        }
      } else if (opts.position === "top-left") {
        drawAt(40 + textW / 2, height - 40 - textH);
      } else if (opts.position === "top-right") {
        drawAt(width - 40 - textW / 2, height - 40 - textH);
      } else if (opts.position === "bottom-left") {
        drawAt(40 + textW / 2, 40 + textH);
      } else if (opts.position === "bottom-right") {
        drawAt(width - 40 - textW / 2, 40 + textH);
      } else {
        drawAt(width / 2, height / 2);
      }
    } else if (embeddedImg) {
      const targetW = width * (opts.scale ?? 0.3);
      const aspect = embeddedImg.height / Math.max(1, embeddedImg.width);
      const drawW = targetW;
      const drawH = targetW * aspect;

      if (opts.position === "tile") {
        for (let y = 40; y < height; y += drawH + 90) {
          for (let x = 40; x < width; x += drawW + 90) {
            page.drawImage(embeddedImg, {
              x,
              y,
              width: drawW,
              height: drawH,
              opacity: opts.opacity,
              rotate: degrees(opts.rotation),
            });
          }
        }
      } else {
        let x = (width - drawW) / 2;
        let y = (height - drawH) / 2;
        if (opts.position === "top-left") { x = 32; y = height - drawH - 32; }
        else if (opts.position === "top-right") { x = width - drawW - 32; y = height - drawH - 32; }
        else if (opts.position === "bottom-left") { x = 32; y = 32; }
        else if (opts.position === "bottom-right") { x = width - drawW - 32; y = 32; }
        page.drawImage(embeddedImg, {
          x,
          y,
          width: drawW,
          height: drawH,
          opacity: opts.opacity,
          rotate: degrees(opts.rotation),
        });
      }
    }
  }

  return await doc.save({ useObjectStreams: true });
}

export type PageNumberPosition =
  | "bottom-center"
  | "bottom-right"
  | "bottom-left"
  | "top-center"
  | "top-right"
  | "top-left";

export type PageNumberFormat = "page-of-total" | "num-of-total" | "num-only" | "page-num";

export interface PageNumberOptions {
  position: PageNumberPosition;
  format: PageNumberFormat;
  startNumber: number;
  skipFirstPage: boolean;
  fontSize: number;
  margin: number;
  color: string;
}

export async function addPageNumbers(
  file: File,
  opts: PageNumberOptions
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const color = hexToRgbColor(opts.color || "#334155");

  pages.forEach((page, idx) => {
    if (opts.skipFirstPage && idx === 0) return;
    const displayNum = opts.startNumber + idx - (opts.skipFirstPage ? 1 : 0);
    const displayTotal = total - (opts.skipFirstPage ? 1 : 0) + (opts.startNumber - 1);

    let text = `${displayNum}`;
    if (opts.format === "page-of-total") text = `Page ${displayNum} of ${displayTotal}`;
    else if (opts.format === "num-of-total") text = `${displayNum} / ${displayTotal}`;
    else if (opts.format === "page-num") text = `Page ${displayNum}`;

    const { width, height } = page.getSize();
    const tw = font.widthOfTextAtSize(text, opts.fontSize);

    let x = (width - tw) / 2;
    if (opts.position.endsWith("left")) x = opts.margin;
    else if (opts.position.endsWith("right")) x = width - tw - opts.margin;

    const y = opts.position.startsWith("top") ? height - opts.margin - opts.fontSize : opts.margin;

    page.drawText(text, { x, y, size: opts.fontSize, font, color });
  });

  return await doc.save({ useObjectStreams: true });
}

export interface SignaturePlacement {
  pageIndex: number; // 0-based
  xPct: number; // 0..1 from left edge
  yPct: number; // 0..1 from top edge
  widthPct: number; // 0..1 relative to page width
  signaturePngBytes: Uint8Array;
  dateStamp?: string;
}

export async function signPdf(
  file: File,
  placements: SignaturePlacement[]
): Promise<Uint8Array> {
  if (placements.length === 0) throw new Error("Add at least one signature placement.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const item of placements) {
    if (item.pageIndex < 0 || item.pageIndex >= doc.getPageCount()) continue;
    const page = doc.getPage(item.pageIndex);
    const { width, height } = page.getSize();
    const img = await doc.embedPng(item.signaturePngBytes);

    const drawW = width * Math.max(0.05, Math.min(0.8, item.widthPct));
    const drawH = drawW * (img.height / Math.max(1, img.width));
    const x = item.xPct * width;
    const y = height - item.yPct * height - drawH;

    page.drawImage(img, {
      x: Math.max(0, Math.min(width - drawW, x)),
      y: Math.max(0, Math.min(height - drawH, y)),
      width: drawW,
      height: drawH,
    });

    if (item.dateStamp?.trim()) {
      page.drawText(item.dateStamp.trim(), {
        x: Math.max(0, Math.min(width - 80, x)),
        y: Math.max(4, y - 12),
        size: 9,
        font,
        color: rgb(0.25, 0.29, 0.35),
      });
    }
  }

  return await doc.save({ useObjectStreams: true });
}

export async function protectPdf(
  file: File,
  password: string,
  algo: "aes256" | "rc4" = "aes256"
): Promise<Uint8Array> {
  if (!password.trim()) throw new Error("Please enter a password.");
  ensureEncryptConfigured();
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Re-save cleanly via pdf-lib first to ensure standard structure
  const doc = await PDFDocument.load(bytes);
  const normalized = await doc.save({ useObjectStreams: false });
  return await lock(normalized, password, { algo });
}

export async function unlockPdfLossless(
  file: File,
  password: string
): Promise<{ bytes: Uint8Array; wasEncrypted: boolean }> {
  ensureEncryptConfigured();
  const raw = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(raw, { ignoreEncryption: true });
  const wasEncrypted = await unlockInPlace(doc, password);
  const saved = await doc.save({ useObjectStreams: true });
  return { bytes: saved, wasEncrypted };
}

export async function repairPdf(file: File): Promise<{
  bytes: Uint8Array;
  pageCount: number;
  recoveredPages: number;
}> {
  const raw = new Uint8Array(await file.arrayBuffer());
  const src = await PDFDocument.load(raw, {
    ignoreEncryption: true,
    throwOnInvalidObject: false,
    updateMetadata: false,
  });

  const out = await PDFDocument.create();
  const total = src.getPageCount();
  let recovered = 0;

  for (let i = 0; i < total; i++) {
    try {
      const [copied] = await out.copyPages(src, [i]);
      out.addPage(copied);
      recovered++;
    } catch {
      // Skip irreparably corrupted page objects while preserving the rest
    }
  }

  if (recovered === 0) {
    throw new Error("Could not recover any readable pages from this file.");
  }

  const bytes = await out.save({ useObjectStreams: false });
  return { bytes, pageCount: total, recoveredPages: recovered };
}

export interface ImagesToPdfOptions {
  pageSize: "fit" | "a4" | "letter";
  orientation: "auto" | "portrait" | "landscape";
  marginPt: number;
  jpegQuality?: number; // 0.4..1
}

export async function imagesToPdf(
  sources: Array<{ blob: Blob; name?: string }>,
  opts: ImagesToPdfOptions,
  onProgress?: (pct: number) => void
): Promise<Uint8Array> {
  if (sources.length === 0) throw new Error("Add at least one image.");
  const doc = await PDFDocument.create();

  for (let i = 0; i < sources.length; i++) {
    const src = sources[i];
    // Convert any image format (including WebP) cleanly to JPEG or PNG via canvas
    const imgData = await normalizeImageForPdf(src.blob, opts.jpegQuality ?? 0.9);
    const embedded =
      imgData.format === "png"
        ? await doc.embedPng(imgData.bytes)
        : await doc.embedJpg(imgData.bytes);

    let pageW = embedded.width;
    let pageH = embedded.height;

    if (opts.pageSize !== "fit") {
      const base = opts.pageSize === "a4" ? [595.28, 841.89] : [612, 792];
      const isLandscape =
        opts.orientation === "landscape" ||
        (opts.orientation === "auto" && embedded.width > embedded.height);
      pageW = isLandscape ? base[1] : base[0];
      pageH = isLandscape ? base[0] : base[1];
    }

    const page = doc.addPage([pageW, pageH]);
    const margin = opts.pageSize === "fit" ? 0 : opts.marginPt;
    const maxW = Math.max(20, pageW - margin * 2);
    const maxH = Math.max(20, pageH - margin * 2);
    const scale = Math.min(maxW / embedded.width, maxH / embedded.height);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;

    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });

    onProgress?.(Math.round(((i + 1) / sources.length) * 100));
  }

  return await doc.save({ useObjectStreams: true });
}

async function normalizeImageForPdf(
  blob: Blob,
  jpegQuality: number
): Promise<{ bytes: Uint8Array; format: "png" | "jpg" }> {
  const mime = blob.type.toLowerCase();
  if (mime === "image/jpeg" || mime === "image/jpg") {
    if (jpegQuality >= 0.95) {
      return { bytes: new Uint8Array(await blob.arrayBuffer()), format: "jpg" };
    }
  }
  if (mime === "image/png" && jpegQuality >= 0.98) {
    return { bytes: new Uint8Array(await blob.arrayBuffer()), format: "png" };
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Image encode failed."))),
        "image/jpeg",
        Math.max(0.4, Math.min(0.95, jpegQuality))
      );
    });
    return { bytes: new Uint8Array(await outBlob.arrayBuffer()), format: "jpg" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Places front and back sides of an ID/NID card centered neatly onto one A4 PDF sheet
 * at true real-world ID-1 card proportions (85.6mm x 53.98mm scaled cleanly).
 */
export async function idCardPairToA4Pdf(
  frontBlob: Blob,
  backBlob?: Blob | null,
  options: { scalePercent?: number; showCutGuide?: boolean } = {}
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4 portrait
  const scaleFactor = (options.scalePercent ?? 100) / 100;
  // Standard CR80 / NID width = 85.6mm (~242.65pt), height = 53.98mm (~153pt)
  const slotW = 242.65 * scaleFactor * 1.15;
  const slotH = 153 * scaleFactor * 1.15;

  const drawSlot = async (blob: Blob, centerY: number) => {
    const normalized = await normalizeImageForPdf(blob, 0.92);
    const img = await doc.embedJpg(normalized.bytes);
    const fit = Math.min(slotW / img.width, slotH / img.height);
    const w = img.width * fit;
    const h = img.height * fit;
    const x = (595.28 - w) / 2;
    const y = centerY - h / 2;

    if (options.showCutGuide !== false) {
      page.drawRectangle({
        x: x - 6,
        y: y - 6,
        width: w + 12,
        height: h + 12,
        borderColor: rgb(0.75, 0.78, 0.82),
        borderWidth: 0.75,
        borderDashArray: [4, 4],
      });
    }

    page.drawImage(img, { x, y, width: w, height: h });
  };

  if (backBlob) {
    await drawSlot(frontBlob, 540);
    await drawSlot(backBlob, 295);
  } else {
    await drawSlot(frontBlob, 421);
  }

  return await doc.save({ useObjectStreams: true });
}

/**
 * Builds a searchable PDF from scanned page canvases/images and their OCR word boxes.
 * Draws invisible text layer precisely behind the image so Ctrl+F / copy-paste works in PDF viewers.
 */
export async function buildSearchablePdf(
  pages: Array<{
    jpegBytes: Uint8Array;
    width: number;
    height: number;
    words?: Array<{ text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }>;
    fullText?: string;
  }>
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const p of pages) {
    // Fit onto A4-ish points maintaining exact aspect ratio
    const pdfW = 595.28;
    const pdfH = pdfW * (p.height / Math.max(1, p.width));
    const page = doc.addPage([pdfW, pdfH]);
    const scaleX = pdfW / Math.max(1, p.width);
    const scaleY = pdfH / Math.max(1, p.height);

    // Draw invisible OCR text layer first (selectable in PDF viewers)
    if (p.words && p.words.length > 0) {
      for (const word of p.words) {
        const safeText = word.text.replace(/[^\x20-\x7E]/g, "");
        if (!safeText) continue;
        const boxH = Math.max(6, (word.bbox.y1 - word.bbox.y0) * scaleY);
        const x = word.bbox.x0 * scaleX;
        const y = pdfH - word.bbox.y1 * scaleY;
        page.drawText(safeText, {
          x,
          y,
          size: Math.min(28, Math.max(5, boxH * 0.85)),
          font,
          opacity: 0,
        });
      }
    } else if (p.fullText) {
      const lines = p.fullText.split(/\r?\n/).slice(0, 80);
      lines.forEach((line, idx) => {
        const safe = line.replace(/[^\x20-\x7E]/g, "").slice(0, 120);
        if (!safe) return;
        page.drawText(safe, {
          x: 24,
          y: Math.max(12, pdfH - 28 - idx * 10),
          size: 8,
          font,
          opacity: 0,
        });
      });
    }

    const img = await doc.embedJpg(p.jpegBytes);
    page.drawImage(img, { x: 0, y: 0, width: pdfW, height: pdfH });
  }

  return await doc.save({ useObjectStreams: true });
}

export async function compressPdfStructural(file: File): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  doc.setTitle("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setProducer("AllOffice Studio");
  return await doc.save({ useObjectStreams: true, addDefaultPage: false });
}

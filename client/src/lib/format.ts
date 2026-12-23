export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[idx]}`;
}

export function calcSavingsPercent(beforeBytes: number, afterBytes: number): number {
  if (beforeBytes <= 0) return 0;
  return Math.round(((beforeBytes - afterBytes) / beforeBytes) * 100);
}

export function stripExtension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot > 0 ? filename.slice(0, dot) : filename;
}

export function safeFileName(name: string, fallback = "document"): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, "_")
    .replace(/\s+/g, "-")
    .replace(/_+/g, "_")
    .slice(0, 120);
  return cleaned || fallback;
}

/**
 * Parses a human-friendly 1-based page range string such as "1-3, 5, 8-10"
 * into deduplicated or ordered 0-based page indices.
 */
export function parsePageRanges(
  input: string,
  totalPages: number,
  options: { preserveOrder?: boolean; deduplicate?: boolean } = {}
): number[] {
  const { preserveOrder = false, deduplicate = true } = options;
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Please enter at least one page number or range (for example: 1-3, 5).");
  }

  const tokens = trimmed.split(/[,;\s]+/).filter(Boolean);
  const indices: number[] = [];
  const seen = new Set<number>();

  const pushPage = (pageNum: number) => {
    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > totalPages) {
      throw new Error(`Page ${pageNum} is out of bounds. This PDF has ${totalPages} page${totalPages === 1 ? "" : "s"}.`);
    }
    const zeroIdx = pageNum - 1;
    if (deduplicate) {
      if (!seen.has(zeroIdx)) {
        seen.add(zeroIdx);
        indices.push(zeroIdx);
      }
    } else {
      indices.push(zeroIdx);
    }
  };

  for (const token of tokens) {
    const match = token.match(/^(\d+)-(\d+)$/);
    if (match) {
      const start = Number(match[1]);
      const end = Number(match[2]);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        throw new Error(`Range "${token}" is out of bounds (1–${totalPages}).`);
      }
      if (start <= end) {
        for (let p = start; p <= end; p++) pushPage(p);
      } else {
        for (let p = start; p >= end; p--) pushPage(p);
      }
      continue;
    }

    if (/^\d+$/.test(token)) {
      pushPage(Number(token));
      continue;
    }

    throw new Error(`Invalid page token "${token}". Use numbers or ranges like 1-4, 6.`);
  }

  if (indices.length === 0) {
    throw new Error("No valid pages matched your selection.");
  }

  if (!preserveOrder) {
    indices.sort((a, b) => a - b);
  }

  return indices;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function bytesToPdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: "application/pdf" });
}

export function bytesToFile(bytes: Uint8Array, filename: string, mimeType = "application/pdf"): File {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy], filename, { type: mimeType });
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/jpeg" | "image/png" | "image/webp" = "image/jpeg",
  quality = 0.9
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("Could not encode image from canvas."));
        else resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image file."));
    img.src = src;
  });
}

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function formatTimeAgo(timestamp: number): string {
  const diff = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diff < 60) return "just now";
  const mins = Math.floor(diff / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function extractErrorMessage(err: unknown, fallback = "Something went wrong."): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err.trim()) return err;
  return fallback;
}

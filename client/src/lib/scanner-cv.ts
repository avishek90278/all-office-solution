export interface Point {
  x: number; // Normalized 0..1 relative to image dimensions
  y: number;
}

export interface QuadCorners {
  tl: Point;
  tr: Point;
  br: Point;
  bl: Point;
}

export type ScanFilterId =
  | "magic"
  | "bw"
  | "original"
  | "grayscale"
  | "lighten"
  | "sharpen";

export interface ScanAdjustments {
  brightness: number; // -50..50
  contrast: number; // -50..50
}

export function defaultQuadCorners(inset = 0.06): QuadCorners {
  return {
    tl: { x: inset, y: inset },
    tr: { x: 1 - inset, y: inset },
    br: { x: 1 - inset, y: 1 - inset },
    bl: { x: inset, y: 1 - inset },
  };
}

/**
 * Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const aug = matrix.map((row, i) => [...row, rhs[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(aug[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(aug[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }
    if (maxVal < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }

    const pivot = aug[col][col];
    for (let j = col; j <= n; j++) {
      aug[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = aug[row][col];
      for (let j = col; j <= n; j++) {
        aug[row][j] -= factor * aug[col][j];
      }
    }
  }

  return aug.map((row) => row[n]);
}

/**
 * Computes the 3x3 projective homography H mapping src -> dst.
 * Returns a 9-element row-major tuple [h0, h1, h2, h3, h4, h5, h6, h7, 1].
 */
export function computeHomography(
  src: [Point, Point, Point, Point],
  dst: [Point, Point, Point, Point]
): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;

    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  const h = solveLinearSystem(A, b);
  if (!h) return null;
  return [...h, 1];
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Estimates crisp document corners from a photo by combining:
 * 1) Luminance & saturation separation from outer border color, and
 * 2) Strongest connected bright/paper component extreme-corner fitting.
 * Falls back cleanly to a subtle inset quad if contrast is low.
 */
export function detectDocumentCorners(sourceCanvas: HTMLCanvasElement): QuadCorners {
  const maxDim = 280;
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(32, Math.round(sourceCanvas.width * scale));
  const h = Math.max(32, Math.round(sourceCanvas.height * scale));

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  if (!ctx) return defaultQuadCorners();
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;

  // Sample average border RGB (background table/desk surface estimate)
  let br = 0, bg = 0, bb = 0, bc = 0;
  const sampleBorder = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    br += data[idx];
    bg += data[idx + 1];
    bb += data[idx + 2];
    bc++;
  };
  for (let x = 0; x < w; x += 2) {
    sampleBorder(x, 1);
    sampleBorder(x, h - 2);
  }
  for (let y = 0; y < h; y += 2) {
    sampleBorder(1, y);
    sampleBorder(w - 2, y);
  }
  br /= bc || 1;
  bg /= bc || 1;
  bb /= bc || 1;

  // Score each pixel for likelihood of being foreground document paper
  const mask = new Uint8Array(w * h);
  let fgCount = 0;

  // Build grayscale & luminance-distance map
  const lum = new Float32Array(w * h);
  const bgDist = new Float32Array(w * h);
  let maxDist = 1;
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const dr = r - br;
    const dg = g - bg;
    const db = b - bb;
    const d = Math.sqrt(dr * dr + dg * dg + db * db);
    bgDist[i] = d;
    if (d > maxDist) maxDist = d;
  }

  // Otsu-like threshold on bgDist
  const bins = 64;
  const hist = new Float32Array(bins);
  for (let i = 0; i < w * h; i++) {
    const bin = Math.min(bins - 1, Math.floor((bgDist[i] / maxDist) * bins));
    hist[bin]++;
  }
  const total = w * h;
  let sumAll = 0;
  for (let t = 0; t < bins; t++) sumAll += t * hist[t];
  let sumB = 0, wB = 0, bestVar = -1, bestT = 20;
  for (let t = 0; t < bins; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > bestVar) {
      bestVar = between;
      bestT = t;
    }
  }

  const distThreshold = Math.max(26, (bestT / bins) * maxDist * 0.92);
  for (let i = 0; i < w * h; i++) {
    // Also tolerate low-saturation bright paper when background is similarly neutral
    if (bgDist[i] >= distThreshold) {
      mask[i] = 1;
      fgCount++;
    }
  }

  const ratio = fgCount / total;
  if (ratio < 0.08 || ratio > 0.92) {
    return defaultQuadCorners(0.05);
  }

  // Find largest 4-connected component so stray desk clutter is ignored
  const visited = new Uint8Array(w * h);
  let bestPixels: number[] = [];
  const queue = new Int32Array(w * h);

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const start = y * w + x;
      if (!mask[start] || visited[start]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;
      const comp: number[] = [];

      while (head < tail) {
        const p = queue[head++];
        comp.push(p);
        const px = p % w;
        const py = (p - px) / w;
        if (px > 1 && mask[p - 1] && !visited[p - 1]) { visited[p - 1] = 1; queue[tail++] = p - 1; }
        if (px < w - 2 && mask[p + 1] && !visited[p + 1]) { visited[p + 1] = 1; queue[tail++] = p + 1; }
        if (py > 1 && mask[p - w] && !visited[p - w]) { visited[p - w] = 1; queue[tail++] = p - w; }
        if (py < h - 2 && mask[p + w] && !visited[p + w]) { visited[p + w] = 1; queue[tail++] = p + w; }
      }

      if (comp.length > bestPixels.length) {
        bestPixels = comp;
      }
    }
  }

  if (bestPixels.length < total * 0.08) {
    return defaultQuadCorners(0.05);
  }

  // Find extreme corners via sum (x+y) and diff (x-y) on boundary pixels
  let minSum = Infinity, maxSum = -Infinity;
  let minDiff = Infinity, maxDiff = -Infinity;
  let tlIdx = bestPixels[0], brIdx = bestPixels[0], trIdx = bestPixels[0], blIdx = bestPixels[0];

  for (const p of bestPixels) {
    const x = p % w;
    const y = (p - x) / w;
    const s = x + y;
    const d = x - y;
    if (s < minSum) { minSum = s; tlIdx = p; }
    if (s > maxSum) { maxSum = s; brIdx = p; }
    if (d > maxDiff) { maxDiff = d; trIdx = p; }
    if (d < minDiff) { minDiff = d; blIdx = p; }
  }

  const toPoint = (p: number): Point => {
    const x = p % w;
    const y = (p - x) / w;
    return {
      x: Math.max(0.01, Math.min(0.99, x / (w - 1))),
      y: Math.max(0.01, Math.min(0.99, y / (h - 1))),
    };
  };

  const quad: QuadCorners = {
    tl: toPoint(tlIdx),
    tr: toPoint(trIdx),
    br: toPoint(brIdx),
    bl: toPoint(blIdx),
  };

  // Sanity check quad area via shoelace formula
  const pts = [quad.tl, quad.tr, quad.br, quad.bl];
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  area = Math.abs(area) / 2;
  if (area < 0.08 || area > 0.96) {
    return defaultQuadCorners(0.05);
  }

  return quad;
}

/**
 * Applies a projective perspective warp using inverse homography + bilinear interpolation.
 */
export function warpPerspective(
  sourceCanvas: HTMLCanvasElement,
  corners: QuadCorners,
  maxOutputDim = 2200
): HTMLCanvasElement {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;

  const srcPts: [Point, Point, Point, Point] = [
    { x: corners.tl.x * sw, y: corners.tl.y * sh },
    { x: corners.tr.x * sw, y: corners.tr.y * sh },
    { x: corners.br.x * sw, y: corners.br.y * sh },
    { x: corners.bl.x * sw, y: corners.bl.y * sh },
  ];

  const topW = dist(srcPts[0], srcPts[1]);
  const bottomW = dist(srcPts[3], srcPts[2]);
  const leftH = dist(srcPts[0], srcPts[3]);
  const rightH = dist(srcPts[1], srcPts[2]);

  let outW = Math.max(64, Math.round(Math.max(topW, bottomW)));
  let outH = Math.max(64, Math.round(Math.max(leftH, rightH)));

  if (Math.max(outW, outH) > maxOutputDim) {
    const ratio = maxOutputDim / Math.max(outW, outH);
    outW = Math.round(outW * ratio);
    outH = Math.round(outH * ratio);
  }

  const dstPts: [Point, Point, Point, Point] = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ];

  // Inverse mapping: destination -> source
  const Hinv = computeHomography(dstPts, srcPts);
  if (!Hinv) {
    const fallback = document.createElement("canvas");
    fallback.width = sw;
    fallback.height = sh;
    fallback.getContext("2d")?.drawImage(sourceCanvas, 0, 0);
    return fallback;
  }

  const srcCtx = sourceCanvas.getContext("2d", { willReadFrequently: true });
  if (!srcCtx) throw new Error("Canvas context unavailable.");
  const srcData = srcCtx.getImageData(0, 0, sw, sh).data;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) throw new Error("Output canvas context unavailable.");
  const outImg = outCtx.createImageData(outW, outH);
  const dst = outImg.data;

  const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = Hinv;

  for (let y = 0; y < outH; y++) {
    const h1y = h1 * y + h2;
    const h4y = h4 * y + h5;
    const h7y = h7 * y + h8;

    for (let x = 0; x < outW; x++) {
      const denom = h6 * x + h7y;
      if (Math.abs(denom) < 1e-9) continue;
      const sx = (h0 * x + h1y) / denom;
      const sy = (h3 * x + h4y) / denom;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) {
        const clampedX = Math.max(0, Math.min(sw - 1, Math.round(sx)));
        const clampedY = Math.max(0, Math.min(sh - 1, Math.round(sy)));
        const si = (clampedY * sw + clampedX) * 4;
        const di = (y * outW + x) * 4;
        dst[di] = srcData[si];
        dst[di + 1] = srcData[si + 1];
        dst[di + 2] = srcData[si + 2];
        dst[di + 3] = 255;
        continue;
      }

      const fx = sx - x0;
      const fy = sy - y0;
      const fx1 = 1 - fx;
      const fy1 = 1 - fy;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;

      const w00 = fx1 * fy1;
      const w10 = fx * fy1;
      const w01 = fx1 * fy;
      const w11 = fx * fy;

      const di = (y * outW + x) * 4;
      dst[di] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
      dst[di + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
      dst[di + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
      dst[di + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Computes an integral image of a grayscale array for O(1) local mean illumination estimation.
 */
function buildIntegralImage(gray: Float32Array, w: number, h: number): Float64Array {
  const stride = w + 1;
  const ii = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const base = (y + 1) * stride;
    const prev = y * stride;
    for (let x = 0; x < w; x++) {
      rowSum += gray[y * w + x];
      ii[base + x + 1] = ii[prev + x + 1] + rowSum;
    }
  }
  return ii;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Applies CamScanner-style document enhancement filters:
 * - magic: shadow removal via local background division + crisp ink contrast
 * - bw: adaptive local threshold for crisp black & white printouts
 * - grayscale: clean neutral grayscale with subtle contrast lift
 * - lighten: eco-print bright background
 * - sharpen: 3x3 unsharp mask
 * - original: untouched (except brightness/contrast sliders)
 */
export function applyScanFilter(
  inputCanvas: HTMLCanvasElement,
  filter: ScanFilterId,
  adjustments: ScanAdjustments = { brightness: 0, contrast: 0 }
): HTMLCanvasElement {
  const w = inputCanvas.width;
  const h = inputCanvas.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas context unavailable.");
  ctx.drawImage(inputCanvas, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const count = w * h;

  const needsLocalMean = filter === "magic" || filter === "bw" || filter === "lighten";
  let ii: Float64Array | null = null;
  let radius = 16;

  if (needsLocalMean) {
    const gray = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    }
    ii = buildIntegralImage(gray, w, h);
    radius = Math.max(12, Math.min(48, Math.round(Math.min(w, h) * 0.045)));
  }

  const stride = w + 1;
  const getLocalMean = (x: number, y: number): number => {
    if (!ii) return 128;
    const x0 = Math.max(0, x - radius);
    const y0 = Math.max(0, y - radius);
    const x1 = Math.min(w, x + radius + 1);
    const y1 = Math.min(h, y + radius + 1);
    const area = (x1 - x0) * (y1 - y0);
    const sum =
      ii[y1 * stride + x1] -
      ii[y0 * stride + x1] -
      ii[y1 * stride + x0] +
      ii[y0 * stride + x0];
    return sum / (area || 1);
  };

  if (filter === "sharpen") {
    const srcCopy = new Uint8ClampedArray(d);
    const amount = 0.85;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = srcCopy[i + c];
          const blur =
            (srcCopy[i + c - 4] +
              srcCopy[i + c + 4] +
              srcCopy[i + c - w * 4] +
              srcCopy[i + c + w * 4] +
              center) /
            5;
          d[i + c] = clamp255(center + amount * (center - blur) * 2.1);
        }
      }
    }
  } else if (filter !== "original") {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (filter === "grayscale") {
          const lifted = clamp255((lum - 128) * 1.18 + 136);
          d[i] = lifted;
          d[i + 1] = lifted;
          d[i + 2] = lifted;
        } else if (filter === "bw") {
          const localMean = getLocalMean(x, y);
          // Crisp adaptive threshold tuned for dark ink on white paper
          const threshold = localMean * 0.88 - 4;
          const v = lum < threshold ? 12 : 255;
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
        } else if (filter === "lighten") {
          const localMean = Math.max(40, getLocalMean(x, y));
          const gain = Math.min(2.2, 244 / localMean);
          d[i] = clamp255(r * gain * 1.02);
          d[i + 1] = clamp255(g * gain * 1.02);
          d[i + 2] = clamp255(b * gain * 1.02);
        } else if (filter === "magic") {
          // Local illumination normalization removes shadows & warm paper cast
          // while preserving colorful stamps, signatures, and highlighters.
          const localMean = Math.max(36, getLocalMean(x, y));
          const normScale = Math.min(2.4, 245 / localMean);
          let nr = r * normScale;
          let ng = g * normScale;
          let nb = b * normScale;

          // S-curve contrast push for crisp white paper & punchy ink
          const push = (v: number) => {
            const xNorm = clamp255(v) / 255;
            if (xNorm > 0.88) return 255;
            return clamp255((xNorm - 0.5) * 1.28 * 255 + 132);
          };
          nr = push(nr);
          ng = push(ng);
          nb = push(nb);

          // Mild saturation boost for stamps/blue pen ink
          const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb;
          const sat = 1.18;
          d[i] = clamp255(nl + (nr - nl) * sat);
          d[i + 1] = clamp255(nl + (ng - nl) * sat);
          d[i + 2] = clamp255(nl + (nb - nl) * sat);
        }
      }
    }
  }

  // Apply fine brightness / contrast adjustments
  const brightness = adjustments.brightness * 1.8;
  const contrastFactor =
    (259 * (adjustments.contrast * 2.2 + 255)) /
    (255 * (259 - adjustments.contrast * 2.2));
  if (adjustments.brightness !== 0 || adjustments.contrast !== 0) {
    for (let i = 0; i < d.length; i += 4) {
      d[i] = clamp255(contrastFactor * (d[i] + brightness - 128) + 128);
      d[i + 1] = clamp255(contrastFactor * (d[i + 1] + brightness - 128) + 128);
      d[i + 2] = clamp255(contrastFactor * (d[i + 2] + brightness - 128) + 128);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function rotateCanvas90(source: HTMLCanvasElement, quarterTurns = 1): HTMLCanvasElement {
  const turns = ((quarterTurns % 4) + 4) % 4;
  if (turns === 0) return source;
  const swap = turns % 2 === 1;
  const out = document.createElement("canvas");
  out.width = swap ? source.height : source.width;
  out.height = swap ? source.width : source.height;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return out;
}

export function fileOrBlobToCanvas(blob: Blob, maxDim = 2200): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable.");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas);
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image."));
    };
    img.src = url;
  });
}

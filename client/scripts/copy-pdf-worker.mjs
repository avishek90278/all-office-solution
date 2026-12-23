import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const publicDir = path.join(clientRoot, 'public');

const candidates = [
  path.join(clientRoot, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'),
  path.join(clientRoot, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
  path.join(clientRoot, 'node_modules/pdfjs-dist/build/pdf.worker.mjs'),
];

const source = candidates.find((candidate) => fs.existsSync(candidate));
if (!source) {
  console.warn('[sync-worker] Could not locate pdf.worker.min.mjs in node_modules/pdfjs-dist.');
  process.exit(0);
}

fs.mkdirSync(publicDir, { recursive: true });
const destination = path.join(publicDir, 'pdf.worker.min.mjs');
fs.copyFileSync(source, destination);
console.log(`[sync-worker] Copied ${path.relative(clientRoot, source)} -> public/pdf.worker.min.mjs`);

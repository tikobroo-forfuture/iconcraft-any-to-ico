import JSZip from 'jszip';
import { SourceImageItem } from '../types/icon';
import { encodeIcoBinary, loadImageElement, triggerBlobDownload } from './iconEngine';
import { encodeSmartPng } from './pngEncoder';

export type UniversalFormat = 'png' | 'jpeg' | 'webp' | 'avif' | 'bmp' | 'gif' | 'pdf' | 'ico';

export interface UniversalConvertSettings {
  format: UniversalFormat;
  quality: number; // 10 - 100
  enableTargetSize: boolean;
  targetSizeKB: number; // e.g., 200
  resizeEnabled: boolean;
  maxWidth: number;
  maxHeight: number;
  opaqueBgColor: string; // used for jpeg / bmp / pdf when source has transparency
  combinePdf: boolean;
}

export interface ConvertedUniversalFile {
  id: string;
  sourceId: string;
  sourceName: string;
  fileName: string;
  format: UniversalFormat;
  width: number;
  height: number;
  originalBytes: number;
  outputBytes: number;
  savingsPercent: number;
  blob: Blob;
  url: string;
  note: string;
}

export const UNIVERSAL_FORMAT_OPTIONS: Array<{
  id: UniversalFormat;
  label: string;
  ext: string;
  desc: string;
  supportsQuality: boolean;
  isOpaque: boolean;
}> = [
  { id: 'webp', label: 'WebP', ext: 'webp', desc: 'ไฟล์เล็กมาก เหมาะกับเว็บยุคใหม่', supportsQuality: true, isOpaque: false },
  { id: 'png', label: 'PNG', ext: 'png', desc: 'คมชัด รองรับพื้นหลังโปร่งใส', supportsQuality: false, isOpaque: false },
  { id: 'jpeg', label: 'JPG', ext: 'jpg', desc: 'รูปถ่ายทั่วไป เปิดได้ทุกอุปกรณ์', supportsQuality: true, isOpaque: true },
  { id: 'avif', label: 'AVIF', ext: 'avif', desc: 'บีบอัดสูงสุดยุคใหม่ (fallback WebP หากเบราว์เซอร์ไม่รองรับ)', supportsQuality: true, isOpaque: false },
  { id: 'gif', label: 'GIF', ext: 'gif', desc: 'กราฟิก 256 สี ใช้งานทั่วไป', supportsQuality: false, isOpaque: false },
  { id: 'bmp', label: 'BMP', ext: 'bmp', desc: 'บิตแมปไม่บีบอัด (24-bit)', supportsQuality: false, isOpaque: true },
  { id: 'pdf', label: 'PDF', ext: 'pdf', desc: 'เอกสารพร้อมพิมพ์หรือรวมหลายรูปเป็นเล่ม', supportsQuality: true, isOpaque: true },
  { id: 'ico', label: 'ICO', ext: 'ico', desc: 'ไฟล์ไอคอน Windows หลายขนาด', supportsQuality: false, isOpaque: false },
];

export const DEFAULT_UNIVERSAL_SETTINGS: UniversalConvertSettings = {
  format: 'webp',
  quality: 84,
  enableTargetSize: false,
  targetSizeKB: 200,
  resizeEnabled: false,
  maxWidth: 1920,
  maxHeight: 1920,
  opaqueBgColor: '#FFFFFF',
  combinePdf: false,
};

function canvasToBlobSafe(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mime, quality);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Encodes a 24-bit uncompressed Windows BMP binary Blob from canvas RGBA pixels.
 */
export function encodeBmp24(imageData: ImageData, bgColorHex = '#FFFFFF'): Blob {
  const { width, height, data } = imageData;
  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;

  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  const bgR = parseInt(bgColorHex.slice(1, 3), 16) || 255;
  const bgG = parseInt(bgColorHex.slice(3, 5), 16) || 255;
  const bgB = parseInt(bgColorHex.slice(5, 7), 16) || 255;

  // BITMAPFILEHEADER
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // positive = bottom-up
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(30, 0, true);
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true);
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    const rowStart = 54 + y * rowSize;
    for (let x = 0; x < width; x++) {
      const idx = (srcY * width + x) * 4;
      const a = data[idx + 3] / 255;
      const r = Math.round(data[idx] * a + bgR * (1 - a));
      const g = Math.round(data[idx + 1] * a + bgG * (1 - a));
      const b = Math.round(data[idx + 2] * a + bgB * (1 - a));
      const dst = rowStart + x * 3;
      out[dst] = b;
      out[dst + 1] = g;
      out[dst + 2] = r;
    }
  }

  return new Blob([buffer], { type: 'image/bmp' });
}

/**
 * Spec-compliant GIF89a encoder with 6x6x6 web+adaptive palette quantization & LZW compression.
 */
export function encodeGif89a(imageData: ImageData): Blob {
  const { width, height, data } = imageData;
  const pixelCount = width * height;

  // Build 256-color palette: index 0 = transparent, 1..216 = 6x6x6 cube, 217..255 = grayscale ramp
  const palette = new Uint8Array(256 * 3);
  palette[0] = 0;
  palette[1] = 0;
  palette[2] = 0;

  let pIdx = 1;
  const levels = [0, 51, 102, 153, 204, 255];
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        palette[pIdx * 3] = levels[r];
        palette[pIdx * 3 + 1] = levels[g];
        palette[pIdx * 3 + 2] = levels[b];
        pIdx++;
      }
    }
  }
  while (pIdx < 256) {
    const v = Math.round(((pIdx - 217) / 38) * 255);
    palette[pIdx * 3] = v;
    palette[pIdx * 3 + 1] = v;
    palette[pIdx * 3 + 2] = v;
    pIdx++;
  }

  // Map pixels to palette indices with light Floyd-Steinberg error diffusion for smooth gradients
  const indices = new Uint8Array(pixelCount);
  const errR = new Float32Array(pixelCount);
  const errG = new Float32Array(pixelCount);
  const errB = new Float32Array(pixelCount);
  let hasTransparency = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const a = data[i * 4 + 3];
      if (a < 128) {
        indices[i] = 0;
        hasTransparency = true;
        continue;
      }
      const r = Math.max(0, Math.min(255, data[i * 4] + errR[i]));
      const g = Math.max(0, Math.min(255, data[i * 4 + 1] + errG[i]));
      const b = Math.max(0, Math.min(255, data[i * 4 + 2] + errB[i]));

      const ri = Math.round((r / 255) * 5);
      const gi = Math.round((g / 255) * 5);
      const bi = Math.round((b / 255) * 5);
      let best = 1 + ri * 36 + gi * 6 + bi;

      // Check grayscale ramp for neutral tones
      const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
      if (maxDiff < 14) {
        const gray = (r + g + b) / 3;
        const gIdx = 217 + Math.min(38, Math.max(0, Math.round((gray / 255) * 38)));
        const dCube =
          (r - palette[best * 3]) ** 2 +
          (g - palette[best * 3 + 1]) ** 2 +
          (b - palette[best * 3 + 2]) ** 2;
        const dGray =
          (r - palette[gIdx * 3]) ** 2 +
          (g - palette[gIdx * 3 + 1]) ** 2 +
          (b - palette[gIdx * 3 + 2]) ** 2;
        if (dGray < dCube) best = gIdx;
      }

      indices[i] = best;
      const dr = (r - palette[best * 3]) * 0.75;
      const dg = (g - palette[best * 3 + 1]) * 0.75;
      const db = (b - palette[best * 3 + 2]) * 0.75;

      if (x + 1 < width) {
        errR[i + 1] += dr * (7 / 16);
        errG[i + 1] += dg * (7 / 16);
        errB[i + 1] += db * (7 / 16);
      }
      if (y + 1 < height) {
        if (x > 0) {
          errR[i + width - 1] += dr * (3 / 16);
          errG[i + width - 1] += dg * (3 / 16);
          errB[i + width - 1] += db * (3 / 16);
        }
        errR[i + width] += dr * (5 / 16);
        errG[i + width] += dg * (5 / 16);
        errB[i + width] += db * (5 / 16);
        if (x + 1 < width) {
          errR[i + width + 1] += dr * (1 / 16);
          errG[i + width + 1] += dg * (1 / 16);
          errB[i + width + 1] += db * (1 / 16);
        }
      }
    }
  }

  // LZW Compression (minCodeSize = 8)
  const minCodeSize = 8;
  const clearCode = 256;
  const eoiCode = 257;
  const bytesOut: number[] = [];

  // Header + Logical Screen Descriptor
  bytesOut.push(
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61, // GIF89a
    width & 0xff, (width >> 8) & 0xff,
    height & 0xff, (height >> 8) & 0xff,
    0xf7, // Global Color Table flag (1), color res (7), sort (0), size (7 -> 256 colors)
    0, // bg color index
    0 // pixel aspect ratio
  );
  for (let i = 0; i < palette.length; i++) bytesOut.push(palette[i]);

  if (hasTransparency) {
    // Graphic Control Extension for transparent index 0
    bytesOut.push(0x21, 0xf9, 0x04, 0x01, 0x00, 0x00, 0x00, 0x00);
  }

  // Image Descriptor
  bytesOut.push(
    0x2c,
    0, 0, 0, 0,
    width & 0xff, (width >> 8) & 0xff,
    height & 0xff, (height >> 8) & 0xff,
    0x00
  );
  bytesOut.push(minCodeSize);

  const subBlock: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;

  const flushSubBlock = () => {
    if (subBlock.length > 0) {
      bytesOut.push(subBlock.length);
      for (let i = 0; i < subBlock.length; i++) bytesOut.push(subBlock[i]);
      subBlock.length = 0;
    }
  };

  const writeCode = (code: number, size: number) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      subBlock.push(bitBuf & 0xff);
      if (subBlock.length === 255) flushSubBlock();
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map<number, number>();

  writeCode(clearCode, codeSize);
  let prefix = indices[0] ?? 0;

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
    } else {
      writeCode(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        writeCode(clearCode, codeSize);
        dict = new Map<number, number>();
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }

  writeCode(prefix, codeSize);
  writeCode(eoiCode, codeSize);
  if (bitCount > 0) {
    subBlock.push(bitBuf & 0xff);
  }
  flushSubBlock();
  bytesOut.push(0x00); // Block terminator
  bytesOut.push(0x3b); // GIF Trailer

  return new Blob([new Uint8Array(bytesOut)], { type: 'image/gif' });
}

/**
 * Builds a clean, spec-compliant PDF 1.4 document embedding one or more JPEG image pages.
 */
export function buildPdfFromJpegs(
  pages: Array<{ jpegBytes: Uint8Array; width: number; height: number }>
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    cursor += bytes.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object 1: Catalog, Object 2: Pages
  // For each page i:
  //   Page obj = 3 + i*3
  //   Image XObject = 4 + i*3
  //   Content stream = 5 + i*3
  const pageIds: number[] = [];
  for (let i = 0; i < pages.length; i++) {
    pageIds.push(3 + i * 3);
  }

  offsets.push(cursor);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(cursor);
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`
  );

  for (let i = 0; i < pages.length; i++) {
    const { jpegBytes, width, height } = pages[i];
    const pageObjId = 3 + i * 3;
    const imgObjId = 4 + i * 3;
    const contentObjId = 5 + i * 3;

    // Fit nicely to PDF points (72 DPI capped to max 842pt longest side for comfortable viewing/printing)
    const maxPt = 842;
    const scale = Math.min(1, maxPt / Math.max(width, height));
    const ptW = +(width * scale).toFixed(2);
    const ptH = +(height * scale).toFixed(2);

    offsets.push(cursor);
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    offsets.push(cursor);
    pushStr(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');

    const contentStream = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets.push(cursor);
    pushStr(
      `${contentObjId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
    );
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

function renderSourceToCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  fillBg?: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  if (fillBg) {
    ctx.fillStyle = fillBg;
    ctx.fillRect(0, 0, targetW, targetH);
  } else {
    ctx.clearRect(0, 0, targetW, targetH);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas;
}

function computeTargetDimensions(
  srcW: number,
  srcH: number,
  settings: UniversalConvertSettings
): { width: number; height: number } {
  if (!settings.resizeEnabled) return { width: srcW, height: srcH };
  const maxW = Math.max(16, settings.maxWidth || srcW);
  const maxH = Math.max(16, settings.maxHeight || srcH);
  const ratio = Math.min(1, maxW / srcW, maxH / srcH);
  return {
    width: Math.max(1, Math.round(srcW * ratio)),
    height: Math.max(1, Math.round(srcH * ratio)),
  };
}

/**
 * Binary-search quality (and gentle scale step-down if needed) to meet target KB cleanly.
 */
async function encodeLossyToTargetSize(
  img: HTMLImageElement,
  baseW: number,
  baseH: number,
  mime: 'image/jpeg' | 'image/webp' | 'image/avif',
  targetBytes: number,
  fillBg?: string
): Promise<{ blob: Blob; width: number; height: number; qualityUsed: number; note: string }> {
  let scale = 1;
  let bestBlob: Blob | null = null;
  let bestW = baseW;
  let bestH = baseH;
  let bestQ = 0.85;

  for (let attempt = 0; attempt < 4; attempt++) {
    const w = Math.max(32, Math.round(baseW * scale));
    const h = Math.max(32, Math.round(baseH * scale));
    const canvas = renderSourceToCanvas(img, w, h, fillBg);

    let lo = 0.12;
    let hi = 0.96;
    let candidate: Blob | null = null;
    let candidateQ = hi;

    for (let step = 0; step < 7; step++) {
      const mid = (lo + hi) / 2;
      const b = await canvasToBlobSafe(canvas, mime, mid);
      if (!b) break;
      if (b.size <= targetBytes) {
        candidate = b;
        candidateQ = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    if (candidate) {
      return {
        blob: candidate,
        width: w,
        height: h,
        qualityUsed: Math.round(candidateQ * 100),
        note: `ปรับอัตโนมัติตามเป้า ≤ ${Math.round(targetBytes / 1024)} KB (คุณภาพ ${Math.round(candidateQ * 100)}%${scale < 1 ? `, ย่อ ${Math.round(scale * 100)}%` : ''})`,
      };
    }

    // Save smallest at lo quality in case even smallest exceeds target
    const minBlob = await canvasToBlobSafe(canvas, mime, 0.12);
    if (minBlob && (!bestBlob || minBlob.size < bestBlob.size)) {
      bestBlob = minBlob;
      bestW = w;
      bestH = h;
      bestQ = 12;
    }
    scale *= 0.75;
  }

  if (!bestBlob) {
    const fallbackCanvas = renderSourceToCanvas(img, baseW, baseH, fillBg);
    bestBlob = (await canvasToBlobSafe(fallbackCanvas, 'image/webp', 0.7))!;
  }
  return {
    blob: bestBlob,
    width: bestW,
    height: bestH,
    qualityUsed: bestQ,
    note: `บีบอัดเล็กสุดเท่าที่ทำได้ (${Math.round(bestBlob.size / 1024)} KB)`,
  };
}

export async function convertUniversalBatch(
  sources: SourceImageItem[],
  settings: UniversalConvertSettings
): Promise<ConvertedUniversalFile[]> {
  if (sources.length === 0) return [];

  const targetBytes = Math.max(10, settings.targetSizeKB) * 1024;
  const results: ConvertedUniversalFile[] = [];

  // Special case: Combined multi-page PDF
  if (settings.format === 'pdf' && settings.combinePdf && sources.length > 1) {
    const pdfPages: Array<{ jpegBytes: Uint8Array; width: number; height: number }> = [];
    let totalOrig = 0;

    for (const src of sources) {
      totalOrig += src.originalSize;
      const img = await loadImageElement(src.previewUrl);
      const { width, height } = computeTargetDimensions(src.width, src.height, settings);
      const canvas = renderSourceToCanvas(img, width, height, settings.opaqueBgColor);
      const jpegBlob = (await canvasToBlobSafe(canvas, 'image/jpeg', settings.quality / 100))!;
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      pdfPages.push({ jpegBytes, width, height });
    }

    const pdfBlob = buildPdfFromJpegs(pdfPages);
    const savings =
      totalOrig > 0 ? Math.max(0, Math.round(((totalOrig - pdfBlob.size) / totalOrig) * 100)) : 0;

    results.push({
      id: `pdf-combined-${Date.now()}`,
      sourceId: sources[0].id,
      sourceName: `${sources.length} รูปภาพรวมเล่ม`,
      fileName: `iconcraft-bundle-${sources.length}-pages.pdf`,
      format: 'pdf',
      width: pdfPages[0].width,
      height: pdfPages[0].height,
      originalBytes: totalOrig,
      outputBytes: pdfBlob.size,
      savingsPercent: savings,
      blob: pdfBlob,
      url: URL.createObjectURL(pdfBlob),
      note: `เอกสาร PDF รวม ${sources.length} หน้า`,
    });
    return results;
  }

  for (const src of sources) {
    const img = await loadImageElement(src.previewUrl);
    const { width, height } = computeTargetDimensions(src.width, src.height, settings);
    const q = Math.max(0.1, Math.min(1, settings.quality / 100));

    let blob: Blob;
    let outW = width;
    let outH = height;
    let ext = UNIVERSAL_FORMAT_OPTIONS.find((f) => f.id === settings.format)?.ext || 'png';
    let note = '';

    if (settings.format === 'jpeg' || settings.format === 'webp' || settings.format === 'avif') {
      const mimeMap = {
        jpeg: 'image/jpeg',
        webp: 'image/webp',
        avif: 'image/avif',
      } as const;
      let targetMime: 'image/jpeg' | 'image/webp' | 'image/avif' = mimeMap[settings.format];
      const fillBg = settings.format === 'jpeg' ? settings.opaqueBgColor : undefined;

      // Test browser AVIF encode support, fallback gracefully to WebP if unsupported
      if (targetMime === 'image/avif') {
        const probe = document.createElement('canvas');
        probe.width = 4;
        probe.height = 4;
        const probeBlob = await canvasToBlobSafe(probe, 'image/avif', 0.8);
        if (!probeBlob || probeBlob.type !== 'image/avif') {
          targetMime = 'image/webp';
          ext = 'webp';
          note = 'เบราว์เซอร์ไม่รองรับการเข้ารหัส AVIF (บันทึกเป็น WebP แทน) · ';
        }
      }

      if (settings.enableTargetSize) {
        const res = await encodeLossyToTargetSize(img, width, height, targetMime, targetBytes, fillBg);
        blob = res.blob;
        outW = res.width;
        outH = res.height;
        note += res.note;
      } else {
        const canvas = renderSourceToCanvas(img, width, height, fillBg);
        blob = (await canvasToBlobSafe(canvas, targetMime, q))!;
        note += `คุณภาพ ${settings.quality}%`;
      }
    } else if (settings.format === 'png') {
      let scale = 1;
      let finalBlob: Blob | null = null;
      let usedNote = 'PNG บีบอัดอัจฉริยะ';

      const maxAttempts = settings.enableTargetSize ? 4 : 1;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        outW = Math.max(32, Math.round(width * scale));
        outH = Math.max(32, Math.round(height * scale));
        const canvas = renderSourceToCanvas(img, outW, outH);
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        const imgData = ctx.getImageData(0, 0, outW, outH);
        const encoded = encodeSmartPng(imgData.data, outW, outH, {
          autoCompress: true,
          mode: settings.enableTargetSize ? 'maximum' : 'balanced',
          quality: settings.quality,
        });
        const nativeBlob = (await canvasToBlobSafe(canvas, 'image/png'))!;
        const candidate =
          encoded.bytes.length <= nativeBlob.size
            ? new Blob([new Uint8Array(encoded.bytes)], { type: 'image/png' })
            : nativeBlob;

        finalBlob = candidate;
        usedNote =
          encoded.bytes.length <= nativeBlob.size
            ? `${encoded.note}${scale < 1 ? ` (ย่อ ${Math.round(scale * 100)}%)` : ''}`
            : 'PNG มาตรฐาน';

        if (!settings.enableTargetSize || candidate.size <= targetBytes) break;
        scale *= 0.72;
      }
      blob = finalBlob!;
      note = usedNote;
    } else if (settings.format === 'bmp') {
      const canvas = renderSourceToCanvas(img, width, height, settings.opaqueBgColor);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      blob = encodeBmp24(ctx.getImageData(0, 0, width, height), settings.opaqueBgColor);
      note = 'BMP 24-bit ไม่สูญเสียข้อมูล';
    } else if (settings.format === 'gif') {
      const canvas = renderSourceToCanvas(img, width, height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      blob = encodeGif89a(ctx.getImageData(0, 0, width, height));
      note = 'GIF89a 256 สี (Floyd-Steinberg)';
    } else if (settings.format === 'pdf') {
      let jpegBlob: Blob;
      if (settings.enableTargetSize) {
        const res = await encodeLossyToTargetSize(
          img,
          width,
          height,
          'image/jpeg',
          Math.max(8192, targetBytes - 2048),
          settings.opaqueBgColor
        );
        jpegBlob = res.blob;
        outW = res.width;
        outH = res.height;
        note = `PDF 1 หน้า · ${res.note}`;
      } else {
        const canvas = renderSourceToCanvas(img, width, height, settings.opaqueBgColor);
        jpegBlob = (await canvasToBlobSafe(canvas, 'image/jpeg', q))!;
        note = `PDF 1 หน้า (คุณภาพภาพ ${settings.quality}%)`;
      }
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      blob = buildPdfFromJpegs([{ jpegBytes, width: outW, height: outH }]);
    } else {
      // ICO multi-size
      const icoSizes = [16, 32, 48, 128, 256];
      const frames: Array<{ size: number; pngBytes: Uint8Array }> = [];
      for (const sz of icoSizes) {
        const canvas = document.createElement('canvas');
        canvas.width = sz;
        canvas.height = sz;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        const s = Math.min(sz / img.naturalWidth, sz / img.naturalHeight);
        const dw = img.naturalWidth * s;
        const dh = img.naturalHeight * s;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, (sz - dw) / 2, (sz - dh) / 2, dw, dh);
        const raw = (await canvasToBlobSafe(canvas, 'image/png'))!;
        frames.push({ size: sz, pngBytes: new Uint8Array(await raw.arrayBuffer()) });
      }
      blob = encodeIcoBinary(frames);
      outW = 256;
      outH = 256;
      note = 'ICO รวม 5 ขนาด (16–256px)';
    }

    const savings =
      src.originalSize > 0
        ? Math.round(((src.originalSize - blob.size) / src.originalSize) * 100)
        : 0;

    results.push({
      id: `${src.id}-${settings.format}-${Date.now()}`,
      sourceId: src.id,
      sourceName: src.name,
      fileName: `${src.baseName}.${ext}`,
      format: settings.format,
      width: outW,
      height: outH,
      originalBytes: src.originalSize,
      outputBytes: blob.size,
      savingsPercent: savings,
      blob,
      url: URL.createObjectURL(blob),
      note,
    });
  }

  return results;
}

export async function downloadUniversalBatchZip(files: ConvertedUniversalFile[]): Promise<void> {
  if (files.length === 0) return;
  if (files.length === 1) {
    triggerBlobDownload(files[0].blob, files[0].fileName);
    return;
  }
  const zip = new JSZip();
  const usedNames = new Set<string>();
  for (const file of files) {
    let name = file.fileName;
    let n = 1;
    while (usedNames.has(name)) {
      const dot = file.fileName.lastIndexOf('.');
      name =
        dot > 0
          ? `${file.fileName.slice(0, dot)}-${n}${file.fileName.slice(dot)}`
          : `${file.fileName}-${n}`;
      n++;
    }
    usedNames.add(name);
    zip.file(name, file.blob);
  }
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  triggerBlobDownload(blob, `iconcraft-converted-${files.length}-files.zip`);
}

import JSZip from 'jszip';
import {
  ConversionSettings,
  GeneratedIconFile,
  OutputFormat,
  PresetDefinition,
  SourceImageItem,
} from '../types/icon';
import { encodeSmartPng } from './pngEncoder';

export const STANDARD_SIZES = [16, 24, 32, 48, 64, 96, 128, 180, 192, 256, 512, 1024];

export const PRESET_DEFINITIONS: PresetDefinition[] = [
  {
    id: 'web-favicon',
    label: 'Favicon เว็บไซต์',
    shortDesc: 'ICO หลายขนาด + PNG สำหรับเบราว์เซอร์, iOS และ Android พร้อม Manifest',
    formats: ['ico', 'png'],
    sizes: [16, 32, 48, 180, 192, 512],
    includeManifest: true,
    recommendedFor: 'เว็บไซต์ทั่วไป, Next.js, React, WordPress',
  },
  {
    id: 'windows-ico',
    label: 'Windows (.ico)',
    shortDesc: 'รวมทุกความละเอียด 16–256px ไว้ในไฟล์ .ico เดียวอย่างคมชัด',
    formats: ['ico'],
    sizes: [16, 24, 32, 48, 64, 128, 256],
    includeManifest: false,
    recommendedFor: 'โปรแกรม Windows, Electron, โฟลเดอร์เดสก์ท็อป',
  },
  {
    id: 'macos-icns',
    label: 'macOS (.icns)',
    shortDesc: 'ไฟล์ .icns แท้รองรับหน้าจอ Retina สูงสุด 1024×1024px',
    formats: ['icns'],
    sizes: [16, 32, 64, 128, 256, 512, 1024],
    includeManifest: false,
    recommendedFor: 'แอป macOS, Xcode, Dock Icon',
  },
  {
    id: 'pwa-mobile',
    label: 'PWA & มือถือ',
    shortDesc: 'ไอคอน PNG และ WebP บีบอัดพิเศษสำหรับแอปเว็บและมือถือ',
    formats: ['png', 'webp'],
    sizes: [72, 96, 128, 144, 152, 180, 192, 512],
    includeManifest: true,
    recommendedFor: 'Progressive Web App, Android, iOS Home Screen',
  },
  {
    id: 'custom',
    label: 'กำหนดเอง',
    shortDesc: 'เลือกฟอร์แมตและขนาดพิกเซลได้อิสระตามต้องการ',
    formats: ['ico', 'png', 'webp', 'svg'],
    sizes: [16, 32, 64, 128, 256],
    includeManifest: false,
    recommendedFor: 'งานออกแบบเฉพาะทางและระบบหลายแพลตฟอร์ม',
  },
];

export const DEFAULT_SETTINGS: ConversionSettings = {
  preset: 'web-favicon',
  formats: ['ico', 'png'],
  sizes: [16, 32, 48, 180, 192, 512],
  fitMode: 'contain',
  paddingPercent: 4,
  borderRadiusPercent: 0,
  backgroundColor: 'transparent',
  sharpenSmallIcons: true,
  autoCompress: true,
  compressionMode: 'balanced',
  quality: 82,
  includeManifest: true,
};

export function sanitizeBaseName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  const clean = withoutExt
    .trim()
    .replace(/[^\w\u0E00-\u0E7F-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return clean || 'icon';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    img.src = src;
  });
}

export async function readSourceImageFile(file: File): Promise<SourceImageItem> {
  const previewUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(previewUrl);
    const width = img.naturalWidth || 512;
    const height = img.naturalHeight || 512;
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      name: file.name,
      baseName: sanitizeBaseName(file.name),
      originalSize: file.size,
      width,
      height,
      mimeType: file.type || 'image/png',
      previewUrl,
    };
  } catch (err) {
    URL.revokeObjectURL(previewUrl);
    throw err;
  }
}

/**
 * Draws rounded rectangle clipping path on CanvasRenderingContext2D.
 */
function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/**
 * Subtle unsharp mask for tiny icons (<= 48px) so downscaled strokes remain crisp.
 */
function applySubtleSharpen(ctx: CanvasRenderingContext2D, size: number, amount = 0.28) {
  const imgData = ctx.getImageData(0, 0, size, size);
  const src = new Uint8ClampedArray(imgData.data);
  const dst = imgData.data;

  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const idx = (y * size + x) * 4;
      if (src[idx + 3] === 0) continue;

      for (let c = 0; c < 3; c++) {
        const center = src[idx + c];
        const neighbors =
          (src[((y - 1) * size + x) * 4 + c] +
            src[((y + 1) * size + x) * 4 + c] +
            src[(y * size + (x - 1)) * 4 + c] +
            src[(y * size + (x + 1)) * 4 + c]) *
          0.25;
        const sharpened = center + (center - neighbors) * amount;
        dst[idx + c] = Math.max(0, Math.min(255, Math.round(sharpened)));
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Progressive multi-step downscaling for superior edge fidelity compared to single-step drawImage.
 */
function progressiveScaleToCanvas(
  sourceCanvas: HTMLCanvasElement,
  targetSize: number
): HTMLCanvasElement {
  let current = sourceCanvas;
  while (current.width / 2 >= targetSize * 1.35) {
    const nextW = Math.max(targetSize, Math.round(current.width / 2));
    const nextH = Math.max(targetSize, Math.round(current.height / 2));
    const step = document.createElement('canvas');
    step.width = nextW;
    step.height = nextH;
    const sCtx = step.getContext('2d')!;
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(current, 0, 0, nextW, nextH);
    current = step;
  }

  if (current.width === targetSize && current.height === targetSize) {
    return current;
  }

  const out = document.createElement('canvas');
  out.width = targetSize;
  out.height = targetSize;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(current, 0, 0, targetSize, targetSize);
  return out;
}

/**
 * Renders the styled master square canvas (at high working resolution) before scaling to target icon sizes.
 */
export function renderMasterSquareCanvas(
  img: HTMLImageElement,
  settings: ConversionSettings,
  workingSize = 1024
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = workingSize;
  canvas.height = workingSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  ctx.clearRect(0, 0, workingSize, workingSize);

  const radiusPx = (settings.borderRadiusPercent / 100) * workingSize;

  ctx.save();
  if (radiusPx > 0) {
    traceRoundedRect(ctx, 0, 0, workingSize, workingSize, radiusPx);
    ctx.clip();
  }

  if (settings.backgroundColor && settings.backgroundColor !== 'transparent') {
    ctx.fillStyle = settings.backgroundColor;
    ctx.fillRect(0, 0, workingSize, workingSize);
  }

  const pad = Math.round((settings.paddingPercent / 100) * workingSize);
  const avail = workingSize - pad * 2;
  const srcW = img.naturalWidth || workingSize;
  const srcH = img.naturalHeight || workingSize;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (settings.fitMode === 'fill') {
    ctx.drawImage(img, pad, pad, avail, avail);
  } else if (settings.fitMode === 'contain') {
    const scale = Math.min(avail / srcW, avail / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const dx = pad + (avail - drawW) / 2;
    const dy = pad + (avail - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  } else {
    // cover: center-crop source image to fill inner square
    const scale = Math.max(avail / srcW, avail / srcH);
    const cropW = avail / scale;
    const cropH = avail / scale;
    const sx = (srcW - cropW) / 2;
    const sy = (srcH - cropH) / 2;
    ctx.drawImage(img, sx, sy, cropW, cropH, pad, pad, avail, avail);
  }

  ctx.restore();
  return canvas;
}

export function renderIconCanvasAtSize(
  masterCanvas: HTMLCanvasElement,
  size: number,
  sharpenSmallIcons: boolean
): HTMLCanvasElement {
  const scaled = progressiveScaleToCanvas(masterCanvas, size);
  if (sharpenSmallIcons && size <= 48 && size >= 16) {
    const ctx = scaled.getContext('2d', { willReadFrequently: true })!;
    applySubtleSharpen(ctx, size, size <= 24 ? 0.32 : 0.22);
  }
  return scaled;
}

/**
 * Spec-compliant multi-resolution Windows ICO binary encoder using compressed PNG frames.
 */
export function encodeIcoBinary(frames: Array<{ size: number; pngBytes: Uint8Array }>): Blob {
  const validFrames = frames
    .filter((f) => f.size >= 1 && f.size <= 256)
    .sort((a, b) => a.size - b.size);

  const count = validFrames.length;
  const headerSize = 6 + count * 16;
  const totalSize = headerSize + validFrames.reduce((sum, f) => sum + f.pngBytes.length, 0);

  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // ICONDIR header
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type = 1 (ICO)
  view.setUint16(4, count, true); // image count

  let dataOffset = headerSize;
  for (let i = 0; i < count; i++) {
    const frame = validFrames[i];
    const entryOffset = 6 + i * 16;
    const dimByte = frame.size >= 256 ? 0 : frame.size;

    view.setUint8(entryOffset + 0, dimByte); // width (0 = 256)
    view.setUint8(entryOffset + 1, dimByte); // height (0 = 256)
    view.setUint8(entryOffset + 2, 0); // palette color count
    view.setUint8(entryOffset + 3, 0); // reserved
    view.setUint16(entryOffset + 4, 1, true); // color planes
    view.setUint16(entryOffset + 6, 32, true); // bits per pixel
    view.setUint32(entryOffset + 8, frame.pngBytes.length, true); // bytes in resource
    view.setUint32(entryOffset + 12, dataOffset, true); // offset to PNG payload

    out.set(frame.pngBytes, dataOffset);
    dataOffset += frame.pngBytes.length;
  }

  return new Blob([buffer], { type: 'image/x-icon' });
}

const ICNS_TYPE_MAP: Record<number, string> = {
  16: 'icp4',
  32: 'icp5',
  64: 'icp6',
  128: 'ic07',
  256: 'ic08',
  512: 'ic09',
  1024: 'ic10',
};

/**
 * Spec-compliant macOS ICNS binary encoder using modern PNG-based OSType chunks.
 */
export function encodeIcnsBinary(frames: Array<{ size: number; pngBytes: Uint8Array }>): Blob {
  const validFrames = frames
    .filter((f) => ICNS_TYPE_MAP[f.size] !== undefined)
    .sort((a, b) => a.size - b.size);

  const totalLength = 8 + validFrames.reduce((sum, f) => sum + 8 + f.pngBytes.length, 0);
  const buffer = new ArrayBuffer(totalLength);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // Magic header 'icns'
  out[0] = 0x69;
  out[1] = 0x63;
  out[2] = 0x6e;
  out[3] = 0x73;
  view.setUint32(4, totalLength, false);

  let offset = 8;
  for (const frame of validFrames) {
    const osType = ICNS_TYPE_MAP[frame.size];
    const chunkLen = 8 + frame.pngBytes.length;

    out[offset + 0] = osType.charCodeAt(0);
    out[offset + 1] = osType.charCodeAt(1);
    out[offset + 2] = osType.charCodeAt(2);
    out[offset + 3] = osType.charCodeAt(3);
    view.setUint32(offset + 4, chunkLen, false);
    out.set(frame.pngBytes, offset + 8);
    offset += chunkLen;
  }

  return new Blob([buffer], { type: 'image/icns' });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`ไม่สามารถแปลงไฟล์เป็น ${mime} ได้`));
      },
      mime,
      quality
    );
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Base64 conversion failed'));
    };
    reader.onerror = () => reject(new Error('Base64 read error'));
    reader.readAsDataURL(blob);
  });
}

function computeSavings(actualBytes: number, baselineBytes: number): number {
  if (baselineBytes <= 0) return 0;
  const ratio = (baselineBytes - actualBytes) / baselineBytes;
  return Math.max(0, Math.round(ratio * 100));
}

/**
 * Runs the complete multi-format icon conversion & automatic compression pipeline for one source image.
 */
export async function convertSourceToIcons(
  source: SourceImageItem,
  settings: ConversionSettings
): Promise<GeneratedIconFile[]> {
  const img = await loadImageElement(source.previewUrl);
  const maxRequestedSize = Math.max(256, ...settings.sizes);
  const masterSize = maxRequestedSize > 512 ? 1024 : 512;
  const masterCanvas = renderMasterSquareCanvas(img, settings, masterSize);

  const uniqueSizes = Array.from(new Set(settings.sizes))
    .filter((s) => s >= 16 && s <= 1024)
    .sort((a, b) => a - b);

  if (uniqueSizes.length === 0) return [];

  // Cache rendered canvases & PNG frames per size to avoid duplicate work across ICO, ICNS, PNG, WebP
  const canvasBySize = new Map<number, HTMLCanvasElement>();
  const smartPngBySize = new Map<
    number,
    { bytes: Uint8Array; rawCanvasBytes: number; note: string }
  >();

  const getCanvas = (size: number): HTMLCanvasElement => {
    let c = canvasBySize.get(size);
    if (!c) {
      c = renderIconCanvasAtSize(masterCanvas, size, settings.sharpenSmallIcons);
      canvasBySize.set(size, c);
    }
    return c;
  };

  const getSmartPng = async (size: number) => {
    let entry = smartPngBySize.get(size);
    if (!entry) {
      const c = getCanvas(size);
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      const imgData = ctx.getImageData(0, 0, size, size);
      const rawCanvasBlob = await canvasToBlob(c, 'image/png');
      const encoded = encodeSmartPng(imgData.data, size, size, {
        autoCompress: settings.autoCompress,
        mode: settings.compressionMode,
        quality: settings.quality,
      });

      // Ensure our output is never larger than native canvas PNG
      const finalBytes =
        encoded.bytes.length <= rawCanvasBlob.size
          ? encoded.bytes
          : new Uint8Array(await rawCanvasBlob.arrayBuffer());

      entry = {
        bytes: finalBytes,
        rawCanvasBytes: Math.max(rawCanvasBlob.size, size * size * 4 * 0.35),
        note: encoded.bytes.length <= rawCanvasBlob.size ? encoded.note : 'PNG มาตรฐาน',
      };
      smartPngBySize.set(size, entry);
    }
    return entry;
  };

  const results: GeneratedIconFile[] = [];
  const baseName = settings.preset === 'web-favicon' ? 'favicon' : source.baseName;

  // 1. Multi-resolution ICO
  if (settings.formats.includes('ico')) {
    let icoSizes = uniqueSizes.filter((s) => s <= 256);
    if (icoSizes.length === 0) {
      icoSizes = [16, 32, 48, 256];
    }

    const frames: Array<{ size: number; pngBytes: Uint8Array }> = [];
    let uncompressedDibBaseline = 6 + icoSizes.length * 16;
    let lastNote = '';

    for (const size of icoSizes) {
      const png = await getSmartPng(size);
      frames.push({ size, pngBytes: png.bytes });
      // Standard uncompressed 32-bit BMP/DIB ICO size = header(40) + RGBA pixels + AND mask
      uncompressedDibBaseline += 40 + size * size * 4 + Math.ceil(size / 8) * size;
      lastNote = png.note;
    }

    const icoBlob = encodeIcoBinary(frames);
    results.push({
      id: `${source.id}-ico`,
      sourceId: source.id,
      fileName: `${baseName}.ico`,
      format: 'ico',
      sizes: icoSizes,
      blob: icoBlob,
      url: URL.createObjectURL(icoBlob),
      sizeBytes: icoBlob.size,
      uncompressedEstimateBytes: uncompressedDibBaseline,
      savingsPercent: computeSavings(icoBlob.size, uncompressedDibBaseline),
      compressionNote: settings.autoCompress ? `บีบอัด PNG ใน ICO (${lastNote})` : 'ICO มาตรฐาน',
    });
  }

  // 2. Multi-resolution macOS ICNS
  if (settings.formats.includes('icns')) {
    let icnsSizes = uniqueSizes.filter((s) => ICNS_TYPE_MAP[s] !== undefined);
    if (icnsSizes.length === 0) {
      icnsSizes = [16, 32, 128, 256, 512];
    }

    const frames: Array<{ size: number; pngBytes: Uint8Array }> = [];
    let baseline = 8;
    let lastNote = '';

    for (const size of icnsSizes) {
      const png = await getSmartPng(size);
      frames.push({ size, pngBytes: png.bytes });
      baseline += 8 + png.rawCanvasBytes;
      lastNote = png.note;
    }

    const icnsBlob = encodeIcnsBinary(frames);
    results.push({
      id: `${source.id}-icns`,
      sourceId: source.id,
      fileName: `${source.baseName}.icns`,
      format: 'icns',
      sizes: icnsSizes,
      blob: icnsBlob,
      url: URL.createObjectURL(icnsBlob),
      sizeBytes: icnsBlob.size,
      uncompressedEstimateBytes: Math.round(baseline),
      savingsPercent: computeSavings(icnsBlob.size, baseline),
      compressionNote: settings.autoCompress ? `บีบอัด ICNS (${lastNote})` : 'ICNS มาตรฐาน',
    });
  }

  // 3. Individual PNG icons
  if (settings.formats.includes('png')) {
    for (const size of uniqueSizes) {
      const png = await getSmartPng(size);
      const blob = new Blob([new Uint8Array(png.bytes)], { type: 'image/png' });

      let fileName = `${source.baseName}-${size}x${size}.png`;
      if (settings.preset === 'web-favicon') {
        if (size === 180) fileName = 'apple-touch-icon.png';
        else if (size === 192) fileName = 'android-chrome-192x192.png';
        else if (size === 512) fileName = 'android-chrome-512x512.png';
        else fileName = `favicon-${size}x${size}.png`;
      }

      results.push({
        id: `${source.id}-png-${size}`,
        sourceId: source.id,
        fileName,
        format: 'png',
        sizes: [size],
        blob,
        url: URL.createObjectURL(blob),
        sizeBytes: blob.size,
        uncompressedEstimateBytes: Math.round(png.rawCanvasBytes),
        savingsPercent: computeSavings(blob.size, png.rawCanvasBytes),
        compressionNote: png.note,
      });
    }
  }

  // 4. Individual WebP icons
  if (settings.formats.includes('webp')) {
    const webpQuality = !settings.autoCompress
      ? 0.96
      : settings.compressionMode === 'maximum'
        ? Math.max(0.45, (settings.quality / 100) * 0.78)
        : settings.compressionMode === 'lossless'
          ? 0.98
          : Math.max(0.55, settings.quality / 100);

    for (const size of uniqueSizes) {
      const c = getCanvas(size);
      const rawPng = await getSmartPng(size);
      const webpBlob = await canvasToBlob(c, 'image/webp', webpQuality);
      results.push({
        id: `${source.id}-webp-${size}`,
        sourceId: source.id,
        fileName: `${source.baseName}-${size}x${size}.webp`,
        format: 'webp',
        sizes: [size],
        blob: webpBlob,
        url: URL.createObjectURL(webpBlob),
        sizeBytes: webpBlob.size,
        uncompressedEstimateBytes: Math.round(rawPng.rawCanvasBytes),
        savingsPercent: computeSavings(webpBlob.size, rawPng.rawCanvasBytes),
        compressionNote: `WebP คุณภาพ ${Math.round(webpQuality * 100)}%`,
      });
    }
  }

  // 5. Crisp Scalable SVG Icon (embedding highest selected size compressed payload)
  if (settings.formats.includes('svg')) {
    const svgSize = Math.min(512, Math.max(128, ...uniqueSizes));
    const c = getCanvas(svgSize);
    const pngRef = await getSmartPng(svgSize);
    const embedBlob = settings.autoCompress
      ? await canvasToBlob(c, 'image/webp', Math.max(0.6, settings.quality / 100))
      : new Blob([new Uint8Array(pngRef.bytes)], { type: 'image/png' });

    const dataUri = await blobToBase64(embedBlob);
    const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgSize} ${svgSize}" width="${svgSize}" height="${svgSize}">\n  <image href="${dataUri}" width="${svgSize}" height="${svgSize}" preserveAspectRatio="xMidYMid meet"/>\n</svg>\n`;
    const svgBlob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });

    results.push({
      id: `${source.id}-svg`,
      sourceId: source.id,
      fileName: `${source.baseName}.svg`,
      format: 'svg',
      sizes: [svgSize],
      blob: svgBlob,
      url: URL.createObjectURL(svgBlob),
      sizeBytes: svgBlob.size,
      uncompressedEstimateBytes: Math.round(pngRef.rawCanvasBytes),
      savingsPercent: computeSavings(svgBlob.size, pngRef.rawCanvasBytes),
      compressionNote: settings.autoCompress ? 'SVG + WebP ฝังตัว' : 'SVG + PNG ฝังตัว',
    });
  }

  return results;
}

export function generateFaviconHtmlSnippet(
  files: GeneratedIconFile[],
  includeManifest: boolean
): string {
  const lines: string[] = [];
  const icoFile = files.find((f) => f.format === 'ico');
  const svgFile = files.find((f) => f.format === 'svg');
  const pngFiles = files.filter((f) => f.format === 'png');

  if (icoFile) {
    lines.push(`<link rel="icon" href="/${icoFile.fileName}" sizes="any" />`);
  }
  if (svgFile) {
    lines.push(`<link rel="icon" href="/${svgFile.fileName}" type="image/svg+xml" />`);
  }

  const png16 = pngFiles.find((f) => f.sizes[0] === 16);
  const png32 = pngFiles.find((f) => f.sizes[0] === 32);
  const apple180 = pngFiles.find((f) => f.sizes[0] === 180);

  if (png32) {
    lines.push(`<link rel="icon" type="image/png" sizes="32x32" href="/${png32.fileName}" />`);
  }
  if (png16) {
    lines.push(`<link rel="icon" type="image/png" sizes="16x16" href="/${png16.fileName}" />`);
  }
  if (apple180) {
    lines.push(`<link rel="apple-touch-icon" sizes="180x180" href="/${apple180.fileName}" />`);
  }
  if (includeManifest) {
    lines.push(`<link rel="manifest" href="/site.webmanifest" />`);
  }

  if (lines.length === 0) {
    return `<link rel="icon" href="/favicon.ico" sizes="any" />`;
  }
  return lines.join('\n');
}

export function generateWebManifestJson(
  appName: string,
  files: GeneratedIconFile[],
  bgColor: string
): string {
  const iconEntries = files
    .filter((f) => (f.format === 'png' || f.format === 'webp') && f.sizes[0] >= 72)
    .map((f) => ({
      src: `/${f.fileName}`,
      sizes: `${f.sizes[0]}x${f.sizes[0]}`,
      type: f.format === 'webp' ? 'image/webp' : 'image/png',
    }));

  const manifest = {
    name: appName || 'My Web App',
    short_name: appName || 'App',
    icons: iconEntries,
    theme_color: bgColor === 'transparent' ? '#ffffff' : bgColor,
    background_color: bgColor === 'transparent' ? '#ffffff' : bgColor,
    display: 'standalone',
  };

  return JSON.stringify(manifest, null, 2);
}

export function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadIconsAsZip(
  sources: SourceImageItem[],
  outputsBySource: Record<string, GeneratedIconFile[]>,
  settings: ConversionSettings
): Promise<void> {
  const zip = new JSZip();
  const isBatch = sources.length > 1;

  for (const source of sources) {
    const files = outputsBySource[source.id] || [];
    const folder = isBatch ? zip.folder(source.baseName) || zip : zip;

    for (const item of files) {
      folder.file(item.fileName, item.blob);
    }

    if (settings.includeManifest && files.length > 0) {
      folder.file(
        'site.webmanifest',
        generateWebManifestJson(source.baseName, files, settings.backgroundColor)
      );
      folder.file(
        'favicon-tags.html',
        generateFaviconHtmlSnippet(files, settings.includeManifest)
      );
    }
  }

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  const zipName =
    sources.length === 1 ? `${sources[0].baseName}-icons.zip` : `iconcraft-batch-${sources.length}.zip`;
  triggerBlobDownload(zipBlob, zipName);
}

export const FORMAT_LABELS: Record<OutputFormat, string> = {
  ico: 'ICO',
  icns: 'ICNS',
  png: 'PNG',
  webp: 'WebP',
  svg: 'SVG',
};

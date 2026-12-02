import JSZip from 'jszip';
import { SourceImageItem } from '../types/icon';
import { loadImageElement, triggerBlobDownload } from './iconEngine';

// ============================================================================
// 1. COLOR PALETTE & BRAND KIT EXTRACTOR
// ============================================================================

export interface ExtractedSwatch {
  hex: string;
  rgb: string;
  hsl: string;
  r: number;
  g: number;
  b: number;
  percent: number;
  role: string;
  contrastOnWhite: number;
  contrastOnBlack: number;
  recommendedTextColor: '#1A1412' | '#FFFFFF';
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function relativeLuminance(r: number, g: number, b: number): number {
  const chan = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export async function extractBrandPalette(
  imageUrl: string,
  count = 6
): Promise<ExtractedSwatch[]> {
  const img = await loadImageElement(imageUrl);
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  const pixels: Array<[number, number, number]> = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] >= 120) {
      pixels.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  if (pixels.length === 0) return [];

  const k = Math.min(count, pixels.length);
  const centers: Array<[number, number, number]> = [[...pixels[0]]];
  while (centers.length < k) {
    let bestIdx = 0;
    let bestD = -1;
    for (let i = 0; i < pixels.length; i += 2) {
      const p = pixels[i];
      let minD = Infinity;
      for (const c of centers) {
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < minD) minD = d;
      }
      if (minD > bestD) {
        bestD = minD;
        bestIdx = i;
      }
    }
    if (bestD <= 16) break;
    centers.push([...pixels[bestIdx]]);
  }

  const actualK = centers.length;
  const clusterCounts = new Int32Array(actualK);

  for (let iter = 0; iter < 10; iter++) {
    const sr = new Float64Array(actualK);
    const sg = new Float64Array(actualK);
    const sb = new Float64Array(actualK);
    clusterCounts.fill(0);

    for (const p of pixels) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < actualK; c++) {
        const d = (p[0] - centers[c][0]) ** 2 + (p[1] - centers[c][1]) ** 2 + (p[2] - centers[c][2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      sr[best] += p[0];
      sg[best] += p[1];
      sb[best] += p[2];
      clusterCounts[best]++;
    }

    for (let c = 0; c < actualK; c++) {
      if (clusterCounts[c] > 0) {
        centers[c] = [
          Math.round(sr[c] / clusterCounts[c]),
          Math.round(sg[c] / clusterCounts[c]),
          Math.round(sb[c] / clusterCounts[c]),
        ];
      }
    }
  }

  const totalPixels = pixels.length;
  const roles = ['สีหลัก (Primary)', 'สีรอง (Secondary)', 'สีเน้น (Accent)', 'พื้นผิว (Surface)', 'สีเข้ม (Ink)', 'สีเสริม (Highlight)', 'โทนกลาง (Muted)', 'โทนลึก (Deep)'];

  return centers
    .map((c, idx) => {
      const [r, g, b] = c;
      const hslObj = rgbToHsl(r, g, b);
      const lum = relativeLuminance(r, g, b);
      const onWhite = contrastRatio(lum, 1);
      const onBlack = contrastRatio(lum, 0);
      return {
        hex: rgbToHex(r, g, b),
        rgb: `rgb(${r}, ${g}, ${b})`,
        hsl: `hsl(${hslObj.h}, ${hslObj.s}%, ${hslObj.l}%)`,
        r,
        g,
        b,
        percent: Math.max(1, Math.round((clusterCounts[idx] / totalPixels) * 100)),
        role: '',
        contrastOnWhite: onWhite,
        contrastOnBlack: onBlack,
        recommendedTextColor: onWhite > onBlack ? ('#FFFFFF' as const) : ('#1A1412' as const),
      };
    })
    .sort((a, b) => b.percent - a.percent)
    .map((s, idx) => ({ ...s, role: roles[idx] || `สีที่ ${idx + 1}` }));
}

export function generatePaletteCssSnippet(swatches: ExtractedSwatch[]): string {
  const lines = [':root {'];
  swatches.forEach((s, idx) => {
    lines.push(`  --brand-color-${idx + 1}: ${s.hex}; /* ${s.percent}% */`);
  });
  lines.push('}');
  return lines.join('\n');
}

export function generatePaletteTailwindSnippet(swatches: ExtractedSwatch[]): string {
  const lines = ['@theme {'];
  const names = ['primary', 'secondary', 'accent', 'surface', 'ink', 'highlight', 'muted', 'deep'];
  swatches.forEach((s, idx) => {
    lines.push(`  --color-brand-${names[idx] || idx + 1}: ${s.hex};`);
  });
  lines.push('}');
  return lines.join('\n');
}

// ============================================================================
// 2. SMART RESIZE & SOCIAL MEDIA KIT GENERATOR
// ============================================================================

export interface SocialPreset {
  id: string;
  platform: string;
  label: string;
  width: number;
  height: number;
  ratioLabel: string;
}

export const SOCIAL_PRESETS: SocialPreset[] = [
  { id: 'og-card', platform: 'Web / SEO', label: 'OpenGraph (OG Card)', width: 1200, height: 630, ratioLabel: '1.91:1' },
  { id: 'yt-thumb', platform: 'YouTube', label: 'YouTube Thumbnail', width: 1280, height: 720, ratioLabel: '16:9' },
  { id: 'ig-square', platform: 'Instagram', label: 'IG Square Post', width: 1080, height: 1080, ratioLabel: '1:1' },
  { id: 'ig-story', platform: 'Instagram / TikTok', label: 'Story / Reels', width: 1080, height: 1920, ratioLabel: '9:16' },
  { id: 'x-header', platform: 'X (Twitter)', label: 'Header Banner', width: 1500, height: 500, ratioLabel: '3:1' },
  { id: 'fb-cover', platform: 'Facebook', label: 'Page Cover', width: 820, height: 312, ratioLabel: '2.63:1' },
  { id: 'li-banner', platform: 'LinkedIn', label: 'Profile Banner', width: 1584, height: 396, ratioLabel: '4:1' },
  { id: 'app-store', platform: 'App Store', label: 'App Icon 1024px', width: 1024, height: 1024, ratioLabel: '1:1' },
];

export type SocialFitStyle = 'cover' | 'blur-backdrop' | 'solid-backdrop';

export interface SocialKitOptions {
  selectedPresetIds: string[];
  fitStyle: SocialFitStyle;
  focalX: number; // 0 to 1
  focalY: number; // 0 to 1
  backdropColor: string;
  overlayTitle: string;
  overlaySubtitle: string;
  format: 'png' | 'jpeg' | 'webp';
}

export interface GeneratedSocialAsset {
  preset: SocialPreset;
  fileName: string;
  blob: Blob;
  url: string;
  sizeBytes: number;
}

export async function generateSocialMediaKit(
  imageUrl: string,
  baseName: string,
  options: SocialKitOptions
): Promise<GeneratedSocialAsset[]> {
  const img = await loadImageElement(imageUrl);
  const srcW = img.naturalWidth || 512;
  const srcH = img.naturalHeight || 512;
  const mime =
    options.format === 'jpeg'
      ? 'image/jpeg'
      : options.format === 'webp'
        ? 'image/webp'
        : 'image/png';
  const ext = options.format === 'jpeg' ? 'jpg' : options.format;

  const chosen = SOCIAL_PRESETS.filter((p) => options.selectedPresetIds.includes(p.id));
  const out: GeneratedSocialAsset[] = [];

  for (const preset of chosen) {
    const canvas = document.createElement('canvas');
    canvas.width = preset.width;
    canvas.height = preset.height;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (options.fitStyle === 'cover') {
      const scale = Math.max(preset.width / srcW, preset.height / srcH);
      const cropW = preset.width / scale;
      const cropH = preset.height / scale;
      const maxSx = Math.max(0, srcW - cropW);
      const maxSy = Math.max(0, srcH - cropH);
      const sx = maxSx * options.focalX;
      const sy = maxSy * options.focalY;
      ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, preset.width, preset.height);
    } else if (options.fitStyle === 'blur-backdrop') {
      // Blurred stretched background
      ctx.save();
      ctx.filter = 'blur(36px) brightness(0.82)';
      const bgScale = Math.max(preset.width / srcW, preset.height / srcH) * 1.12;
      const bgW = srcW * bgScale;
      const bgH = srcH * bgScale;
      ctx.drawImage(img, (preset.width - bgW) / 2, (preset.height - bgH) / 2, bgW, bgH);
      ctx.restore();

      // Crisp contained foreground with soft shadow
      const pad = Math.round(Math.min(preset.width, preset.height) * 0.08);
      const availW = preset.width - pad * 2;
      const availH = preset.height - pad * 2;
      const fgScale = Math.min(availW / srcW, availH / srcH);
      const fgW = srcW * fgScale;
      const fgH = srcH * fgScale;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
      ctx.drawImage(img, (preset.width - fgW) / 2, (preset.height - fgH) / 2, fgW, fgH);
      ctx.restore();
    } else {
      // Solid brand color backdrop + contained foreground
      ctx.fillStyle = options.backdropColor || '#FFF4D6';
      ctx.fillRect(0, 0, preset.width, preset.height);
      const pad = Math.round(Math.min(preset.width, preset.height) * 0.1);
      const availW = preset.width - pad * 2;
      const availH = preset.height - pad * 2;
      const fgScale = Math.min(availW / srcW, availH / srcH);
      const fgW = srcW * fgScale;
      const fgH = srcH * fgScale;
      ctx.drawImage(img, (preset.width - fgW) / 2, (preset.height - fgH) / 2, fgW, fgH);
    }

    // Optional text overlay scrim (for OG cards, YouTube thumbnails, banners)
    const title = options.overlayTitle.trim();
    const subtitle = options.overlaySubtitle.trim();
    if (title || subtitle) {
      const scrimH = Math.round(preset.height * 0.44);
      const grad = ctx.createLinearGradient(0, preset.height - scrimH, 0, preset.height);
      grad.addColorStop(0, 'rgba(20, 14, 12, 0)');
      grad.addColorStop(1, 'rgba(20, 14, 12, 0.84)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, preset.height - scrimH, preset.width, scrimH);

      const padX = Math.round(preset.width * 0.055);
      const padBottom = Math.round(preset.height * 0.075);
      const titleSize = Math.max(24, Math.round(Math.min(preset.width, preset.height) * 0.085));
      const subSize = Math.max(16, Math.round(titleSize * 0.54));

      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'bottom';
      if (subtitle) {
        ctx.font = `500 ${subSize}px "Noto Sans Thai", "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = 'rgba(255, 247, 235, 0.9)';
        ctx.fillText(subtitle, padX, preset.height - padBottom, preset.width - padX * 2);
      }
      if (title) {
        ctx.font = `700 ${titleSize}px "Prompt", "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#FFFFFF';
        const yPos = subtitle ? preset.height - padBottom - subSize - 10 : preset.height - padBottom;
        ctx.fillText(title, padX, yPos, preset.width - padX * 2);
      }
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('สร้างภาพ Social ไม่สำเร็จ'))),
        mime,
        options.format === 'png' ? undefined : 0.92
      );
    });

    out.push({
      preset,
      fileName: `${baseName}-${preset.id}-${preset.width}x${preset.height}.${ext}`,
      blob,
      url: URL.createObjectURL(blob),
      sizeBytes: blob.size,
    });
  }

  return out;
}

export async function downloadSocialKitZip(
  assets: GeneratedSocialAsset[],
  baseName: string
): Promise<void> {
  if (assets.length === 0) return;
  if (assets.length === 1) {
    triggerBlobDownload(assets[0].blob, assets[0].fileName);
    return;
  }
  const zip = new JSZip();
  for (const a of assets) {
    zip.file(a.fileName, a.blob);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  triggerBlobDownload(blob, `${baseName}-social-kit.zip`);
}

// ============================================================================
// 3. BATCH WATERMARK ENGINE
// ============================================================================

export type WatermarkPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'tiled';

export interface WatermarkSettings {
  mode: 'text' | 'logo';
  text: string;
  logoUrl: string | null;
  color: string;
  opacity: number; // 10 - 100
  scalePercent: number; // 15 - 100
  angleDeg: number; // -45 to 45
  position: WatermarkPosition;
  marginPercent: number; // 2 - 15
}

export const DEFAULT_WATERMARK_SETTINGS: WatermarkSettings = {
  mode: 'text',
  text: '© IconCraft Studio',
  logoUrl: null,
  color: '#FFFFFF',
  opacity: 55,
  scalePercent: 32,
  angleDeg: -22,
  position: 'bottom-right',
  marginPercent: 5,
};

export async function applyWatermarkToCanvas(
  sourceUrl: string,
  settings: WatermarkSettings
): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(sourceUrl);
  const w = img.naturalWidth || 512;
  const h = img.naturalHeight || 512;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  let logoImg: HTMLImageElement | null = null;
  if (settings.mode === 'logo' && settings.logoUrl) {
    try {
      logoImg = await loadImageElement(settings.logoUrl);
    } catch {
      logoImg = null;
    }
  }

  const baseDim = Math.min(w, h);
  const fontSize = Math.max(14, Math.round((baseDim * settings.scalePercent) / 360));
  const marginX = Math.round((w * settings.marginPercent) / 100);
  const marginY = Math.round((h * settings.marginPercent) / 100);
  const rad = (settings.angleDeg * Math.PI) / 180;

  const drawStampAt = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);
    ctx.globalAlpha = Math.max(0.05, Math.min(1, settings.opacity / 100));

    if (logoImg) {
      const targetLogoW = Math.max(24, (baseDim * settings.scalePercent) / 100);
      const ratio = logoImg.naturalHeight / (logoImg.naturalWidth || 1);
      const targetLogoH = targetLogoW * ratio;
      ctx.drawImage(logoImg, -targetLogoW / 2, -targetLogoH / 2, targetLogoW, targetLogoH);
    } else if (settings.text.trim()) {
      ctx.font = `700 ${fontSize}px "Prompt", "Noto Sans Thai", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = Math.max(4, fontSize * 0.16);
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = settings.color;
      ctx.fillText(settings.text.trim(), 0, 0);
    }
    ctx.restore();
  };

  if (settings.position === 'tiled') {
    const stepX = Math.max(140, Math.round(w / 3));
    const stepY = Math.max(110, Math.round(h / 3));
    for (let y = stepY * 0.4; y < h + stepY * 0.5; y += stepY) {
      for (let x = stepX * 0.4; x < w + stepX * 0.5; x += stepX) {
        drawStampAt(x, y);
      }
    }
  } else {
    // Measure approximate stamp box so corner placement stays inside margins
    let stampW = Math.max(80, (baseDim * settings.scalePercent) / 120);
    let stampH = fontSize * 1.4;
    if (!logoImg && settings.text.trim()) {
      ctx.font = `700 ${fontSize}px "Prompt", "Noto Sans Thai", sans-serif`;
      stampW = ctx.measureText(settings.text.trim()).width;
    } else if (logoImg) {
      stampW = Math.max(24, (baseDim * settings.scalePercent) / 100);
      stampH = stampW * (logoImg.naturalHeight / (logoImg.naturalWidth || 1));
    }

    const posX = settings.position.includes('left')
      ? marginX + stampW / 2
      : settings.position.includes('right')
        ? w - marginX - stampW / 2
        : w / 2;
    const posY = settings.position.includes('top')
      ? marginY + stampH / 2
      : settings.position.includes('bottom')
        ? h - marginY - stampH / 2
        : h / 2;

    drawStampAt(posX, posY);
  }

  return canvas;
}

export async function exportWatermarkedBatchZip(
  sources: SourceImageItem[],
  settings: WatermarkSettings
): Promise<void> {
  if (sources.length === 0) return;
  if (sources.length === 1) {
    const c = await applyWatermarkToCanvas(sources[0].previewUrl, settings);
    const blob = await new Promise<Blob>((resolve) =>
      c.toBlob((b) => resolve(b!), 'image/png')
    );
    triggerBlobDownload(blob, `${sources[0].baseName}-watermarked.png`);
    return;
  }

  const zip = new JSZip();
  for (const src of sources) {
    const c = await applyWatermarkToCanvas(src.previewUrl, settings);
    const blob = await new Promise<Blob>((resolve) =>
      c.toBlob((b) => resolve(b!), 'image/png')
    );
    zip.file(`${src.baseName}-watermarked.png`, blob);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  triggerBlobDownload(zipBlob, `iconcraft-watermarked-${sources.length}.zip`);
}

// ============================================================================
// 4. REAL EXIF & PNG METADATA INSPECTOR + 1-CLICK PRIVACY SCRUBBER
// ============================================================================

export interface MetadataEntry {
  key: string;
  label: string;
  value: string;
  sensitive: boolean;
}

export interface MetadataInspectionResult {
  fileType: string;
  hasExifOrTextMetadata: boolean;
  hasGpsData: boolean;
  entries: MetadataEntry[];
}

const TIFF_TAG_NAMES: Record<number, { label: string; sensitive: boolean }> = {
  0x010f: { label: 'ยี่ห้อกล้อง (Make)', sensitive: true },
  0x0110: { label: 'รุ่นกล้อง/มือถือ (Model)', sensitive: true },
  0x0112: { label: 'การหมุนภาพ (Orientation)', sensitive: false },
  0x0131: { label: 'ซอฟต์แวร์ตกแต่ง (Software)', sensitive: true },
  0x0132: { label: 'วัน-เวลาถ่ายภาพ (DateTime)', sensitive: true },
  0x013b: { label: 'ชื่อผู้ถ่าย/เจ้าของ (Artist)', sensitive: true },
  0x8298: { label: 'ลิขสิทธิ์ (Copyright)', sensitive: false },
  0x829a: { label: 'ความเร็วชัตเตอร์ (Exposure)', sensitive: false },
  0x829d: { label: 'ค่ารูรับแสง (F-Number)', sensitive: false },
  0x8827: { label: 'ค่า ISO', sensitive: false },
  0x9003: { label: 'เวลาต้นฉบับ (DateTimeOriginal)', sensitive: true },
  0xa434: { label: 'เลนส์ที่ใช้ (LensModel)', sensitive: true },
};

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  const end = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < end; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    if (code >= 32 && code <= 126) out += String.fromCharCode(code);
  }
  return out.trim();
}

function readRational(view: DataView, offset: number, littleEndian: boolean): number {
  if (offset + 8 > view.byteLength) return 0;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  return den === 0 ? 0 : num / den;
}

function parseIfd(
  view: DataView,
  tiffStart: number,
  ifdOffset: number,
  littleEndian: boolean,
  entries: MetadataEntry[]
): { exifIfdOffset?: number; gpsIfdOffset?: number } {
  const absOffset = tiffStart + ifdOffset;
  if (absOffset + 2 > view.byteLength) return {};
  const count = view.getUint16(absOffset, littleEndian);
  let exifIfdOffset: number | undefined;
  let gpsIfdOffset: number | undefined;

  for (let i = 0; i < count; i++) {
    const entryPos = absOffset + 2 + i * 12;
    if (entryPos + 12 > view.byteLength) break;
    const tag = view.getUint16(entryPos, littleEndian);
    const type = view.getUint16(entryPos + 2, littleEndian);
    const numValues = view.getUint32(entryPos + 4, littleEndian);
    const valOrOff = view.getUint32(entryPos + 8, littleEndian);

    if (tag === 0x8769) {
      exifIfdOffset = valOrOff;
      continue;
    }
    if (tag === 0x8825) {
      gpsIfdOffset = valOrOff;
      continue;
    }

    const meta = TIFF_TAG_NAMES[tag];
    if (!meta) continue;

    let valueStr = '';
    if (type === 2) {
      // ASCII
      const dataOff = numValues > 4 ? tiffStart + valOrOff : entryPos + 8;
      valueStr = readAscii(view, dataOff, Math.min(numValues, 128));
    } else if (type === 3) {
      valueStr = String(view.getUint16(entryPos + 8, littleEndian));
    } else if (type === 4) {
      valueStr = String(valOrOff);
    } else if (type === 5) {
      const rVal = readRational(view, tiffStart + valOrOff, littleEndian);
      valueStr =
        tag === 0x829d
          ? `f/${rVal.toFixed(1)}`
          : tag === 0x829a && rVal > 0 && rVal < 1
            ? `1/${Math.round(1 / rVal)}s`
            : rVal.toFixed(2);
    }

    if (valueStr) {
      entries.push({
        key: `0x${tag.toString(16)}`,
        label: meta.label,
        value: valueStr,
        sensitive: meta.sensitive,
      });
    }
  }

  return { exifIfdOffset, gpsIfdOffset };
}

function parseGpsIfd(
  view: DataView,
  tiffStart: number,
  gpsOffset: number,
  littleEndian: boolean
): string | null {
  const absOffset = tiffStart + gpsOffset;
  if (absOffset + 2 > view.byteLength) return null;
  const count = view.getUint16(absOffset, littleEndian);

  let latRef = 'N';
  let lonRef = 'E';
  let lat: number | null = null;
  let lon: number | null = null;

  for (let i = 0; i < count; i++) {
    const entryPos = absOffset + 2 + i * 12;
    if (entryPos + 12 > view.byteLength) break;
    const tag = view.getUint16(entryPos, littleEndian);
    const valOrOff = view.getUint32(entryPos + 8, littleEndian);

    if (tag === 1) latRef = readAscii(view, entryPos + 8, 2) || 'N';
    else if (tag === 3) lonRef = readAscii(view, entryPos + 8, 2) || 'E';
    else if (tag === 2 || tag === 4) {
      const base = tiffStart + valOrOff;
      const deg = readRational(view, base, littleEndian);
      const min = readRational(view, base + 8, littleEndian);
      const sec = readRational(view, base + 16, littleEndian);
      const decimal = deg + min / 60 + sec / 3600;
      if (tag === 2) lat = decimal;
      if (tag === 4) lon = decimal;
    }
  }

  if (lat !== null && lon !== null) {
    const signedLat = latRef === 'S' ? -lat : lat;
    const signedLon = lonRef === 'W' ? -lon : lon;
    return `${signedLat.toFixed(5)}, ${signedLon.toFixed(5)}`;
  }
  return null;
}

export async function inspectImageMetadata(file: File): Promise<MetadataInspectionResult> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const entries: MetadataEntry[] = [];
  let hasGpsData = false;
  let fileType = file.type || 'image/unknown';

  // JPEG signature: FF D8
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    fileType = 'JPEG';
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      if (marker === 0xda || marker === 0xd9) break; // SOS or EOI
      const segLen = view.getUint16(offset + 2, false);
      if (segLen < 2) break;

      // APP1 EXIF segment
      if (marker === 0xe1 && offset + 10 < bytes.length) {
        const header = readAscii(view, offset + 4, 4);
        if (header === 'Exif') {
          const tiffStart = offset + 10;
          if (tiffStart + 8 < bytes.length) {
            const byteOrder = view.getUint16(tiffStart, false);
            const littleEndian = byteOrder === 0x4949;
            const firstIfd = view.getUint32(tiffStart + 4, littleEndian);
            const { exifIfdOffset, gpsIfdOffset } = parseIfd(
              view,
              tiffStart,
              firstIfd,
              littleEndian,
              entries
            );
            if (exifIfdOffset) {
              parseIfd(view, tiffStart, exifIfdOffset, littleEndian, entries);
            }
            if (gpsIfdOffset) {
              hasGpsData = true;
              const coords = parseGpsIfd(view, tiffStart, gpsIfdOffset, littleEndian);
              entries.push({
                key: 'gps',
                label: 'พิกัดตำแหน่ง GPS',
                value: coords || 'ตรวจพบข้อมูลพิกัด GPS ฝังในไฟล์',
                sensitive: true,
              });
            }
          }
        }
      }
      offset += 2 + segLen;
    }
  } else if (
    bytes.length > 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    // PNG chunks
    fileType = 'PNG';
    let offset = 8;
    const decoder = new TextDecoder('latin1');
    while (offset + 8 <= bytes.length) {
      const length = view.getUint32(offset, false);
      const chunkType = readAscii(view, offset + 4, 4);
      const dataStart = offset + 8;
      if (dataStart + length > bytes.length) break;

      if (chunkType === 'tEXt' || chunkType === 'iTXt') {
        const raw = decoder.decode(bytes.subarray(dataStart, dataStart + Math.min(length, 240)));
        const nulIdx = raw.indexOf('\0');
        const k = nulIdx > 0 ? raw.slice(0, nulIdx) : chunkType;
        const v = nulIdx > 0 ? raw.slice(nulIdx + 1).replace(/\0+/g, ' ').trim() : raw.trim();
        if (v) {
          entries.push({
            key: `png-${k}-${offset}`,
            label: `PNG Text (${k})`,
            value: v.slice(0, 140),
            sensitive: /author|software|comment|prompt|camera|gps|creator/i.test(k),
          });
        }
      } else if (chunkType === 'pHYs' && length === 9) {
        const ppuX = view.getUint32(dataStart, false);
        const unit = bytes[dataStart + 8];
        if (unit === 1 && ppuX > 0) {
          entries.push({
            key: 'png-dpi',
            label: 'ความละเอียดพิมพ์ (DPI)',
            value: `${Math.round(ppuX / 39.3701)} DPI`,
            sensitive: false,
          });
        }
      } else if (chunkType === 'eXIf') {
        entries.push({
          key: 'png-exif',
          label: 'ข้อมูล EXIF ฝังใน PNG',
          value: `ขนาด ${length} ไบต์`,
          sensitive: true,
        });
      }

      if (chunkType === 'IEND') break;
      offset += 12 + length;
    }
  }

  return {
    fileType,
    hasExifOrTextMetadata: entries.length > 0,
    hasGpsData,
    entries,
  };
}

/**
 * Strips all EXIF, GPS, ICC, and text metadata cleanly by re-encoding raw pixels through a fresh Canvas.
 */
export async function scrubImageMetadata(
  source: SourceImageItem,
  outputFormat: 'png' | 'jpeg' | 'webp'
): Promise<{ blob: Blob; fileName: string; sizeBytes: number; bytesRemoved: number }> {
  const img = await loadImageElement(source.previewUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || source.width;
  canvas.height = img.naturalHeight || source.height;
  const ctx = canvas.getContext('2d')!;
  if (outputFormat === 'jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0);

  const mime =
    outputFormat === 'jpeg'
      ? 'image/jpeg'
      : outputFormat === 'webp'
        ? 'image/webp'
        : 'image/png';
  const ext = outputFormat === 'jpeg' ? 'jpg' : outputFormat;

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('ไม่สามารถล้างข้อมูล Metadata ได้'))),
      mime,
      outputFormat === 'png' ? undefined : 0.94
    );
  });

  return {
    blob,
    fileName: `${source.baseName}-clean.${ext}`,
    sizeBytes: blob.size,
    bytesRemoved: Math.max(0, source.originalSize - blob.size),
  };
}

// ============================================================================
// 5. INSTANT LOCAL CREATIVE STYLIZER (ZERO-API-KEY CREATIVE FILTERS)
// ============================================================================

export type LocalCreativeStyle =
  | 'pixel-art'
  | 'halftone-pop'
  | 'duotone-retro'
  | 'blueprint'
  | 'clay-badge'
  | 'glass-card';

export async function applyLocalCreativeStyle(
  imageUrl: string,
  style: LocalCreativeStyle,
  intensity = 70
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const img = await loadImageElement(imageUrl);
  const size = Math.min(1024, Math.max(512, Math.max(img.naturalWidth, img.naturalHeight)));
  const scale = size / Math.max(img.naturalWidth || 512, img.naturalHeight || 512);
  const w = Math.max(64, Math.round((img.naturalWidth || 512) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || 512) * scale));

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;

  if (style === 'pixel-art') {
    const pixelCols = Math.max(16, Math.round(96 - (intensity / 100) * 64));
    const pixelRows = Math.max(16, Math.round((pixelCols * h) / w));
    const tiny = document.createElement('canvas');
    tiny.width = pixelCols;
    tiny.height = pixelRows;
    const tCtx = tiny.getContext('2d', { willReadFrequently: true })!;
    tCtx.drawImage(img, 0, 0, pixelCols, pixelRows);
    const id = tCtx.getImageData(0, 0, pixelCols, pixelRows);
    // Retro 16-bit color posterization
    for (let i = 0; i < id.data.length; i += 4) {
      if (id.data[i + 3] < 40) continue;
      id.data[i] = Math.round(id.data[i] / 36) * 36;
      id.data[i + 1] = Math.round(id.data[i + 1] / 36) * 36;
      id.data[i + 2] = Math.round(id.data[i + 2] / 36) * 36;
    }
    tCtx.putImageData(id, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tiny, 0, 0, w, h);
  } else if (style === 'halftone-pop') {
    ctx.fillStyle = '#FFF5DC';
    ctx.fillRect(0, 0, w, h);
    const srcC = document.createElement('canvas');
    srcC.width = w;
    srcC.height = h;
    const sCtx = srcC.getContext('2d', { willReadFrequently: true })!;
    sCtx.drawImage(img, 0, 0, w, h);
    const srcData = sCtx.getImageData(0, 0, w, h).data;

    const cell = Math.max(6, Math.round(6 + (intensity / 100) * 10));
    for (let y = cell / 2; y < h; y += cell) {
      for (let x = cell / 2; x < w; x += cell) {
        const px = Math.min(w - 1, Math.floor(x));
        const py = Math.min(h - 1, Math.floor(y));
        const idx = (py * w + px) * 4;
        const a = srcData[idx + 3];
        if (a < 30) continue;
        const r = srcData[idx];
        const g = srcData[idx + 1];
        const b = srcData[idx + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const radius = Math.max(0.8, (1 - lum * 0.85) * (cell * 0.56));
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a / 255})`;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style === 'duotone-retro') {
    ctx.drawImage(img, 0, 0, w, h);
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    // Deep warm espresso -> vibrant retro orange -> sunlit cream
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 20) continue;
      const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      const mix = intensity / 100;
      let tr: number, tg: number, tb: number;
      if (lum < 0.5) {
        const t = lum * 2;
        tr = 28 + (212 - 28) * t;
        tg = 26 + (68 - 26) * t;
        tb = 42 + (29 - 42) * t;
      } else {
        const t = (lum - 0.5) * 2;
        tr = 212 + (248 - 212) * t;
        tg = 68 + (214 - 68) * t;
        tb = 29 + (116 - 29) * t;
      }
      d[i] = Math.round(d[i] * (1 - mix) + tr * mix);
      d[i + 1] = Math.round(d[i + 1] * (1 - mix) + tg * mix);
      d[i + 2] = Math.round(d[i + 2] * (1 - mix) + tb * mix);
    }
    ctx.putImageData(id, 0, 0);
  } else if (style === 'blueprint') {
    ctx.drawImage(img, 0, 0, w, h);
    const id = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(id.data);
    const dst = id.data;
    const gain = 1.1 + (intensity / 100) * 1.4;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = (y * w + x) * 4;
        const lumAt = (xx: number, yy: number) => {
          const i = (yy * w + xx) * 4;
          return 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
        };
        const gx = -lumAt(x - 1, y - 1) - 2 * lumAt(x - 1, y) - lumAt(x - 1, y + 1) +
          lumAt(x + 1, y - 1) + 2 * lumAt(x + 1, y) + lumAt(x + 1, y + 1);
        const gy = -lumAt(x - 1, y - 1) - 2 * lumAt(x, y - 1) - lumAt(x + 1, y - 1) +
          lumAt(x - 1, y + 1) + 2 * lumAt(x, y + 1) + lumAt(x + 1, y + 1);
        const edge = Math.min(255, Math.sqrt(gx * gx + gy * gy) * gain * 0.45);
        const t = edge / 255;
        // Blueprint indigo background (#123B6E) + crisp white schematic ink
        dst[p] = Math.round(18 + (240 - 18) * t);
        dst[p + 1] = Math.round(59 + (248 - 59) * t);
        dst[p + 2] = Math.round(110 + (255 - 110) * t);
        dst[p + 3] = 255;
      }
    }
    ctx.putImageData(id, 0, 0);
    // Subtle schematic grid
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    const step = Math.max(24, Math.round(w / 14));
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (style === 'clay-badge') {
    // Tactile 3D soft matte squircle app icon frame
    const sq = Math.min(w, h);
    out.width = sq;
    out.height = sq;
    const pad = Math.round(sq * 0.08);
    const box = sq - pad * 2;
    const rad = Math.round(box * 0.24);

    // Outer soft ambient shadow
    ctx.save();
    ctx.shadowColor = 'rgba(37, 29, 26, 0.28)';
    ctx.shadowBlur = Math.round(sq * 0.06);
    ctx.shadowOffsetY = Math.round(sq * 0.03);
    const grad = ctx.createLinearGradient(pad, pad, pad + box, pad + box);
    grad.addColorStop(0, '#FFF8E8');
    grad.addColorStop(1, '#F2DEC0');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(pad, pad, box, box, rad);
    ctx.fill();
    ctx.restore();

    // Inner specular bevel highlight
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, box, box, rad);
    ctx.clip();

    const innerPad = Math.round(box * 0.14);
    const avail = box - innerPad * 2;
    const sc = Math.min(avail / img.naturalWidth, avail / img.naturalHeight);
    const dw = img.naturalWidth * sc;
    const dh = img.naturalHeight * sc;
    ctx.shadowColor = 'rgba(37, 29, 26, 0.22)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(img, pad + (box - dw) / 2, pad + (box - dh) / 2, dw, dh);
    ctx.restore();

    // Top-left clay rim highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = Math.max(3, Math.round(sq * 0.01));
    ctx.beginPath();
    ctx.roundRect(pad + 2, pad + 2, box - 4, box - 4, rad);
    ctx.stroke();
  } else {
    // Glass Card Frame
    const sq = Math.min(w, h);
    out.width = sq;
    out.height = sq;
    // Ambient blurred backdrop from source
    ctx.save();
    ctx.filter = 'blur(42px) saturate(1.4)';
    ctx.drawImage(img, -sq * 0.15, -sq * 0.15, sq * 1.3, sq * 1.3);
    ctx.restore();

    // Frosted glass card overlay
    const pad = Math.round(sq * 0.11);
    const box = sq - pad * 2;
    const rad = Math.round(box * 0.22);

    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.22 + (intensity / 100) * 0.2).toFixed(2)})`;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = Math.max(2, Math.round(sq * 0.008));
    ctx.beginPath();
    ctx.roundRect(pad, pad, box, box, rad);
    ctx.fill();
    ctx.stroke();

    const innerPad = Math.round(box * 0.14);
    const avail = box - innerPad * 2;
    const sc = Math.min(avail / img.naturalWidth, avail / img.naturalHeight);
    const dw = img.naturalWidth * sc;
    const dh = img.naturalHeight * sc;
    ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(img, pad + (box - dw) / 2, pad + (box - dh) / 2, dw, dh);
    ctx.restore();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('สร้างภาพสไตล์ไม่สำเร็จ'))), 'image/png');
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    width: out.width,
    height: out.height,
  };
}

import { loadImageElement } from './iconEngine';

export type UpscaleMode = 'hd-photo' | 'crisp-logo' | 'pixel-art';
export type UpscaleFactor = 2 | 3 | 4;

export interface UpscaleOptions {
  scale: UpscaleFactor;
  mode: UpscaleMode;
  sharpness: number; // 0 to 100
  denoise: number; // 0 to 100
  contrastBoost: number; // 0 to 40
  outputFormat: 'png' | 'webp' | 'jpeg';
}

export interface UpscaleResult {
  blob: Blob;
  url: string;
  originalWidth: number;
  originalHeight: number;
  newWidth: number;
  newHeight: number;
  sizeBytes: number;
  modeLabel: string;
}

const MAX_OUTPUT_DIMENSION = 4096;

/**
 * Edge-preserving bilateral-like light denoise pass to suppress JPEG blocking before sharpening.
 */
function applyLightDenoise(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): void {
  if (strength <= 0) return;
  const src = new Uint8ClampedArray(data);
  const threshold = 18 + strength * 0.35;
  const blend = Math.min(0.65, strength / 130);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      if (src[idx + 3] === 0) continue;

      let sumR = src[idx];
      let sumG = src[idx + 1];
      let sumB = src[idx + 2];
      let weight = 1;

      const neighbors = [
        idx - 4,
        idx + 4,
        idx - width * 4,
        idx + width * 4,
      ];

      for (const nIdx of neighbors) {
        if (src[nIdx + 3] === 0) continue;
        const diff =
          Math.abs(src[idx] - src[nIdx]) +
          Math.abs(src[idx + 1] - src[nIdx + 1]) +
          Math.abs(src[idx + 2] - src[nIdx + 2]);
        if (diff < threshold * 3) {
          sumR += src[nIdx];
          sumG += src[nIdx + 1];
          sumB += src[nIdx + 2];
          weight += 1;
        }
      }

      if (weight > 1) {
        data[idx] = Math.round(src[idx] * (1 - blend) + (sumR / weight) * blend);
        data[idx + 1] = Math.round(src[idx + 1] * (1 - blend) + (sumG / weight) * blend);
        data[idx + 2] = Math.round(src[idx + 2] * (1 - blend) + (sumB / weight) * blend);
      }
    }
  }
}

/**
 * Edge-aware unsharp mask + gentle micro-contrast boost.
 */
function applySmartUnsharpMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number,
  contrastBoost: number
): void {
  const src = new Uint8ClampedArray(data);
  const contrastFactor = 1 + contrastBoost / 120;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      if (src[idx + 3] === 0) continue;

      for (let c = 0; c < 3; c++) {
        const center = src[idx + c];
        const blur =
          (src[((y - 1) * width + (x - 1)) * 4 + c] +
            src[((y - 1) * width + x) * 4 + c] * 2 +
            src[((y - 1) * width + (x + 1)) * 4 + c] +
            src[(y * width + (x - 1)) * 4 + c] * 2 +
            center * 4 +
            src[(y * width + (x + 1)) * 4 + c] * 2 +
            src[((y + 1) * width + (x - 1)) * 4 + c] +
            src[((y + 1) * width + x) * 4 + c] * 2 +
            src[((y + 1) * width + (x + 1)) * 4 + c]) /
          16;

        const detail = center - blur;
        // Clamp overshoot slightly to prevent harsh white halos
        const clampedDetail = Math.max(-42, Math.min(42, detail * amount));
        let val = center + clampedDetail;
        if (contrastBoost > 0) {
          val = (val - 128) * contrastFactor + 128;
        }
        data[idx + c] = Math.max(0, Math.min(255, Math.round(val)));
      }
    }
  }
}

/**
 * Progressive multi-pass upscaling for crisp local HD reconstruction.
 */
export async function upscaleImageLocally(
  imageUrl: string,
  options: UpscaleOptions
): Promise<UpscaleResult> {
  const img = await loadImageElement(imageUrl);
  const origW = img.naturalWidth || 512;
  const origH = img.naturalHeight || 512;

  const rawTargetW = Math.round(origW * options.scale);
  const rawTargetH = Math.round(origH * options.scale);
  const capRatio = Math.min(1, MAX_OUTPUT_DIMENSION / Math.max(rawTargetW, rawTargetH));
  const targetW = Math.max(16, Math.round(rawTargetW * capRatio));
  const targetH = Math.max(16, Math.round(rawTargetH * capRatio));

  let working = document.createElement('canvas');
  working.width = origW;
  working.height = origH;
  const wCtx = working.getContext('2d', { willReadFrequently: true })!;
  wCtx.drawImage(img, 0, 0, origW, origH);

  if (options.mode === 'pixel-art') {
    const out = document.createElement('canvas');
    out.width = targetW;
    out.height = targetH;
    const oCtx = out.getContext('2d')!;
    oCtx.imageSmoothingEnabled = false;
    oCtx.drawImage(working, 0, 0, targetW, targetH);
    working = out;
  } else {
    // Optional pre-denoise on source pixels
    if (options.denoise > 0) {
      const srcData = wCtx.getImageData(0, 0, origW, origH);
      applyLightDenoise(srcData.data, origW, origH, options.denoise);
      wCtx.putImageData(srcData, 0, 0);
    }

    // Progressive 1.45x upscale passes for smoother edges than single-step blowup
    let curW = origW;
    let curH = origH;
    while (curW < targetW || curH < targetH) {
      const nextW = Math.min(targetW, Math.round(curW * 1.45));
      const nextH = Math.min(targetH, Math.round(curH * 1.45));
      const step = document.createElement('canvas');
      step.width = nextW;
      step.height = nextH;
      const sCtx = step.getContext('2d', { willReadFrequently: true })!;
      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      sCtx.drawImage(working, 0, 0, nextW, nextH);

      // Gentle intermediate sharpening on logo/artwork mode
      if (options.mode === 'crisp-logo' && nextW < targetW) {
        const sData = sCtx.getImageData(0, 0, nextW, nextH);
        applySmartUnsharpMask(sData.data, nextW, nextH, 0.45, 0);
        sCtx.putImageData(sData, 0, 0);
      }

      working = step;
      curW = nextW;
      curH = nextH;
    }

    // Final adaptive unsharp mask + micro-contrast
    const finalCtx = working.getContext('2d', { willReadFrequently: true })!;
    const finalData = finalCtx.getImageData(0, 0, targetW, targetH);
    const sharpAmount =
      options.mode === 'crisp-logo'
        ? (options.sharpness / 100) * 1.65
        : (options.sharpness / 100) * 1.15;

    if (sharpAmount > 0.02 || options.contrastBoost > 0) {
      applySmartUnsharpMask(
        finalData.data,
        targetW,
        targetH,
        sharpAmount,
        options.contrastBoost
      );
      finalCtx.putImageData(finalData, 0, 0);
    }
  }

  const mime =
    options.outputFormat === 'jpeg'
      ? 'image/jpeg'
      : options.outputFormat === 'webp'
        ? 'image/webp'
        : 'image/png';

  const blob = await new Promise<Blob>((resolve, reject) => {
    working.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('ไม่สามารถสร้างไฟล์ภาพอัปสเกลได้'))),
      mime,
      options.outputFormat === 'png' ? undefined : 0.94
    );
  });

  const modeLabel =
    options.mode === 'pixel-art'
      ? `Pixel Art คมเป๊ะ ${options.scale}x`
      : options.mode === 'crisp-logo'
        ? `โลโก้/ลายเส้นคมชัด ${options.scale}x`
        : `HD อัจฉริยะ ${options.scale}x`;

  return {
    blob,
    url: URL.createObjectURL(blob),
    originalWidth: origW,
    originalHeight: origH,
    newWidth: targetW,
    newHeight: targetH,
    sizeBytes: blob.size,
    modeLabel,
  };
}

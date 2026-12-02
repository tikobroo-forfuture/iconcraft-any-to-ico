export type BgRemovalMode = 'auto-edges' | 'color-key';

export interface BgBackdropOption {
  id: string;
  label: string;
  type: 'transparent' | 'solid' | 'gradient';
  value: string;
  gradientColors?: [string, string];
  angleDeg?: number;
}

export const CURATED_BACKDROPS: BgBackdropOption[] = [
  { id: 'transparent', label: 'โปร่งใส', type: 'transparent', value: 'transparent' },
  { id: 'white', label: 'ขาวสตูดิโอ', type: 'solid', value: '#FFFFFF' },
  { id: 'cream', label: 'ครีมเรโทร', type: 'solid', value: '#FFF4D6' },
  { id: 'charcoal', label: 'ดำชาร์โคล', type: 'solid', value: '#1E1815' },
  {
    id: 'sunset',
    label: 'ซันเซ็ตส้ม-ทอง',
    type: 'gradient',
    value: 'linear-gradient(135deg, #FF7B47, #F6C445)',
    gradientColors: ['#FF7B47', '#F6C445'],
    angleDeg: 135,
  },
  {
    id: 'ocean',
    label: 'เทอร์ควอยซ์-ฟ้า',
    type: 'gradient',
    value: 'linear-gradient(135deg, #1FA6B8, #35A875)',
    gradientColors: ['#1FA6B8', '#35A875'],
    angleDeg: 135,
  },
  {
    id: 'midnight',
    label: 'มิดไนท์คราม',
    type: 'gradient',
    value: 'linear-gradient(135deg, #1F2937, #0F766E)',
    gradientColors: ['#1F2937', '#0F766E'],
    angleDeg: 135,
  },
];

export interface BgRemovalConfig {
  mode: BgRemovalMode;
  tolerance: number; // 5 to 120
  feather: number; // 0 to 40
  despill: boolean;
  pickedColor: { r: number; g: number; b: number } | null;
}

/**
 * Perceptual weighted RGB color distance (fast Redmean approximation).
 */
function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const rMean = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db
  );
}

/**
 * Samples perimeter pixels to detect up to 3 dominant border background colors.
 */
function sampleBorderColors(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Array<{ r: number; g: number; b: number }> {
  const samples: Array<{ r: number; g: number; b: number }> = [];
  const stepX = Math.max(1, Math.floor(width / 40));
  const stepY = Math.max(1, Math.floor(height / 40));

  const pushAt = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] > 200) {
      samples.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
    }
  };

  for (let x = 0; x < width; x += stepX) {
    pushAt(x, 0);
    pushAt(x, height - 1);
  }
  for (let y = 0; y < height; y += stepY) {
    pushAt(0, y);
    pushAt(width - 1, y);
  }

  if (samples.length === 0) return [{ r: 255, g: 255, b: 255 }];

  // Bucket samples into coarse bins to find top 3 border colors
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  for (const s of samples) {
    const key = `${Math.round(s.r / 20)}-${Math.round(s.g / 20)}-${Math.round(s.b / 20)}`;
    const cur = buckets.get(key);
    if (cur) {
      cur.r += s.r;
      cur.g += s.g;
      cur.b += s.b;
      cur.count += 1;
    } else {
      buckets.set(key, { r: s.r, g: s.g, b: s.b, count: 1 });
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((b) => ({
      r: Math.round(b.r / b.count),
      g: Math.round(b.g / b.count),
      b: Math.round(b.b / b.count),
    }));
}

/**
 * Computes an alpha mask (0..255 per pixel) for background removal.
 */
export function computeBackgroundMask(
  srcImageData: ImageData,
  config: BgRemovalConfig
): Uint8ClampedArray {
  const { width, height, data } = srcImageData;
  const total = width * height;
  const alphaMask = new Uint8ClampedArray(total);
  for (let i = 0; i < total; i++) {
    alphaMask[i] = data[i * 4 + 3];
  }

  const tol = config.tolerance * 2.6;
  const softBand = Math.max(4, config.feather * 2.2);

  if (config.mode === 'color-key') {
    const ref = config.pickedColor || sampleBorderColors(data, width, height)[0];
    for (let i = 0; i < total; i++) {
      const a = data[i * 4 + 3];
      if (a === 0) continue;
      const d = colorDistance(
        data[i * 4],
        data[i * 4 + 1],
        data[i * 4 + 2],
        ref.r,
        ref.g,
        ref.b
      );
      if (d <= tol) {
        alphaMask[i] = 0;
      } else if (d < tol + softBand) {
        const factor = (d - tol) / softBand;
        alphaMask[i] = Math.round(a * factor);
      }
    }
    return alphaMask;
  }

  // Mode: 'auto-edges' -> BFS flood-fill inward from image edges with local continuity
  const borderColors = config.pickedColor
    ? [config.pickedColor]
    : sampleBorderColors(data, width, height);

  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const minDistToBorderColors = (r: number, g: number, b: number) => {
    let minD = Infinity;
    for (const bc of borderColors) {
      const d = colorDistance(r, g, b, bc.r, bc.g, bc.b);
      if (d < minD) minD = d;
    }
    return minD;
  };

  const trySeed = (x: number, y: number) => {
    const p = y * width + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (data[idx + 3] < 20 || minDistToBorderColors(data[idx], data[idx + 1], data[idx + 2]) <= tol * 1.15) {
      visited[p] = 1;
      isBg[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  const localStepLimit = Math.max(24, tol * 0.72);
  while (head < tail) {
    const p = queue[head++];
    const px = p % width;
    const py = (p - px) / width;
    const pIdx = p * 4;
    const pr = data[pIdx];
    const pg = data[pIdx + 1];
    const pb = data[pIdx + 2];

    const neighbors = [
      px > 0 ? p - 1 : -1,
      px + 1 < width ? p + 1 : -1,
      py > 0 ? p - width : -1,
      py + 1 < height ? p + width : -1,
    ];

    for (const np of neighbors) {
      if (np < 0 || visited[np]) continue;
      const nIdx = np * 4;
      const nr = data[nIdx];
      const ng = data[nIdx + 1];
      const nb = data[nIdx + 2];
      const na = data[nIdx + 3];

      const dGlobal = minDistToBorderColors(nr, ng, nb);
      const dLocal = colorDistance(pr, pg, pb, nr, ng, nb);

      if (na < 20 || (dGlobal <= tol && dLocal <= localStepLimit * 1.6) || (dGlobal <= tol * 1.35 && dLocal <= localStepLimit * 0.65)) {
        visited[np] = 1;
        isBg[np] = 1;
        queue[tail++] = np;
      }
    }
  }

  for (let i = 0; i < total; i++) {
    if (isBg[i]) {
      alphaMask[i] = 0;
    }
  }

  // Soft edge feathering along boundary pixels adjacent to removed background
  if (config.feather > 0) {
    const softRadius = Math.min(3, Math.max(1, Math.round(config.feather / 12)));
    const feathered = new Uint8ClampedArray(alphaMask);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const p = y * width + x;
        if (alphaMask[p] === 0) continue;
        // Check if adjacent to background
        let bgNeighbors = 0;
        let totalNeighbors = 0;
        for (let dy = -softRadius; dy <= softRadius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -softRadius; dx <= softRadius; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            totalNeighbors++;
            if (alphaMask[ny * width + nx] === 0) bgNeighbors++;
          }
        }
        if (bgNeighbors > 0) {
          const idx = p * 4;
          const d = minDistToBorderColors(data[idx], data[idx + 1], data[idx + 2]);
          if (d < tol + softBand) {
            const colorFactor = Math.max(0, Math.min(1, (d - tol * 0.6) / softBand));
            const spatialFactor = 1 - (bgNeighbors / totalNeighbors) * 0.65;
            feathered[p] = Math.round(alphaMask[p] * Math.min(colorFactor, spatialFactor));
          }
        }
      }
    }
    return feathered;
  }

  return alphaMask;
}

/**
 * Renders the final cutout with optional color decontamination, custom backdrop, padding, and shadow.
 */
export function renderCutoutComposite(
  srcImageData: ImageData,
  alphaMask: Uint8ClampedArray,
  options: {
    backdrop: BgBackdropOption;
    customSolidColor?: string;
    addShadow: boolean;
    paddingPercent: number;
    despill: boolean;
  }
): HTMLCanvasElement {
  const { width, height, data } = srcImageData;
  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = width;
  fgCanvas.height = height;
  const fgCtx = fgCanvas.getContext('2d')!;
  const fgImg = fgCtx.createImageData(width, height);
  const dst = fgImg.data;

  // Detect border color for edge decontamination
  const borderRef = sampleBorderColors(data, width, height)[0];

  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const a = alphaMask[i];
    if (a === 0) {
      dst[idx + 3] = 0;
      continue;
    }
    let r = data[idx];
    let g = data[idx + 1];
    let b = data[idx + 2];

    // Gentle fringe decontamination on semi-transparent boundary pixels
    if (options.despill && a < 230 && a > 15) {
      const alphaNorm = a / 255;
      r = Math.max(0, Math.min(255, Math.round((r - borderRef.r * (1 - alphaNorm)) / alphaNorm)));
      g = Math.max(0, Math.min(255, Math.round((g - borderRef.g * (1 - alphaNorm)) / alphaNorm)));
      b = Math.max(0, Math.min(255, Math.round((b - borderRef.b * (1 - alphaNorm)) / alphaNorm)));
    }

    dst[idx] = r;
    dst[idx + 1] = g;
    dst[idx + 2] = b;
    dst[idx + 3] = a;
  }
  fgCtx.putImageData(fgImg, 0, 0);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d')!;

  // Draw backdrop
  if (options.backdrop.type === 'solid') {
    ctx.fillStyle = options.customSolidColor || options.backdrop.value;
    ctx.fillRect(0, 0, width, height);
  } else if (options.backdrop.type === 'gradient' && options.backdrop.gradientColors) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, options.backdrop.gradientColors[0]);
    grad.addColorStop(1, options.backdrop.gradientColors[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  const padX = Math.round((options.paddingPercent / 100) * width);
  const padY = Math.round((options.paddingPercent / 100) * height);
  const drawW = Math.max(1, width - padX * 2);
  const drawH = Math.max(1, height - padY * 2);

  ctx.save();
  if (options.addShadow) {
    ctx.shadowColor = 'rgba(20, 14, 10, 0.34)';
    ctx.shadowBlur = Math.max(10, Math.round(Math.min(width, height) * 0.045));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(4, Math.round(Math.min(width, height) * 0.02));
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fgCanvas, padX, padY, drawW, drawH);
  ctx.restore();

  return outCanvas;
}

import { loadImageElement } from './iconEngine';

export type VectorColorMode = 'color' | 'monochrome' | 'duotone';

export interface VectorizeOptions {
  colorCount: number; // 2 to 20
  detailResolution: number; // 64 to 200
  simplification: number; // 0.3 to 3.0
  smoothCurves: boolean;
  ignoreWhiteBg: boolean;
  colorMode: VectorColorMode;
  duotoneDark: string;
  duotoneLight: string;
}

export interface VectorizeResult {
  svgCode: string;
  blob: Blob;
  url: string;
  width: number;
  height: number;
  pathCount: number;
  palette: string[];
  sizeBytes: number;
}

export const DEFAULT_VECTORIZE_OPTIONS: VectorizeOptions = {
  colorCount: 8,
  detailResolution: 128,
  simplification: 1.0,
  smoothCurves: true,
  ignoreWhiteBg: false,
  colorMode: 'color',
  duotoneDark: '#251D1A',
  duotoneLight: '#E04E26',
};

interface Point {
  x: number;
  y: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

/**
 * Deterministic k-means++ color quantization on opaque pixels.
 */
function quantizePixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  k: number,
  ignoreWhiteBg: boolean
): { labels: Int16Array; centers: Array<[number, number, number]> } {
  const total = width * height;
  const labels = new Int16Array(total).fill(-1);
  const opaqueIndices: number[] = [];

  for (let i = 0; i < total; i++) {
    const a = data[i * 4 + 3];
    if (a < 96) continue;
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    if (ignoreWhiteBg && r > 240 && g > 240 && b > 240) continue;
    opaqueIndices.push(i);
  }

  if (opaqueIndices.length === 0) {
    return { labels, centers: [] };
  }

  const targetK = Math.min(k, Math.max(1, opaqueIndices.length));
  const sampleStep = Math.max(1, Math.floor(opaqueIndices.length / 2200));
  const samples: Array<[number, number, number]> = [];
  for (let i = 0; i < opaqueIndices.length; i += sampleStep) {
    const p = opaqueIndices[i] * 4;
    samples.push([data[p], data[p + 1], data[p + 2]]);
  }

  // Deterministic farthest-first seed initialization
  const centers: Array<[number, number, number]> = [[...samples[0]]];
  while (centers.length < targetK) {
    let bestIdx = 0;
    let bestDist = -1;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let minD = Infinity;
      for (const c of centers) {
        const d = (s[0] - c[0]) ** 2 + (s[1] - c[1]) ** 2 + (s[2] - c[2]) ** 2;
        if (d < minD) minD = d;
      }
      if (minD > bestDist) {
        bestDist = minD;
        bestIdx = i;
      }
    }
    if (bestDist <= 4) break;
    centers.push([...samples[bestIdx]]);
  }

  const actualK = centers.length;
  for (let iter = 0; iter < 8; iter++) {
    const sumR = new Float64Array(actualK);
    const sumG = new Float64Array(actualK);
    const sumB = new Float64Array(actualK);
    const counts = new Int32Array(actualK);

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < actualK; c++) {
        const d =
          (s[0] - centers[c][0]) ** 2 +
          (s[1] - centers[c][1]) ** 2 +
          (s[2] - centers[c][2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      sumR[best] += s[0];
      sumG[best] += s[1];
      sumB[best] += s[2];
      counts[best]++;
    }

    for (let c = 0; c < actualK; c++) {
      if (counts[c] > 0) {
        centers[c] = [
          Math.round(sumR[c] / counts[c]),
          Math.round(sumG[c] / counts[c]),
          Math.round(sumB[c] / counts[c]),
        ];
      }
    }
  }

  for (const idx of opaqueIndices) {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    let best = 0;
    let bestD = Infinity;
    for (let c = 0; c < actualK; c++) {
      const d = (r - centers[c][0]) ** 2 + (g - centers[c][1]) ** 2 + (b - centers[c][2]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    labels[idx] = best;
  }

  // Single majority-filter pass to eliminate isolated 1px speckles
  const smoothed = new Int16Array(labels);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      const cur = labels[p];
      if (cur < 0) continue;
      const n1 = labels[p - 1];
      const n2 = labels[p + 1];
      const n3 = labels[p - width];
      const n4 = labels[p + width];
      if (cur !== n1 && cur !== n2 && cur !== n3 && cur !== n4) {
        if (n1 >= 0 && (n1 === n2 || n1 === n3 || n1 === n4)) smoothed[p] = n1;
        else if (n2 >= 0 && (n2 === n3 || n2 === n4)) smoothed[p] = n2;
        else if (n3 >= 0 && n3 === n4) smoothed[p] = n3;
      }
    }
  }

  return { labels: smoothed, centers };
}

/**
 * Extracts closed boundary polygons for a binary layer using directed pixel-edge tracing.
 */
function traceLayerPolygons(mask: Uint8Array, width: number, height: number): Point[][] {
  // Build directed boundary edges around foreground pixels (clockwise around filled cells)
  // Edge endpoints are integer grid vertices (0..width, 0..height)
  const outgoing = new Map<number, number[]>();
  const stride = width + 1;
  const encodePt = (x: number, y: number) => y * stride + x;

  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k = encodePt(x1, y1);
    const v = encodePt(x2, y2);
    const list = outgoing.get(k);
    if (list) list.push(v);
    else outgoing.set(k, [v]);
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      // Top edge
      if (y === 0 || !mask[(y - 1) * width + x]) addEdge(x, y, x + 1, y);
      // Right edge
      if (x === width - 1 || !mask[y * width + x + 1]) addEdge(x + 1, y, x + 1, y + 1);
      // Bottom edge
      if (y === height - 1 || !mask[(y + 1) * width + x]) addEdge(x + 1, y + 1, x, y + 1);
      // Left edge
      if (x === 0 || !mask[y * width + x - 1]) addEdge(x, y + 1, x, y);
    }
  }

  const loops: Point[][] = [];

  for (const [startKey, targets] of outgoing.entries()) {
    while (targets.length > 0) {
      const rawPts: Point[] = [];
      let curKey = startKey;
      let nextKey = targets.pop()!;
      const sx = curKey % stride;
      const sy = (curKey - sx) / stride;
      rawPts.push({ x: sx, y: sy });

      let safety = 0;
      const maxSteps = (width + height) * 16 + 1000;
      while (nextKey !== startKey && safety < maxSteps) {
        safety++;
        const nx = nextKey % stride;
        const ny = (nextKey - nx) / stride;
        rawPts.push({ x: nx, y: ny });

        const list = outgoing.get(nextKey);
        if (!list || list.length === 0) break;

        // If vertex has >1 outgoing edges (pinched corner), prefer turning right/straight to keep loops clean
        if (list.length === 1) {
          curKey = nextKey;
          nextKey = list.pop()!;
        } else {
          const prevX = curKey % stride;
          const prevY = (curKey - prevX) / stride;
          const dx = nx - prevX;
          const dy = ny - prevY;
          let chosenIdx = 0;
          let bestScore = -999;
          for (let i = 0; i < list.length; i++) {
            const tx = list[i] % stride;
            const ty = (list[i] - tx) / stride;
            const ndx = tx - nx;
            const ndy = ty - ny;
            const cross = dx * ndy - dy * ndx;
            const dot = dx * ndx + dy * ndy;
            const score = cross > 0 ? 2 : dot > 0 ? 1 : 0;
            if (score > bestScore) {
              bestScore = score;
              chosenIdx = i;
            }
          }
          curKey = nextKey;
          nextKey = list.splice(chosenIdx, 1)[0];
        }
      }

      if (rawPts.length >= 4) {
        // Collapse collinear consecutive vertices first
        const compact: Point[] = [];
        const n = rawPts.length;
        for (let i = 0; i < n; i++) {
          const prev = rawPts[(i - 1 + n) % n];
          const curr = rawPts[i];
          const next = rawPts[(i + 1) % n];
          const cross = (curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x);
          if (cross !== 0) compact.push(curr);
        }
        if (compact.length >= 3) {
          loops.push(compact);
        }
      }
    }
  }

  return loops;
}

function perpendicularDistance(pt: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

function simplifyDouglasPeucker(pts: Point[], epsilon: number): Point[] {
  if (pts.length <= 3) return pts;
  let maxDist = 0;
  let index = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpendicularDistance(pts[i], pts[0], pts[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyDouglasPeucker(pts.slice(0, index + 1), epsilon);
    const right = simplifyDouglasPeucker(pts.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [pts[0], pts[end]];
}

function simplifyClosedPolygon(loop: Point[], epsilon: number): Point[] {
  if (loop.length <= 4 || epsilon <= 0.1) return loop;
  const closed = [...loop, loop[0]];
  const simplified = simplifyDouglasPeucker(closed, epsilon);
  if (simplified.length > 1) simplified.pop();
  return simplified.length >= 3 ? simplified : loop;
}

function polygonToSvgSubpath(pts: Point[], scaleX: number, scaleY: number, smooth: boolean): string {
  const fmt = (n: number) => Number(n.toFixed(1));
  const scaled = pts.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY }));
  const n = scaled.length;
  if (n < 3) return '';

  if (!smooth) {
    let d = `M${fmt(scaled[0].x)} ${fmt(scaled[0].y)}`;
    for (let i = 1; i < n; i++) {
      d += `L${fmt(scaled[i].x)} ${fmt(scaled[i].y)}`;
    }
    return `${d}Z`;
  }

  // Smooth closed quadratic Bezier path using edge midpoints
  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const firstMid = mid(scaled[n - 1], scaled[0]);
  let d = `M${fmt(firstMid.x)} ${fmt(firstMid.y)}`;
  for (let i = 0; i < n; i++) {
    const curr = scaled[i];
    const next = scaled[(i + 1) % n];
    const nextMid = mid(curr, next);
    d += `Q${fmt(curr.x)} ${fmt(curr.y)} ${fmt(nextMid.x)} ${fmt(nextMid.y)}`;
  }
  return `${d}Z`;
}

/**
 * Vectorizes a raster image URL into a genuine multi-path scalable SVG vector document.
 */
export async function vectorizeImageToSvg(
  imageUrl: string,
  options: VectorizeOptions
): Promise<VectorizeResult> {
  const img = await loadImageElement(imageUrl);
  const origW = img.naturalWidth || 512;
  const origH = img.naturalHeight || 512;

  // Working grid dimensions preserving original aspect ratio
  const maxDim = Math.max(48, Math.min(220, options.detailResolution));
  const ratio = Math.min(maxDim / origW, maxDim / origH);
  const gridW = Math.max(16, Math.round(origW * ratio));
  const gridH = Math.max(16, Math.round(origH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = gridW;
  canvas.height = gridH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, gridW, gridH);

  const imgData = ctx.getImageData(0, 0, gridW, gridH);
  const data = imgData.data;

  // Pre-transform for monochrome or duotone modes
  if (options.colorMode === 'monochrome' || options.colorMode === 'duotone') {
    const [dR, dG, dB] =
      options.colorMode === 'monochrome' ? [24, 20, 18] : hexToRgb(options.duotoneDark);
    const [lR, lG, lB] =
      options.colorMode === 'monochrome' ? [255, 255, 255] : hexToRgb(options.duotoneLight);

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 96) continue;
      const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      const t = options.colorMode === 'monochrome' ? (lum > 0.52 ? 1 : 0) : lum;
      data[i] = Math.round(dR + (lR - dR) * t);
      data[i + 1] = Math.round(dG + (lG - dG) * t);
      data[i + 2] = Math.round(dB + (lB - dB) * t);
    }
  }

  const k = options.colorMode === 'monochrome' ? 2 : Math.max(2, Math.min(24, options.colorCount));
  const { labels, centers } = quantizePixels(data, gridW, gridH, k, options.ignoreWhiteBg);

  // Sort layers by pixel area (largest background shapes first so details render cleanly on top)
  const areaCounts = new Int32Array(centers.length);
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] >= 0) areaCounts[labels[i]]++;
  }
  const sortedLayerIds = centers
    .map((_, idx) => idx)
    .filter((idx) => areaCounts[idx] > 2)
    .sort((a, b) => areaCounts[b] - areaCounts[a]);

  // Output viewBox scaled neatly to 512px max side for clean coordinates
  const vbScale = 512 / Math.max(origW, origH);
  const viewW = Math.round(origW * vbScale);
  const viewH = Math.round(origH * vbScale);
  const scaleX = viewW / gridW;
  const scaleY = viewH / gridH;

  const pathElements: string[] = [];
  const usedPalette: string[] = [];
  let totalSubpaths = 0;

  for (const layerId of sortedLayerIds) {
    const mask = new Uint8Array(gridW * gridH);
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] === layerId) mask[i] = 1;
    }

    const loops = traceLayerPolygons(mask, gridW, gridH);
    if (loops.length === 0) continue;

    const subpaths: string[] = [];
    for (const loop of loops) {
      const simplified = simplifyClosedPolygon(loop, options.simplification);
      if (simplified.length < 3) continue;
      const d = polygonToSvgSubpath(simplified, scaleX, scaleY, options.smoothCurves);
      if (d) {
        subpaths.push(d);
        totalSubpaths++;
      }
    }

    if (subpaths.length > 0) {
      const [r, g, b] = centers[layerId];
      const hex = rgbToHex(r, g, b);
      usedPalette.push(hex);
      pathElements.push(`  <path fill="${hex}" fill-rule="evenodd" d="${subpaths.join(' ')}" />`);
    }
  }

  const svgCode = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewW} ${viewH}" width="${viewW}" height="${viewH}">\n${pathElements.join('\n')}\n</svg>\n`;
  const blob = new Blob([svgCode], { type: 'image/svg+xml;charset=utf-8' });

  return {
    svgCode,
    blob,
    url: URL.createObjectURL(blob),
    width: viewW,
    height: viewH,
    pathCount: totalSubpaths,
    palette: usedPalette,
    sizeBytes: blob.size,
  };
}

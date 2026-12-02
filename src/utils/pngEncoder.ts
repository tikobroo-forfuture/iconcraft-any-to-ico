import { deflate } from 'pako';

// Precompute standard IEEE CRC-32 lookup table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

function concatUint8Arrays(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Encodes 32-bit RGBA ImageData into a compact lossless PNG using adaptive scanline filtering and zlib level 9.
 */
export function encodeRgbaPng(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  level: 6 | 9 = 9
): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array(height * (stride + 1));

  // Choose optimal scanline filter (None, Sub, Up, Paeth) per row by minimizing absolute residual sum
  const candSub = new Uint8Array(stride);
  const candUp = new Uint8Array(stride);
  const candPaeth = new Uint8Array(stride);

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    const prevRowStart = (y - 1) * stride;
    const outRowStart = y * (stride + 1);

    let scoreNone = 0;
    let scoreSub = 0;
    let scoreUp = 0;
    let scorePaeth = 0;

    for (let x = 0; x < stride; x++) {
      const val = rgba[rowStart + x];
      const left = x >= 4 ? rgba[rowStart + x - 4] : 0;
      const up = y > 0 ? rgba[prevRowStart + x] : 0;
      const upLeft = y > 0 && x >= 4 ? rgba[prevRowStart + x - 4] : 0;

      const sVal = (val - left) & 0xff;
      const uVal = (val - up) & 0xff;
      const pVal = (val - paethPredictor(left, up, upLeft)) & 0xff;

      candSub[x] = sVal;
      candUp[x] = uVal;
      candPaeth[x] = pVal;

      scoreNone += val < 128 ? val : 256 - val;
      scoreSub += sVal < 128 ? sVal : 256 - sVal;
      scoreUp += uVal < 128 ? uVal : 256 - uVal;
      scorePaeth += pVal < 128 ? pVal : 256 - pVal;
    }

    let bestFilter = 0;
    let bestScore = scoreNone;
    if (scoreSub < bestScore) {
      bestScore = scoreSub;
      bestFilter = 1;
    }
    if (scoreUp < bestScore) {
      bestScore = scoreUp;
      bestFilter = 2;
    }
    if (scorePaeth < bestScore) {
      bestFilter = 4;
    }

    raw[outRowStart] = bestFilter;
    if (bestFilter === 0) {
      raw.set(rgba.subarray(rowStart, rowStart + stride), outRowStart + 1);
    } else if (bestFilter === 1) {
      raw.set(candSub, outRowStart + 1);
    } else if (bestFilter === 2) {
      raw.set(candUp, outRowStart + 1);
    } else {
      raw.set(candPaeth, outRowStart + 1);
    }
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idatData = deflate(raw, { level });

  return concatUint8Arrays([
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idatData),
    makeChunk('IEND', new Uint8Array(0)),
  ]);
}

interface ColorEntry {
  r: number;
  g: number;
  b: number;
  a: number;
  count: number;
}

interface ColorBox {
  entries: ColorEntry[];
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
  aMin: number;
  aMax: number;
  totalCount: number;
}

function createBox(entries: ColorEntry[]): ColorBox {
  let rMin = 255, rMax = 0;
  let gMin = 255, gMax = 0;
  let bMin = 255, bMax = 0;
  let aMin = 255, aMax = 0;
  let totalCount = 0;

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.r < rMin) rMin = e.r;
    if (e.r > rMax) rMax = e.r;
    if (e.g < gMin) gMin = e.g;
    if (e.g > gMax) gMax = e.g;
    if (e.b < bMin) bMin = e.b;
    if (e.b > bMax) bMax = e.b;
    if (e.a < aMin) aMin = e.a;
    if (e.a > aMax) aMax = e.a;
    totalCount += e.count;
  }

  return { entries, rMin, rMax, gMin, gMax, bMin, bMax, aMin, aMax, totalCount };
}

function boxRange(box: ColorBox): number {
  const rSpan = box.rMax - box.rMin;
  const gSpan = box.gMax - box.gMin;
  const bSpan = box.bMax - box.bMin;
  const aSpan = (box.aMax - box.aMin) * 1.25; // prioritize clean alpha preservation
  return Math.max(rSpan, gSpan, bSpan, aSpan);
}

/**
 * Quantizes RGBA image to an indexed PNG-8 palette (up to `maxColors` colors) with full alpha transparency (`tRNS`).
 * Produces 50-75% smaller PNG & ICO files while preserving crisp edges and alpha channels.
 */
export function encodeQuantizedPng(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  maxColors: number
): Uint8Array {
  const pixelCount = width * height;
  const clampedMax = Math.max(16, Math.min(256, maxColors));

  // Build histogram quantized to 5-bit per channel for fast accurate clustering
  const hist = new Map<number, ColorEntry>();
  let hasTransparent = false;

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    let r = rgba[idx];
    let g = rgba[idx + 1];
    let b = rgba[idx + 2];
    const a = rgba[idx + 3];

    if (a < 8) {
      hasTransparent = true;
      continue;
    }

    // Group near-identical colors into 6-bit bins for speed on large 512/1024px icons
    const rq = r >> 2;
    const gq = g >> 2;
    const bq = b >> 2;
    const aq = a >> 3;
    const key = (rq << 17) | (gq << 11) | (bq << 5) | aq;

    const existing = hist.get(key);
    if (existing) {
      existing.r += r;
      existing.g += g;
      existing.b += b;
      existing.a += a;
      existing.count += 1;
    } else {
      hist.set(key, { r, g, b, a, count: 1 });
    }
  }

  const entries: ColorEntry[] = [];
  for (const e of hist.values()) {
    entries.push({
      r: Math.round(e.r / e.count),
      g: Math.round(e.g / e.count),
      b: Math.round(e.b / e.count),
      a: Math.round(e.a / e.count),
      count: e.count,
    });
  }

  const targetColors = hasTransparent ? clampedMax - 1 : clampedMax;

  // Median-cut splitting
  const boxes: ColorBox[] = entries.length > 0 ? [createBox(entries)] : [];
  while (boxes.length < targetColors && boxes.length > 0) {
    // Find splittable box with highest weighted spread
    let bestIdx = -1;
    let bestPriority = -1;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box.entries.length < 2) continue;
      const range = boxRange(box);
      if (range <= 1) continue;
      const priority = range * Math.sqrt(box.totalCount);
      if (priority > bestPriority) {
        bestPriority = priority;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) break;

    const box = boxes.splice(bestIdx, 1)[0];
    const rSpan = box.rMax - box.rMin;
    const gSpan = box.gMax - box.gMin;
    const bSpan = box.bMax - box.bMin;
    const aSpan = (box.aMax - box.aMin) * 1.25;

    if (aSpan >= rSpan && aSpan >= gSpan && aSpan >= bSpan) {
      box.entries.sort((x, y) => x.a - y.a);
    } else if (rSpan >= gSpan && rSpan >= bSpan) {
      box.entries.sort((x, y) => x.r - y.r);
    } else if (gSpan >= bSpan) {
      box.entries.sort((x, y) => x.g - y.g);
    } else {
      box.entries.sort((x, y) => x.b - y.b);
    }

    const halfCount = box.totalCount / 2;
    let acc = 0;
    let split = 1;
    for (let i = 0; i < box.entries.length - 1; i++) {
      acc += box.entries[i].count;
      if (acc >= halfCount) {
        split = i + 1;
        break;
      }
    }

    boxes.push(createBox(box.entries.slice(0, split)));
    boxes.push(createBox(box.entries.slice(split)));
  }

  // Construct final RGBA palette
  const palette: Array<[number, number, number, number]> = [];
  if (hasTransparent) {
    palette.push([0, 0, 0, 0]);
  }

  for (const box of boxes) {
    let rSum = 0, gSum = 0, bSum = 0, aSum = 0, wSum = 0;
    for (const e of box.entries) {
      rSum += e.r * e.count;
      gSum += e.g * e.count;
      bSum += e.b * e.count;
      aSum += e.a * e.count;
      wSum += e.count;
    }
    if (wSum > 0) {
      palette.push([
        Math.round(rSum / wSum),
        Math.round(gSum / wSum),
        Math.round(bSum / wSum),
        Math.round(aSum / wSum),
      ]);
    }
  }

  if (palette.length === 0) {
    palette.push([0, 0, 0, 0]);
  }

  // Sort palette so translucent entries come first (keeps tRNS chunk compact!)
  palette.sort((p1, p2) => p1[3] - p2[3]);

  // Map every pixel to nearest palette color (with cache for speed)
  const palLen = palette.length;
  const cache = new Map<number, number>();
  const raw = new Uint8Array(height * (width + 1));

  for (let y = 0; y < height; y++) {
    const outRow = y * (width + 1);
    raw[outRow] = 0; // None filter works best for indexed data with deflate

    for (let x = 0; x < width; x++) {
      const pIdx = (y * width + x) * 4;
      const a = rgba[pIdx + 3];
      if (a < 8 && hasTransparent) {
        raw[outRow + 1 + x] = 0;
        continue;
      }

      const r = rgba[pIdx];
      const g = rgba[pIdx + 1];
      const b = rgba[pIdx + 2];
      const key = ((r >> 1) << 21) | ((g >> 1) << 14) | ((b >> 1) << 7) | (a >> 1);

      let best = cache.get(key);
      if (best === undefined) {
        best = 0;
        let bestDist = Infinity;
        for (let k = 0; k < palLen; k++) {
          const p = palette[k];
          const dr = r - p[0];
          const dg = g - p[1];
          const db = b - p[2];
          const da = a - p[3];
          const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3 + da * da * 5;
          if (dist < bestDist) {
            bestDist = dist;
            best = k;
            if (dist === 0) break;
          }
        }
        cache.set(key, best);
      }

      raw[outRow + 1 + x] = best;
    }
  }

  // Build IHDR (Color Type 3 = Indexed)
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // 8-bit indexed
  ihdr[9] = 3; // indexed-color
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Build PLTE chunk
  const plte = new Uint8Array(palLen * 3);
  let lastNonOpaque = -1;
  for (let i = 0; i < palLen; i++) {
    plte[i * 3] = palette[i][0];
    plte[i * 3 + 1] = palette[i][1];
    plte[i * 3 + 2] = palette[i][2];
    if (palette[i][3] < 255) {
      lastNonOpaque = i;
    }
  }

  const chunks: Uint8Array[] = [
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('PLTE', plte),
  ];

  // Include tRNS chunk only if image contains any transparency
  if (lastNonOpaque >= 0) {
    const trns = new Uint8Array(lastNonOpaque + 1);
    for (let i = 0; i <= lastNonOpaque; i++) {
      trns[i] = palette[i][3];
    }
    chunks.push(makeChunk('tRNS', trns));
  }

  const idatData = deflate(raw, { level: 9 });
  chunks.push(makeChunk('IDAT', idatData));
  chunks.push(makeChunk('IEND', new Uint8Array(0)));

  return concatUint8Arrays(chunks);
}

/**
 * Smart PNG compressor: chooses palette count from compression mode & quality,
 * and automatically compares with lossless RGBA PNG so output is always optimal.
 */
export function encodeSmartPng(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: {
    autoCompress: boolean;
    mode: 'balanced' | 'maximum' | 'lossless';
    quality: number;
  }
): { bytes: Uint8Array; note: string } {
  const losslessBytes = encodeRgbaPng(rgba, width, height, 9);

  if (!options.autoCompress || options.mode === 'lossless') {
    return {
      bytes: losslessBytes,
      note: 'Lossless Deflate-9',
    };
  }

  let targetColors = 256;
  if (options.mode === 'maximum') {
    targetColors = Math.max(32, Math.min(128, Math.round((options.quality / 100) * 128)));
  } else {
    targetColors = Math.max(64, Math.min(256, Math.round((options.quality / 100) * 256)));
  }

  const quantizedBytes = encodeQuantizedPng(rgba, width, height, targetColors);

  if (quantizedBytes.length < losslessBytes.length) {
    return {
      bytes: quantizedBytes,
      note: `PNG-8 (${targetColors} สี + Alpha)`,
    };
  }

  return {
    bytes: losslessBytes,
    note: 'RGBA Optimized',
  };
}

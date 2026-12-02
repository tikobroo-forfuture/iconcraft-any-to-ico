import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  Brush,
  Download,
  Eraser,
  Pipette,
  RotateCcw,
  Send,
  Wand2,
} from 'lucide-react';
import { SourceImageItem } from '../types/icon';
import {
  BgBackdropOption,
  BgRemovalMode,
  CURATED_BACKDROPS,
  computeBackgroundMask,
  renderCutoutComposite,
} from '../utils/backgroundRemoverEngine';
import { loadImageElement, triggerBlobDownload } from '../utils/iconEngine';
import { SampleAsset } from '../utils/sampleIcons';
import { StudioEmptyPrompt } from './StudioEmptyPrompt';

interface BackgroundRemoverPanelProps {
  activeSource: SourceImageItem | null;
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
  onSendBlobToWorkspace: (blob: Blob, fileName: string, openIcons?: boolean) => Promise<void>;
}

type InteractiveTool = 'eyedropper' | 'erase' | 'restore';

const WORKING_MAX = 960;

export function BackgroundRemoverPanel({
  activeSource,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
  onSendBlobToWorkspace,
}: BackgroundRemoverPanelProps) {
  const [mode, setMode] = useState<BgRemovalMode>('auto-edges');
  const [tolerance, setTolerance] = useState(32);
  const [feather, setFeather] = useState(12);
  const [despill, setDespill] = useState(true);
  const [pickedColor, setPickedColor] = useState<{ r: number; g: number; b: number } | null>(null);
  const [tool, setTool] = useState<InteractiveTool>('eyedropper');
  const [brushSize, setBrushSize] = useState(26);

  const [backdrop, setBackdrop] = useState<BgBackdropOption>(CURATED_BACKDROPS[0]);
  const [customSolidColor, setCustomSolidColor] = useState('#FFF4D6');
  const [addShadow, setAddShadow] = useState(false);
  const [paddingPercent, setPaddingPercent] = useState(4);
  const [hasEdits, setHasEdits] = useState(false);

  const srcImageDataRef = useRef<ImageData | null>(null);
  const maskRef = useRef<Uint8ClampedArray | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const isPaintingRef = useRef(false);

  const renderCompositeToDisplay = useCallback(() => {
    const srcData = srcImageDataRef.current;
    const mask = maskRef.current;
    const displayCanvas = displayCanvasRef.current;
    if (!srcData || !mask || !displayCanvas) return;

    const composed = renderCutoutComposite(srcData, mask, {
      backdrop,
      customSolidColor: backdrop.id === 'custom' ? customSolidColor : undefined,
      addShadow,
      paddingPercent,
      despill,
    });

    displayCanvas.width = composed.width;
    displayCanvas.height = composed.height;
    const ctx = displayCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, composed.width, composed.height);
    ctx.drawImage(composed, 0, 0);
  }, [backdrop, customSolidColor, addShadow, paddingPercent, despill]);

  // Load source image into working ImageData buffer
  useEffect(() => {
    if (!activeSource) {
      srcImageDataRef.current = null;
      maskRef.current = null;
      return;
    }

    let cancelled = false;
    loadImageElement(activeSource.previewUrl).then((img) => {
      if (cancelled) return;
      const scale = Math.min(1, WORKING_MAX / Math.max(img.naturalWidth || 512, img.naturalHeight || 512));
      const w = Math.max(16, Math.round((img.naturalWidth || 512) * scale));
      const h = Math.max(16, Math.round((img.naturalHeight || 512) * scale));
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const ctx = off.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, w, h);
      srcImageDataRef.current = ctx.getImageData(0, 0, w, h);
      setPickedColor(null);
      setHasEdits(false);
      maskRef.current = computeBackgroundMask(srcImageDataRef.current, {
        mode,
        tolerance,
        feather,
        despill,
        pickedColor: null,
      });
      renderCompositeToDisplay();
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSource]);

  // Recompute automatic mask whenever removal parameters change
  useEffect(() => {
    if (!srcImageDataRef.current) return;
    maskRef.current = computeBackgroundMask(srcImageDataRef.current, {
      mode,
      tolerance,
      feather,
      despill,
      pickedColor,
    });
    setHasEdits(false);
    renderCompositeToDisplay();
  }, [mode, tolerance, feather, despill, pickedColor, renderCompositeToDisplay]);

  // Re-render backdrop/shadow/padding without resetting brush refinements
  useEffect(() => {
    renderCompositeToDisplay();
  }, [renderCompositeToDisplay]);

  const getCanvasCoords = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    const src = srcImageDataRef.current;
    if (!canvas || !src) return null;
    const rect = canvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const x = Math.max(0, Math.min(src.width - 1, Math.round(rx * src.width)));
    const y = Math.max(0, Math.min(src.height - 1, Math.round(ry * src.height)));
    return { x, y };
  };

  const paintBrushAt = (cx: number, cy: number, erase: boolean) => {
    const src = srcImageDataRef.current;
    const mask = maskRef.current;
    if (!src || !mask) return;
    const r = Math.max(4, Math.round((brushSize / 400) * Math.max(src.width, src.height)));
    const rSq = r * r;

    const minX = Math.max(0, cx - r);
    const maxX = Math.min(src.width - 1, cx + r);
    const minY = Math.max(0, cy - r);
    const maxY = Math.min(src.height - 1, cy + r);

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= rSq) {
          const p = y * src.width + x;
          mask[p] = erase ? 0 : src.data[p * 4 + 3];
        }
      }
    }
    setHasEdits(true);
    renderCompositeToDisplay();
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasCoords(e);
    const src = srcImageDataRef.current;
    if (!pt || !src) return;

    if (tool === 'eyedropper') {
      const idx = (pt.y * src.width + pt.x) * 4;
      setPickedColor({ r: src.data[idx], g: src.data[idx + 1], b: src.data[idx + 2] });
      return;
    }

    isPaintingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    paintBrushAt(pt.x, pt.y, tool === 'erase');
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!isPaintingRef.current || tool === 'eyedropper') return;
    const pt = getCanvasCoords(e);
    if (!pt) return;
    paintBrushAt(pt.x, pt.y, tool === 'erase');
  };

  const handlePointerUp = () => {
    isPaintingRef.current = false;
  };

  const handleResetMask = () => {
    if (!srcImageDataRef.current) return;
    setPickedColor(null);
    setHasEdits(false);
    maskRef.current = computeBackgroundMask(srcImageDataRef.current, {
      mode,
      tolerance,
      feather,
      despill,
      pickedColor: null,
    });
    renderCompositeToDisplay();
  };

  const exportCanvasBlob = async (): Promise<Blob | null> => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return null;
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  };

  const handleDownload = async () => {
    if (!activeSource) return;
    const blob = await exportCanvasBlob();
    if (blob) triggerBlobDownload(blob, `${activeSource.baseName}-nobg.png`);
  };

  const handleSendToIcons = async () => {
    if (!activeSource) return;
    const blob = await exportCanvasBlob();
    if (blob) await onSendBlobToWorkspace(blob, `${activeSource.baseName}-nobg.png`, true);
  };

  if (!activeSource) {
    return (
      <StudioEmptyPrompt
        title="ลบพื้นหลังอัจฉริยะในคลิกเดียว พร้อมเปลี่ยนฉากหลัง"
        description="ตัดพื้นหลังออกจากโลโก้ รูปสินค้า หรือภาพกราฟิกด้วยระบบดูดสีและแปรงเก็บขอบอย่างละเอียด แล้วใส่พื้นหลังโปร่งใส สีไล่เฉด หรือเงาตกกระทบได้ทันที"
        onTriggerUpload={onTriggerUpload}
        onFilesDropped={onFilesDropped}
        onLoadSample={onLoadSample}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start">
      {/* Left: Interactive Canvas Cutout Editor */}
      <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#35A875] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b-2 border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
              พื้นที่ตัดพื้นหลังแบบเรียลไทม์
            </h3>
            <p className="text-xs text-[#615149] dark:text-[#CBBAA9] mt-0.5">
              {tool === 'eyedropper'
                ? 'คลิกจุดสีพื้นหลังบนภาพเพื่อกำหนดสีที่ต้องการลบอย่างแม่นยำ'
                : tool === 'erase'
                  ? 'ลากแปรงลงบนภาพเพื่อลบส่วนเกินที่เหลือออก'
                  : 'ลากแปรงลงบนภาพเพื่อกู้คืนส่วนที่ถูกลบเกินไป'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
            {(
              [
                { id: 'eyedropper', label: 'ดูดสีลบ', Icon: Pipette },
                { id: 'erase', label: 'แปรงลบ', Icon: Eraser },
                { id: 'restore', label: 'แปรงกู้คืน', Icon: Brush },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTool(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  tool === id
                    ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] font-bold shadow-xs'
                    : 'text-[#615149] dark:text-[#CBBAA9]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 checkerboard-surface flex items-center justify-center min-h-[380px]">
          <canvas
            ref={displayCanvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`max-w-full max-h-[440px] object-contain rounded-xl border border-[#251D1A]/15 shadow-xs touch-none ${
              tool === 'eyedropper' ? 'cursor-crosshair' : 'cursor-cell'
            }`}
          />
        </div>

        <div className="px-5 py-3 bg-[#FFF6E0] dark:bg-[#2A221D] border-t border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#615149] dark:text-[#CBBAA9]">
            {pickedColor ? (
              <>
                <span
                  className="w-4 h-4 rounded border border-[#251D1A]/30 inline-block"
                  style={{
                    backgroundColor: `rgb(${pickedColor.r}, ${pickedColor.g}, ${pickedColor.b})`,
                  }}
                />
                <span>
                  สีที่เลือกตัด: rgb({pickedColor.r}, {pickedColor.g}, {pickedColor.b})
                </span>
              </>
            ) : (
              <span>ตรวจจับสีพื้นหลังจากขอบภาพอัตโนมัติ</span>
            )}
          </div>
          {(hasEdits || pickedColor) && (
            <button
              type="button"
              onClick={handleResetMask}
              className="inline-flex items-center gap-1 font-semibold text-[#D4441D] dark:text-[#F6C445] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>รีเซ็ตการตัดพื้นหลัง</span>
            </button>
          )}
        </div>
      </section>

      {/* Right: Controls */}
      <aside className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] rounded-2xl p-5 space-y-5">
        <div>
          <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] mb-2">
            โหมดการตรวจจับพื้นหลัง
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('auto-edges')}
              className={`p-2.5 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                mode === 'auto-edges'
                  ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF5DA] dark:bg-[#35261D]'
                  : 'border-[#E6D4B8] dark:border-[#3E312A]'
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-[#D4441D]" aria-hidden="true" />
                <span>ขอบภาพอัตโนมัติ</span>
              </div>
              <div className="text-[11px] text-[#615149] dark:text-[#CBBAA9] mt-0.5">
                คงสีด้านในตัวแบบไว้
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMode('color-key')}
              className={`p-2.5 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                mode === 'color-key'
                  ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF5DA] dark:bg-[#35261D]'
                  : 'border-[#E6D4B8] dark:border-[#3E312A]'
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Pipette className="w-3.5 h-3.5 text-[#12829A]" aria-hidden="true" />
                <span>ลบสีเดียวกันทั้งภาพ</span>
              </div>
              <div className="text-[11px] text-[#615149] dark:text-[#CBBAA9] mt-0.5">
                เหมาะกับโลโก้ที่มีช่องด้านใน
              </div>
            </button>
          </div>
        </div>

        <div className="space-y-3.5 pt-3 border-t border-[#F0E2C8] dark:border-[#362B25]">
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span>ความกว้างเฉดสีที่ลบ (Tolerance)</span>
              <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                {tolerance}
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              className="w-full accent-[#D4441D]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span>ความนุ่มนวลของขอบ (Feather)</span>
              <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                {feather}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              value={feather}
              onChange={(e) => setFeather(Number(e.target.value))}
              className="w-full accent-[#D4441D]"
            />
          </div>

          {tool !== 'eyedropper' && (
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span>ขนาดหัวแปรงเก็บงาน</span>
                <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                  {brushSize}px
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={80}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-full accent-[#D4441D]"
              />
            </div>
          )}

          <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
            <span>ลดขอบสีฟุ้งรอบวัตถุ (Anti-Halo Despill)</span>
            <input
              type="checkbox"
              checked={despill}
              onChange={(e) => setDespill(e.target.checked)}
              className="w-4 h-4 accent-[#D4441D]"
            />
          </label>
        </div>

        {/* Custom Backdrop Replacement */}
        <div className="space-y-3 pt-3 border-t border-[#F0E2C8] dark:border-[#362B25]">
          <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            ฉากหลังใหม่ & เงาตกกระทบ
          </div>
          <div className="grid grid-cols-4 gap-2">
            {CURATED_BACKDROPS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                title={bg.label}
                onClick={() => setBackdrop(bg)}
                className={`h-10 rounded-xl border-2 transition-all cursor-pointer ${
                  bg.type === 'transparent' ? 'checkerboard-surface' : ''
                } ${
                  backdrop.id === bg.id
                    ? 'border-[#D4441D] dark:border-[#F6C445] ring-2 ring-[#D4441D]/30'
                    : 'border-[#E6D4B8] dark:border-[#3E312A]'
                }`}
                style={bg.type !== 'transparent' ? { background: bg.value } : undefined}
              />
            ))}
            <label
              title="เลือกสีพื้นหลังเอง"
              className={`h-10 rounded-xl border-2 flex items-center justify-center cursor-pointer overflow-hidden ${
                backdrop.id === 'custom'
                  ? 'border-[#D4441D] dark:border-[#F6C445]'
                  : 'border-[#E6D4B8] dark:border-[#3E312A]'
              }`}
              style={{ backgroundColor: customSolidColor }}
            >
              <input
                type="color"
                value={customSolidColor}
                onChange={(e) => {
                  setCustomSolidColor(e.target.value);
                  setBackdrop({
                    id: 'custom',
                    label: 'สีกำหนดเอง',
                    type: 'solid',
                    value: e.target.value,
                  });
                }}
                className="opacity-0 w-full h-full cursor-pointer"
              />
            </label>
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={addShadow}
                onChange={(e) => setAddShadow(e.target.checked)}
                className="w-4 h-4 accent-[#D4441D]"
              />
              <span>เพิ่มเงาตกกระทบ (Drop Shadow)</span>
            </label>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#615149] dark:text-[#CBBAA9]">ขอบเว้น</span>
              <input
                type="number"
                min={0}
                max={25}
                value={paddingPercent}
                onChange={(e) =>
                  setPaddingPercent(Math.max(0, Math.min(25, Number(e.target.value) || 0)))
                }
                className="w-14 h-8 px-2 rounded-lg bg-[#FFFDF8] dark:bg-[#1E1815] border border-[#E6D4B8] dark:border-[#4A3B33] font-mono text-right"
              />
              <span>%</span>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#F0E2C8] dark:border-[#362B25] space-y-2.5">
          <button
            type="button"
            onClick={handleDownload}
            className="w-full inline-flex items-center justify-center gap-2 h-11 px-4 text-sm font-bold text-white bg-[#D4441D] hover:bg-[#BC3815] border-2 border-[#251D1A] shadow-[3px_3px_0_#251D1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none rounded-xl transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>ดาวน์โหลด PNG พื้นโปร่งใส</span>
          </button>

          <button
            type="button"
            onClick={handleSendToIcons}
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-bold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF4D6] dark:bg-[#2F2520] hover:bg-[#FFE6A8] border border-[#E5C98B] dark:border-[#4A3B33] rounded-xl transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 text-[#12829A] dark:text-[#4FD3E5]" aria-hidden="true" />
            <span>ส่งภาพที่ตัดพื้นหลังแล้วไปทำไอคอน</span>
          </button>
        </div>
      </aside>
    </div>
  );
}

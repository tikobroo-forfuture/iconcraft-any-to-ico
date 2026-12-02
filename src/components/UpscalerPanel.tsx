import { useEffect, useRef, useState } from 'react';
import {
  Download,
  MoveHorizontal,
  RefreshCw,
  Send,
  Sparkles,
  ZoomIn,
} from 'lucide-react';
import { SourceImageItem } from '../types/icon';
import { formatBytes, triggerBlobDownload } from '../utils/iconEngine';
import { SampleAsset } from '../utils/sampleIcons';
import {
  UpscaleFactor,
  UpscaleMode,
  UpscaleResult,
  upscaleImageLocally,
} from '../utils/upscalerEngine';
import { StudioEmptyPrompt } from './StudioEmptyPrompt';

interface UpscalerPanelProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | null;
  onSelectSource: (id: string) => void;
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
  onSendBlobToWorkspace: (blob: Blob, fileName: string, openIcons?: boolean) => Promise<void>;
  aiConfigured: boolean;
}

export function UpscalerPanel({
  sources,
  activeSource,
  onSelectSource,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
  onSendBlobToWorkspace,
  aiConfigured,
}: UpscalerPanelProps) {
  const [engine, setEngine] = useState<'local' | 'ai'>('local');
  const [scale, setScale] = useState<UpscaleFactor>(2);
  const [mode, setMode] = useState<UpscaleMode>('hd-photo');
  const [sharpness, setSharpness] = useState(65);
  const [denoise, setDenoise] = useState(25);
  const [contrastBoost, setContrastBoost] = useState(10);
  const [outputFormat, setOutputFormat] = useState<'png' | 'webp' | 'jpeg'>('png');
  const [aiTargetSize, setAiTargetSize] = useState<'2K' | '4K'>('2K');

  const [result, setResult] = useState<UpscaleResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [splitPercent, setSplitPercent] = useState(50);
  const [zoomView, setZoomView] = useState<1 | 2>(1);

  const prevUrlRef = useRef<string | null>(null);
  const compareRef = useRef<HTMLDivElement>(null);
  const isDraggingSplitRef = useRef(false);

  useEffect(() => {
    return () => {
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
    };
  }, []);

  // Automatically run fast local HD upscaling when in local mode
  useEffect(() => {
    if (!activeSource || engine !== 'local') return;
    let cancelled = false;
    setIsProcessing(true);
    setErrorMsg(null);

    const timer = window.setTimeout(async () => {
      try {
        const res = await upscaleImageLocally(activeSource.previewUrl, {
          scale,
          mode,
          sharpness,
          denoise,
          contrastBoost,
          outputFormat,
        });
        if (cancelled) {
          URL.revokeObjectURL(res.url);
          return;
        }
        if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = res.url;
        setResult(res);
        setIsProcessing(false);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'อัปสเกลภาพไม่สำเร็จ');
          setIsProcessing(false);
        }
      }
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeSource, engine, scale, mode, sharpness, denoise, contrastBoost, outputFormat]);

  const handleRunAiUpscale = async () => {
    if (!activeSource) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const reader = new FileReader();
      const base64Url = await new Promise<string>((resolve, reject) => {
        reader.onloadend = () =>
          typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
        reader.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
        reader.readAsDataURL(activeSource.file);
      });

      const mimeType =
        activeSource.mimeType === 'image/jpeg' || activeSource.mimeType === 'image/webp'
          ? activeSource.mimeType
          : 'image/png';

      const aspectVal = activeSource.width / (activeSource.height || 1);
      const aspectRatio =
        aspectVal > 1.5 ? '16:9' : aspectVal > 1.15 ? '4:3' : aspectVal < 0.65 ? '9:16' : aspectVal < 0.85 ? '3:4' : '1:1';

      const resp = await fetch('/api/ai/upscale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64Url,
          mimeType,
          targetSize: aiTargetSize,
          aspectRatio,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'ไม่สามารถเรียกใช้ AI Super-Res ได้ในขณะนี้');
        setIsProcessing(false);
        return;
      }

      const fetchBlob = await fetch(data.imageDataUrl).then((r) => r.blob());
      const objUrl = URL.createObjectURL(fetchBlob);
      const dimImg = await new Promise<HTMLImageElement>((resolve) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.src = objUrl;
      });

      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
      prevUrlRef.current = objUrl;
      setResult({
        blob: fetchBlob,
        url: objUrl,
        originalWidth: activeSource.width,
        originalHeight: activeSource.height,
        newWidth: dimImg.naturalWidth,
        newHeight: dimImg.naturalHeight,
        sizeBytes: fetchBlob.size,
        modeLabel: `AI Super-Res ${aiTargetSize}`,
      });
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ AI ได้ กรุณาลองใช้โหมด Local HD ที่ทำงานในเบราว์เซอร์ได้ทันที');
    } finally {
      setIsProcessing(false);
    }
  };

  const updateSplitFromClientX = (clientX: number) => {
    const rect = compareRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.max(2, Math.min(98, pct)));
  };

  if (!activeSource) {
    return (
      <StudioEmptyPrompt
        title="อัปสเกลขยายภาพคมชัด 2x – 4x พร้อมเทียบก่อนและหลัง"
        description="เพิ่มความละเอียดให้รูปขนาดเล็กหรือโลโก้ที่แตกพร่า คืนความคมชัดของขอบภาพแบบเรียลไทม์ พร้อมโหมด Pixel Art และรองรับ AI Super-Res 2K/4K"
        onTriggerUpload={onTriggerUpload}
        onFilesDropped={onFilesDropped}
        onLoadSample={onLoadSample}
      />
    );
  }

  const outExt = outputFormat === 'jpeg' ? 'jpg' : outputFormat;
  const outFileName = `${activeSource.baseName}-${engine === 'ai' ? aiTargetSize : `${scale}x`}.${outExt}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] gap-7 items-start">
      {/* Left: Interactive Before / After Comparison Stage */}
      <div className="space-y-5">
        {sources.length > 1 && (
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {sources.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => onSelectSource(src.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border-2 shrink-0 transition-colors cursor-pointer ${
                  src.id === activeSource.id
                    ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF5DA] dark:bg-[#35261D]'
                    : 'border-[#E6D4B8] dark:border-[#3E312A] bg-[#FFFFFF] dark:bg-[#221C19]'
                }`}
              >
                <img
                  src={src.previewUrl}
                  alt={src.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded object-cover"
                />
                <span className="text-xs font-semibold max-w-[120px] truncate">{src.name}</span>
              </button>
            ))}
          </div>
        )}

        <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b-2 border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                เปรียบเทียบความคมชัด ก่อน – หลังอัปสเกล
              </h2>
              <p className="text-xs sm:text-sm text-[#615149] dark:text-[#CBBAA9] mt-0.5 tabular-nums">
                ต้นฉบับ {activeSource.width} × {activeSource.height} px → ใหม่{' '}
                <strong className="font-mono text-[#177A4D] dark:text-[#5EE09E]">
                  {result ? `${result.newWidth} × ${result.newHeight} px` : '...'}
                </strong>
                {result && ` · ${formatBytes(result.sizeBytes)}`}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
              {([1, 2] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoomView(z)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    zoomView === z
                      ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] font-bold shadow-xs'
                      : 'text-[#615149] dark:text-[#CBBAA9]'
                  }`}
                >
                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{z === 1 ? 'พอดีจอ' : 'ซูม 200%'}</span>
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mx-6 mt-4 px-4 py-3 text-sm font-medium text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#331818] border border-[#FCA5A5] dark:border-[#6B2828] rounded-xl"
            >
              {errorMsg}
            </div>
          )}

          {/* Draggable Split Comparison Viewport */}
          <div className="p-6 checkerboard-surface">
            <div
              ref={compareRef}
              onPointerDown={(e) => {
                isDraggingSplitRef.current = true;
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                updateSplitFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (isDraggingSplitRef.current) updateSplitFromClientX(e.clientX);
              }}
              onPointerUp={() => {
                isDraggingSplitRef.current = false;
              }}
              className="relative w-full h-[380px] sm:h-[460px] rounded-xl overflow-hidden border-2 border-[#251D1A]/20 dark:border-[#4A3B33] select-none touch-none cursor-ew-resize bg-[#1A1412]/5"
            >
              {/* After Layer (Full Background) */}
              <img
                src={result?.url || activeSource.previewUrl}
                alt="ภาพหลังอัปสเกล"
                draggable={false}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-contain transition-transform duration-200"
                style={{
                  transform: zoomView === 2 ? 'scale(2)' : 'scale(1)',
                  imageRendering: mode === 'pixel-art' ? 'pixelated' : 'auto',
                }}
              />

              {/* Before Layer (Clipped Left Side) */}
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
              >
                <img
                  src={activeSource.previewUrl}
                  alt="ภาพต้นฉบับก่อนอัปสเกล"
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain transition-transform duration-200"
                  style={{ transform: zoomView === 2 ? 'scale(2)' : 'scale(1)' }}
                />
              </div>

              {/* Corner Labels */}
              <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md bg-[#1A1412]/75 text-white text-xs font-semibold">
                ต้นฉบับ ({activeSource.width}×{activeSource.height})
              </div>
              <div className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-md bg-[#D4441D]/90 text-white text-xs font-semibold">
                {result ? `${result.modeLabel} (${result.newWidth}×${result.newHeight})` : 'กำลังประมวลผล...'}
              </div>

              {/* Vertical Divider Handle */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)]"
                style={{ left: `${splitPercent}%` }}
              >
                <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#D4441D] text-white border-2 border-white shadow-md flex items-center justify-center">
                  <MoveHorizontal className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>

              {isProcessing && (
                <div className="absolute inset-0 bg-[#181311]/35 backdrop-blur-[1px] flex items-center justify-center">
                  <div className="px-4 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] text-sm font-bold flex items-center gap-2 shadow-md">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#D4441D]" aria-hidden="true" />
                    <span>{engine === 'ai' ? 'AI กำลังเพิ่มรายละเอียดภาพ...' : 'กำลังขยายและเพิ่มความคมชัด...'}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center gap-3">
              <span className="text-xs font-medium text-[#615149] dark:text-[#CBBAA9]">ก่อน</span>
              <input
                type="range"
                min={2}
                max={98}
                value={Math.round(splitPercent)}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                aria-label="เลื่อนเปรียบเทียบก่อนและหลังอัปสเกล"
                className="flex-1 accent-[#D4441D]"
              />
              <span className="text-xs font-medium text-[#615149] dark:text-[#CBBAA9]">หลัง</span>
            </div>
          </div>
        </section>
      </div>

      {/* Right: Upscaler Inspector */}
      <aside className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#1FA6B8] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl p-6 space-y-6 lg:sticky lg:top-[88px]">
        {/* Engine Mode Switch */}
        <div>
          <h3 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            เลือกโหมดการอัปสเกล
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-2 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
            <button
              type="button"
              onClick={() => setEngine('local')}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                engine === 'local'
                  ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs'
                  : 'text-[#615149] dark:text-[#CBBAA9]'
              }`}
            >
              Local HD (ฟรี · ทันที)
            </button>
            <button
              type="button"
              onClick={() => setEngine('ai')}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                engine === 'ai'
                  ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs'
                  : 'text-[#615149] dark:text-[#CBBAA9]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>AI Super-Res</span>
            </button>
          </div>
        </div>

        {engine === 'local' ? (
          <>
            {/* Scale Factor */}
            <div>
              <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] mb-2">
                กำลังขยาย (Scale Factor)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([2, 3, 4] as UpscaleFactor[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setScale(f)}
                    className={`h-11 rounded-xl font-mono text-sm font-bold border-2 transition-colors cursor-pointer ${
                      scale === f
                        ? 'bg-[#D4441D] text-white border-[#251D1A] shadow-[2px_2px_0_#251D1A]'
                        : 'bg-[#FFFDF8] dark:bg-[#2A221E] text-[#251D1A] dark:text-[#FFF7EB] border-[#E6D4B8] dark:border-[#3E312A]'
                    }`}
                  >
                    {f}x
                  </button>
                ))}
              </div>
            </div>

            {/* Algorithm Preset */}
            <div>
              <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] mb-2">
                ลักษณะภาพต้นฉบับ
              </div>
              <div className="space-y-2">
                {(
                  [
                    { id: 'hd-photo', label: 'ภาพถ่าย / งานกราฟิกทั่วไป', desc: 'ขยายหลายขั้นพร้อมปรับคมชัดธรรมชาติ' },
                    { id: 'crisp-logo', label: 'โลโก้ / ไอคอน / ตัวอักษร', desc: 'เน้นขอบเส้นคมชัดพิเศษ ลดรอยเบลอ' },
                    { id: 'pixel-art', label: 'Pixel Art (พิกเซลอาร์ต)', desc: 'ขยายเม็ดพิกเซลคมเป๊ะ 100% ไม่เบลอ' },
                  ] as Array<{ id: UpscaleMode; label: string; desc: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`w-full text-left p-3 rounded-xl border-2 transition-colors cursor-pointer ${
                      mode === m.id
                        ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF5DA] dark:bg-[#35261D]'
                        : 'border-[#E6D4B8] dark:border-[#3E312A] bg-[#FFFDF8] dark:bg-[#2A221E]'
                    }`}
                  >
                    <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                      {m.label}
                    </div>
                    <div className="text-xs text-[#615149] dark:text-[#CBBAA9] mt-0.5">
                      {m.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Detail Fine-Tuning Sliders */}
            {mode !== 'pixel-art' && (
              <div className="space-y-4 pt-4 border-t border-[#F0E2C8] dark:border-[#362B25]">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>ความคมชัดของขอบ (Sharpen)</span>
                    <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                      {sharpness}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sharpness}
                    onChange={(e) => setSharpness(Number(e.target.value))}
                    className="w-full accent-[#D4441D]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>ลดสัญญาณรบกวน (Denoise)</span>
                    <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                      {denoise}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={denoise}
                    onChange={(e) => setDenoise(Number(e.target.value))}
                    className="w-full accent-[#D4441D]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>มิติและความสดคม (Micro-Contrast)</span>
                    <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                      +{contrastBoost}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={contrastBoost}
                    onChange={(e) => setContrastBoost(Number(e.target.value))}
                    className="w-full accent-[#D4441D]"
                  />
                </div>
              </div>
            )}

            {/* Output Format */}
            <div className="pt-4 border-t border-[#F0E2C8] dark:border-[#362B25]">
              <div className="text-xs font-bold text-[#251D1A] dark:text-[#FFF7EB] mb-2">
                รูปแบบไฟล์ที่บันทึก
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['png', 'webp', 'jpeg'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setOutputFormat(fmt)}
                    className={`h-9 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer ${
                      outputFormat === fmt
                        ? 'bg-[#251D1A] dark:bg-[#F6C445] text-white dark:text-[#181311] border-transparent'
                        : 'bg-[#FFFDF8] dark:bg-[#2A221E] text-[#615149] dark:text-[#CBBAA9] border-[#E6D4B8] dark:border-[#3E312A]'
                    }`}
                  >
                    {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#FFF6E0] dark:bg-[#2A221D] border border-[#EBD5A7] dark:border-[#3E312A] text-xs leading-relaxed text-[#54443D] dark:text-[#D5C5B5]">
              {aiConfigured ? (
                <span>
                  โหมด AI Super-Res พร้อมใช้งาน เลือกความละเอียด 2K หรือ 4K แล้วกดเริ่มเพื่อให้ AI ช่วยสร้างรายละเอียดที่หายไปให้คมชัด
                </span>
              ) : (
                <span>
                  โหมด AI Super-Res เตรียมเชื่อมต่อเซิร์ฟเวอร์ไว้พร้อมแล้ว เมื่อคุณต้องการใช้งาน สามารถเพิ่ม{' '}
                  <strong className="font-mono text-[#251D1A] dark:text-[#F6C445]">GEMINI_API_KEY</strong> ในเมนู{' '}
                  <strong>Settings &gt; Secrets</strong> ได้ทุกเมื่อ
                </span>
              )}
            </div>

            <div>
              <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] mb-2">
                ความละเอียดปลายทาง AI
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['2K', '4K'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setAiTargetSize(sz)}
                    className={`h-11 rounded-xl font-mono text-sm font-bold border-2 cursor-pointer ${
                      aiTargetSize === sz
                        ? 'bg-[#D4441D] text-white border-[#251D1A]'
                        : 'bg-[#FFFDF8] dark:bg-[#2A221E] border-[#E6D4B8] dark:border-[#3E312A]'
                    }`}
                  >
                    {sz} Ultra HD
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={isProcessing}
              onClick={handleRunAiUpscale}
              className="w-full inline-flex items-center justify-center gap-2 h-11 px-4 text-sm font-bold text-white bg-[#12829A] hover:bg-[#0E6D82] border-2 border-[#251D1A] rounded-xl shadow-[2px_2px_0_#251D1A] cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{isProcessing ? 'กำลังประมวลผล AI...' : `เริ่มอัปสเกล AI (${aiTargetSize})`}</span>
            </button>
          </div>
        )}

        {/* Export Actions */}
        <div className="pt-4 border-t border-[#F0E2C8] dark:border-[#362B25] space-y-2.5">
          <button
            type="button"
            disabled={!result || isProcessing}
            onClick={() => result && triggerBlobDownload(result.blob, outFileName)}
            className="w-full inline-flex items-center justify-center gap-2 h-12 px-5 text-sm font-bold text-white bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-2 border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[3px_3px_0_#251D1A] dark:shadow-[3px_3px_0_#0A0706] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60 rounded-xl transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>ดาวน์โหลดภาพอัปสเกล</span>
          </button>

          <button
            type="button"
            disabled={!result || isProcessing}
            onClick={() => result && onSendBlobToWorkspace(result.blob, outFileName, true)}
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-bold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF4D6] dark:bg-[#2F2520] hover:bg-[#FFE6A8] border border-[#E5C98B] dark:border-[#4A3B33] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5 text-[#12829A] dark:text-[#4FD3E5]" aria-hidden="true" />
            <span>ส่งภาพคมชัดนี้ไปแปลงเป็นไอคอนต่อ</span>
          </button>
        </div>
      </aside>
    </div>
  );
}

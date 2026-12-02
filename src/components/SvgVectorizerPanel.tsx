import { useEffect, useRef, useState } from 'react';
import { Check, Code2, Copy, Download, RefreshCw, Send, ZoomIn } from 'lucide-react';
import { SourceImageItem } from '../types/icon';
import { formatBytes, triggerBlobDownload } from '../utils/iconEngine';
import { SampleAsset } from '../utils/sampleIcons';
import {
  DEFAULT_VECTORIZE_OPTIONS,
  VectorColorMode,
  VectorizeOptions,
  VectorizeResult,
  vectorizeImageToSvg,
} from '../utils/svgVectorizerEngine';
import { StudioEmptyPrompt } from './StudioEmptyPrompt';

interface SvgVectorizerPanelProps {
  activeSource: SourceImageItem | null;
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
  onSendBlobToWorkspace: (blob: Blob, fileName: string, openIcons?: boolean) => Promise<void>;
}

export function SvgVectorizerPanel({
  activeSource,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
  onSendBlobToWorkspace,
}: SvgVectorizerPanelProps) {
  const [options, setOptions] = useState<VectorizeOptions>(DEFAULT_VECTORIZE_OPTIONS);
  const [result, setResult] = useState<VectorizeResult | null>(null);
  const [isTracing, setIsTracing] = useState(false);
  const [zoom, setZoom] = useState<1 | 2 | 4>(1);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const prevUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!activeSource) {
      setResult(null);
      return;
    }
    let cancelled = false;
    setIsTracing(true);

    const timer = window.setTimeout(async () => {
      try {
        const res = await vectorizeImageToSvg(activeSource.previewUrl, options);
        if (cancelled) {
          URL.revokeObjectURL(res.url);
          return;
        }
        if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = res.url;
        setResult(res);
      } finally {
        if (!cancelled) setIsTracing(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeSource, options]);

  if (!activeSource) {
    return (
      <StudioEmptyPrompt
        title="แปลงภาพเป็น Vector SVG เส้นคมแท้ (ไม่แตกเมื่อขยาย)"
        description="แปลงโลโก้หรือภาพกราฟิก PNG/JPG ให้กลายเป็นเส้น Vector <path> จริงๆ ที่แก้ไขใน Figma/Illustrator ได้ทันที ปรับจำนวนสีและความนุ่มของเส้นโค้งได้อิสระ"
        onTriggerUpload={onTriggerUpload}
        onFilesDropped={onFilesDropped}
        onLoadSample={onLoadSample}
      />
    );
  }

  const handleCopyCode = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.svgCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start">
      {/* Left: Side-by-side Original vs Crisp Vector Preview */}
      <div className="space-y-5">
        <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b-2 border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                ตัวอย่างเส้นเวกเตอร์ SVG แท้
              </h3>
              <p className="text-xs text-[#615149] dark:text-[#CBBAA9] mt-0.5 tabular-nums">
                {result
                  ? `สร้างทั้งหมด ${result.pathCount} เส้น Path · ${result.palette.length} สี · ขนาด ${formatBytes(result.sizeBytes)}`
                  : 'กำลังวิเคราะห์และวาดเส้นเวกเตอร์...'}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
              {([1, 2, 4] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoom(z)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg transition-colors cursor-pointer ${
                    zoom === z
                      ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs'
                      : 'text-[#615149] dark:text-[#CBBAA9]'
                  }`}
                >
                  <ZoomIn className="w-3 h-3" aria-hidden="true" />
                  <span>{z}x</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#F0E2C8] dark:divide-[#362B25]">
            <div className="p-5 checkerboard-surface flex flex-col items-center">
              <span className="text-xs font-semibold text-[#615149] dark:text-[#CBBAA9] mb-2">
                ต้นฉบับ (Raster)
              </span>
              <div className="w-full h-[300px] overflow-hidden rounded-xl border border-[#251D1A]/15 flex items-center justify-center bg-[#FFFFFF]/40 dark:bg-[#181311]/40">
                <img
                  src={activeSource.previewUrl}
                  alt="ภาพต้นฉบับ"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain transition-transform duration-200"
                  style={{ transform: `scale(${zoom})` }}
                />
              </div>
            </div>

            <div className="p-5 checkerboard-surface flex flex-col items-center relative">
              <span className="text-xs font-bold text-[#177A4D] dark:text-[#5EE09E] mb-2">
                ผลลัพธ์ Vector SVG (ขยายไม่แตก)
              </span>
              <div className="w-full h-[300px] overflow-hidden rounded-xl border border-[#251D1A]/15 flex items-center justify-center bg-[#FFFFFF]/40 dark:bg-[#181311]/40 relative">
                {result && (
                  <img
                    src={result.url}
                    alt="ผลลัพธ์เวกเตอร์ SVG"
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain transition-transform duration-200"
                    style={{ transform: `scale(${zoom})` }}
                  />
                )}
                {isTracing && (
                  <div className="absolute inset-0 bg-[#181311]/25 backdrop-blur-[1px] flex items-center justify-center">
                    <div className="px-3.5 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#221C19] border border-[#251D1A] text-xs font-bold flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#D4441D]" aria-hidden="true" />
                      <span>กำลังแปลงเส้น Vector...</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Vector Palette + Toggleable Code View */}
          {result && (
            <div className="px-5 py-3.5 bg-[#FFF6E0] dark:bg-[#2A221D] border-t border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-semibold text-[#615149] dark:text-[#CBBAA9] mr-1">
                  จานสีเวกเตอร์:
                </span>
                {result.palette.map((hex, i) => (
                  <span
                    key={`${hex}-${i}`}
                    title={hex}
                    className="w-5 h-5 rounded-md border border-[#251D1A]/25 inline-block"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#12829A] dark:text-[#4FD3E5] hover:underline cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showCode ? 'ซ่อนโค้ด SVG' : 'ดูโค้ด SVG'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] dark:bg-[#1E1815] border border-[#E6D4B8] dark:border-[#4A3B33] text-xs font-semibold cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#177A4D]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอก SVG'}</span>
                </button>
              </div>
            </div>
          )}

          {showCode && result && (
            <pre className="p-4 bg-[#181311] text-[#FDECC8] font-mono text-xs overflow-x-auto max-h-60 border-t border-[#362B25]">
              <code>{result.svgCode}</code>
            </pre>
          )}
        </section>
      </div>

      {/* Right: Vectorizer Controls */}
      <aside className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] rounded-2xl p-5 space-y-5">
        <div>
          <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] mb-2">
            โหมดสีเวกเตอร์
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'color', label: 'เต็มสี' },
                { id: 'duotone', label: 'ทูโทน' },
                { id: 'monochrome', label: 'ขาว-ดำ' },
              ] as Array<{ id: VectorColorMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setOptions((prev) => ({ ...prev, colorMode: m.id }))}
                className={`h-10 rounded-xl text-xs font-bold border-2 transition-colors cursor-pointer ${
                  options.colorMode === m.id
                    ? 'bg-[#D4441D] text-white border-[#251D1A]'
                    : 'bg-[#FFFDF8] dark:bg-[#2A221E] border-[#E6D4B8] dark:border-[#3E312A]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {options.colorMode === 'duotone' && (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FFF6E0] dark:bg-[#2A221D] text-xs font-semibold">
                <span>สีเข้ม</span>
                <input
                  type="color"
                  value={options.duotoneDark}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, duotoneDark: e.target.value }))
                  }
                  className="w-7 h-7 rounded cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FFF6E0] dark:bg-[#2A221D] text-xs font-semibold">
                <span>สีสว่าง</span>
                <input
                  type="color"
                  value={options.duotoneLight}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, duotoneLight: e.target.value }))
                  }
                  className="w-7 h-7 rounded cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>

        <div className="space-y-4 pt-3 border-t border-[#F0E2C8] dark:border-[#362B25]">
          {options.colorMode !== 'monochrome' && (
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span>จำนวนสี (Color Layers)</span>
                <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                  {options.colorCount} สี
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={20}
                value={options.colorCount}
                onChange={(e) =>
                  setOptions((prev) => ({ ...prev, colorCount: Number(e.target.value) }))
                }
                className="w-full accent-[#D4441D]"
              />
            </div>
          )}

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span>ความละเอียดการแกะเส้น (Detail Grid)</span>
              <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                {options.detailResolution}px
              </span>
            </div>
            <input
              type="range"
              min={64}
              max={200}
              step={8}
              value={options.detailResolution}
              onChange={(e) =>
                setOptions((prev) => ({ ...prev, detailResolution: Number(e.target.value) }))
              }
              className="w-full accent-[#D4441D]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span>ความเรียบง่ายของจุด Path</span>
              <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                {options.simplification.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min={0.3}
              max={2.6}
              step={0.1}
              value={options.simplification}
              onChange={(e) =>
                setOptions((prev) => ({ ...prev, simplification: Number(e.target.value) }))
              }
              className="w-full accent-[#D4441D]"
            />
          </div>

          <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
            <span>ดัดเส้นโค้งเนียน (Bezier Curves)</span>
            <input
              type="checkbox"
              checked={options.smoothCurves}
              onChange={(e) =>
                setOptions((prev) => ({ ...prev, smoothCurves: e.target.checked }))
              }
              className="w-4 h-4 accent-[#D4441D]"
            />
          </label>

          <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
            <span>ตัดพื้นหลังสีขาวออกอัตโนมัติ</span>
            <input
              type="checkbox"
              checked={options.ignoreWhiteBg}
              onChange={(e) =>
                setOptions((prev) => ({ ...prev, ignoreWhiteBg: e.target.checked }))
              }
              className="w-4 h-4 accent-[#D4441D]"
            />
          </label>
        </div>

        <div className="pt-3 border-t border-[#F0E2C8] dark:border-[#362B25] space-y-2.5">
          <button
            type="button"
            disabled={!result || isTracing}
            onClick={() =>
              result && triggerBlobDownload(result.blob, `${activeSource.baseName}-vector.svg`)
            }
            className="w-full inline-flex items-center justify-center gap-2 h-11 px-4 text-sm font-bold text-white bg-[#D4441D] hover:bg-[#BC3815] border-2 border-[#251D1A] shadow-[3px_3px_0_#251D1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60 rounded-xl transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>ดาวน์โหลดไฟล์ Vector (.svg)</span>
          </button>

          <button
            type="button"
            disabled={!result || isTracing}
            onClick={() =>
              result &&
              onSendBlobToWorkspace(result.blob, `${activeSource.baseName}-vector.svg`, true)
            }
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-bold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF4D6] dark:bg-[#2F2520] hover:bg-[#FFE6A8] border border-[#E5C98B] dark:border-[#4A3B33] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5 text-[#12829A] dark:text-[#4FD3E5]" aria-hidden="true" />
            <span>ส่ง SVG นี้ไปทำชุดไอคอน</span>
          </button>
        </div>
      </aside>
    </div>
  );
}

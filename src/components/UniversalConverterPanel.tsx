import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileArchive, ImagePlus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { SourceImageItem } from '../types/icon';
import {
  ConvertedUniversalFile,
  DEFAULT_UNIVERSAL_SETTINGS,
  UNIVERSAL_FORMAT_OPTIONS,
  UniversalConvertSettings,
  convertUniversalBatch,
  downloadUniversalBatchZip,
} from '../utils/formatConverterEngine';
import { formatBytes, triggerBlobDownload } from '../utils/iconEngine';
import { SampleAsset } from '../utils/sampleIcons';
import { StudioEmptyPrompt } from './StudioEmptyPrompt';

interface UniversalConverterPanelProps {
  sources: SourceImageItem[];
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
  onRemoveSource: (id: string) => void;
  onClearAll: () => void;
  onSendBlobToWorkspace: (blob: Blob, fileName: string, openIcons?: boolean) => Promise<void>;
}

const TARGET_SIZE_PRESETS = [50, 100, 200, 500, 1024];

export function UniversalConverterPanel({
  sources,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
  onRemoveSource,
  onClearAll,
  onSendBlobToWorkspace,
}: UniversalConverterPanelProps) {
  const [settings, setSettings] = useState<UniversalConvertSettings>(DEFAULT_UNIVERSAL_SETTINGS);
  const [outputs, setOutputs] = useState<ConvertedUniversalFile[]>([]);
  const [isConverting, setIsConverting] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const prevUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      prevUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  useEffect(() => {
    if (sources.length === 0) {
      prevUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      prevUrlsRef.current = [];
      setOutputs([]);
      return;
    }

    let cancelled = false;
    setIsConverting(true);
    setErrorMsg(null);

    const timer = window.setTimeout(async () => {
      try {
        const res = await convertUniversalBatch(sources, settings);
        if (cancelled) {
          res.forEach((r) => URL.revokeObjectURL(r.url));
          return;
        }
        const old = prevUrlsRef.current;
        prevUrlsRef.current = res.map((r) => r.url);
        setOutputs(res);
        setIsConverting(false);
        old.forEach((u) => URL.revokeObjectURL(u));
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการแปลงไฟล์');
          setIsConverting(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sources, settings]);

  const activeFormatMeta = useMemo(
    () => UNIVERSAL_FORMAT_OPTIONS.find((f) => f.id === settings.format)!,
    [settings.format]
  );

  const stats = useMemo(() => {
    const orig = outputs.reduce((s, f) => s + f.originalBytes, 0);
    const out = outputs.reduce((s, f) => s + f.outputBytes, 0);
    const saved = orig > 0 ? Math.round(((orig - out) / orig) * 100) : 0;
    return { orig, out, saved };
  }, [outputs]);

  if (sources.length === 0) {
    return (
      <StudioEmptyPrompt
        title="แปลงไฟล์ภาพครอบจักรวาล & บีบอัดตามขนาดเป้าหมาย"
        description="แปลงไฟล์ทีละหลายรูปพร้อมกันเป็น WebP, PNG, JPG, AVIF, GIF, BMP, PDF หรือ ICO พร้อมโหมดบีบอัดอัตโนมัติให้ไม่เกินขนาด KB ที่ต้องการ"
        onTriggerUpload={onTriggerUpload}
        onFilesDropped={onFilesDropped}
        onLoadSample={onLoadSample}
      />
    );
  }

  const handleDownloadAll = async () => {
    if (outputs.length === 0) return;
    setIsZipping(true);
    try {
      await downloadUniversalBatchZip(outputs);
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] gap-7 items-start">
      {/* Left: Results & Comparison Table */}
      <div className="space-y-6">
        <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#1FA6B8] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b-2 border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                แปลงไฟล์แบบกลุ่ม ({sources.length} รูป)
              </h2>
              <p className="text-sm text-[#615149] dark:text-[#CBBAA9] mt-0.5 tabular-nums">
                ต้นฉบับรวม {formatBytes(stats.orig)} → ผลลัพธ์รวม {formatBytes(stats.out)}
                {stats.saved > 0 && (
                  <span className="ml-2 font-bold text-[#177A4D] dark:text-[#5EE09E]">
                    ลดลง {stats.saved}%
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onTriggerUpload}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 text-sm font-semibold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF3D1] dark:bg-[#2F2520] hover:bg-[#FFE8AD] border border-[#E6CA8A] dark:border-[#4A3B33] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="w-4 h-4 text-[#D4441D] dark:text-[#F6C445]" aria-hidden="true" />
                <span>เพิ่มรูป</span>
              </button>
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center gap-1.5 h-10 px-3 text-sm font-medium text-[#615149] dark:text-[#CBBAA9] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>ล้างทั้งหมด</span>
              </button>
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

          {/* Compression savings visual bar */}
          {stats.orig > 0 && outputs.length > 0 && (
            <div className="px-6 py-3.5 bg-[#FFF6E0] dark:bg-[#2A221D] border-b border-[#F0E2C8] dark:border-[#362B25]">
              <div className="flex items-center justify-between text-xs font-medium text-[#615149] dark:text-[#CBBAA9] mb-1.5 tabular-nums">
                <span>สัดส่วนขนาดไฟล์หลังแปลงเทียบต้นฉบับ</span>
                <span className="font-mono font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                  {Math.min(100, Math.max(1, Math.round((stats.out / stats.orig) * 100)))}% ของขนาดเดิม
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#EBD9B7] dark:bg-[#3C2F28] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    stats.out <= stats.orig
                      ? 'bg-[#219662] dark:bg-[#4FD396]'
                      : 'bg-[#D97706] dark:bg-[#F6C445]'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(3, Math.round((stats.out / stats.orig) * 100)))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Converted output list */}
          <div className="divide-y divide-[#F3E6CE] dark:divide-[#322823]">
            {isConverting && outputs.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#615149] dark:text-[#CBBAA9]">
                กำลังแปลงไฟล์ทั้งหมด...
              </div>
            ) : (
              outputs.map((item) => {
                const isImagePreviewable = item.format !== 'pdf' && item.format !== 'ico';
                return (
                  <div
                    key={item.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFFDF8] dark:hover:bg-[#27201C] transition-colors"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-14 h-14 rounded-xl checkerboard-surface border border-[#E6D4B8] dark:border-[#44362F] flex items-center justify-center shrink-0 overflow-hidden p-1">
                        {isImagePreviewable ? (
                          <img
                            src={item.url}
                            alt={item.fileName}
                            referrerPolicy="no-referrer"
                            className="max-w-full max-h-full object-contain"
                          />
                        ) : (
                          <span className="font-mono text-xs font-bold text-[#D4441D] dark:text-[#F6C445]">
                            .{item.format.toUpperCase()}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="font-mono text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] truncate">
                          {item.fileName}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#615149] dark:text-[#CBBAA9] tabular-nums">
                          <span>
                            {item.width} × {item.height} px
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatBytes(item.originalBytes)} →{' '}
                            <strong className="font-mono text-[#251D1A] dark:text-[#FFF7EB]">
                              {formatBytes(item.outputBytes)}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              item.savingsPercent > 0
                                ? 'font-bold text-[#177A4D] dark:text-[#5EE09E]'
                                : 'text-[#7A685E] dark:text-[#A39082]'
                            }
                          >
                            {item.savingsPercent > 0
                              ? `ประหยัด ${item.savingsPercent}%`
                              : item.savingsPercent < 0
                                ? `+${Math.abs(item.savingsPercent)}%`
                                : 'ขนาดเท่าเดิม'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#7A685E] dark:text-[#A39082]">
                          {item.note}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isImagePreviewable && (
                        <button
                          type="button"
                          onClick={() => onSendBlobToWorkspace(item.blob, item.fileName, true)}
                          className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-[#12829A] dark:text-[#4FD3E5] bg-[#EFFBFC] dark:bg-[#192D31] hover:bg-[#DCF4F7] border border-[#BEE8EE] dark:border-[#2B4E54] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          title="ส่งไฟล์นี้ไปทำไอคอน"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>ทำไอคอน</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => triggerBlobDownload(item.blob, item.fileName)}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF4D6] dark:bg-[#2F2520] hover:bg-[#FFE6A8] dark:hover:bg-[#3D3029] border border-[#E5C98B] dark:border-[#4A3B33] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ดาวน์โหลด</span>
                      </button>
                      {sources.length > 1 && !(settings.format === 'pdf' && settings.combinePdf) && (
                        <button
                          type="button"
                          onClick={() => onRemoveSource(item.sourceId)}
                          aria-label={`ลบ ${item.sourceName}`}
                          className="p-2 text-[#7A685E] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Right: Universal Format & Compression Controls */}
      <aside className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl p-6 space-y-6 lg:sticky lg:top-[88px]">
        <div>
          <h3 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            รูปแบบไฟล์ปลายทาง
          </h3>
          <p className="text-xs text-[#615149] dark:text-[#CBBAA9] mt-0.5">
            {activeFormatMeta.desc}
          </p>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {UNIVERSAL_FORMAT_OPTIONS.map((opt) => {
              const active = settings.format === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, format: opt.id }))}
                  className={`h-10 rounded-xl text-xs font-bold font-mono border-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D4441D] dark:bg-[#E0522A] text-white border-[#251D1A] dark:border-[#FF9E7D]/50 shadow-[2px_2px_0_#251D1A]'
                      : 'bg-[#FFFDF8] dark:bg-[#2A221E] text-[#251D1A] dark:text-[#FFF7EB] border-[#E6D4B8] dark:border-[#3E312A] hover:border-[#D4441D] dark:hover:border-[#F6C445]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Multi-page PDF merge option */}
        {settings.format === 'pdf' && sources.length > 1 && (
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FFF6E0] dark:bg-[#2A221D] border border-[#EBD5A7] dark:border-[#3E312A] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.combinePdf}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, combinePdf: e.target.checked }))
              }
              className="mt-0.5 w-4 h-4 accent-[#D4441D]"
            />
            <div>
              <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                รวมทุกภาพเป็น PDF เล่มเดียว ({sources.length} หน้า)
              </div>
              <div className="text-xs text-[#615149] dark:text-[#CBBAA9]">
                เหมาะสำหรับส่งงาน นำเสนอ หรือพิมพ์รวมชุด
              </div>
            </div>
          </label>
        )}

        {/* Smart Target File Size Mode */}
        {(activeFormatMeta.supportsQuality || settings.format === 'png') && (
          <div className="space-y-3 pt-4 border-t border-[#F0E2C8] dark:border-[#362B25]">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                  บีบอัดตามขนาดไฟล์เป้าหมาย (KB)
                </div>
                <div className="text-xs text-[#615149] dark:text-[#CBBAA9]">
                  คุมขนาดไฟล์ไม่ให้เกินกำหนดอัตโนมัติ
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableTargetSize}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, enableTargetSize: e.target.checked }))
                }
                className="w-5 h-5 accent-[#D4441D]"
              />
            </label>

            {settings.enableTargetSize ? (
              <div className="space-y-2.5 p-3.5 rounded-xl bg-[#FFF6E0] dark:bg-[#2A221D] border border-[#EBD5A7] dark:border-[#3E312A]">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="target-kb-input"
                    className="text-xs font-semibold text-[#251D1A] dark:text-[#FFF7EB]"
                  >
                    ขนาดสูงสุดต่อไฟล์ (KB)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="target-kb-input"
                      type="number"
                      min={15}
                      max={10000}
                      value={settings.targetSizeKB}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          targetSizeKB: Math.max(15, Number(e.target.value) || 100),
                        }))
                      }
                      className="w-24 h-9 px-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#1E1815] border border-[#D8C29E] dark:border-[#4A3B33] font-mono text-sm font-bold text-right tabular-nums"
                    />
                    <span className="text-xs font-mono text-[#615149] dark:text-[#CBBAA9]">KB</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TARGET_SIZE_PRESETS.map((kb) => (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => setSettings((prev) => ({ ...prev, targetSizeKB: kb }))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold cursor-pointer transition-colors ${
                        settings.targetSizeKB === kb
                          ? 'bg-[#D4441D] text-white'
                          : 'bg-[#FFFFFF] dark:bg-[#1E1815] text-[#615149] dark:text-[#CBBAA9] border border-[#E6D4B8] dark:border-[#3E312A]'
                      }`}
                    >
                      {kb >= 1024 ? '1 MB' : `${kb} KB`}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeFormatMeta.supportsQuality && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#251D1A] dark:text-[#FFF7EB]">คุณภาพภาพ (Quality)</span>
                    <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                      {settings.quality}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={settings.quality}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, quality: Number(e.target.value) }))
                    }
                    className="w-full accent-[#D4441D]"
                  />
                </div>
              )
            )}
          </div>
        )}

        {/* Max Dimensions Resize */}
        <div className="space-y-3 pt-4 border-t border-[#F0E2C8] dark:border-[#362B25]">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                จำกัดความกว้าง/สูงสูงสุด (Resize)
              </div>
              <div className="text-xs text-[#615149] dark:text-[#CBBAA9]">
                คงสัดส่วนเดิมโดยไม่ยืดภาพ
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.resizeEnabled}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, resizeEnabled: e.target.checked }))
              }
              className="w-5 h-5 accent-[#D4441D]"
            />
          </label>

          {settings.resizeEnabled && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#615149] dark:text-[#CBBAA9] mb-1">
                  กว้างสูงสุด (px)
                </label>
                <input
                  type="number"
                  min={32}
                  max={8000}
                  value={settings.maxWidth}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      maxWidth: Math.max(32, Number(e.target.value) || 1920),
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl bg-[#FFFDF8] dark:bg-[#1E1815] border border-[#E6D4B8] dark:border-[#4A3B33] font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#615149] dark:text-[#CBBAA9] mb-1">
                  สูงสูงสุด (px)
                </label>
                <input
                  type="number"
                  min={32}
                  max={8000}
                  value={settings.maxHeight}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      maxHeight: Math.max(32, Number(e.target.value) || 1920),
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl bg-[#FFFDF8] dark:bg-[#1E1815] border border-[#E6D4B8] dark:border-[#4A3B33] font-mono text-sm tabular-nums"
                />
              </div>
            </div>
          )}
        </div>

        {/* Opaque background color picker for JPG/BMP/PDF */}
        {activeFormatMeta.isOpaque && (
          <div className="pt-4 border-t border-[#F0E2C8] dark:border-[#362B25] flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                สีพื้นหลังสำหรับภาพโปร่งใส
              </div>
              <div className="text-xs text-[#615149] dark:text-[#CBBAA9]">
                ใช้เติมแทนพื้นหลังใสในไฟล์ {activeFormatMeta.label}
              </div>
            </div>
            <input
              type="color"
              value={settings.opaqueBgColor}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, opaqueBgColor: e.target.value }))
              }
              className="w-10 h-10 rounded-lg border border-[#E6D4B8] dark:border-[#4A3B33] cursor-pointer"
            />
          </div>
        )}

        {/* Primary Export Action */}
        <div className="pt-2">
          <button
            type="button"
            disabled={isConverting || isZipping || outputs.length === 0}
            onClick={handleDownloadAll}
            className="w-full inline-flex items-center justify-center gap-2 h-12 px-5 text-sm font-bold text-white bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-2 border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[3px_3px_0_#251D1A] dark:shadow-[3px_3px_0_#0A0706] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60 rounded-xl transition-all cursor-pointer"
          >
            {isConverting || isZipping ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : outputs.length > 1 ? (
              <FileArchive className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {isConverting
                ? 'กำลังประมวลผล...'
                : outputs.length > 1
                  ? `ดาวน์โหลดทั้งหมดเป็น ZIP (${outputs.length} ไฟล์)`
                  : `ดาวน์โหลด ${outputs[0]?.fileName || 'ไฟล์'}`}
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
}

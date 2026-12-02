import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileArchive,
  ImagePlus,
  ShieldAlert,
  ShieldCheck,
  Stamp,
} from 'lucide-react';
import { SourceImageItem } from '../types/icon';
import { formatBytes, triggerBlobDownload } from '../utils/iconEngine';
import { SampleAsset } from '../utils/sampleIcons';
import {
  DEFAULT_WATERMARK_SETTINGS,
  MetadataInspectionResult,
  WatermarkPosition,
  WatermarkSettings,
  applyWatermarkToCanvas,
  exportWatermarkedBatchZip,
  inspectImageMetadata,
  scrubImageMetadata,
} from '../utils/studioLabEngines';
import { StudioEmptyPrompt } from './StudioEmptyPrompt';

interface WatermarkExifPanelProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | null;
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
}

const POSITION_GRID: Array<{ id: WatermarkPosition; label: string }> = [
  { id: 'top-left', label: 'บนซ้าย' },
  { id: 'top-center', label: 'บนกลาง' },
  { id: 'top-right', label: 'บนขวา' },
  { id: 'center-left', label: 'กลางซ้าย' },
  { id: 'center', label: 'กึ่งกลาง' },
  { id: 'center-right', label: 'กลางขวา' },
  { id: 'bottom-left', label: 'ล่างซ้าย' },
  { id: 'bottom-center', label: 'ล่างกลาง' },
  { id: 'bottom-right', label: 'ล่างขวา' },
];

export function WatermarkExifPanel({
  sources,
  activeSource,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
}: WatermarkExifPanelProps) {
  const [subMode, setSubMode] = useState<'watermark' | 'exif'>('watermark');
  const [wmSettings, setWmSettings] = useState<WatermarkSettings>(DEFAULT_WATERMARK_SETTINGS);
  const [isExportingWm, setIsExportingWm] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // EXIF Inspector & Scrubber state
  const [metaResult, setMetaResult] = useState<MetadataInspectionResult | null>(null);
  const [scrubFormat, setScrubFormat] = useState<'jpeg' | 'png' | 'webp'>('jpeg');
  const [scrubbedDone, setScrubbedDone] = useState<{ fileName: string; bytesRemoved: number } | null>(
    null
  );

  // Render live watermark preview
  useEffect(() => {
    if (!activeSource || subMode !== 'watermark') return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const rendered = await applyWatermarkToCanvas(activeSource.previewUrl, wmSettings);
        if (cancelled || !previewCanvasRef.current) return;
        const c = previewCanvasRef.current;
        c.width = rendered.width;
        c.height = rendered.height;
        const ctx = c.getContext('2d')!;
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(rendered, 0, 0);
      } catch {
        // Ignore transient preview errors
      }
    }, 90);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeSource, wmSettings, subMode]);

  // Inspect EXIF / PNG metadata for active source
  useEffect(() => {
    if (!activeSource) {
      setMetaResult(null);
      setScrubbedDone(null);
      return;
    }
    let cancelled = false;
    setScrubbedDone(null);
    inspectImageMetadata(activeSource.file).then((res) => {
      if (!cancelled) setMetaResult(res);
    });
    return () => {
      cancelled = true;
    };
  }, [activeSource]);

  const handleExportWatermark = async () => {
    if (sources.length === 0) return;
    setIsExportingWm(true);
    try {
      await exportWatermarkedBatchZip(sources, wmSettings);
    } finally {
      setIsExportingWm(false);
    }
  };

  const handleScrubSingle = async () => {
    if (!activeSource) return;
    const cleaned = await scrubImageMetadata(activeSource, scrubFormat);
    triggerBlobDownload(cleaned.blob, cleaned.fileName);
    setScrubbedDone({ fileName: cleaned.fileName, bytesRemoved: cleaned.bytesRemoved });
  };

  if (!activeSource) {
    return (
      <StudioEmptyPrompt
        title="ใส่ลายน้ำแบบกลุ่ม & ล้างข้อมูลลับ EXIF/GPS เพื่อความเป็นส่วนตัว"
        description="แปะข้อความหรือโลโก้ลายน้ำลงรูปทีละหลายสิบใบพร้อมกัน และตรวจสอบ/ลบข้อมูลกล้อง เวลาถ่าย และพิกัด GPS ที่ฝังอยู่ในรูปก่อนโพสต์ลงโซเชียล"
        onTriggerUpload={onTriggerUpload}
        onFilesDropped={onFilesDropped}
        onLoadSample={onLoadSample}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-mode Toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
          <button
            type="button"
            onClick={() => setSubMode('watermark')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              subMode === 'watermark'
                ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs'
                : 'text-[#615149] dark:text-[#CBBAA9]'
            }`}
          >
            <Stamp className="w-4 h-4" aria-hidden="true" />
            <span>ใส่ลายน้ำแบบกลุ่ม ({sources.length} รูป)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('exif')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              subMode === 'exif'
                ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs'
                : 'text-[#615149] dark:text-[#CBBAA9]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>ตรวจและล้างข้อมูลลับ EXIF / GPS</span>
          </button>
        </div>
      </div>

      {subMode === 'watermark' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start">
          {/* Watermark Live Preview */}
          <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F0E2C8] dark:border-[#362B25]">
              <h3 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                ตัวอย่างลายน้ำแบบเรียลไทม์
              </h3>
              <p className="text-xs text-[#615149] dark:text-[#CBBAA9]">
                ตั้งค่าครั้งเดียวแล้วส่งออกพร้อมกันทั้ง {sources.length} รูปได้ทันที
              </p>
            </div>
            <div className="p-6 checkerboard-surface flex items-center justify-center min-h-[380px]">
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-[430px] object-contain rounded-xl border border-[#251D1A]/15 shadow-xs"
              />
            </div>
          </section>

          {/* Watermark Controls */}
          <aside className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] rounded-2xl p-5 space-y-5">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  const url = URL.createObjectURL(f);
                  setWmSettings((prev) => ({ ...prev, mode: 'logo', logoUrl: url }));
                }
                e.target.value = '';
              }}
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWmSettings((prev) => ({ ...prev, mode: 'text' }))}
                className={`h-10 rounded-xl text-xs font-bold border-2 cursor-pointer ${
                  wmSettings.mode === 'text'
                    ? 'bg-[#D4441D] text-white border-[#251D1A]'
                    : 'bg-[#FFFDF8] dark:bg-[#2A221E] border-[#E6D4B8] dark:border-[#3E312A]'
                }`}
              >
                ลายน้ำข้อความ
              </button>
              <button
                type="button"
                onClick={() => {
                  setWmSettings((prev) => ({ ...prev, mode: 'logo' }));
                  if (!wmSettings.logoUrl) logoInputRef.current?.click();
                }}
                className={`h-10 rounded-xl text-xs font-bold border-2 cursor-pointer ${
                  wmSettings.mode === 'logo'
                    ? 'bg-[#D4441D] text-white border-[#251D1A]'
                    : 'bg-[#FFFDF8] dark:bg-[#2A221E] border-[#E6D4B8] dark:border-[#3E312A]'
                }`}
              >
                ลายน้ำโลโก้ภาพ
              </button>
            </div>

            {wmSettings.mode === 'text' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold mb-1">ข้อความลายน้ำ</label>
                  <input
                    type="text"
                    value={wmSettings.text}
                    onChange={(e) =>
                      setWmSettings((prev) => ({ ...prev, text: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl bg-[#FFFDF8] dark:bg-[#1E1815] border border-[#E6D4B8] dark:border-[#4A3B33] text-sm"
                  />
                </div>
                <label className="flex items-center justify-between text-xs font-semibold">
                  <span>สีข้อความลายน้ำ</span>
                  <input
                    type="color"
                    value={wmSettings.color}
                    onChange={(e) =>
                      setWmSettings((prev) => ({ ...prev, color: e.target.value }))
                    }
                    className="w-9 h-8 rounded cursor-pointer"
                  />
                </label>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border-2 border-dashed border-[#D4441D]/60 bg-[#FFF5DA] dark:bg-[#2B221D] text-xs font-bold cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[#D4441D]" aria-hidden="true" />
                <span>{wmSettings.logoUrl ? 'เปลี่ยนไฟล์โลโก้ลายน้ำ' : 'เลือกไฟล์โลโก้ลายน้ำ'}</span>
              </button>
            )}

            {/* Position Selector */}
            <div className="pt-3 border-t border-[#F0E2C8] dark:border-[#362B25] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">ตำแหน่งการวาง</span>
                <button
                  type="button"
                  onClick={() =>
                    setWmSettings((prev) => ({
                      ...prev,
                      position: prev.position === 'tiled' ? 'bottom-right' : 'tiled',
                    }))
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    wmSettings.position === 'tiled'
                      ? 'bg-[#12829A] text-white'
                      : 'bg-[#FFF4D6] dark:bg-[#2F2520] text-[#615149] dark:text-[#CBBAA9]'
                  }`}
                >
                  {wmSettings.position === 'tiled' ? 'เรียงซ้ำเต็มภาพ (เปิด)' : 'สลับเป็นเรียงซ้ำเต็มภาพ'}
                </button>
              </div>

              {wmSettings.position !== 'tiled' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {POSITION_GRID.map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => setWmSettings((prev) => ({ ...prev, position: pos.id }))}
                      className={`h-8 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        wmSettings.position === pos.id
                          ? 'bg-[#D4441D] text-white border-[#251D1A]'
                          : 'bg-[#FFFDF8] dark:bg-[#2A221E] border-[#E6D4B8] dark:border-[#3E312A]'
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3 pt-3 border-t border-[#F0E2C8] dark:border-[#362B25]">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>ความโปร่งใส (Opacity)</span>
                  <span className="font-mono tabular-nums">{wmSettings.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={wmSettings.opacity}
                  onChange={(e) =>
                    setWmSettings((prev) => ({ ...prev, opacity: Number(e.target.value) }))
                  }
                  className="w-full accent-[#D4441D]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>ขนาดลายน้ำ</span>
                  <span className="font-mono tabular-nums">{wmSettings.scalePercent}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={90}
                  value={wmSettings.scalePercent}
                  onChange={(e) =>
                    setWmSettings((prev) => ({ ...prev, scalePercent: Number(e.target.value) }))
                  }
                  className="w-full accent-[#D4441D]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>องศาการเอียง</span>
                  <span className="font-mono tabular-nums">{wmSettings.angleDeg}°</span>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  value={wmSettings.angleDeg}
                  onChange={(e) =>
                    setWmSettings((prev) => ({ ...prev, angleDeg: Number(e.target.value) }))
                  }
                  className="w-full accent-[#D4441D]"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={isExportingWm}
              onClick={handleExportWatermark}
              className="w-full inline-flex items-center justify-center gap-2 h-11 px-4 text-sm font-bold text-white bg-[#D4441D] hover:bg-[#BC3815] border-2 border-[#251D1A] shadow-[3px_3px_0_#251D1A] rounded-xl cursor-pointer disabled:opacity-60"
            >
              {sources.length > 1 ? (
                <FileArchive className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {isExportingWm
                  ? 'กำลังสร้างไฟล์...'
                  : sources.length > 1
                    ? `ส่งออกภาพใส่ลายน้ำทั้งหมด (${sources.length} รูป ZIP)`
                    : 'ดาวน์โหลดภาพใส่ลายน้ำ'}
              </span>
            </button>
          </aside>
        </div>
      ) : (
        /* EXIF Inspector & 1-Click Privacy Scrubber */
        <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#1FA6B8] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <img
                src={activeSource.previewUrl}
                alt={activeSource.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-contain checkerboard-surface border border-[#E6D4B8] dark:border-[#44362F] p-1"
              />
              <div>
                <h3 className="text-lg font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                  ตรวจสอบข้อมูลฝังในไฟล์ภาพ (EXIF & Metadata)
                </h3>
                <p className="text-xs sm:text-sm text-[#615149] dark:text-[#CBBAA9] mt-0.5 tabular-nums">
                  {activeSource.name} · {metaResult?.fileType || activeSource.mimeType} ·{' '}
                  {activeSource.width}×{activeSource.height} px · {formatBytes(activeSource.originalSize)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] rounded-xl">
                {(['jpeg', 'png', 'webp'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setScrubFormat(f)}
                    className={`px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg cursor-pointer ${
                      scrubFormat === f
                        ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445]'
                        : 'text-[#615149] dark:text-[#CBBAA9]'
                    }`}
                  >
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleScrubSingle}
                className="inline-flex items-center gap-2 h-11 px-5 text-sm font-bold text-white bg-[#1F8A5B] hover:bg-[#17724A] border-2 border-[#251D1A] shadow-[3px_3px_0_#251D1A] rounded-xl cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>ล้างข้อมูลลับ & ดาวน์โหลดไฟล์สะอาด</span>
              </button>
            </div>
          </div>

          {scrubbedDone && (
            <div className="p-4 rounded-xl bg-[#ECFDF5] dark:bg-[#132C21] border border-[#6EE7B7] dark:border-[#245943] flex items-center gap-3 text-sm text-[#065F46] dark:text-[#6EE7B7]">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                ดาวน์โหลดไฟล์สะอาด <strong className="font-mono">{scrubbedDone.fileName}</strong> เรียบร้อยแล้ว
                — ลบข้อมูล EXIF, พิกัด GPS และข้อความฝังตัวออก 100%
                {scrubbedDone.bytesRemoved > 0 && ` (ลดขนาดลง ${formatBytes(scrubbedDone.bytesRemoved)})`}
              </span>
            </div>
          )}

          {metaResult && metaResult.entries.length > 0 ? (
            <div className="space-y-3">
              {metaResult.hasGpsData && (
                <div className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#331818] border border-[#FCA5A5] dark:border-[#6B2828] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
                  <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>คำเตือน: ตรวจพบข้อมูลพิกัด GPS ฝังอยู่ในรูปภาพนี้ แนะนำให้กดล้างข้อมูลลับก่อนแชร์สาธารณะ</span>
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-[#E6D4B8] dark:border-[#3E312A]">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FFF6E0] dark:bg-[#2A221D] text-xs text-[#615149] dark:text-[#CBBAA9]">
                    <tr>
                      <th className="px-4 py-2.5 font-bold">รายการข้อมูลฝังตัว</th>
                      <th className="px-4 py-2.5 font-bold">ค่าที่พบ</th>
                      <th className="px-4 py-2.5 font-bold text-right">ระดับความเป็นส่วนตัว</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E2C8] dark:divide-[#362B25]">
                    {metaResult.entries.map((entry) => (
                      <tr key={entry.key}>
                        <td className="px-4 py-2.5 font-medium">{entry.label}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{entry.value}</td>
                        <td className="px-4 py-2.5 text-right text-xs font-bold">
                          {entry.sensitive ? (
                            <span className="text-[#B91C1C] dark:text-[#FCA5A5]">
                              ข้อมูลส่วนตัว (ควรลบ)
                            </span>
                          ) : (
                            <span className="text-[#615149] dark:text-[#CBBAA9]">ข้อมูลทั่วไป</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-[#FFF6E0] dark:bg-[#2A221D] border border-[#EBD5A7] dark:border-[#3E312A] text-center space-y-1.5">
              <div className="text-sm font-bold text-[#177A4D] dark:text-[#5EE09E]">
                ไม่พบข้อมูล EXIF หรือพิกัด GPS ที่ละเอียดอ่อนในไฟล์ภาพนี้
              </div>
              <p className="text-xs text-[#615149] dark:text-[#CBBAA9]">
                คุณยังสามารถกดปุ่มด้านบนเพื่อ Re-encode ภาพใหม่ให้มั่นใจว่าสะอาด 100% ก่อนส่งต่อได้เช่นกัน
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

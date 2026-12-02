import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Crosshair, Download, FileArchive, RefreshCw } from 'lucide-react';
import { SourceImageItem } from '../types/icon';
import { formatBytes, triggerBlobDownload } from '../utils/iconEngine';
import { SampleAsset } from '../utils/sampleIcons';
import {
  GeneratedSocialAsset,
  SOCIAL_PRESETS,
  SocialFitStyle,
  downloadSocialKitZip,
  generateSocialMediaKit,
} from '../utils/studioLabEngines';
import { StudioEmptyPrompt } from './StudioEmptyPrompt';

interface SocialKitPanelProps {
  activeSource: SourceImageItem | null;
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
}

export function SocialKitPanel({
  activeSource,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
}: SocialKitPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([
    'og-card',
    'yt-thumb',
    'ig-square',
    'ig-story',
  ]);
  const [fitStyle, setFitStyle] = useState<SocialFitStyle>('cover');
  const [focalX, setFocalX] = useState(0.5);
  const [focalY, setFocalY] = useState(0.5);
  const [backdropColor, setBackdropColor] = useState('#FFF4D6');
  const [overlayTitle, setOverlayTitle] = useState('');
  const [overlaySubtitle, setOverlaySubtitle] = useState('');
  const [format, setFormat] = useState<'png' | 'jpeg' | 'webp'>('jpeg');

  const [assets, setAssets] = useState<GeneratedSocialAsset[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const prevUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      prevUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  useEffect(() => {
    if (!activeSource || selectedIds.length === 0) {
      setAssets([]);
      return;
    }

    let cancelled = false;
    setIsGenerating(true);

    const timer = window.setTimeout(async () => {
      try {
        const res = await generateSocialMediaKit(activeSource.previewUrl, activeSource.baseName, {
          selectedPresetIds: selectedIds,
          fitStyle,
          focalX,
          focalY,
          backdropColor,
          overlayTitle,
          overlaySubtitle,
          format,
        });
        if (cancelled) {
          res.forEach((a) => URL.revokeObjectURL(a.url));
          return;
        }
        const old = prevUrlsRef.current;
        prevUrlsRef.current = res.map((a) => a.url);
        setAssets(res);
        old.forEach((u) => URL.revokeObjectURL(u));
      } finally {
        if (!cancelled) setIsGenerating(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeSource,
    selectedIds,
    fitStyle,
    focalX,
    focalY,
    backdropColor,
    overlayTitle,
    overlaySubtitle,
    format,
  ]);

  const togglePreset = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id]
    );
  };

  const handleFocalClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setFocalX(x);
    setFocalY(y);
  };

  if (!activeSource) {
    return (
      <StudioEmptyPrompt
        title="สร้างชุดภาพ Social Media & OpenGraph อัตโนมัติ"
        description="อัปโหลดภาพเดียว ได้ครบทุกขนาดพร้อมโพสต์ทั้ง YouTube, Instagram, Story/Reels, X Banner, Facebook Cover และ OG Card พร้อมกำหนดจุดโฟกัสและพาดหัวได้ทันที"
        onTriggerUpload={onTriggerUpload}
        onFilesDropped={onFilesDropped}
        onLoadSample={onLoadSample}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start">
      {/* Left: Live Generated Social Cards Gallery */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
              ตัวอย่างชุดภาพพร้อมโพสต์ ({assets.length} ขนาด)
            </h3>
            <p className="text-xs text-[#615149] dark:text-[#CBBAA9]">
              ปรับจุดโฟกัสหรือพาดหัวทางขวา ภาพทุกแพลตฟอร์มจะอัปเดตพร้อมกันทันที
            </p>
          </div>
          <button
            type="button"
            disabled={assets.length === 0 || isGenerating}
            onClick={() => downloadSocialKitZip(assets, activeSource.baseName)}
            className="inline-flex items-center gap-2 h-10 px-4 text-xs font-bold text-white bg-[#D4441D] hover:bg-[#BC3815] border-2 border-[#251D1A] shadow-[2px_2px_0_#251D1A] rounded-xl cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {isGenerating ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileArchive className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>ดาวน์โหลดครบชุด ZIP</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assets.map((asset) => (
            <div
              key={asset.preset.id}
              className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#E6D4B8] dark:border-[#3E312A] rounded-2xl overflow-hidden flex flex-col"
            >
              <div className="p-4 bg-[#FFF6E0]/60 dark:bg-[#1A1412] flex items-center justify-center h-48">
                <img
                  src={asset.url}
                  alt={asset.preset.label}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain rounded-lg border border-[#251D1A]/15 shadow-xs"
                />
              </div>
              <div className="p-4 flex items-center justify-between gap-3 border-t border-[#F0E2C8] dark:border-[#362B25]">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] truncate">
                    {asset.preset.label}
                  </div>
                  <div className="text-xs text-[#615149] dark:text-[#CBBAA9] font-mono tabular-nums">
                    {asset.preset.width}×{asset.preset.height} · {asset.preset.ratioLabel} ·{' '}
                    {formatBytes(asset.sizeBytes)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(asset.blob, asset.fileName)}
                  className="inline-flex items-center gap-1 h-9 px-3 text-xs font-bold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF4D6] dark:bg-[#2F2520] hover:bg-[#FFE6A8] border border-[#E5C98B] dark:border-[#4A3B33] rounded-lg cursor-pointer shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>โหลด</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Right: Presets, Focal Point Picker & Overlay Controls */}
      <aside className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] rounded-2xl p-5 space-y-5">
        {/* Interactive Focal Point Selector */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] inline-flex items-center gap-1.5">
              <Crosshair className="w-4 h-4 text-[#D4441D]" aria-hidden="true" />
              <span>กำหนดจุดโฟกัสภาพ (คลิกบนรูป)</span>
            </span>
            <span className="text-xs font-mono tabular-nums text-[#615149] dark:text-[#CBBAA9]">
              {Math.round(focalX * 100)}%, {Math.round(focalY * 100)}%
            </span>
          </div>
          <div
            onClick={handleFocalClick}
            className="relative w-full h-36 rounded-xl overflow-hidden border-2 border-[#E6D4B8] dark:border-[#44362F] cursor-crosshair bg-[#181311]/10"
          >
            <img
              src={activeSource.previewUrl}
              alt="เลือกจุดโฟกัส"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div
              className="pointer-events-none absolute w-6 h-6 -ml-3 -mt-3 rounded-full border-2 border-white bg-[#D4441D]/80 shadow-md"
              style={{ left: `${focalX * 100}%`, top: `${focalY * 100}%` }}
            />
          </div>
        </div>

        {/* Fit Style */}
        <div className="pt-3 border-t border-[#F0E2C8] dark:border-[#362B25]">
          <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] mb-2">
            การจัดวางภาพในกรอบ
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'cover', label: 'เต็มกรอบ' },
                { id: 'blur-backdrop', label: 'พื้นหลังเบลอ' },
                { id: 'solid-backdrop', label: 'พื้นสีทึบ' },
              ] as Array<{ id: SocialFitStyle; label: string }>
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setFitStyle(s.id)}
                className={`h-9 rounded-xl text-xs font-bold border-2 cursor-pointer transition-colors ${
                  fitStyle === s.id
                    ? 'bg-[#D4441D] text-white border-[#251D1A]'
                    : 'bg-[#FFFDF8] dark:bg-[#2A221E] border-[#E6D4B8] dark:border-[#3E312A]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {fitStyle === 'solid-backdrop' && (
            <label className="mt-2.5 flex items-center justify-between text-xs font-semibold">
              <span>สีพื้นหลังกรอบ</span>
              <input
                type="color"
                value={backdropColor}
                onChange={(e) => setBackdropColor(e.target.value)}
                className="w-9 h-8 rounded cursor-pointer"
              />
            </label>
          )}
        </div>

        {/* Optional OG / Thumbnail Text Overlay */}
        <div className="space-y-2.5 pt-3 border-t border-[#F0E2C8] dark:border-[#362B25]">
          <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            ข้อความพาดหัว (สำหรับ OG Card / ปก)
          </div>
          <input
            type="text"
            placeholder="เช่น เปิดตัว IconCraft Studio 2.0"
            value={overlayTitle}
            onChange={(e) => setOverlayTitle(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-[#FFFDF8] dark:bg-[#1E1815] border border-[#E6D4B8] dark:border-[#4A3B33] text-sm"
          />
          <input
            type="text"
            placeholder="คำบรรยายรอง (ไม่บังคับ)"
            value={overlaySubtitle}
            onChange={(e) => setOverlaySubtitle(e.target.value)}
            className="w-full h-9 px-3 rounded-xl bg-[#FFFDF8] dark:bg-[#1E1815] border border-[#E6D4B8] dark:border-[#4A3B33] text-xs"
          />
        </div>

        {/* Platform Preset Checkboxes */}
        <div className="space-y-2 pt-3 border-t border-[#F0E2C8] dark:border-[#362B25]">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
              เลือกขนาดแพลตฟอร์ม
            </span>
            <div className="flex items-center gap-1">
              {(['jpeg', 'png', 'webp'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold cursor-pointer ${
                    format === f
                      ? 'bg-[#251D1A] dark:bg-[#F6C445] text-white dark:text-[#181311]'
                      : 'text-[#615149] dark:text-[#CBBAA9]'
                  }`}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {SOCIAL_PRESETS.map((p) => {
              const checked = selectedIds.includes(p.id);
              return (
                <label
                  key={p.id}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF5DA] dark:bg-[#35261D]'
                      : 'border-[#E6D4B8] dark:border-[#3E312A]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePreset(p.id)}
                      className="w-4 h-4 accent-[#D4441D]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{p.label}</div>
                      <div className="text-[11px] text-[#615149] dark:text-[#CBBAA9]">
                        {p.platform}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#7A685E] dark:text-[#A39082] shrink-0">
                    {p.width}×{p.height}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
}

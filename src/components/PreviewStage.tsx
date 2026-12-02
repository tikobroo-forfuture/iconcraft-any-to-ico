import { useState, type DragEvent } from 'react';
import { ImagePlus, Trash2, Upload, X } from 'lucide-react';
import {
  GeneratedIconFile,
  PreviewBackdrop,
  SourceImageItem,
} from '../types/icon';
import { formatBytes } from '../utils/iconEngine';
import { HERO_STUDIO_IMAGE, SAMPLE_ASSETS, SampleAsset } from '../utils/sampleIcons';
import { OutputFilesTable } from './OutputFilesTable';

interface PreviewStageProps {
  sources: SourceImageItem[];
  activeSourceId: string | null;
  onSelectSource: (id: string) => void;
  onRemoveSource: (id: string) => void;
  onClearAll: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => void;
  onTriggerUpload: () => void;
  activeOutputs: GeneratedIconFile[];
  previewUrlsBySize: Record<number, string>;
  isProcessing: boolean;
  errorMessage: string | null;
}

const INSPECTION_SIZES = [16, 32, 48, 64, 128];

const HOW_IT_WORKS = [
  {
    step: '01',
    accentClass: 'text-[#D4441D] dark:text-[#FF855E]',
    title: 'เลือกรูปภาพจากเครื่องหรือลากมาวาง',
    desc: 'รองรับรูปภาพทั่วไปทั้ง PNG, JPG, WebP, SVG และ GIF สามารถใส่ทีละหลายรูปได้พร้อมกัน',
  },
  {
    step: '02',
    accentClass: 'text-[#12829A] dark:text-[#4FD3E5]',
    title: 'ปรับมุมโค้ง ขนาด และสีพื้นหลังได้ทันที',
    desc: 'เลือกได้ง่ายว่าเป็นไอคอนเว็บไซต์, Windows (.ico), Mac (.icns) หรือแอปมือถือ เห็นภาพตัวอย่างจริงทันที',
  },
  {
    step: '03',
    accentClass: 'text-[#1F8A5B] dark:text-[#5EE09E]',
    title: 'บีบอัดไฟล์อัตโนมัติให้เบาแต่ยังคมชัด',
    desc: 'ช่วยลดขนาดไฟล์ลงอย่างชาญฉลาดเพื่อโหลดเร็วขึ้น แล้วดาวน์โหลดเป็นไฟล์เดี่ยวหรือแพ็กเกจ ZIP ได้ในคลิกเดียว',
  },
];

export function PreviewStage({
  sources,
  activeSourceId,
  onSelectSource,
  onRemoveSource,
  onClearAll,
  onFilesDropped,
  onLoadSample,
  onTriggerUpload,
  activeOutputs,
  previewUrlsBySize,
  isProcessing,
  errorMessage,
}: PreviewStageProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [backdrop, setBackdrop] = useState<PreviewBackdrop>('checker');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedSamples, setFailedSamples] = useState<Record<string, boolean>>({});
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);

  const activeSource = sources.find((s) => s.id === activeSourceId) || sources[0] || null;

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesDropped(e.dataTransfer.files);
    }
  };

  const handleSampleClick = async (sample: SampleAsset) => {
    setLoadingSampleId(sample.id);
    try {
      await onLoadSample(sample);
    } finally {
      setLoadingSampleId(null);
    }
  };

  const stageBgClass =
    backdrop === 'dark'
      ? 'bg-[#1D1714] border-[#3A2E28]'
      : backdrop === 'light'
        ? 'bg-[#FFFFFF] border-[#EEDEC2] dark:border-[#3A2E28]'
        : 'checkerboard-surface border-[#EEDEC2] dark:border-[#3A2E28]';

  const stageCaptionClass =
    backdrop === 'dark'
      ? 'text-[#E3D3C5]'
      : backdrop === 'light'
        ? 'text-[#615149]'
        : 'text-[#615149] dark:text-[#D9C8B8]';

  // Welcoming Bright Retro Hero State
  if (!activeSource) {
    return (
      <div className="space-y-12">
        {/* Asymmetric 2-Column Editorial Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Sunlit headline + vibrant retro dropzone */}
          <div className="lg:col-span-7 flex flex-col justify-between bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#4A3B33] shadow-[5px_5px_0_#F2C96B] dark:shadow-[5px_5px_0_#0D0A09] rounded-3xl p-7 sm:p-10 transition-colors">
            <div>
              <p className="text-sm font-semibold text-[#12829A] dark:text-[#4FD3E5]">
                สตูดิโอแปลงไอคอนสไตล์เรโทร · ปลอดภัย ประมวลผลบนเครื่องคุณ 100%
              </p>

              <h1 className="mt-3 text-[clamp(1.85rem,3.4vw,2.75rem)] font-bold text-[#251D1A] dark:text-[#FFF7EB] tracking-tight leading-[1.24] text-balance">
                เปลี่ยนรูปภาพโปรดของคุณ เป็นไฟล์ไอคอนที่คมชัดและสดใสกว่าเดิม
              </h1>

              <p className="mt-4 text-[15px] sm:text-base text-[#615149] dark:text-[#CBBAA9] leading-relaxed max-w-xl">
                แปลงเป็นไฟล์{' '}
                <span className="font-semibold text-[#251D1A] dark:text-[#FFF7EB]">
                  .ICO, .ICNS, PNG, WebP และ SVG
                </span>{' '}
                ได้ครบทุกขนาด พร้อมปรับรูปทรงและบีบอัดขนาดไฟล์ให้อัตโนมัติ ใช้งานง่าย สดใส สบายตา
              </p>
            </div>

            {/* Warm Sunny Tactile Dropzone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`mt-8 rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
                isDragging
                  ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFE8C8] dark:bg-[#3A281E]'
                  : 'border-[#E0B96A] dark:border-[#5C483C] bg-[#FFF5DA] dark:bg-[#2B221D] hover:border-[#D4441D] dark:hover:border-[#F6C445]'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#F6C445]/60 text-[#D4441D] dark:text-[#F6C445] shadow-[3px_3px_0_#F6C445] dark:shadow-[3px_3px_0_#0D0A09] flex items-center justify-center mx-auto mb-4">
                <Upload className="w-6 h-6" aria-hidden="true" />
              </div>

              <button
                type="button"
                onClick={onTriggerUpload}
                className="inline-flex items-center justify-center gap-2.5 h-12 px-7 text-[15px] font-semibold text-white bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-2 border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[3px_3px_0_#251D1A] dark:shadow-[3px_3px_0_#0A0706] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none rounded-xl transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4441D] dark:focus-visible:ring-[#F6C445] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#2B221D]"
              >
                <ImagePlus className="w-5 h-5" aria-hidden="true" />
                <span>เลือกรูปภาพจากเครื่องของคุณ</span>
              </button>

              <p className="mt-4 text-sm text-[#54443D] dark:text-[#D5C5B5]">
                หรือลากไฟล์รูปภาพมาวางในกรอบนี้ · วางรูปด้วยปุ่ม{' '}
                <span className="font-mono font-semibold text-[#251D1A] dark:text-[#F6C445]">
                  Ctrl+V
                </span>{' '}
                ได้ทันที
              </p>
              <p className="mt-1 text-xs text-[#7A685E] dark:text-[#A39082]">
                รองรับไฟล์ PNG, JPG, WebP, SVG, GIF และ BMP (เลือกพร้อมกันหลายรูปได้)
              </p>

              {errorMessage && (
                <p className="mt-4 text-sm font-medium text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
                  {errorMessage}
                </p>
              )}
            </div>
          </div>

          {/* Right: Vibrant Sunlit 70s Retro Studio Photo */}
          <div className="lg:col-span-5 relative rounded-3xl overflow-hidden border-2 border-[#251D1A] dark:border-[#4A3B33] shadow-[5px_5px_0_#1FA6B8] dark:shadow-[5px_5px_0_#0D0A09] bg-[#FDECC8] dark:bg-[#2B221D] min-h-[280px] lg:min-h-0">
            {!heroImgFailed ? (
              <img
                src={HERO_STUDIO_IMAGE}
                alt="โต๊ะสตูดิโอแสงแดดสดใสสไตล์เรโทรยุค 70 พร้อมไอคอนสีส้ม เหลือง และฟ้าเทอร์ควอยซ์"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover dark:brightness-90 dark:contrast-[1.03] transition-[filter]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center p-8 bg-gradient-to-br from-[#FFF0C8] via-[#FFE2B5] to-[#D8F3F6] dark:from-[#2C2019] dark:via-[#261D18] dark:to-[#1A292B]">
                <div className="grid grid-cols-2 gap-4">
                  <div className="w-20 h-20 rounded-2xl bg-[#E04E26]/85 border-2 border-[#251D1A]" />
                  <div className="w-20 h-20 rounded-2xl bg-[#F6C445]/90 border-2 border-[#251D1A]" />
                  <div className="w-20 h-20 rounded-2xl bg-[#1FA6B8]/85 border-2 border-[#251D1A]" />
                  <div className="w-20 h-20 rounded-2xl bg-[#35A875]/85 border-2 border-[#251D1A]" />
                </div>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1A1310]/85 via-[#1A1310]/40 to-transparent p-6 pt-16 text-white">
              <p className="text-base font-semibold leading-snug">
                คมชัดทุกขนาด ตั้งแต่ 16px ถึง 1024px
              </p>
              <p className="text-sm text-white/90 mt-1">
                รองรับทั้งเว็บเบราว์เซอร์, Windows, macOS และมือถือในขั้นตอนเดียว
              </p>
            </div>
          </div>
        </section>

        {/* Friendly 1-Click Retro Sample Artwork Gallery */}
        <section aria-label="ทดลองใช้งานด้วยภาพตัวอย่าง" className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-[#251D1A] dark:text-[#FFF7EB]">
              ยังไม่มีรูปพร้อมใช้งาน? ลองกดเลือกภาพตัวอย่างสไตล์เรโทรด้านล่างได้เลย
            </h2>
            <p className="text-sm text-[#615149] dark:text-[#CBBAA9] mt-0.5">
              คลิก 1 ครั้งเพื่อดูตัวอย่างการปรับมุมโค้ง การย่อขนาดหลายระดับ และปริมาณพื้นที่ที่บีบอัดได้จริง
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {SAMPLE_ASSETS.map((sample) => {
              const isLoading = loadingSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleSampleClick(sample)}
                  className="group flex items-center gap-4 p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#E6D4B8] dark:border-[#3E312A] hover:border-[#D4441D] dark:hover:border-[#F6C445] hover:shadow-[4px_4px_0_#F6C445] dark:hover:shadow-[4px_4px_0_#0D0A09] transition-all text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4441D] dark:focus-visible:ring-[#F6C445]"
                >
                  <div
                    className="w-20 h-20 rounded-xl overflow-hidden border-2 border-[#251D1A]/15 dark:border-[#4A3B33] shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: sample.fallbackColor }}
                  >
                    {!failedSamples[sample.id] ? (
                      <img
                        src={sample.imageUrl}
                        alt={sample.label}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedSamples((prev) => ({ ...prev, [sample.id]: true }))
                        }
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <span className="text-sm font-semibold text-[#251D1A]">
                        {sample.label.slice(0, 2)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB] group-hover:text-[#D4441D] dark:group-hover:text-[#F6C445] transition-colors truncate">
                      {sample.label}
                    </div>
                    <p className="text-sm text-[#615149] dark:text-[#CBBAA9] mt-0.5 line-clamp-2">
                      {sample.subtitle}
                    </p>
                    <span className="inline-block mt-2 text-xs font-bold text-[#12829A] dark:text-[#4FD3E5]">
                      {isLoading ? 'กำลังเปิดภาพ...' : 'คลิกเพื่อทดลองแปลง →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Quiet Editorial 3-Step Guide */}
        <section
          aria-label="ขั้นตอนการใช้งาน"
          className="border-t-2 border-[#EEDEC2] dark:border-[#362B25] pt-8 grid grid-cols-1 md:grid-cols-3 gap-8"
        >
          {HOW_IT_WORKS.map((item) => (
            <div key={item.step} className="space-y-2">
              <div className={`text-sm font-mono font-bold tabular-nums ${item.accentClass}`}>
                ขั้นตอนที่ {item.step}
              </div>
              <h3 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB] leading-snug">
                {item.title}
              </h3>
              <p className="text-sm text-[#615149] dark:text-[#CBBAA9] leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </section>
      </div>
    );
  }

  // Populated Active Workbench State
  const totalOutBytes = activeOutputs.reduce((sum, f) => sum + f.sizeBytes, 0);
  const totalBaselineBytes = activeOutputs.reduce(
    (sum, f) => sum + Math.max(f.uncompressedEstimateBytes, f.sizeBytes),
    0
  );
  const overallSavings =
    totalBaselineBytes > 0
      ? Math.max(0, Math.round(((totalBaselineBytes - totalOutBytes) / totalBaselineBytes) * 100))
      : 0;

  const heroPreviewUrl =
    previewUrlsBySize[256] ||
    previewUrlsBySize[128] ||
    previewUrlsBySize[64] ||
    activeSource.previewUrl;

  return (
    <div
      className="space-y-6"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {errorMessage && (
        <div
          role="alert"
          className="px-4 py-3.5 text-sm font-medium text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#331818] border-2 border-[#FCA5A5] dark:border-[#6B2828] rounded-xl"
        >
          {errorMessage}
        </div>
      )}

      {/* Batch Source Queue Strip */}
      <section
        aria-label="รูปภาพต้นฉบับที่เลือกไว้"
        className={`bg-[#FFFFFF] dark:bg-[#221C19] border-2 rounded-2xl p-5 transition-colors ${
          isDragging
            ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF4D6] dark:bg-[#34261E]'
            : 'border-[#E6D4B8] dark:border-[#3E312A]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#615149] dark:text-[#CBBAA9]">
            <span className="font-bold text-[#251D1A] dark:text-[#FFF7EB] text-base">
              รูปภาพของคุณ ({sources.length})
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-xs sm:text-sm text-[#251D1A] dark:text-[#FFF7EB] truncate max-w-[210px]">
              {activeSource.name}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-xs sm:text-sm">
              {activeSource.width} × {activeSource.height} px
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-xs sm:text-sm">
              {formatBytes(activeSource.originalSize)}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-2 h-10 px-4 text-sm font-semibold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF3D1] dark:bg-[#2F2520] hover:bg-[#FFE8AD] dark:hover:bg-[#3B2F29] border border-[#E6CA8A] dark:border-[#4A3B33] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImagePlus className="w-4 h-4 text-[#D4441D] dark:text-[#F6C445]" aria-hidden="true" />
              <span>เพิ่มรูปภาพ</span>
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 text-sm font-medium text-[#615149] dark:text-[#CBBAA9] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#331818] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              title="ล้างรูปภาพทั้งหมด"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>เริ่มใหม่</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-1">
          {sources.map((item) => {
            const isActive = item.id === activeSource.id;
            return (
              <div
                key={item.id}
                className={`relative flex items-center gap-3 pl-2.5 pr-9 py-2 rounded-xl border-2 transition-colors shrink-0 ${
                  isActive
                    ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF5DA] dark:bg-[#35261D]'
                    : 'border-[#EEDEC2] dark:border-[#3A2E28] bg-[#FFFFFF] dark:bg-[#2A221E] hover:border-[#D9BE94] dark:hover:border-[#55443B]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectSource(item.id)}
                  className="flex items-center gap-3 text-left cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-lg checkerboard-surface border border-[#E6D4B8] dark:border-[#44362F] p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <div className="max-w-[140px]">
                    <div className="text-sm font-semibold text-[#251D1A] dark:text-[#FFF7EB] truncate">
                      {item.name}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#7A685E] dark:text-[#A39082]">
                      {item.width}×{item.height}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveSource(item.id)}
                  aria-label={`ลบ ${item.name}`}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#7A685E] dark:text-[#A39082] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Multi-Size Icon Inspection Stage */}
      <section
        aria-label="ตัวอย่างไอคอนหลายขนาด"
        className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl overflow-hidden transition-colors"
      >
        <div className="px-6 py-4 border-b-2 border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
              ตัวอย่างไอคอนจริงตามขนาดต่างๆ
            </h2>
            <p className="text-sm text-[#615149] dark:text-[#CBBAA9] mt-0.5">
              สลับสีพื้นหลังเพื่อตรวจสอบความชัดเจนก่อนดาวน์โหลด
            </p>
          </div>

          {/* Interactive Backdrop Switcher */}
          <div className="flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
            {(
              [
                { id: 'checker', label: 'พื้นโปร่งใส' },
                { id: 'light', label: 'พื้นสว่าง' },
                { id: 'dark', label: 'พื้นมืด' },
              ] as Array<{ id: PreviewBackdrop; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBackdrop(opt.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  backdrop === opt.id
                    ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] font-bold shadow-xs'
                    : 'text-[#615149] dark:text-[#CBBAA9] hover:text-[#251D1A] dark:hover:text-[#FFF7EB]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className={`p-7 sm:p-9 border-b transition-colors ${stageBgClass}`}>
          <div className="flex flex-col md:flex-row items-center md:items-end justify-between gap-8">
            {/* Primary Large Inspection Preview */}
            <div className="flex flex-col items-center gap-3 shrink-0">
              <div className="w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center">
                <img
                  src={heroPreviewUrl}
                  alt="ตัวอย่างไอคอนขนาดใหญ่"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain drop-shadow-xs"
                />
              </div>
              <span className={`text-xs sm:text-sm font-mono tabular-nums ${stageCaptionClass}`}>
                ตัวอย่างขยาย (256×256 px)
              </span>
            </div>

            {/* Actual Pixel-Scale Comparison Strip */}
            <div className="flex-1 w-full">
              <div className="flex flex-wrap items-end justify-center md:justify-end gap-6 sm:gap-7">
                {INSPECTION_SIZES.map((size) => {
                  const url = previewUrlsBySize[size] || heroPreviewUrl;
                  return (
                    <div key={size} className="flex flex-col items-center gap-2.5">
                      <div
                        className="flex items-center justify-center"
                        style={{
                          width: `${Math.min(size, 96)}px`,
                          height: `${Math.min(size, 96)}px`,
                        }}
                      >
                        <img
                          src={url}
                          alt={`ตัวอย่างขนาด ${size}×${size} พิกเซล`}
                          width={Math.min(size, 96)}
                          height={Math.min(size, 96)}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                          style={size <= 32 ? { imageRendering: 'pixelated' } : undefined}
                        />
                      </div>
                      <span
                        className={`text-xs font-mono tabular-nums ${stageCaptionClass}`}
                      >
                        {size}px
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Unboxed Compression Summary Strip */}
        <div className="px-6 py-3.5 bg-[#FFF6E0] dark:bg-[#2A221D] flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-[#615149] dark:text-[#CBBAA9]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
            <span>
              ต้นฉบับ{' '}
              <strong className="font-mono text-[#251D1A] dark:text-[#FFF7EB]">
                {formatBytes(activeSource.originalSize)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              ไฟล์ไอคอนรวม{' '}
              <strong className="font-mono text-[#251D1A] dark:text-[#FFF7EB]">
                {formatBytes(totalOutBytes)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>ทั้งหมด {activeOutputs.length} ไฟล์</span>
          </div>

          {overallSavings > 0 && (
            <div className="font-bold text-[#177A4D] dark:text-[#5EE09E] tabular-nums">
              ระบบบีบอัดอัตโนมัติช่วยลดขนาดไฟล์ลง {overallSavings}%
            </div>
          )}
        </div>
      </section>

      {/* Output Files Table */}
      <OutputFilesTable files={activeOutputs} isProcessing={isProcessing} />
    </div>
  );
}

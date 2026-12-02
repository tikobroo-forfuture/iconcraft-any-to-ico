import { useState, type DragEvent } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { SAMPLE_ASSETS, SampleAsset } from '../utils/sampleIcons';

interface StudioEmptyPromptProps {
  title: string;
  description: string;
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
}

export function StudioEmptyPrompt({
  title,
  description,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
}: StudioEmptyPromptProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);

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

  const handleSample = async (sample: SampleAsset) => {
    setLoadingId(sample.id);
    try {
      await onLoadSample(sample);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-3xl border-2 p-8 sm:p-10 transition-colors ${
        isDragging
          ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF2D2] dark:bg-[#33241C]'
          : 'border-[#251D1A] dark:border-[#4A3B33] bg-[#FFFFFF] dark:bg-[#221C19] shadow-[5px_5px_0_#F2C96B] dark:shadow-[5px_5px_0_#0D0A09]'
      }`}
    >
      <div className="max-w-2xl mx-auto text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#FFF5DA] dark:bg-[#2B221D] border-2 border-[#251D1A] dark:border-[#F6C445]/60 text-[#D4441D] dark:text-[#F6C445] shadow-[3px_3px_0_#F6C445] dark:shadow-[3px_3px_0_#0D0A09] flex items-center justify-center mx-auto mb-4">
          <Upload className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-2xl font-bold text-[#251D1A] dark:text-[#FFF7EB] text-balance">
          {title}
        </h2>
        <p className="mt-2 text-sm sm:text-base text-[#615149] dark:text-[#CBBAA9] leading-relaxed">
          {description}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex items-center gap-2 h-12 px-6 text-sm sm:text-[15px] font-semibold text-white bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-2 border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[3px_3px_0_#251D1A] dark:shadow-[3px_3px_0_#0A0706] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none rounded-xl transition-all cursor-pointer whitespace-nowrap"
          >
            <ImagePlus className="w-4 h-4" aria-hidden="true" />
            <span>เลือกรูปภาพจากเครื่อง</span>
          </button>
        </div>

        <p className="mt-3 text-xs text-[#7A685E] dark:text-[#A39082]">
          ลากไฟล์มาวางในกรอบนี้ หรือกด Ctrl+V เพื่อวางรูปภาพจากคลิปบอร์ดได้ทันที
        </p>
      </div>

      <div className="mt-8 pt-6 border-t border-[#F0E2C8] dark:border-[#362B25]">
        <p className="text-xs font-semibold text-[#7A685E] dark:text-[#A39082] text-center mb-3">
          หรือคลิกทดลองด้วยภาพตัวอย่างทันที
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto">
          {SAMPLE_ASSETS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={loadingId === sample.id}
              onClick={() => handleSample(sample)}
              className="flex items-center gap-3 p-3 rounded-xl bg-[#FFFDF8] dark:bg-[#2A221E] border border-[#E6D4B8] dark:border-[#3E312A] hover:border-[#D4441D] dark:hover:border-[#F6C445] transition-colors text-left cursor-pointer"
            >
              <img
                src={sample.imageUrl}
                alt={sample.label}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-lg object-cover border border-[#251D1A]/15 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] truncate">
                  {sample.label}
                </div>
                <div className="text-xs text-[#12829A] dark:text-[#4FD3E5] font-medium">
                  {loadingId === sample.id ? 'กำลังเปิด...' : 'ทดลองใช้ภาพนี้ →'}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

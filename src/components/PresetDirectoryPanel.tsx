import { ArrowRight, Check } from 'lucide-react';
import { PresetId } from '../types/icon';
import { FORMAT_LABELS, PRESET_DEFINITIONS } from '../utils/iconEngine';

interface PresetDirectoryPanelProps {
  activePreset: PresetId;
  onSelectPreset: (presetId: PresetId) => void;
}

export function PresetDirectoryPanel({
  activePreset,
  onSelectPreset,
}: PresetDirectoryPanelProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#251D1A] dark:text-[#FFF7EB] tracking-tight">
          ชุดตั้งค่าไอคอนตามอุปกรณ์และแพลตฟอร์ม
        </h1>
        <p className="text-sm sm:text-base text-[#615149] dark:text-[#CBBAA9] mt-1">
          ไม่จำเป็นต้องจำขนาดพิกเซลเอง เลือกชุดมาตรฐานด้านล่างแล้วระบบจะปรับขนาดและฟอร์แมตให้อัตโนมัติ
        </p>
      </div>

      <div className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl divide-y divide-[#F0E2C8] dark:divide-[#362B25] overflow-hidden transition-colors">
        {PRESET_DEFINITIONS.map((preset) => {
          const isSelected = activePreset === preset.id;
          return (
            <div
              key={preset.id}
              className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 hover:bg-[#FFFBF0] dark:hover:bg-[#2A221E] transition-colors"
            >
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                    {preset.label}
                  </h2>
                  {isSelected && (
                    <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#12829A] dark:text-[#4FD3E5]">
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>กำลังใช้งานอยู่</span>
                    </span>
                  )}
                </div>
                <p className="text-sm sm:text-[15px] text-[#615149] dark:text-[#CBBAA9]">
                  {preset.shortDesc}
                </p>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#7A685E] dark:text-[#A39082] pt-0.5">
                  <span>
                    รูปแบบ:{' '}
                    <strong className="font-semibold text-[#251D1A] dark:text-[#FFF7EB]">
                      {preset.formats.map((f) => FORMAT_LABELS[f]).join(', ')}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    ขนาด: {preset.sizes.join(', ')} px
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>เหมาะสำหรับ: {preset.recommendedFor}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className={`inline-flex items-center justify-center gap-2 h-11 px-5 text-sm font-semibold rounded-xl border-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-[#251D1A] dark:bg-[#3A2D26] border-[#251D1A] dark:border-[#55443B] text-[#FFF7EB] hover:bg-[#3B2E29]'
                    : 'bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[2px_2px_0_#251D1A] text-white'
                }`}
              >
                <span>{isSelected ? 'กลับไปหน้าแปลงไฟล์' : 'ใช้งานชุดตั้งค่านี้'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

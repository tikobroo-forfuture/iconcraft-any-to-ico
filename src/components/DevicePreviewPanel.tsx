import { Globe, Monitor, Smartphone } from 'lucide-react';
import { SourceImageItem } from '../types/icon';

interface DevicePreviewPanelProps {
  source: SourceImageItem | null;
  previewUrlsBySize: Record<number, string>;
  onUploadClick: () => void;
}

export function DevicePreviewPanel({
  source,
  previewUrlsBySize,
  onUploadClick,
}: DevicePreviewPanelProps) {
  if (!source) {
    return (
      <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl p-10 sm:p-12 text-center transition-colors">
        <h2 className="text-lg font-bold text-[#251D1A] dark:text-[#FFF7EB]">
          ยังไม่มีรูปภาพสำหรับดูตัวอย่างบนอุปกรณ์
        </h2>
        <p className="text-sm sm:text-base text-[#615149] dark:text-[#CBBAA9] mt-2 max-w-md mx-auto leading-relaxed">
          เลือกรูปภาพจากเครื่องของคุณหรือกดเลือกรูปตัวอย่าง เพื่อดูว่าไอคอนจะสวยคมชัดแค่ไหนบนแท็บเบราว์เซอร์, Windows, Mac และหน้าจอมือถือ
        </p>
        <button
          type="button"
          onClick={onUploadClick}
          className="mt-6 h-11 px-6 text-sm font-semibold text-white bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-2 border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[2px_2px_0_#251D1A] rounded-xl transition-all cursor-pointer"
        >
          เลือกรูปภาพเลย
        </button>
      </section>
    );
  }

  const icon16 = previewUrlsBySize[16] || previewUrlsBySize[32] || source.previewUrl;
  const icon32 = previewUrlsBySize[32] || previewUrlsBySize[48] || source.previewUrl;
  const icon64 = previewUrlsBySize[64] || previewUrlsBySize[128] || source.previewUrl;
  const icon180 =
    previewUrlsBySize[180] ||
    previewUrlsBySize[192] ||
    previewUrlsBySize[256] ||
    source.previewUrl;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#251D1A] dark:text-[#FFF7EB] tracking-tight">
          ตัวอย่างการแสดงผลจริงบนอุปกรณ์
        </h1>
        <p className="text-sm sm:text-base text-[#615149] dark:text-[#CBBAA9] mt-1">
          ตรวจสอบความคมชัดและสีสันของ{' '}
          <span className="font-mono font-semibold text-[#251D1A] dark:text-[#FFF7EB]">
            {source.name}
          </span>{' '}
          ในสภาพแวดล้อมการใช้งานจริง
        </p>
      </div>

      {/* 1. Browser Tabs */}
      <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#E6D4B8] dark:border-[#3E312A] rounded-2xl p-6 space-y-5 transition-colors">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            <Globe className="w-5 h-5 text-[#D4441D] dark:text-[#FF855E]" aria-hidden="true" />
            <span>แท็บเบราว์เซอร์ (Favicon 16×16 px)</span>
          </div>
          <span className="text-xs sm:text-sm text-[#7A685E] dark:text-[#A39082]">
            โหมดสว่าง · โหมดมืด
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Light Chrome Tab */}
          <div className="rounded-xl border-2 border-[#EEDEC2] dark:border-[#44362F] overflow-hidden">
            <div className="bg-[#F5E6C8] px-3 pt-3 flex items-end gap-1.5">
              <div className="bg-[#FFFFFF] rounded-t-xl px-3.5 py-2.5 flex items-center gap-2 min-w-[200px] border-t border-x border-[#EEDEC2]">
                <img
                  src={icon16}
                  alt="ไอคอนบนแท็บโหมดสว่าง"
                  width={16}
                  height={16}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 object-contain shrink-0"
                />
                <span className="text-xs font-medium text-[#251D1A] truncate">
                  {source.baseName} — หน้าหลัก
                </span>
              </div>
              <div className="px-3 py-2.5 text-xs text-[#7A685E] truncate">แท็บใหม่</div>
            </div>
            <div className="bg-[#FFFFFF] px-4 py-3 border-t border-[#F5EBDA] flex items-center gap-2">
              <div className="flex-1 bg-[#FFF9ED] rounded-lg px-3 py-1.5 text-xs font-mono text-[#615149] truncate">
                https://{source.baseName.toLowerCase()}.app
              </div>
            </div>
          </div>

          {/* Dark Chrome Tab */}
          <div className="rounded-xl border-2 border-[#3E312A] overflow-hidden">
            <div className="bg-[#14100E] px-3 pt-3 flex items-end gap-1.5">
              <div className="bg-[#27201C] rounded-t-xl px-3.5 py-2.5 flex items-center gap-2 min-w-[200px] border-t border-x border-[#3E312A]">
                <img
                  src={icon16}
                  alt="ไอคอนบนแท็บโหมดมืด"
                  width={16}
                  height={16}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 object-contain shrink-0"
                />
                <span className="text-xs font-medium text-[#FFF7EB] truncate">
                  {source.baseName} — หน้าหลัก
                </span>
              </div>
              <div className="px-3 py-2.5 text-xs text-[#A39082] truncate">แท็บใหม่</div>
            </div>
            <div className="bg-[#27201C] px-4 py-3 border-t border-[#3E312A] flex items-center gap-2">
              <div className="flex-1 bg-[#1A1412] rounded-lg px-3 py-1.5 text-xs font-mono text-[#CBBAA9] truncate">
                https://{source.baseName.toLowerCase()}.app
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Desktop OS */}
      <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#E6D4B8] dark:border-[#3E312A] rounded-2xl p-6 space-y-5 transition-colors">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            <Monitor className="w-5 h-5 text-[#12829A] dark:text-[#4FD3E5]" aria-hidden="true" />
            <span>หน้าจอคอมพิวเตอร์ (Windows ICO & macOS ICNS)</span>
          </div>
          <span className="text-xs sm:text-sm text-[#7A685E] dark:text-[#A39082] font-mono">
            32px · 64px
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Windows Taskbar */}
          <div className="rounded-xl border-2 border-[#EEDEC2] dark:border-[#44362F] bg-[#FFF4D6] p-5 flex flex-col justify-between min-h-[150px]">
            <span className="text-xs sm:text-sm font-medium text-[#615149]">
              Windows Taskbar (32×32)
            </span>
            <div className="mt-6 bg-[#FFFFFF]/95 border border-[#E6D4B8] rounded-xl px-4 py-2.5 flex items-center justify-center gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-[#F0E2C8]" />
              <div className="w-8 h-8 rounded-lg bg-[#F0E2C8]" />
              <div className="p-1.5 rounded-lg bg-[#DFF5F8] border border-[#8FD9E3]">
                <img
                  src={icon32}
                  alt="Windows Taskbar Icon"
                  width={28}
                  height={28}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 object-contain"
                />
                <span className="block w-3.5 h-0.5 bg-[#D4441D] rounded-full mx-auto mt-1" />
              </div>
              <div className="w-8 h-8 rounded-lg bg-[#F0E2C8]" />
            </div>
          </div>

          {/* macOS Dock */}
          <div className="rounded-xl border-2 border-[#3E312A] bg-[#181311] p-5 flex flex-col justify-between min-h-[150px]">
            <span className="text-xs sm:text-sm font-medium text-[#CBBAA9]">
              macOS Dock (64×64)
            </span>
            <div className="mt-4 bg-white/10 border border-white/15 rounded-2xl px-4 py-2.5 flex items-center justify-center gap-4 backdrop-blur-sm">
              <div className="w-11 h-11 rounded-xl bg-[#382D27]" />
              <div className="flex flex-col items-center gap-1">
                <img
                  src={icon64}
                  alt="macOS Dock Icon"
                  width={48}
                  height={48}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 object-contain drop-shadow-md"
                />
                <span className="w-1 h-1 rounded-full bg-[#F6C445]" />
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#382D27]" />
            </div>
          </div>
        </div>
      </section>

      {/* 3. Mobile Home Screen */}
      <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#E6D4B8] dark:border-[#3E312A] rounded-2xl p-6 space-y-5 transition-colors">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            <Smartphone className="w-5 h-5 text-[#177A4D] dark:text-[#5EE09E]" aria-hidden="true" />
            <span>หน้าจอโฮมมือถือ (iOS & Android)</span>
          </div>
          <span className="text-xs sm:text-sm text-[#7A685E] dark:text-[#A39082]">
            180px · 192px
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-xl border-2 border-[#EEDEC2] dark:border-[#44362F] bg-[#FFF8E6] p-6 flex items-center justify-center gap-10">
            <div className="flex flex-col items-center gap-2">
              <div className="w-16 h-16 rounded-[16px] overflow-hidden shadow-xs border border-[#E6D4B8] bg-white flex items-center justify-center">
                <img
                  src={icon180}
                  alt="iOS App Icon"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="text-xs sm:text-sm font-medium text-[#251D1A] max-w-[90px] truncate">
                {source.baseName}
              </span>
              <span className="text-xs text-[#7A685E]">iOS มุมโค้ง</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <div className="w-16 h-16 rounded-full overflow-hidden shadow-xs border border-[#E6D4B8] bg-white flex items-center justify-center">
                <img
                  src={icon180}
                  alt="Android Circle Icon"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="text-xs sm:text-sm font-medium text-[#251D1A] max-w-[90px] truncate">
                {source.baseName}
              </span>
              <span className="text-xs text-[#7A685E]">Android วงกลม</span>
            </div>
          </div>

          <div className="rounded-xl border-2 border-[#3E312A] bg-[#181311] p-6 flex items-center justify-center gap-10">
            <div className="flex flex-col items-center gap-2">
              <div className="w-16 h-16 rounded-[16px] overflow-hidden border border-[#44362F] bg-[#27201C] flex items-center justify-center">
                <img
                  src={icon180}
                  alt="Dark iOS App Icon"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="text-xs sm:text-sm font-medium text-[#FFF7EB] max-w-[90px] truncate">
                {source.baseName}
              </span>
              <span className="text-xs text-[#A39082]">พื้นมืด (iOS)</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <div className="w-16 h-16 rounded-full overflow-hidden border border-[#44362F] bg-[#27201C] flex items-center justify-center">
                <img
                  src={icon180}
                  alt="Dark Android Icon"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="text-xs sm:text-sm font-medium text-[#FFF7EB] max-w-[90px] truncate">
                {source.baseName}
              </span>
              <span className="text-xs text-[#A39082]">พื้นมืด (Android)</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

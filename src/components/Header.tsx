import { Download, Moon, Sun, Upload } from 'lucide-react';
import { ActiveSection } from '../types/icon';

interface HeaderProps {
  activeSection: ActiveSection;
  onSelectSection: (section: ActiveSection) => void;
  hasOutputs: boolean;
  isExporting: boolean;
  onUploadClick: () => void;
  onDownloadAll: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveSection; label: string }> = [
  { id: 'converter', label: 'ไอคอน' },
  { id: 'universal', label: 'แปลงไฟล์' },
  { id: 'upscaler', label: 'อัปสเกล' },
  { id: 'lab', label: 'สตูดิโอภาพ' },
  { id: 'creative', label: 'AI สไตล์' },
];

export function Header({
  activeSection,
  onSelectSection,
  hasOutputs,
  isExporting,
  onUploadClick,
  onDownloadAll,
  theme,
  onToggleTheme,
}: HeaderProps) {
  const isDark = theme === 'dark';

  return (
    <header className="sticky top-0 z-30 bg-[#FFFDF8]/95 dark:bg-[#1E1815]/95 backdrop-blur-md border-b-2 border-[#251D1A]/15 dark:border-[#44362F] transition-colors">
      {/* Classic 70s 4-color retro accent hairline */}
      <div className="h-1.5 w-full retro-stripe-bar" aria-hidden="true" />

      <div className="max-w-[1340px] mx-auto px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('converter')}
          className="font-[var(--font-display)] text-xl font-bold tracking-tight text-[#251D1A] dark:text-[#FFF7EB] hover:text-[#D4441D] dark:hover:text-[#FF855E] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4441D] dark:focus-visible:ring-[#F6C445] rounded-md px-1"
        >
          IconCraft
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="เมนูหลัก"
          className="hidden md:flex items-center gap-8 text-[15px] font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4441D] dark:focus-visible:ring-[#F6C445] rounded ${
                  isActive
                    ? 'text-[#D4441D] dark:text-[#F6C445] font-bold'
                    : 'text-[#615149] dark:text-[#CBBAA9] hover:text-[#251D1A] dark:hover:text-[#FFF7EB]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[16px] h-[3px] rounded-full bg-[#D4441D] dark:bg-[#F6C445]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Toggle + Vibrant Retro Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'เปลี่ยนเป็นโหมดสีสว่าง' : 'เปลี่ยนเป็นโหมดสีมืด'}
            title={isDark ? 'โหมดสีสว่างสดใส' : 'โหมดสีมืดวินเทจ'}
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border-2 border-[#E6D3B3] dark:border-[#44362F] bg-[#FFF4D6] dark:bg-[#2A221E] text-[#6B4A14] dark:text-[#F6C445] hover:border-[#D4441D] dark:hover:border-[#F6C445] hover:text-[#D4441D] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4441D] dark:focus-visible:ring-[#F6C445]"
          >
            {isDark ? (
              <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          {hasOutputs ? (
            <button
              type="button"
              onClick={onDownloadAll}
              disabled={isExporting}
              className="inline-flex items-center gap-2 h-11 px-5 text-sm font-semibold text-white bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-2 border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[2px_2px_0_#251D1A] dark:shadow-[2px_2px_0_#0A0706] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4441D] dark:focus-visible:ring-[#F6C445] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1E1815]"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isExporting ? 'กำลังเตรียมไฟล์...' : 'ดาวน์โหลดทั้งหมด'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex items-center gap-2 h-11 px-5 text-sm font-semibold text-white bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-2 border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[2px_2px_0_#251D1A] dark:shadow-[2px_2px_0_#0A0706] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4441D] dark:focus-visible:ring-[#F6C445] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1E1815]"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>เลือกรูปภาพ</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile navigation strip */}
      <div className="md:hidden border-t border-[#F0E2C8] dark:border-[#332823] px-4 overflow-x-auto bg-[#FFFDF8] dark:bg-[#1E1815]">
        <div className="flex items-center gap-6 h-11">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-2.5 border-b-2 transition-colors ${
                  isActive
                    ? 'border-[#D4441D] dark:border-[#F6C445] text-[#D4441D] dark:text-[#F6C445] font-bold'
                    : 'border-transparent text-[#615149] dark:text-[#CBBAA9]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}

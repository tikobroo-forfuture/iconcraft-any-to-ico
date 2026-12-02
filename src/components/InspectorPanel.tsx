import { useState } from 'react';
import { ChevronDown, ChevronUp, Download, Plus, RotateCcw } from 'lucide-react';
import {
  CompressionMode,
  ConversionSettings,
  FitMode,
  OutputFormat,
  PresetId,
} from '../types/icon';
import {
  DEFAULT_SETTINGS,
  FORMAT_LABELS,
  PRESET_DEFINITIONS,
  STANDARD_SIZES,
  formatBytes,
} from '../utils/iconEngine';

interface InspectorPanelProps {
  settings: ConversionSettings;
  onChange: (next: ConversionSettings) => void;
  onApplyPreset: (presetId: PresetId) => void;
  totalOutputCount: number;
  totalOutputBytes: number;
  averageSavingsPercent: number;
  isProcessing: boolean;
  isExporting: boolean;
  hasSources: boolean;
  singleDirectDownloadName: string | null;
  onDownload: () => void;
}

const ALL_FORMATS: OutputFormat[] = ['ico', 'icns', 'png', 'webp', 'svg'];

const FRIENDLY_PRESET_SUBTITLES: Record<PresetId, string> = {
  'web-favicon': 'ICO + PNG สำหรับแท็บเว็บ',
  'windows-ico': 'ไฟล์ .ico หลายขนาดในไฟล์เดียว',
  'macos-icns': 'ไฟล์ .icns ความละเอียดสูง',
  'pwa-mobile': 'PNG + WebP สำหรับ iOS/Android',
  custom: 'เลือกขนาดและฟอร์แมตเอง',
};

const BG_SWATCHES = [
  { value: 'transparent', label: 'โปร่งใส' },
  { value: '#fff9ed', label: 'ครีมเรโทร' },
  { value: '#f6c445', label: 'เหลืองสด' },
  { value: '#1fa6b8', label: 'ฟ้าเทอร์ควอยซ์' },
  { value: '#e04e26', label: 'ส้มเรโทร' },
];

const QUICK_SHAPES = [
  { value: 0, label: 'สี่เหลี่ยมเดิม', radiusClass: 'rounded-none' },
  { value: 22, label: 'มุมโค้งมน', radiusClass: 'rounded-md' },
  { value: 50, label: 'วงกลม', radiusClass: 'rounded-full' },
];

export function InspectorPanel({
  settings,
  onChange,
  onApplyPreset,
  totalOutputCount,
  totalOutputBytes,
  averageSavingsPercent,
  isProcessing,
  isExporting,
  hasSources,
  singleDirectDownloadName,
  onDownload,
}: InspectorPanelProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [customSizeError, setCustomSizeError] = useState('');

  const toggleFormat = (fmt: OutputFormat) => {
    const exists = settings.formats.includes(fmt);
    if (exists && settings.formats.length === 1) return;
    const formats = exists
      ? settings.formats.filter((f) => f !== fmt)
      : [...settings.formats, fmt];
    onChange({ ...settings, preset: 'custom', formats });
  };

  const toggleSize = (size: number) => {
    const exists = settings.sizes.includes(size);
    if (exists && settings.sizes.length === 1) return;
    const sizes = exists
      ? settings.sizes.filter((s) => s !== size)
      : [...settings.sizes, size].sort((a, b) => a - b);
    onChange({ ...settings, preset: 'custom', sizes });
  };

  const handleAddCustomSize = () => {
    const parsed = parseInt(customSizeInput.trim(), 10);
    if (Number.isNaN(parsed) || parsed < 16 || parsed > 1024) {
      setCustomSizeError('กรุณาระบุขนาดระหว่าง 16 ถึง 1024 px');
      return;
    }
    setCustomSizeError('');
    if (!settings.sizes.includes(parsed)) {
      onChange({
        ...settings,
        preset: 'custom',
        sizes: [...settings.sizes, parsed].sort((a, b) => a - b),
      });
    }
    setCustomSizeInput('');
  };

  const customAddedSizes = settings.sizes.filter((s) => !STANDARD_SIZES.includes(s));

  const compressionDescription =
    !settings.autoCompress
      ? 'ปิดการบีบอัดเพิ่มเติม บันทึกไฟล์ขนาดมาตรฐานปกติ'
      : settings.compressionMode === 'maximum'
        ? 'บีบอัดให้ไฟล์เล็กที่สุด เหมาะสำหรับเว็บที่ต้องการโหลดเร็วพิเศษ'
        : settings.compressionMode === 'lossless'
          ? 'คงความละเอียดสีต้นฉบับครบ 100% พร้อมบีบอัดแบบไม่เสียคุณภาพ'
          : 'แนะนำสำหรับทุกคน — ลดขนาดไฟล์ลงมากโดยที่ภาพยังคมชัดเหมือนเดิม';

  return (
    <aside
      aria-label="แผงปรับแต่งและดาวน์โหลดไอคอน"
      className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#1FA6B8] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl divide-y divide-[#F0E2C8] dark:divide-[#362B25] h-fit lg:sticky lg:top-24 transition-colors"
    >
      {/* Step 1: Plain-language usage goal presets */}
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <h2 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            1. ต้องการนำไปใช้กับอะไร?
          </h2>
          <button
            type="button"
            onClick={() => onChange(DEFAULT_SETTINGS)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#615149] dark:text-[#CBBAA9] hover:text-[#D4441D] dark:hover:text-[#F6C445] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="กลับไปใช้ค่าเริ่มต้น"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ค่าเริ่มต้น</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {PRESET_DEFINITIONS.filter((p) => p.id !== 'custom').map((preset) => {
            const active = settings.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.id)}
                className={`p-3 text-left rounded-xl border-2 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FFF0C2] dark:bg-[#3D2C1D] text-[#251D1A] dark:text-[#FFE596] border-[#D4441D] dark:border-[#F6C445]'
                    : 'bg-[#FFFBF2] dark:bg-[#2A221E] text-[#251D1A] dark:text-[#FFF7EB] border-[#EEDEC2] dark:border-[#3A2E28] hover:border-[#D9BE94] dark:hover:border-[#55443B]'
                }`}
              >
                <div className="text-sm font-bold leading-snug truncate">
                  {preset.label}
                </div>
                <div
                  className={`text-xs mt-0.5 truncate ${
                    active
                      ? 'text-[#A63314] dark:text-[#F6C445]'
                      : 'text-[#615149] dark:text-[#B9A798]'
                  }`}
                >
                  {FRIENDLY_PRESET_SUBTITLES[preset.id]}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Simple Shape & Retro Background Swatches */}
      <div className="p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
          2. รูปทรงและสีพื้นหลัง
        </h2>

        {/* Friendly 3-button shape selector */}
        <div>
          <span className="block text-sm font-medium text-[#615149] dark:text-[#CBBAA9] mb-2">
            รูปทรงขอบไอคอน
          </span>
          <div className="grid grid-cols-3 gap-2">
            {QUICK_SHAPES.map((shape) => {
              const active =
                shape.value === 0
                  ? settings.borderRadiusPercent < 10
                  : shape.value === 50
                    ? settings.borderRadiusPercent >= 45
                    : settings.borderRadiusPercent >= 10 && settings.borderRadiusPercent < 45;
              return (
                <button
                  key={shape.value}
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, borderRadiusPercent: shape.value })
                  }
                  className={`flex flex-col items-center justify-center gap-2 py-3 px-2 rounded-xl border-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#DFF5F8] dark:bg-[#19353B] border-[#12829A] dark:border-[#4FD3E5] text-[#0E5D6F] dark:text-[#9CEBF5] font-bold'
                      : 'bg-[#FFFFFF] dark:bg-[#2A221E] border-[#EEDEC2] dark:border-[#3A2E28] text-[#615149] dark:text-[#CBBAA9] hover:border-[#D9BE94] dark:hover:border-[#55443B] hover:text-[#251D1A] dark:hover:text-[#FFF7EB]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-6 h-6 border-2 ${shape.radiusClass} ${
                      active
                        ? 'border-[#12829A] dark:border-[#4FD3E5] bg-[#1FA6B8]/20'
                        : 'border-[#8A776C] dark:border-[#8C7A6E] bg-[#FFF4D6] dark:bg-[#342A24]'
                    }`}
                  />
                  <span>{shape.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Friendly Retro Background Swatches */}
        <div>
          <span className="block text-sm font-medium text-[#615149] dark:text-[#CBBAA9] mb-2">
            พื้นหลังไอคอน
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {BG_SWATCHES.map((swatch) => {
              const active = settings.backgroundColor === swatch.value;
              return (
                <button
                  key={swatch.value}
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, backgroundColor: swatch.value })
                  }
                  className={`inline-flex items-center gap-2 h-10 px-3 text-sm rounded-xl border-2 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF0C2] dark:bg-[#3D2C1D] text-[#251D1A] dark:text-[#FFE596] font-bold'
                      : 'border-[#EEDEC2] dark:border-[#3A2E28] bg-[#FFFFFF] dark:bg-[#2A221E] text-[#615149] dark:text-[#CBBAA9] hover:border-[#D9BE94] dark:hover:border-[#55443B]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-4 h-4 rounded-sm border border-[#251D1A]/30 dark:border-[#8C7A6E] shrink-0 ${
                      swatch.value === 'transparent' ? 'checkerboard-surface' : ''
                    }`}
                    style={
                      swatch.value === 'transparent'
                        ? undefined
                        : { backgroundColor: swatch.value }
                    }
                  />
                  <span>{swatch.label}</span>
                </button>
              );
            })}
            <label
              title="เลือกสีพื้นหลังตามต้องการ"
              className="inline-flex items-center gap-2 h-10 px-3 text-sm rounded-xl border-2 border-[#EEDEC2] dark:border-[#3A2E28] bg-[#FFFFFF] dark:bg-[#2A221E] text-[#615149] dark:text-[#CBBAA9] hover:border-[#D9BE94] dark:hover:border-[#55443B] cursor-pointer whitespace-nowrap"
            >
              <input
                type="color"
                value={
                  settings.backgroundColor === 'transparent'
                    ? '#fff9ed'
                    : settings.backgroundColor
                }
                onChange={(e) =>
                  onChange({ ...settings, backgroundColor: e.target.value })
                }
                className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
              />
              <span>เลือกสีอื่น</span>
            </label>
          </div>
        </div>
      </div>

      {/* Step 3: Automatic Compression */}
      <div className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
              3. บีบอัดไฟล์อัตโนมัติ
            </h2>
            <p className="text-sm text-[#615149] dark:text-[#CBBAA9] mt-0.5">
              ทำให้ไฟล์เบา โหลดไว แต่ภาพยังคมชัด
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoCompress}
            onClick={() =>
              onChange({ ...settings, autoCompress: !settings.autoCompress })
            }
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4441D] dark:focus-visible:ring-[#F6C445] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#221C19] ${
              settings.autoCompress
                ? 'bg-[#177A4D] dark:bg-[#2EA670]'
                : 'bg-[#DFD0B8] dark:bg-[#44362F]'
            }`}
          >
            <span className="sr-only">เปิดการบีบอัดไฟล์อัตโนมัติ</span>
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                settings.autoCompress ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {settings.autoCompress && (
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
            {(
              [
                { id: 'balanced', label: 'สมดุล' },
                { id: 'maximum', label: 'ไฟล์เล็กสุด' },
                { id: 'lossless', label: 'คมชัด 100%' },
              ] as Array<{ id: CompressionMode; label: string }>
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChange({ ...settings, compressionMode: mode.id })}
                className={`py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  settings.compressionMode === mode.id
                    ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] font-bold shadow-xs'
                    : 'text-[#615149] dark:text-[#CBBAA9] hover:text-[#251D1A] dark:hover:text-[#FFF7EB]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        )}

        <p className="text-xs sm:text-sm text-[#615149] dark:text-[#CBBAA9] leading-relaxed">
          {compressionDescription}
        </p>
      </div>

      {/* Expandable Pro Settings Accordion */}
      <div className="bg-[#FFFBF2] dark:bg-[#1D1714]">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FFF3D6] dark:hover:bg-[#271F1B] transition-colors cursor-pointer"
        >
          <div>
            <span className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
              ตั้งค่าขั้นสูง (ฟอร์แมต ขนาดพิกเซล และระยะขอบ)
            </span>
            <span className="block text-xs text-[#7A685E] dark:text-[#A39082] mt-0.5 font-mono tabular-nums">
              {settings.formats.map((f) => FORMAT_LABELS[f]).join(', ')} · {settings.sizes.length} ขนาด
            </span>
          </div>
          {showAdvanced ? (
            <ChevronUp className="w-5 h-5 text-[#615149] dark:text-[#CBBAA9] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#615149] dark:text-[#CBBAA9] shrink-0" aria-hidden="true" />
          )}
        </button>

        {showAdvanced && (
          <div className="px-5 sm:px-6 pb-6 pt-3 space-y-6 border-t border-[#F0E2C8] dark:border-[#362B25]">
            {/* Output Formats */}
            <div>
              <div className="flex items-baseline justify-between mb-2.5">
                <span className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                  รูปแบบไฟล์ที่ต้องการ
                </span>
                <span className="text-xs text-[#7A685E] dark:text-[#A39082] font-mono tabular-nums">
                  เลือก {settings.formats.length} รูปแบบ
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {ALL_FORMATS.map((fmt) => {
                  const active = settings.formats.includes(fmt);
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => toggleFormat(fmt)}
                      aria-pressed={active}
                      className={`h-10 text-xs font-bold rounded-lg border-2 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#251D1A] dark:bg-[#E0522A] text-[#FFF7EB] border-[#251D1A] dark:border-[#E0522A]'
                          : 'bg-[#FFFFFF] dark:bg-[#2A221E] text-[#615149] dark:text-[#CBBAA9] border-[#E6D4B8] dark:border-[#3E312A] hover:border-[#D4441D] dark:hover:border-[#F6C445]'
                      }`}
                    >
                      {FORMAT_LABELS[fmt]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pixel Sizes Grid */}
            <div>
              <div className="flex items-baseline justify-between mb-2.5">
                <span className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                  ขนาดพิกเซล (px)
                </span>
                <span className="text-xs text-[#7A685E] dark:text-[#A39082] font-mono tabular-nums">
                  {settings.sizes.length} ขนาด
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[...STANDARD_SIZES, ...customAddedSizes]
                  .sort((a, b) => a - b)
                  .map((size) => {
                    const active = settings.sizes.includes(size);
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => toggleSize(size)}
                        aria-pressed={active}
                        className={`h-9 px-2 text-xs font-mono tabular-nums rounded-lg border-2 transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#DFF5F8] dark:bg-[#19353B] text-[#0E5D6F] dark:text-[#9CEBF5] border-[#12829A] dark:border-[#4FD3E5] font-bold'
                            : 'bg-[#FFFFFF] dark:bg-[#2A221E] text-[#615149] dark:text-[#CBBAA9] border-[#E6D4B8] dark:border-[#3E312A] hover:border-[#12829A] dark:hover:border-[#4FD3E5]'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
              </div>

              <div className="mt-3 flex items-center gap-2">
                <input
                  type="number"
                  min={16}
                  max={1024}
                  placeholder="เพิ่มขนาดเอง (16–1024)"
                  value={customSizeInput}
                  onChange={(e) => {
                    setCustomSizeInput(e.target.value);
                    if (customSizeError) setCustomSizeError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddCustomSize();
                  }}
                  className="flex-1 min-w-0 h-10 px-3 text-sm font-mono tabular-nums bg-[#FFFFFF] dark:bg-[#2A221E] border-2 border-[#E6D4B8] dark:border-[#44362F] rounded-xl text-[#251D1A] dark:text-[#FFF7EB] placeholder:text-[#968376] dark:placeholder:text-[#867467] placeholder:font-sans focus:outline-none focus:border-[#D4441D] dark:focus:border-[#F6C445]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSize}
                  className="inline-flex items-center gap-1 h-10 px-3.5 text-sm font-semibold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF0C2] dark:bg-[#3A2D24] hover:bg-[#FFE394] dark:hover:bg-[#49382D] border border-[#E6CA8A] dark:border-[#55443B] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>เพิ่ม</span>
                </button>
              </div>
              {customSizeError && (
                <p className="mt-1.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                  {customSizeError}
                </p>
              )}
            </div>

            {/* Fit mode */}
            <div>
              <span className="block text-sm font-medium text-[#615149] dark:text-[#CBBAA9] mb-2">
                การจัดวางภาพในกรอบ
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
                {(
                  [
                    { id: 'contain', label: 'พอดีกรอบ' },
                    { id: 'cover', label: 'ตัดเต็มกรอบ' },
                    { id: 'fill', label: 'ยืดเต็ม' },
                  ] as Array<{ id: FitMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...settings, fitMode: opt.id })}
                    className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      settings.fitMode === opt.id
                        ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] font-bold shadow-xs'
                        : 'text-[#615149] dark:text-[#CBBAA9] hover:text-[#251D1A] dark:hover:text-[#FFF7EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders: Padding, Radius, Quality */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs sm:text-sm mb-1.5">
                  <label htmlFor="padding-slider" className="font-medium text-[#615149] dark:text-[#CBBAA9]">
                    ระยะขอบภายใน (Padding)
                  </label>
                  <span className="font-mono tabular-nums text-[#251D1A] dark:text-[#FFF7EB] font-bold">
                    {settings.paddingPercent}%
                  </span>
                </div>
                <input
                  id="padding-slider"
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={settings.paddingPercent}
                  onChange={(e) =>
                    onChange({ ...settings, paddingPercent: Number(e.target.value) })
                  }
                  className="w-full accent-[#D4441D] dark:accent-[#F6C445] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs sm:text-sm mb-1.5">
                  <label htmlFor="radius-slider" className="font-medium text-[#615149] dark:text-[#CBBAA9]">
                    ปรับความโค้งมุมละเอียด
                  </label>
                  <span className="font-mono tabular-nums text-[#251D1A] dark:text-[#FFF7EB] font-bold">
                    {settings.borderRadiusPercent}%
                  </span>
                </div>
                <input
                  id="radius-slider"
                  type="range"
                  min={0}
                  max={50}
                  step={1}
                  value={settings.borderRadiusPercent}
                  onChange={(e) =>
                    onChange({ ...settings, borderRadiusPercent: Number(e.target.value) })
                  }
                  className="w-full accent-[#D4441D] dark:accent-[#F6C445] cursor-pointer"
                />
              </div>

              {settings.autoCompress && settings.compressionMode !== 'lossless' && (
                <div>
                  <div className="flex items-center justify-between text-xs sm:text-sm mb-1.5">
                    <label htmlFor="quality-slider" className="font-medium text-[#615149] dark:text-[#CBBAA9]">
                      ระดับคุณภาพการบีบอัด
                    </label>
                    <span className="font-mono tabular-nums text-[#251D1A] dark:text-[#FFF7EB] font-bold">
                      {settings.quality}%
                    </span>
                  </div>
                  <input
                    id="quality-slider"
                    type="range"
                    min={40}
                    max={100}
                    step={2}
                    value={settings.quality}
                    onChange={(e) =>
                      onChange({ ...settings, quality: Number(e.target.value) })
                    }
                    className="w-full accent-[#D4441D] dark:accent-[#F6C445] cursor-pointer"
                  />
                </div>
              )}
            </div>

            {/* Sharpen & Manifest toggles */}
            <div className="space-y-3 pt-1">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.sharpenSmallIcons}
                  onChange={(e) =>
                    onChange({ ...settings, sharpenSmallIcons: e.target.checked })
                  }
                  className="mt-0.5 w-4 h-4 rounded border-[#CBB493] dark:border-[#5C483C] accent-[#D4441D] dark:accent-[#F6C445] cursor-pointer"
                />
                <span className="text-xs sm:text-sm text-[#615149] dark:text-[#CBBAA9] leading-snug">
                  เพิ่มความคมชัดให้ไอคอนขนาดเล็ก (16–48px)
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.includeManifest}
                  onChange={(e) =>
                    onChange({ ...settings, includeManifest: e.target.checked })
                  }
                  className="mt-0.5 w-4 h-4 rounded border-[#CBB493] dark:border-[#5C483C] accent-[#D4441D] dark:accent-[#F6C445] cursor-pointer"
                />
                <span className="text-xs sm:text-sm text-[#615149] dark:text-[#CBBAA9] leading-snug">
                  แนบไฟล์ <code className="font-mono text-[#251D1A] dark:text-[#FFF7EB]">site.webmanifest</code> และโค้ด HTML ใน ZIP
                </span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Primary Download Action Zone */}
      <div className="p-5 sm:p-6 space-y-3.5 bg-[#FFF6E0] dark:bg-[#2A221D] rounded-b-2xl">
        {hasSources && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#615149] dark:text-[#CBBAA9] tabular-nums">
            <span className="font-mono font-semibold text-[#251D1A] dark:text-[#FFF7EB]">
              {totalOutputCount} ไฟล์
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">รวม {formatBytes(totalOutputBytes)}</span>
            {averageSavingsPercent > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#177A4D] dark:text-[#5EE09E] font-bold">
                  ลดขนาด {averageSavingsPercent}%
                </span>
              </>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onDownload}
          disabled={!hasSources || isProcessing || isExporting || totalOutputCount === 0}
          className="w-full h-12 inline-flex items-center justify-center gap-2.5 px-5 text-[15px] font-semibold text-white bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-2 border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[3px_3px_0_#251D1A] dark:shadow-[3px_3px_0_#0A0706] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:bg-[#DFD2BE] dark:disabled:bg-[#342A24] disabled:border-[#C5B398] dark:disabled:border-[#44362F] disabled:shadow-none disabled:text-[#847267] dark:disabled:text-[#78675D] rounded-xl transition-all cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4441D] dark:focus-visible:ring-[#F6C445] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#2A221D]"
        >
          <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {isExporting
              ? 'กำลังสร้างแพ็กเกจ...'
              : isProcessing
                ? 'กำลังแปลงไฟล์ไอคอน...'
                : singleDirectDownloadName
                  ? `ดาวน์โหลด ${singleDirectDownloadName}`
                  : 'ดาวน์โหลดไฟล์ไอคอนทั้งหมด (.zip)'}
          </span>
        </button>
      </div>
    </aside>
  );
}

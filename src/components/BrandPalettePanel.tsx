import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { SourceImageItem } from '../types/icon';
import { SampleAsset } from '../utils/sampleIcons';
import {
  ExtractedSwatch,
  extractBrandPalette,
  generatePaletteCssSnippet,
  generatePaletteTailwindSnippet,
} from '../utils/studioLabEngines';
import { StudioEmptyPrompt } from './StudioEmptyPrompt';

interface BrandPalettePanelProps {
  activeSource: SourceImageItem | null;
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
}

export function BrandPalettePanel({
  activeSource,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
}: BrandPalettePanelProps) {
  const [colorCount, setColorCount] = useState(6);
  const [swatches, setSwatches] = useState<ExtractedSwatch[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [codeTab, setCodeTab] = useState<'css' | 'tailwind'>('css');

  useEffect(() => {
    if (!activeSource) {
      setSwatches([]);
      return;
    }
    let cancelled = false;
    extractBrandPalette(activeSource.previewUrl, colorCount).then((res) => {
      if (!cancelled) setSwatches(res);
    });
    return () => {
      cancelled = true;
    };
  }, [activeSource, colorCount]);

  const handleCopy = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  if (!activeSource) {
    return (
      <StudioEmptyPrompt
        title="ดูดชุดสีจากภาพ & สร้าง Brand Kit อัตโนมัติ"
        description="วิเคราะห์สีเด่นจากโลโก้หรือรูปภาพของคุณ พร้อมค่าคอนทราสต์ WCAG และโค้ด CSS Variables / Tailwind v4 พร้อมคัดลอกไปใช้แต่งเว็บได้ทันที"
        onTriggerUpload={onTriggerUpload}
        onFilesDropped={onFilesDropped}
        onLoadSample={onLoadSample}
      />
    );
  }

  const primary = swatches[0];
  const secondary = swatches[1] || primary;
  const accent = swatches[2] || secondary;
  const codeSnippet =
    codeTab === 'css'
      ? generatePaletteCssSnippet(swatches)
      : generatePaletteTailwindSnippet(swatches);

  return (
    <div className="space-y-6">
      {/* Top Bar: Source thumbnail + Color count selector */}
      <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={activeSource.previewUrl}
              alt={activeSource.name}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-contain checkerboard-surface border border-[#E6D4B8] dark:border-[#44362F] p-1"
            />
            <div>
              <h3 className="text-lg font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                จานสีแบรนด์ที่วิเคราะห์ได้จากภาพ
              </h3>
              <p className="text-xs sm:text-sm text-[#615149] dark:text-[#CBBAA9]">
                คลิกที่การ์ดสีใดก็ได้เพื่อคัดลอกโค้ดสี HEX ไปใช้งานทันที
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#615149] dark:text-[#CBBAA9]">จำนวนสี:</span>
            <div className="flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
              {[5, 6, 8].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setColorCount(n)}
                  className={`px-3 py-1.5 text-xs font-mono font-bold rounded-lg cursor-pointer transition-colors ${
                    colorCount === n
                      ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs'
                      : 'text-[#615149] dark:text-[#CBBAA9]'
                  }`}
                >
                  {n} สี
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Continuous proportional color ratio bar */}
        {swatches.length > 0 && (
          <div className="h-5 w-full rounded-xl overflow-hidden flex border border-[#251D1A]/20">
            {swatches.map((s) => (
              <button
                key={s.hex}
                type="button"
                title={`${s.hex} (${s.percent}%)`}
                onClick={() => handleCopy(s.hex, s.hex)}
                style={{ width: `${s.percent}%`, backgroundColor: s.hex }}
                className="h-full transition-opacity hover:opacity-90 cursor-pointer"
              />
            ))}
          </div>
        )}

        {/* Swatch Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {swatches.map((s) => {
            const isCopied = copiedKey === s.hex;
            const passAA = Math.max(s.contrastOnWhite, s.contrastOnBlack) >= 4.5;
            return (
              <div
                key={s.hex}
                className="rounded-xl border border-[#E6D4B8] dark:border-[#3E312A] bg-[#FFFDF8] dark:bg-[#2A221E] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => handleCopy(s.hex, s.hex)}
                  style={{ backgroundColor: s.hex, color: s.recommendedTextColor }}
                  className="w-full h-24 p-4 flex flex-col justify-between text-left cursor-pointer transition-transform active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between text-xs font-semibold opacity-90">
                    <span>{s.role}</span>
                    <span className="font-mono tabular-nums">{s.percent}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-lg font-bold tracking-wide">{s.hex}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold">
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>คัดลอกแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>คัดลอก</span>
                        </>
                      )}
                    </span>
                  </div>
                </button>

                <div className="p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[#615149] dark:text-[#CBBAA9]">
                    <span className="font-mono">{s.rgb}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(s.rgb, `rgb-${s.hex}`)}
                      className="text-[#12829A] dark:text-[#4FD3E5] font-semibold hover:underline cursor-pointer"
                    >
                      {copiedKey === `rgb-${s.hex}` ? 'แล้ว' : 'RGB'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[#615149] dark:text-[#CBBAA9]">
                    <span className="font-mono">{s.hsl}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(s.hsl, `hsl-${s.hex}`)}
                      className="text-[#12829A] dark:text-[#4FD3E5] font-semibold hover:underline cursor-pointer"
                    >
                      {copiedKey === `hsl-${s.hex}` ? 'แล้ว' : 'HSL'}
                    </button>
                  </div>
                  <div className="pt-1.5 border-t border-[#F0E2C8] dark:border-[#3A2E28] flex items-center justify-between text-[11px] tabular-nums text-[#7A685E] dark:text-[#A39082]">
                    <span>
                      Contrast ขาว {s.contrastOnWhite}:1 · ดำ {s.contrastOnBlack}:1
                    </span>
                    <span className={passAA ? 'font-bold text-[#177A4D] dark:text-[#5EE09E]' : ''}>
                      {passAA ? 'ผ่าน WCAG AA' : 'ใช้กับพื้นตัดสี'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom 2-Col: Live Brand Preview + Ready-to-copy CSS / Tailwind Tokens */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {primary && (
          <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] rounded-2xl p-6 space-y-4">
            <div>
              <h4 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                ตัวอย่างการจับคู่สีบนหน้าเว็บจริง
              </h4>
              <p className="text-xs text-[#615149] dark:text-[#CBBAA9]">
                จำลองการ์ดและปุ่มกดโดยใช้ชุดสีจากภาพของคุณทันที
              </p>
            </div>

            <div
              className="rounded-2xl p-6 border border-[#251D1A]/15 space-y-4"
              style={{
                backgroundColor: primary.hex,
                color: primary.recommendedTextColor,
              }}
            >
              <div className="flex items-center gap-3">
                <img
                  src={activeSource.previewUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl bg-white/90 p-1 object-contain"
                />
                <div>
                  <div className="font-bold text-base leading-tight">
                    {activeSource.baseName} Brand Theme
                  </div>
                  <div className="text-xs opacity-80">ชุดสีพร้อมใช้สำหรับ UI และงานออกแบบ</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <span
                  className="px-4 py-2 rounded-lg text-xs font-bold"
                  style={{
                    backgroundColor: accent.hex,
                    color: accent.recommendedTextColor,
                  }}
                >
                  ปุ่มหลัก (Accent)
                </span>
                <span
                  className="px-4 py-2 rounded-lg text-xs font-bold"
                  style={{
                    backgroundColor: secondary.hex,
                    color: secondary.recommendedTextColor,
                  }}
                >
                  ปุ่มรอง (Secondary)
                </span>
              </div>
            </div>
          </section>
        )}

        <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#F0E2C8] dark:border-[#362B25] flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] rounded-xl">
              <button
                type="button"
                onClick={() => setCodeTab('css')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  codeTab === 'css'
                    ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445]'
                    : 'text-[#615149] dark:text-[#CBBAA9]'
                }`}
              >
                CSS Variables
              </button>
              <button
                type="button"
                onClick={() => setCodeTab('tailwind')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  codeTab === 'tailwind'
                    ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445]'
                    : 'text-[#615149] dark:text-[#CBBAA9]'
                }`}
              >
                Tailwind v4
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleCopy(codeSnippet, 'code-snippet')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF4D6] dark:bg-[#2F2520] border border-[#E5C98B] dark:border-[#4A3B33] text-xs font-bold cursor-pointer"
            >
              {copiedKey === 'code-snippet' ? (
                <Check className="w-3.5 h-3.5 text-[#177A4D]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedKey === 'code-snippet' ? 'คัดลอกโค้ดแล้ว' : 'คัดลอกโค้ด'}</span>
            </button>
          </div>

          <pre className="flex-1 p-5 bg-[#181311] text-[#FDECC8] font-mono text-xs overflow-x-auto leading-relaxed">
            <code>{codeSnippet}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}

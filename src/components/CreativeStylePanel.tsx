import { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, Send, Sparkles, Wand2 } from 'lucide-react';
import { SourceImageItem } from '../types/icon';
import { triggerBlobDownload } from '../utils/iconEngine';
import { SampleAsset } from '../utils/sampleIcons';
import { LocalCreativeStyle, applyLocalCreativeStyle } from '../utils/studioLabEngines';
import { StudioEmptyPrompt } from './StudioEmptyPrompt';

interface CreativeStylePanelProps {
  activeSource: SourceImageItem | null;
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
  onSendBlobToWorkspace: (blob: Blob, fileName: string, openIcons?: boolean) => Promise<void>;
  aiConfigured: boolean;
}

const LOCAL_STYLES: Array<{ id: LocalCreativeStyle; label: string; desc: string }> = [
  { id: 'clay-badge', label: '3D Clay Badge', desc: 'กรอบไอคอนดินปั้นนูนเงาละมุน' },
  { id: 'glass-card', label: 'Glass Card', desc: 'กรอบกระจกฝ้าโปร่งแสงสไตล์โมเดิร์น' },
  { id: 'pixel-art', label: 'Pixel Art 16-bit', desc: 'เปลี่ยนภาพเป็นเม็ดพิกเซลเรโทรคมๆ' },
  { id: 'halftone-pop', label: 'Halftone Pop', desc: 'จุดสกรีนป๊อปอาร์ตยุค 70' },
  { id: 'duotone-retro', label: 'Duotone Sunset', desc: 'โทนสีส้ม-ทองเรโทรสุดเท่' },
  { id: 'blueprint', label: 'Blueprint พิมพ์เขียว', desc: 'ลายเส้นแบบแปลนวิศวกรรมสีคราม' },
];

const AI_STYLES: Array<{ id: string; label: string; desc: string }> = [
  { id: '3d-clay', label: '3D Clay Icon', desc: 'สไตล์ปั้น 3 มิติผิวด้านนุ่มนวล' },
  { id: 'glassmorphism', label: 'Glassmorphism', desc: 'กระจกโปร่งแสงซ้อนชั้นเงาใส' },
  { id: 'pixel-art', label: 'Pixel Art', desc: 'พิกเซลอาร์ตเกมเรโทร 16-bit' },
  { id: 'minimal-vector', label: 'Minimal Vector', desc: 'โลโก้ทรงเรขาคณิตมินิมอลคมชัด' },
  { id: 'neon-badge', label: 'Enamel Pin', desc: 'เข็มกลัดโลหะลงยาขอบทองเงา' },
  { id: 'watercolor-ink', label: 'Ink & Watercolor', desc: 'ภาพวาดหมึกและสีน้ำสไตล์ญี่ปุ่น' },
];

export function CreativeStylePanel({
  activeSource,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
  onSendBlobToWorkspace,
  aiConfigured,
}: CreativeStylePanelProps) {
  const [engine, setEngine] = useState<'local' | 'ai'>('local');
  const [localStyle, setLocalStyle] = useState<LocalCreativeStyle>('clay-badge');
  const [intensity, setIntensity] = useState(72);

  // AI mode state
  const [aiStyle, setAiStyle] = useState('3d-clay');
  const [aiPrompt, setAiPrompt] = useState('');
  const [useSourceImage, setUseSourceImage] = useState(true);
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '4:3' | '16:9'>('1:1');

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const prevUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
    };
  }, []);

  // Auto-render instant local creative styles
  useEffect(() => {
    if (engine !== 'local' || !activeSource) return;
    let cancelled = false;
    setIsProcessing(true);
    setErrorMsg(null);

    const timer = window.setTimeout(async () => {
      try {
        const res = await applyLocalCreativeStyle(activeSource.previewUrl, localStyle, intensity);
        if (cancelled) {
          URL.revokeObjectURL(res.url);
          return;
        }
        if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = res.url;
        setPreviewUrl(res.url);
        setResultBlob(res.blob);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถสร้างสไตล์ภาพได้');
        }
      } finally {
        if (!cancelled) setIsProcessing(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [engine, activeSource, localStyle, intensity]);

  const handleRunAiGenerate = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      let imageBase64: string | undefined;
      let mimeType: string | undefined;

      if (useSourceImage && activeSource) {
        const reader = new FileReader();
        imageBase64 = await new Promise<string>((resolve, reject) => {
          reader.onloadend = () =>
            typeof reader.result === 'string'
              ? resolve(reader.result)
              : reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
          reader.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
          reader.readAsDataURL(activeSource.file);
        });
        mimeType =
          activeSource.mimeType === 'image/jpeg' || activeSource.mimeType === 'image/webp'
            ? activeSource.mimeType
            : 'image/png';
      }

      const resp = await fetch('/api/ai/restyle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          stylePreset: aiStyle,
          prompt: aiPrompt,
          aspectRatio,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'ไม่สามารถสร้างภาพด้วย AI ได้ในขณะนี้');
        setIsProcessing(false);
        return;
      }

      const blob = await fetch(data.imageDataUrl).then((r) => r.blob());
      const objUrl = URL.createObjectURL(blob);
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
      prevUrlRef.current = objUrl;
      setPreviewUrl(objUrl);
      setResultBlob(blob);
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ AI ได้ กรุณาลองใช้โหมดฟิลเตอร์ครีเอทีฟทันที');
    } finally {
      setIsProcessing(false);
    }
  };

  const outFileName = `${activeSource?.baseName || 'ai-icon'}-${engine === 'local' ? localStyle : aiStyle}.png`;

  if (engine === 'local' && !activeSource) {
    return (
      <div className="space-y-5">
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
            <button
              type="button"
              onClick={() => setEngine('local')}
              className="px-4 py-2 text-xs sm:text-sm font-bold rounded-lg bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs cursor-pointer"
            >
              ฟิลเตอร์ครีเอทีฟทันที (ไม่ต้องใช้ API Key)
            </button>
            <button
              type="button"
              onClick={() => setEngine('ai')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-lg text-[#615149] dark:text-[#CBBAA9] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>AI Generator & Restyler</span>
            </button>
          </div>
        </div>
        <StudioEmptyPrompt
          title="เปลี่ยนสไตล์ภาพเป็นไอคอน 3D Clay, Glass, Pixel Art & Pop Art"
          description="แต่งภาพให้มีสไตล์โดดเด่นในคลิกเดียวแบบออฟไลน์ทันที หรือสลับไปโหมด AI เพื่อสร้างไอคอนจากคำอธิบายแล้วส่งเข้าตัวแปลง ICO/ICNS ต่อได้เลย"
          onTriggerUpload={onTriggerUpload}
          onFilesDropped={onFilesDropped}
          onLoadSample={onLoadSample}
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] gap-7 items-start">
      {/* Left: Live Styled Result Stage */}
      <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b-2 border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
              {engine === 'local' ? 'สตูดิโอปรับสไตล์ครีเอทีฟทันที' : 'AI Icon & Image Restyler'}
            </h2>
            <p className="text-xs sm:text-sm text-[#615149] dark:text-[#CBBAA9]">
              ปรับสไตล์เสร็จแล้วสามารถส่งไปแปลงเป็นไฟล์ไอคอน .ICO / .ICNS ได้ทันทีในคลิกเดียว
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl">
            <button
              type="button"
              onClick={() => setEngine('local')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                engine === 'local'
                  ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs'
                  : 'text-[#615149] dark:text-[#CBBAA9]'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ครีเอทีฟทันที</span>
            </button>
            <button
              type="button"
              onClick={() => setEngine('ai')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                engine === 'ai'
                  ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs'
                  : 'text-[#615149] dark:text-[#CBBAA9]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>AI Gemini</span>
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

        <div className="p-8 checkerboard-surface flex items-center justify-center min-h-[400px] relative">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="ตัวอย่างภาพที่ปรับสไตล์แล้ว"
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[420px] object-contain rounded-2xl border border-[#251D1A]/15 shadow-sm"
            />
          ) : (
            <div className="text-center max-w-sm space-y-2 text-[#615149] dark:text-[#CBBAA9]">
              <Sparkles className="w-10 h-10 mx-auto text-[#D4441D] dark:text-[#F6C445]" aria-hidden="true" />
              <p className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                พิมพ์คำอธิบายหรือเลือกสไตล์ด้านขวา
              </p>
              <p className="text-xs">
                ผลลัพธ์จาก AI จะแสดงตรงนี้และพร้อมส่งเข้าตัวแปลงไอคอนทันที
              </p>
            </div>
          )}

          {isProcessing && (
            <div className="absolute inset-0 bg-[#181311]/30 backdrop-blur-[1px] flex items-center justify-center">
              <div className="px-4 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] text-sm font-bold flex items-center gap-2 shadow-md">
                <RefreshCw className="w-4 h-4 animate-spin text-[#D4441D]" aria-hidden="true" />
                <span>{engine === 'ai' ? 'AI กำลังออกแบบภาพ...' : 'กำลังเรนเดอร์สไตล์...'}</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Right: Style Inspector */}
      <aside className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#1FA6B8] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl p-6 space-y-5 lg:sticky lg:top-[88px]">
        {engine === 'local' ? (
          <>
            <div>
              <h3 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB] mb-3">
                เลือกสไตล์ครีเอทีฟ (ประมวลผลทันที)
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {LOCAL_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setLocalStyle(st.id)}
                    className={`p-3 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                      localStyle === st.id
                        ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF5DA] dark:bg-[#35261D]'
                        : 'border-[#E6D4B8] dark:border-[#3E312A] bg-[#FFFDF8] dark:bg-[#2A221E]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                      {st.label}
                    </div>
                    <div className="text-[11px] text-[#615149] dark:text-[#CBBAA9] mt-0.5 leading-snug">
                      {st.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[#F0E2C8] dark:border-[#362B25]">
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span>ความเข้มของเอฟเฟกต์</span>
                <span className="font-mono tabular-nums text-[#D4441D] dark:text-[#F6C445]">
                  {intensity}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                className="w-full accent-[#D4441D]"
              />
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#FFF6E0] dark:bg-[#2A221D] border border-[#EBD5A7] dark:border-[#3E312A] text-xs leading-relaxed text-[#54443D] dark:text-[#D5C5B5]">
              {aiConfigured ? (
                <span>
                  เชื่อมต่อ Gemini AI เรียบร้อยแล้ว เลือกสไตล์และคำอธิบายเพื่อสร้างหรือปรับโฉมภาพได้ทันที
                </span>
              ) : (
                <span>
                  โหมด AI พร้อมเชื่อมต่อแล้ว หากต้องการใช้งานในอนาคต เพียงเพิ่ม{' '}
                  <strong className="font-mono text-[#251D1A] dark:text-[#F6C445]">GEMINI_API_KEY</strong> ในเมนู{' '}
                  <strong>Settings &gt; Secrets</strong>
                </span>
              )}
            </div>

            <div>
              <div className="text-sm font-bold text-[#251D1A] dark:text-[#FFF7EB] mb-2">
                สไตล์ AI
              </div>
              <div className="grid grid-cols-2 gap-2">
                {AI_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setAiStyle(st.id)}
                    className={`p-2.5 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                      aiStyle === st.id
                        ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF5DA] dark:bg-[#35261D]'
                        : 'border-[#E6D4B8] dark:border-[#3E312A]'
                    }`}
                  >
                    <div className="text-xs font-bold">{st.label}</div>
                    <div className="text-[11px] text-[#615149] dark:text-[#CBBAA9] mt-0.5">
                      {st.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {activeSource && (
              <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                <span>ใช้รูปปัจจุบันเป็นต้นแบบ (Image-to-Image)</span>
                <input
                  type="checkbox"
                  checked={useSourceImage}
                  onChange={(e) => setUseSourceImage(e.target.checked)}
                  className="w-4 h-4 accent-[#D4441D]"
                />
              </label>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">
                คำอธิบายเพิ่มเติม (Prompt)
              </label>
              <textarea
                rows={3}
                placeholder="เช่น ไอคอนถ้วยกาแฟมินิมอลสีครีมอบอุ่น มีไอร้อนลอยเบาๆ..."
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                className="w-full p-3 rounded-xl bg-[#FFFDF8] dark:bg-[#1E1815] border border-[#E6D4B8] dark:border-[#4A3B33] text-sm resize-none"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">สัดส่วนภาพ</span>
              <div className="flex items-center gap-1.5">
                {(['1:1', '4:3', '16:9'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                      aspectRatio === r
                        ? 'bg-[#251D1A] dark:bg-[#F6C445] text-white dark:text-[#181311] border-transparent'
                        : 'border-[#E6D4B8] dark:border-[#3E312A]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={isProcessing}
              onClick={handleRunAiGenerate}
              className="w-full inline-flex items-center justify-center gap-2 h-11 px-4 text-sm font-bold text-white bg-[#12829A] hover:bg-[#0E6D82] border-2 border-[#251D1A] shadow-[2px_2px_0_#251D1A] rounded-xl cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{isProcessing ? 'กำลังสร้างด้วย AI...' : 'สร้าง / ปรับสไตล์ด้วย AI'}</span>
            </button>
          </div>
        )}

        <div className="pt-4 border-t border-[#F0E2C8] dark:border-[#362B25] space-y-2.5">
          <button
            type="button"
            disabled={!resultBlob || isProcessing}
            onClick={() => resultBlob && triggerBlobDownload(resultBlob, outFileName)}
            className="w-full inline-flex items-center justify-center gap-2 h-11 px-4 text-sm font-bold text-white bg-[#D4441D] hover:bg-[#BC3815] border-2 border-[#251D1A] shadow-[3px_3px_0_#251D1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60 rounded-xl transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>ดาวน์โหลดภาพ PNG</span>
          </button>

          <button
            type="button"
            disabled={!resultBlob || isProcessing}
            onClick={() => resultBlob && onSendBlobToWorkspace(resultBlob, outFileName, true)}
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-bold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF4D6] dark:bg-[#2F2520] hover:bg-[#FFE6A8] border border-[#E5C98B] dark:border-[#4A3B33] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5 text-[#12829A] dark:text-[#4FD3E5]" aria-hidden="true" />
            <span>ส่งภาพนี้ไปทำไฟล์ไอคอน (.ICO / .ICNS)</span>
          </button>
        </div>
      </aside>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodeExportPanel } from './components/CodeExportPanel';
import { CreativeStylePanel } from './components/CreativeStylePanel';
import { DevicePreviewPanel } from './components/DevicePreviewPanel';
import { Header } from './components/Header';
import { ImageLabHub } from './components/ImageLabHub';
import { InspectorPanel } from './components/InspectorPanel';
import { PresetDirectoryPanel } from './components/PresetDirectoryPanel';
import { PreviewStage } from './components/PreviewStage';
import { UniversalConverterPanel } from './components/UniversalConverterPanel';
import { UpscalerPanel } from './components/UpscalerPanel';
import {
  ActiveSection,
  ConversionSettings,
  GeneratedIconFile,
  IconSubTab,
  PresetId,
  SourceImageItem,
} from './types/icon';
import {
  DEFAULT_SETTINGS,
  PRESET_DEFINITIONS,
  convertSourceToIcons,
  downloadIconsAsZip,
  loadImageElement,
  readSourceImageFile,
  renderIconCanvasAtSize,
  renderMasterSquareCanvas,
  triggerBlobDownload,
} from './utils/iconEngine';
import { SampleAsset, loadSampleAsFile } from './utils/sampleIcons';

const PREVIEW_CANVAS_SIZES = [16, 32, 48, 64, 128, 180, 256];

const ICON_SUB_TABS: Array<{ id: IconSubTab; label: string }> = [
  { id: 'workbench', label: 'ตัวแปลงไอคอน' },
  { id: 'presets', label: 'ชุดตั้งค่าสำเร็จรูป' },
  { id: 'devices', label: 'ตัวอย่างอุปกรณ์' },
  { id: 'code', label: 'โค้ด Favicon & Manifest' },
];

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('converter');
  const [iconSubTab, setIconSubTab] = useState<IconSubTab>('workbench');
  const [aiConfigured, setAiConfigured] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      const saved = localStorage.getItem('iconcraft-theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [sources, setSources] = useState<SourceImageItem[]>([]);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [settings, setSettings] = useState<ConversionSettings>(DEFAULT_SETTINGS);
  const [outputsBySource, setOutputsBySource] = useState<
    Record<string, GeneratedIconFile[]>
  >({});
  const [previewUrlsBySize, setPreviewUrlsBySize] = useState<Record<number, string>>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('iconcraft-theme', theme);
    } catch {
      // Ignore storage restrictions
    }
  }, [theme]);

  // Check whether server-side Gemini AI key is configured
  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => (r.ok ? r.json() : { configured: false }))
      .then((data) => setAiConfigured(Boolean(data?.configured)))
      .catch(() => setAiConfigured(false));
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevOutputUrlsRef = useRef<string[]>([]);

  const activeSource = useMemo(
    () => sources.find((s) => s.id === activeSourceId) || sources[0] || null,
    [sources, activeSourceId]
  );

  // Add image files from picker, drag-and-drop, clipboard paste, or samples
  const handleAddFiles = useCallback(async (incoming: FileList | File[]) => {
    const fileArray = Array.from(incoming).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|svg|gif|bmp|avif|ico)$/i.test(f.name)
    );

    if (fileArray.length === 0) {
      setErrorMessage('กรุณาเลือกไฟล์รูปภาพที่รองรับ (PNG, JPG, WebP, SVG, GIF, BMP)');
      return;
    }

    setErrorMessage(null);
    const loaded: SourceImageItem[] = [];
    for (const file of fileArray) {
      try {
        const item = await readSourceImageFile(file);
        loaded.push(item);
      } catch {
        setErrorMessage(`ไม่สามารถอ่านไฟล์ ${file.name} ได้ กรุณาตรวจสอบว่ารูปภาพไม่เสียหาย`);
      }
    }

    if (loaded.length > 0) {
      setSources((prev) => [...prev, ...loaded]);
      setActiveSourceId((curr) => curr || loaded[0].id);
    }
  }, []);

  // Pipe processed results from any studio tool directly into the shared image queue
  const handleSendBlobToWorkspace = useCallback(
    async (blob: Blob, fileName: string, openIcons = true) => {
      try {
        const file = new File([blob], fileName, { type: blob.type || 'image/png' });
        const item = await readSourceImageFile(file);
        setSources((prev) => [...prev, item]);
        setActiveSourceId(item.id);
        if (openIcons) {
          setActiveSection('converter');
          setIconSubTab('workbench');
        }
        showToast(`เพิ่ม "${fileName}" เข้าคิวรูปภาพเรียบร้อยแล้ว`);
      } catch {
        setErrorMessage('ไม่สามารถนำภาพเข้าสู่คิวงานได้');
      }
    },
    [showToast]
  );

  // Global clipboard paste support (Ctrl+V / Cmd+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) {
        handleAddFiles(pastedFiles);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleAddFiles]);

  useEffect(() => {
    return () => {
      prevOutputUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // Generate crisp live preview data URLs for the active source at inspection sizes
  useEffect(() => {
    if (!activeSource) {
      setPreviewUrlsBySize({});
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const img = await loadImageElement(activeSource.previewUrl);
        if (cancelled) return;
        const master = renderMasterSquareCanvas(img, settings, 512);
        const nextMap: Record<number, string> = {};
        for (const sz of PREVIEW_CANVAS_SIZES) {
          const c = renderIconCanvasAtSize(master, sz, settings.sharpenSmallIcons);
          nextMap[sz] = c.toDataURL('image/png');
        }
        if (!cancelled) {
          setPreviewUrlsBySize(nextMap);
        }
      } catch {
        // Ignore transient preview error
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeSource,
    settings.fitMode,
    settings.paddingPercent,
    settings.borderRadiusPercent,
    settings.backgroundColor,
    settings.sharpenSmallIcons,
  ]);

  // Run full binary icon conversion + automatic compression whenever sources or settings change
  useEffect(() => {
    if (sources.length === 0) {
      prevOutputUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      prevOutputUrlsRef.current = [];
      setOutputsBySource({});
      setIsProcessing(false);
      return;
    }

    let cancelled = false;
    setIsProcessing(true);

    const timer = window.setTimeout(async () => {
      try {
        const nextMap: Record<string, GeneratedIconFile[]> = {};
        const newUrls: string[] = [];

        for (const src of sources) {
          if (cancelled) break;
          const generated = await convertSourceToIcons(src, settings);
          nextMap[src.id] = generated;
          generated.forEach((g) => newUrls.push(g.url));
        }

        if (cancelled) {
          newUrls.forEach((url) => URL.revokeObjectURL(url));
          return;
        }

        const oldUrls = prevOutputUrlsRef.current;
        prevOutputUrlsRef.current = newUrls;
        setOutputsBySource(nextMap);
        setIsProcessing(false);
        oldUrls.forEach((url) => URL.revokeObjectURL(url));
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างการแปลงไฟล์ไอคอน'
          );
          setIsProcessing(false);
        }
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sources, settings]);

  const handleApplyPreset = (presetId: PresetId) => {
    const def = PRESET_DEFINITIONS.find((p) => p.id === presetId);
    if (!def) return;
    setSettings((prev) => ({
      ...prev,
      preset: def.id,
      formats: [...def.formats],
      sizes: [...def.sizes],
      includeManifest: def.includeManifest,
    }));
  };

  const handlePresetPageSelect = (presetId: PresetId) => {
    handleApplyPreset(presetId);
    setIconSubTab('workbench');
  };

  const handleRemoveSource = (id: string) => {
    setSources((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((s) => s.id !== id);
      if (activeSourceId === id) {
        setActiveSourceId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleClearAll = () => {
    sources.forEach((s) => URL.revokeObjectURL(s.previewUrl));
    setSources([]);
    setActiveSourceId(null);
    setErrorMessage(null);
  };

  const handleLoadSample = async (sample: SampleAsset) => {
    try {
      const file = await loadSampleAsFile(sample);
      await handleAddFiles([file]);
    } catch {
      setErrorMessage('ไม่สามารถโหลดภาพตัวอย่างได้ กรุณาลองอัปโหลดรูปจากเครื่องของคุณ');
    }
  };

  const activeOutputs = useMemo(
    () => (activeSource ? outputsBySource[activeSource.id] || [] : []),
    [activeSource, outputsBySource]
  );

  const allOutputs = useMemo(
    () => Object.values(outputsBySource).flat(),
    [outputsBySource]
  );

  const totalOutputBytes = useMemo(
    () => allOutputs.reduce((sum, f) => sum + f.sizeBytes, 0),
    [allOutputs]
  );

  const averageSavingsPercent = useMemo(() => {
    if (allOutputs.length === 0) return 0;
    const totalActual = allOutputs.reduce((sum, f) => sum + f.sizeBytes, 0);
    const totalBaseline = allOutputs.reduce(
      (sum, f) => sum + Math.max(f.uncompressedEstimateBytes, f.sizeBytes),
      0
    );
    if (totalBaseline <= 0) return 0;
    return Math.max(0, Math.round(((totalBaseline - totalActual) / totalBaseline) * 100));
  }, [allOutputs]);

  const singleDirectFile =
    sources.length === 1 && allOutputs.length === 1 && !settings.includeManifest
      ? allOutputs[0]
      : null;

  const handleDownloadAll = async () => {
    if (sources.length === 0 || allOutputs.length === 0) return;

    if (singleDirectFile) {
      triggerBlobDownload(singleDirectFile.blob, singleDirectFile.fileName);
      return;
    }

    setIsExporting(true);
    try {
      await downloadIconsAsZip(sources, outputsBySource, settings);
    } catch {
      setErrorMessage('ไม่สามารถสร้างไฟล์ ZIP ได้ กรุณาลองดาวน์โหลดรายไฟล์แทน');
    } finally {
      setIsExporting(false);
    }
  };

  const triggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  const hasLoadedImages = sources.length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9ED] dark:bg-[#181311] text-[#251D1A] dark:text-[#FFF7EB] transition-colors duration-200">
      {/* Hidden global file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.ico,.svg"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleAddFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Top Navigation Bar */}
      <Header
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        hasOutputs={activeSection === 'converter' && allOutputs.length > 0}
        isExporting={isExporting}
        onUploadClick={triggerFilePicker}
        onDownloadAll={handleDownloadAll}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* Subtle Floating Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-40 px-4 py-3 rounded-xl bg-[#251D1A] dark:bg-[#F6C445] text-[#FFF7EB] dark:text-[#181311] text-sm font-semibold shadow-lg border border-[#F6C445]/40"
        >
          {toastMessage}
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[1340px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
        {/* 1. ICON CRAFT SECTION (Original Icon Workbench + Presets + Devices + Code Export) */}
        {activeSection === 'converter' && (
          <div className="space-y-6">
            {/* Compact Icon Sub-Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="มุมมองงานไอคอน"
                className="inline-flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1E1815] border border-[#E6D4B8] dark:border-[#3E312A] rounded-xl overflow-x-auto"
              >
                {ICON_SUB_TABS.map((tab) => {
                  const active = iconSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setIconSubTab(tab.id)}
                      className={`px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] shadow-xs'
                          : 'text-[#615149] dark:text-[#CBBAA9] hover:text-[#251D1A] dark:hover:text-[#FFF7EB]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {hasLoadedImages && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#615149] dark:text-[#CBBAA9]">
                  <span>ต่อยอดภาพนี้ต่อ:</span>
                  <button
                    type="button"
                    onClick={() => setActiveSection('upscaler')}
                    className="font-bold text-[#12829A] dark:text-[#4FD3E5] hover:underline cursor-pointer"
                  >
                    อัปสเกล 2x–4x
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setActiveSection('lab')}
                    className="font-bold text-[#12829A] dark:text-[#4FD3E5] hover:underline cursor-pointer"
                  >
                    ลบพื้นหลัง / แปลง SVG
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setActiveSection('universal')}
                    className="font-bold text-[#12829A] dark:text-[#4FD3E5] hover:underline cursor-pointer"
                  >
                    แปลงไฟล์ / PDF
                  </button>
                </div>
              )}
            </div>

            {iconSubTab === 'workbench' &&
              (hasLoadedImages ? (
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] gap-7 items-start">
                  <PreviewStage
                    sources={sources}
                    activeSourceId={activeSource?.id || null}
                    onSelectSource={setActiveSourceId}
                    onRemoveSource={handleRemoveSource}
                    onClearAll={handleClearAll}
                    onFilesDropped={handleAddFiles}
                    onLoadSample={handleLoadSample}
                    onTriggerUpload={triggerFilePicker}
                    activeOutputs={activeOutputs}
                    previewUrlsBySize={previewUrlsBySize}
                    isProcessing={isProcessing}
                    errorMessage={errorMessage}
                  />

                  <InspectorPanel
                    settings={settings}
                    onChange={setSettings}
                    onApplyPreset={handleApplyPreset}
                    totalOutputCount={allOutputs.length}
                    totalOutputBytes={totalOutputBytes}
                    averageSavingsPercent={averageSavingsPercent}
                    isProcessing={isProcessing}
                    isExporting={isExporting}
                    hasSources={hasLoadedImages}
                    singleDirectDownloadName={singleDirectFile ? singleDirectFile.fileName : null}
                    onDownload={handleDownloadAll}
                  />
                </div>
              ) : (
                <PreviewStage
                  sources={sources}
                  activeSourceId={null}
                  onSelectSource={setActiveSourceId}
                  onRemoveSource={handleRemoveSource}
                  onClearAll={handleClearAll}
                  onFilesDropped={handleAddFiles}
                  onLoadSample={handleLoadSample}
                  onTriggerUpload={triggerFilePicker}
                  activeOutputs={activeOutputs}
                  previewUrlsBySize={previewUrlsBySize}
                  isProcessing={isProcessing}
                  errorMessage={errorMessage}
                />
              ))}

            {iconSubTab === 'presets' && (
              <div className="max-w-4xl mx-auto">
                <PresetDirectoryPanel
                  activePreset={settings.preset}
                  onSelectPreset={handlePresetPageSelect}
                />
              </div>
            )}

            {iconSubTab === 'devices' && (
              <div className="max-w-5xl mx-auto">
                <DevicePreviewPanel
                  source={activeSource}
                  previewUrlsBySize={previewUrlsBySize}
                  onUploadClick={triggerFilePicker}
                />
              </div>
            )}

            {iconSubTab === 'code' && (
              <div className="max-w-4xl mx-auto">
                <CodeExportPanel
                  source={activeSource}
                  files={activeOutputs}
                  settings={settings}
                />
              </div>
            )}
          </div>
        )}

        {/* 2. UNIVERSAL BATCH CONVERTER & SMART COMPRESSOR */}
        {activeSection === 'universal' && (
          <UniversalConverterPanel
            sources={sources}
            onTriggerUpload={triggerFilePicker}
            onFilesDropped={handleAddFiles}
            onLoadSample={handleLoadSample}
            onRemoveSource={handleRemoveSource}
            onClearAll={handleClearAll}
            onSendBlobToWorkspace={handleSendBlobToWorkspace}
          />
        )}

        {/* 3. SMART 2X-4X UPSCALER + BEFORE/AFTER SLIDER */}
        {activeSection === 'upscaler' && (
          <UpscalerPanel
            sources={sources}
            activeSource={activeSource}
            onSelectSource={setActiveSourceId}
            onTriggerUpload={triggerFilePicker}
            onFilesDropped={handleAddFiles}
            onLoadSample={handleLoadSample}
            onSendBlobToWorkspace={handleSendBlobToWorkspace}
            aiConfigured={aiConfigured}
          />
        )}

        {/* 4. IMAGE LAB HUB (Background Remover, SVG Vectorizer, Brand Palette, Social Kit, Watermark & EXIF) */}
        {activeSection === 'lab' && (
          <ImageLabHub
            sources={sources}
            activeSource={activeSource}
            onSelectSource={setActiveSourceId}
            onTriggerUpload={triggerFilePicker}
            onFilesDropped={handleAddFiles}
            onLoadSample={handleLoadSample}
            onSendBlobToWorkspace={handleSendBlobToWorkspace}
          />
        )}

        {/* 5. CREATIVE RESTYLER & AI STUDIO */}
        {activeSection === 'creative' && (
          <CreativeStylePanel
            activeSource={activeSource}
            onTriggerUpload={triggerFilePicker}
            onFilesDropped={handleAddFiles}
            onLoadSample={handleLoadSample}
            onSendBlobToWorkspace={handleSendBlobToWorkspace}
            aiConfigured={aiConfigured}
          />
        )}
      </main>

      {/* Quiet retro footer */}
      <footer className="border-t-2 border-[#EEDEC2] dark:border-[#362B25] bg-[#FFFDF8] dark:bg-[#1E1815] mt-auto transition-colors">
        <div className="max-w-[1340px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-[#615149] dark:text-[#CBBAA9]">
          <span>IconCraft Studio · แปลงไอคอน แปลงไฟล์ อัปสเกล ลบพื้นหลัง และสร้างเวกเตอร์ครบจบในที่เดียว</span>
          <span className="text-xs sm:text-sm text-[#847267] dark:text-[#A39082]">
            เครื่องมือหลักประมวลผลภายในเบราว์เซอร์ของคุณอย่างเป็นส่วนตัว
          </span>
        </div>
      </footer>
    </div>
  );
}

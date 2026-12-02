import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodeExportPanel } from './components/CodeExportPanel';
import { DevicePreviewPanel } from './components/DevicePreviewPanel';
import { Header } from './components/Header';
import { InspectorPanel } from './components/InspectorPanel';
import { PresetDirectoryPanel } from './components/PresetDirectoryPanel';
import { PreviewStage } from './components/PreviewStage';
import {
  ActiveSection,
  ConversionSettings,
  GeneratedIconFile,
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

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('converter');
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
      setActiveSection('converter');
    }
  }, []);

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
    setActiveSection('converter');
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
        hasOutputs={allOutputs.length > 0}
        isExporting={isExporting}
        onUploadClick={triggerFilePicker}
        onDownloadAll={handleDownloadAll}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* Main Content Area: Full-width welcoming hero when empty; 2-column studio workbench once image is added */}
      <main className="flex-1 w-full max-w-[1340px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {activeSection === 'converter' &&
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

        {activeSection === 'presets' && (
          <div className="max-w-4xl mx-auto">
            <PresetDirectoryPanel
              activePreset={settings.preset}
              onSelectPreset={handlePresetPageSelect}
            />
          </div>
        )}

        {activeSection === 'devices' && (
          <div className="max-w-5xl mx-auto">
            <DevicePreviewPanel
              source={activeSource}
              previewUrlsBySize={previewUrlsBySize}
              onUploadClick={triggerFilePicker}
            />
          </div>
        )}

        {activeSection === 'code' && (
          <div className="max-w-4xl mx-auto">
            <CodeExportPanel
              source={activeSource}
              files={activeOutputs}
              settings={settings}
            />
          </div>
        )}
      </main>

      {/* Quiet retro footer */}
      <footer className="border-t-2 border-[#EEDEC2] dark:border-[#362B25] bg-[#FFFDF8] dark:bg-[#1E1815] mt-auto transition-colors">
        <div className="max-w-[1340px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-[#615149] dark:text-[#CBBAA9]">
          <span>IconCraft · แปลงรูปภาพเป็นไฟล์ไอคอนและบีบอัดขนาดอัตโนมัติ</span>
          <span className="text-xs sm:text-sm text-[#847267] dark:text-[#A39082]">
            ประมวลผลทั้งหมดภายในเบราว์เซอร์ของคุณอย่างเป็นส่วนตัว
          </span>
        </div>
      </footer>
    </div>
  );
}

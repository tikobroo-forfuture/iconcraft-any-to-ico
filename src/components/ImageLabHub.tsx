import { useState } from 'react';
import {
  Eraser,
  LayoutGrid,
  Palette,
  PenTool,
  ShieldCheck,
} from 'lucide-react';
import { LabSubTool, SourceImageItem } from '../types/icon';
import { SampleAsset } from '../utils/sampleIcons';
import { BackgroundRemoverPanel } from './BackgroundRemoverPanel';
import { BrandPalettePanel } from './BrandPalettePanel';
import { SocialKitPanel } from './SocialKitPanel';
import { SvgVectorizerPanel } from './SvgVectorizerPanel';
import { WatermarkExifPanel } from './WatermarkExifPanel';

interface ImageLabHubProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | null;
  onSelectSource: (id: string) => void;
  onTriggerUpload: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSample: (sample: SampleAsset) => Promise<void>;
  onSendBlobToWorkspace: (blob: Blob, fileName: string, openIcons?: boolean) => Promise<void>;
}

const LAB_TOOLS: Array<{
  id: LabSubTool;
  label: string;
  Icon: typeof Eraser;
}> = [
  { id: 'bg-remove', label: 'ลบพื้นหลัง', Icon: Eraser },
  { id: 'svg-vector', label: 'แปลงเป็น SVG แท้', Icon: PenTool },
  { id: 'palette', label: 'ดูดชุดสีแบรนด์', Icon: Palette },
  { id: 'social-kit', label: 'ชุด Social & Crop', Icon: LayoutGrid },
  { id: 'watermark-exif', label: 'ลายน้ำ & ล้าง EXIF', Icon: ShieldCheck },
];

export function ImageLabHub({
  sources,
  activeSource,
  onSelectSource,
  onTriggerUpload,
  onFilesDropped,
  onLoadSample,
  onSendBlobToWorkspace,
}: ImageLabHubProps) {
  const [activeTool, setActiveTool] = useState<LabSubTool>('bg-remove');

  return (
    <div className="space-y-6">
      {/* Studio Tool Switcher + Active Source Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b-2 border-[#EEDEC2] dark:border-[#362B25]">
        <div
          role="tablist"
          aria-label="เครื่องมือสตูดิโอภาพ"
          className="flex items-center gap-1.5 p-1.5 bg-[#FFF4D6] dark:bg-[#1E1815] border-2 border-[#E6D4B8] dark:border-[#3E312A] rounded-2xl overflow-x-auto"
        >
          {LAB_TOOLS.map(({ id, label, Icon }) => {
            const active = activeTool === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTool(id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#D4441D] dark:bg-[#E0522A] text-white shadow-xs'
                    : 'text-[#615149] dark:text-[#CBBAA9] hover:text-[#251D1A] dark:hover:text-[#FFF7EB]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {sources.length > 1 && activeSource && (
          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="text-xs font-semibold text-[#7A685E] dark:text-[#A39082] whitespace-nowrap">
              รูปที่กำลังแต่ง:
            </span>
            {sources.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSource(s.id)}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border-2 shrink-0 transition-colors cursor-pointer ${
                  s.id === activeSource.id
                    ? 'border-[#D4441D] dark:border-[#F6C445] bg-[#FFF5DA] dark:bg-[#35261D]'
                    : 'border-[#E6D4B8] dark:border-[#3E312A] bg-[#FFFFFF] dark:bg-[#221C19]'
                }`}
              >
                <img
                  src={s.previewUrl}
                  alt={s.name}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded object-cover"
                />
                <span className="text-xs font-semibold max-w-[90px] truncate">{s.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Active Lab Tool Panel */}
      {activeTool === 'bg-remove' && (
        <BackgroundRemoverPanel
          activeSource={activeSource}
          onTriggerUpload={onTriggerUpload}
          onFilesDropped={onFilesDropped}
          onLoadSample={onLoadSample}
          onSendBlobToWorkspace={onSendBlobToWorkspace}
        />
      )}

      {activeTool === 'svg-vector' && (
        <SvgVectorizerPanel
          activeSource={activeSource}
          onTriggerUpload={onTriggerUpload}
          onFilesDropped={onFilesDropped}
          onLoadSample={onLoadSample}
          onSendBlobToWorkspace={onSendBlobToWorkspace}
        />
      )}

      {activeTool === 'palette' && (
        <BrandPalettePanel
          activeSource={activeSource}
          onTriggerUpload={onTriggerUpload}
          onFilesDropped={onFilesDropped}
          onLoadSample={onLoadSample}
        />
      )}

      {activeTool === 'social-kit' && (
        <SocialKitPanel
          activeSource={activeSource}
          onTriggerUpload={onTriggerUpload}
          onFilesDropped={onFilesDropped}
          onLoadSample={onLoadSample}
        />
      )}

      {activeTool === 'watermark-exif' && (
        <WatermarkExifPanel
          sources={sources}
          activeSource={activeSource}
          onTriggerUpload={onTriggerUpload}
          onFilesDropped={onFilesDropped}
          onLoadSample={onLoadSample}
        />
      )}
    </div>
  );
}

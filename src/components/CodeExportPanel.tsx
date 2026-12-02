import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { ConversionSettings, GeneratedIconFile, SourceImageItem } from '../types/icon';
import {
  generateFaviconHtmlSnippet,
  generateWebManifestJson,
  triggerBlobDownload,
} from '../utils/iconEngine';

interface CodeExportPanelProps {
  source: SourceImageItem | null;
  files: GeneratedIconFile[];
  settings: ConversionSettings;
}

export function CodeExportPanel({ source, files, settings }: CodeExportPanelProps) {
  const [copiedTarget, setCopiedTarget] = useState<'html' | 'manifest' | null>(null);

  const htmlCode = generateFaviconHtmlSnippet(files, settings.includeManifest);
  const manifestCode = generateWebManifestJson(
    source?.baseName || 'My Web App',
    files,
    settings.backgroundColor
  );

  const handleCopy = async (text: string, target: 'html' | 'manifest') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 2000);
    }
  };

  const handleDownloadManifest = () => {
    const blob = new Blob([manifestCode], { type: 'application/manifest+json;charset=utf-8' });
    triggerBlobDownload(blob, 'site.webmanifest');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#251D1A] dark:text-[#FFF7EB] tracking-tight">
          โค้ดติดตั้ง Favicon และ Web Manifest
        </h1>
        <p className="text-sm sm:text-base text-[#615149] dark:text-[#CBBAA9] mt-1">
          คัดลอกแท็ก HTML ด้านล่างไปวางในส่วน{' '}
          <code className="font-mono font-semibold text-[#251D1A] dark:text-[#FFF7EB]">
            &lt;head&gt;
          </code>{' '}
          ของเว็บไซต์ หลังนำไฟล์ไอคอนไปวางในโฟลเดอร์หลัก
        </p>
      </div>

      {/* HTML Head Tags */}
      <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#F2C96B] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl overflow-hidden transition-colors">
        <div className="px-6 py-4 border-b border-[#F0E2C8] dark:border-[#362B25] flex items-center justify-between gap-4">
          <h2 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            แท็ก HTML สำหรับ &lt;head&gt;
          </h2>
          <button
            type="button"
            onClick={() => handleCopy(htmlCode, 'html')}
            className="inline-flex items-center gap-1.5 h-10 px-4 text-sm font-semibold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF3D1] dark:bg-[#2F2520] hover:bg-[#FFE6A6] dark:hover:bg-[#3B2F29] border border-[#E6CA8A] dark:border-[#4A3B33] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedTarget === 'html' ? (
              <>
                <Check className="w-4 h-4 text-[#177A4D] dark:text-[#5EE09E]" aria-hidden="true" />
                <span className="text-[#177A4D] dark:text-[#5EE09E]">คัดลอกเรียบร้อย</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[#D4441D] dark:text-[#F6C445]" aria-hidden="true" />
                <span>คัดลอกโค้ด</span>
              </>
            )}
          </button>
        </div>
        <pre className="p-6 bg-[#241C19] dark:bg-[#120E0D] text-[#FFF4DF] text-xs sm:text-sm font-mono leading-relaxed overflow-x-auto">
          <code>{htmlCode}</code>
        </pre>
      </section>

      {/* site.webmanifest JSON */}
      <section className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#251D1A] dark:border-[#44362F] shadow-[4px_4px_0_#1FA6B8] dark:shadow-[4px_4px_0_#0D0A09] rounded-2xl overflow-hidden transition-colors">
        <div className="px-6 py-4 border-b border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            ไฟล์ site.webmanifest
          </h2>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleCopy(manifestCode, 'manifest')}
              className="inline-flex items-center gap-1.5 h-10 px-4 text-sm font-semibold text-[#251D1A] dark:text-[#FFF7EB] bg-[#FFF3D1] dark:bg-[#2F2520] hover:bg-[#FFE6A6] dark:hover:bg-[#3B2F29] border border-[#E6CA8A] dark:border-[#4A3B33] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedTarget === 'manifest' ? (
                <>
                  <Check className="w-4 h-4 text-[#177A4D] dark:text-[#5EE09E]" aria-hidden="true" />
                  <span className="text-[#177A4D] dark:text-[#5EE09E]">คัดลอกเรียบร้อย</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#D4441D] dark:text-[#F6C445]" aria-hidden="true" />
                  <span>คัดลอก JSON</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadManifest}
              className="inline-flex items-center gap-1.5 h-10 px-4 text-sm font-semibold text-white bg-[#D4441D] hover:bg-[#BC3815] dark:bg-[#E0522A] dark:hover:bg-[#EF633B] border-2 border-[#251D1A] dark:border-[#FF9E7D]/40 shadow-[2px_2px_0_#251D1A] rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>ดาวน์โหลด .webmanifest</span>
            </button>
          </div>
        </div>
        <pre className="p-6 bg-[#241C19] dark:bg-[#120E0D] text-[#FFF4DF] text-xs sm:text-sm font-mono leading-relaxed overflow-x-auto">
          <code>{manifestCode}</code>
        </pre>
      </section>
    </div>
  );
}

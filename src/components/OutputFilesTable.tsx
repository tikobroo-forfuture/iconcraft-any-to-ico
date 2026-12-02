import { useState } from 'react';
import { Check, Download } from 'lucide-react';
import { GeneratedIconFile, OutputFormat } from '../types/icon';
import { FORMAT_LABELS, formatBytes, triggerBlobDownload } from '../utils/iconEngine';

interface OutputFilesTableProps {
  files: GeneratedIconFile[];
  isProcessing: boolean;
}

export function OutputFilesTable({ files, isProcessing }: OutputFilesTableProps) {
  const [formatFilter, setFormatFilter] = useState<'all' | OutputFormat>('all');
  const [downloadedId, setDownloadedId] = useState<string | null>(null);

  const availableFormats = Array.from(new Set(files.map((f) => f.format)));
  const filteredFiles =
    formatFilter === 'all' ? files : files.filter((f) => f.format === formatFilter);

  const handleDownloadSingle = (file: GeneratedIconFile) => {
    triggerBlobDownload(file.blob, file.fileName);
    setDownloadedId(file.id);
    setTimeout(() => {
      setDownloadedId((curr) => (curr === file.id ? null : curr));
    }, 1800);
  };

  return (
    <section
      aria-label="รายการไฟล์ไอคอนที่แปลงและบีบอัดแล้ว"
      className="bg-[#FFFFFF] dark:bg-[#221C19] border-2 border-[#E6D4B8] dark:border-[#3E312A] rounded-2xl overflow-hidden transition-colors"
    >
      <div className="px-6 py-4 border-b border-[#F0E2C8] dark:border-[#362B25] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#251D1A] dark:text-[#FFF7EB]">
            รายการไฟล์ที่พร้อมดาวน์โหลด
          </h2>
          <p className="text-sm text-[#615149] dark:text-[#CBBAA9] mt-0.5 tabular-nums">
            {isProcessing
              ? 'กำลังสร้างไฟล์ไอคอนและบีบอัดขนาด...'
              : `เลือกดาวน์โหลดทีละไฟล์ หรือกดดาวน์โหลดทั้งหมดทางด้านขวา (${files.length} ไฟล์)`}
          </p>
        </div>

        {/* Format Filter Tabs */}
        {availableFormats.length > 1 && (
          <div className="flex items-center gap-1 p-1 bg-[#FFF4D6] dark:bg-[#1A1412] border border-[#EED7A8] dark:border-[#3A2E28] rounded-xl overflow-x-auto">
            <button
              type="button"
              onClick={() => setFormatFilter('all')}
              className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                formatFilter === 'all'
                  ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] font-bold shadow-xs'
                  : 'text-[#615149] dark:text-[#CBBAA9] hover:text-[#251D1A] dark:hover:text-[#FFF7EB]'
              }`}
            >
              ทั้งหมด ({files.length})
            </button>
            {availableFormats.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  formatFilter === fmt
                    ? 'bg-[#FFFFFF] dark:bg-[#352A24] text-[#D4441D] dark:text-[#F6C445] font-bold shadow-xs'
                    : 'text-[#615149] dark:text-[#CBBAA9] hover:text-[#251D1A] dark:hover:text-[#FFF7EB]'
                }`}
              >
                {FORMAT_LABELS[fmt]}
              </button>
            ))}
          </div>
        )}
      </div>

      {isProcessing ? (
        <div className="divide-y divide-[#F5EBDA] dark:divide-[#302621]">
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="px-6 h-14 flex items-center justify-between gap-4 animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#F5E8CE] dark:bg-[#332823]" />
                <div className="w-40 h-4 rounded bg-[#F5E8CE] dark:bg-[#332823]" />
              </div>
              <div className="w-24 h-4 rounded bg-[#FAF1DE] dark:bg-[#2B221D]" />
              <div className="w-28 h-4 rounded bg-[#FAF1DE] dark:bg-[#2B221D]" />
              <div className="w-24 h-9 rounded-lg bg-[#F5E8CE] dark:bg-[#332823]" />
            </div>
          ))}
        </div>
      ) : filteredFiles.length === 0 ? (
        <div className="px-6 py-10 text-center text-sm text-[#615149] dark:text-[#CBBAA9]">
          ไม่มีไฟล์ผลลัพธ์ในรูปแบบที่เลือก
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F0E2C8] dark:border-[#362B25] bg-[#FFF6E0] dark:bg-[#2A221D] text-xs sm:text-sm font-semibold text-[#615149] dark:text-[#D5C5B5]">
                <th className="py-3 pl-6 pr-3">ชื่อไฟล์</th>
                <th className="py-3 px-3">ความละเอียด</th>
                <th className="py-3 px-3">การบีบอัด</th>
                <th className="py-3 px-3 text-right">ขนาดไฟล์</th>
                <th className="py-3 px-3 text-right">ลดขนาดลง</th>
                <th className="py-3 pl-3 pr-6 text-right">บันทึกไฟล์</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5EBDA] dark:divide-[#2F2520] text-sm">
              {filteredFiles.map((file) => {
                const isJustDownloaded = downloadedId === file.id;
                const sizeLabel =
                  file.sizes.length > 1
                    ? `${file.sizes[0]}–${file.sizes[file.sizes.length - 1]} px (${file.sizes.length} ชั้น)`
                    : `${file.sizes[0]} × ${file.sizes[0]} px`;

                return (
                  <tr
                    key={file.id}
                    className="hover:bg-[#FFFBF0] dark:hover:bg-[#2A221E] transition-colors"
                  >
                    <td className="py-3 pl-6 pr-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg border border-[#E6D4B8] dark:border-[#44362F] checkerboard-surface flex items-center justify-center shrink-0 overflow-hidden p-1">
                          {file.format === 'icns' ? (
                            <span className="font-mono text-[10px] font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                              ICNS
                            </span>
                          ) : (
                            <img
                              src={file.url}
                              alt={file.fileName}
                              referrerPolicy="no-referrer"
                              className="max-w-full max-h-full object-contain"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-mono text-xs sm:text-sm font-semibold text-[#251D1A] dark:text-[#FFF7EB] truncate max-w-[210px]">
                            {file.fileName}
                          </div>
                          <div className="text-xs text-[#7A685E] dark:text-[#A39082]">
                            ไฟล์ {FORMAT_LABELS[file.format]}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono text-xs sm:text-sm tabular-nums text-[#615149] dark:text-[#CBBAA9] whitespace-nowrap">
                      {sizeLabel}
                    </td>

                    <td className="py-3 px-3 text-xs sm:text-sm text-[#615149] dark:text-[#CBBAA9] whitespace-nowrap">
                      {file.compressionNote}
                    </td>

                    <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap">
                      <span className="font-bold text-[#251D1A] dark:text-[#FFF7EB]">
                        {formatBytes(file.sizeBytes)}
                      </span>
                      {file.uncompressedEstimateBytes > file.sizeBytes && (
                        <span className="block text-xs text-[#9C897C] dark:text-[#867467] line-through">
                          {formatBytes(file.uncompressedEstimateBytes)}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right text-xs sm:text-sm tabular-nums whitespace-nowrap">
                      {file.savingsPercent > 0 ? (
                        <span className="font-bold text-[#177A4D] dark:text-[#5EE09E]">
                          ประหยัด {file.savingsPercent}%
                        </span>
                      ) : (
                        <span className="text-[#9C897C] dark:text-[#867467]">มาตรฐาน</span>
                      )}
                    </td>

                    <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleDownloadSingle(file)}
                        className={`inline-flex items-center gap-1.5 h-9 px-3.5 text-xs sm:text-sm font-semibold rounded-lg border-2 transition-colors cursor-pointer whitespace-nowrap ${
                          isJustDownloaded
                            ? 'border-[#177A4D] dark:border-[#34B878] bg-[#E5F7EE] dark:bg-[#173526] text-[#177A4D] dark:text-[#5EE09E]'
                            : 'border-[#E6D4B8] dark:border-[#44362F] bg-[#FFFFFF] dark:bg-[#2A221E] text-[#251D1A] dark:text-[#FFF7EB] hover:border-[#D4441D] dark:hover:border-[#F6C445] hover:text-[#D4441D] dark:hover:text-[#F6C445]'
                        }`}
                      >
                        {isJustDownloaded ? (
                          <>
                            <Check className="w-4 h-4" aria-hidden="true" />
                            <span>บันทึกแล้ว</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-4 h-4" aria-hidden="true" />
                            <span>ดาวน์โหลด</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

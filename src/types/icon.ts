export type OutputFormat = 'ico' | 'icns' | 'png' | 'webp' | 'svg';

export type FitMode = 'cover' | 'contain' | 'fill';

export type CompressionMode = 'balanced' | 'maximum' | 'lossless';

export type PresetId = 'web-favicon' | 'windows-ico' | 'macos-icns' | 'pwa-mobile' | 'custom';

export type PreviewBackdrop = 'checker' | 'light' | 'dark';

export type ActiveSection = 'converter' | 'universal' | 'upscaler' | 'lab' | 'creative';

export type IconSubTab = 'workbench' | 'presets' | 'devices' | 'code';

export type LabSubTool = 'bg-remove' | 'svg-vector' | 'palette' | 'social-kit' | 'watermark-exif';

export interface ConversionSettings {
  preset: PresetId;
  formats: OutputFormat[];
  sizes: number[];
  fitMode: FitMode;
  paddingPercent: number; // 0 to 25
  borderRadiusPercent: number; // 0 to 50
  backgroundColor: string; // 'transparent' or hex '#ffffff'
  sharpenSmallIcons: boolean;
  autoCompress: boolean;
  compressionMode: CompressionMode;
  quality: number; // 40 to 100
  includeManifest: boolean;
}

export interface SourceImageItem {
  id: string;
  file: File;
  name: string;
  baseName: string;
  originalSize: number;
  width: number;
  height: number;
  mimeType: string;
  previewUrl: string;
}

export interface GeneratedIconFile {
  id: string;
  sourceId: string;
  fileName: string;
  format: OutputFormat;
  sizes: number[]; // single size for png/webp/svg, multiple sizes for ico/icns
  blob: Blob;
  url: string;
  sizeBytes: number;
  uncompressedEstimateBytes: number;
  savingsPercent: number;
  compressionNote: string;
}

export interface PresetDefinition {
  id: PresetId;
  label: string;
  shortDesc: string;
  formats: OutputFormat[];
  sizes: number[];
  includeManifest: boolean;
  recommendedFor: string;
}

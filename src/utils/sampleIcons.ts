import heroStudioImg from '../assets/images/hero_retro_studio_1796187758041.jpg';
import sampleCassetteImg from '../assets/images/sample_retro_cassette_1796187757430.jpg';
import sampleSunburstImg from '../assets/images/sample_retro_sunburst_1796187758732.jpg';
import sampleCameraImg from '../assets/images/sample_retro_camera_1796187759822.jpg';

export interface SampleAsset {
  id: string;
  label: string;
  subtitle: string;
  fileName: string;
  imageUrl: string;
  fallbackColor: string;
}

export const HERO_STUDIO_IMAGE = heroStudioImg;

export const SAMPLE_ASSETS: SampleAsset[] = [
  {
    id: 'retro-cassette',
    label: 'เทปคาสเซ็ตยุค 80',
    subtitle: 'สีส้ม-ฟ้าสดใส เหมาะกับแอปเพลงและเว็บ',
    fileName: 'retro-cassette-icon.jpg',
    imageUrl: sampleCassetteImg,
    fallbackColor: '#FDE8C4',
  },
  {
    id: 'retro-sunburst',
    label: 'ตะวันรุ่งเรโทร',
    subtitle: 'ลายเส้นสายรุ้งยุค 70 คมชัดแม้ขนาดเล็ก',
    fileName: 'retro-sunburst-icon.jpg',
    imageUrl: sampleSunburstImg,
    fallbackColor: '#FBE7C6',
  },
  {
    id: 'retro-camera',
    label: 'กล้องฟิล์มวินเทจ',
    subtitle: 'โทนเหลืองสดใส เหมาะกับร้านค้าและโปรไฟล์',
    fileName: 'retro-camera-icon.jpg',
    imageUrl: sampleCameraImg,
    fallbackColor: '#FFE885',
  },
];

export async function loadSampleAsFile(sample: SampleAsset): Promise<File> {
  const response = await fetch(sample.imageUrl);
  if (!response.ok) {
    throw new Error('ไม่สามารถโหลดภาพตัวอย่างได้');
  }
  const blob = await response.blob();
  return new File([blob], sample.fileName, { type: blob.type || 'image/jpeg' });
}

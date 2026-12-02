import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_ASPECT_RATIOS = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);
const ALLOWED_IMAGE_SIZES = new Set(['1K', '2K', '4K']);
const MAX_BASE64_LENGTH = 10 * 1024 * 1024; // ~7.5MB binary

const STYLE_PROMPTS: Record<string, string> = {
  '3d-clay':
    'Transform into a tactile 3D soft matte clay icon illustration, studio lighting, clean smooth rounded geometry, centered composition, warm cohesive colors, crisp silhouette.',
  glassmorphism:
    'Transform into a sleek frosted glassmorphism UI icon with subtle layered translucent glass panels, crisp specular edge highlights, clean modern composition.',
  'pixel-art':
    'Transform into crisp retro 16-bit pixel art icon with clean pixel clusters, bold readable silhouette, vibrant nostalgic palette, zero blur.',
  'minimal-vector':
    'Transform into an ultra-clean minimal flat geometric vector logo icon, bold balanced shapes, limited harmonious palette, crisp edges, modern brand mark.',
  'neon-badge':
    'Transform into a clean metallic enamel pin badge emblem with crisp gold/chrome outlines, tactile glossy finish, centered studio composition.',
  'watercolor-ink':
    'Transform into an editorial Japanese ink and warm watercolor illustration icon, crisp organic linework, clean negative space, refined artistic texture.',
};

function getConfiguredApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractImageFromResponse(response: {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        inlineData?: { data?: string; mimeType?: string };
        text?: string;
      }>;
    };
  }>;
}): { dataUrl: string; mimeType: string; note?: string } | null {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  let note: string | undefined;
  for (const part of parts) {
    if (part.inlineData?.data) {
      const mimeType = part.inlineData.mimeType || 'image/png';
      return {
        dataUrl: `data:${mimeType};base64,${part.inlineData.data}`,
        mimeType,
        note,
      };
    }
    if (part.text) {
      note = part.text;
    }
  }
  return null;
}

function mapGeminiError(err: unknown): { status: number; code: string; error: string } {
  const message = err instanceof Error ? err.message : String(err);
  if (/403|PERMISSION_DENIED|API_KEY_INVALID|400/i.test(message)) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      error:
        'API Key ไม่ถูกต้องหรือยังไม่ได้เปิดสิทธิ์ใช้งานโมเดลภาพ กรุณาตรวจสอบคีย์ใน Settings > Secrets',
    };
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(message)) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      error:
        'โควตาการใช้งานเต็มหรือโมเดลนี้ต้องใช้ API Key แบบเปิด Billing แล้ว กรุณาตั้งค่าใน Settings > Secrets',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    error: 'ไม่สามารถประมวลผลภาพด้วย AI ได้ในขณะนี้ กรุณาลองใหม่อีกครั้งหรือใช้โหมดประมวลผลในเบราว์เซอร์',
  };
}

function validateImageInput(
  imageBase64: unknown,
  mimeType: unknown
): { ok: true; data: string; mime: string } | { ok: false; error: string } {
  if (typeof imageBase64 !== 'string' || typeof mimeType !== 'string') {
    return { ok: false, error: 'กรุณาส่งข้อมูลรูปภาพที่ถูกต้อง' };
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return { ok: false, error: 'รองรับเฉพาะไฟล์ภาพ PNG, JPEG และ WebP สำหรับโหมด AI' };
  }
  const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
  if (!cleanBase64 || cleanBase64.length > MAX_BASE64_LENGTH) {
    return { ok: false, error: 'ขนาดรูปภาพเกินขีดจำกัดที่รองรับ (สูงสุด ~7 MB)' };
  }
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(cleanBase64)) {
    return { ok: false, error: 'รูปแบบข้อมูล Base64 ของรูปภาพไม่ถูกต้อง' };
  }
  return { ok: true, data: cleanBase64, mime: mimeType };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Check whether server-side Gemini API key is configured (never exposes secret values)
  app.get('/api/ai/status', (_req: Request, res: Response) => {
    const configured = Boolean(getConfiguredApiKey());
    res.json({ configured });
  });

  // AI Super-Resolution Upscale (2K / 4K via gemini-nano-banana-2.1)
  app.post('/api/ai/upscale', async (req: Request, res: Response) => {
    const apiKey = getConfiguredApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error:
          'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Settings > Secrets — คุณสามารถใช้งานโหมด Local HD 2x/4x ได้ทันที หรือเพิ่มคีย์ภายหลังเพื่อเปิดใช้ AI Super-Res',
      });
      return;
    }

    const { imageBase64, mimeType, targetSize, aspectRatio } = req.body ?? {};
    const imgCheck = validateImageInput(imageBase64, mimeType);
    if (!imgCheck.ok) {
      res.status(400).json({ code: 'INVALID_INPUT', error: imgCheck.error });
      return;
    }

    const size =
      typeof targetSize === 'string' && ALLOWED_IMAGE_SIZES.has(targetSize) ? targetSize : '2K';
    const ratio =
      typeof aspectRatio === 'string' && ALLOWED_ASPECT_RATIOS.has(aspectRatio)
        ? aspectRatio
        : '1:1';

    try {
      const ai = createGeminiClient(apiKey);
      const response = await ai.models.generateContent({
        model: 'gemini-nano-banana-2.1',
        contents: {
          parts: [
            {
              inlineData: {
                data: imgCheck.data,
                mimeType: imgCheck.mime,
              },
            },
            {
              text: 'Upscale and enhance this image to ultra-crisp high resolution. Preserve exact composition, identity, proportions, text, and original colors faithfully while reconstructing sharp edges, clean textures, and removing compression artifacts or pixelation.',
            },
          ],
        },
        config: {
          imageConfig: {
            aspectRatio: ratio,
            imageSize: size,
          },
        },
      });

      const extracted = extractImageFromResponse(response);
      if (!extracted) {
        res.status(502).json({
          code: 'NO_IMAGE_RETURNED',
          error: 'โมเดลไม่ได้ส่งรูปภาพกลับมา กรุณาลองใหม่อีกครั้ง',
        });
        return;
      }

      res.json({
        imageDataUrl: extracted.dataUrl,
        mimeType: extracted.mimeType,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ code: mapped.code, error: mapped.error });
    }
  });

  // AI Icon & Image Restyler / Generator (via gemini-3.1-flash-lite-image)
  app.post('/api/ai/restyle', async (req: Request, res: Response) => {
    const apiKey = getConfiguredApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error:
          'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Settings > Secrets — ลองใช้โหมด "ฟิลเตอร์ครีเอทีฟทันที" ด้านล่าง หรือเพิ่มคีย์ในภายหลังเพื่อใช้โหมด AI',
      });
      return;
    }

    const { imageBase64, mimeType, stylePreset, prompt, aspectRatio } = req.body ?? {};
    const styleKey = typeof stylePreset === 'string' ? stylePreset : '3d-clay';
    const styleDirective = STYLE_PROMPTS[styleKey] || STYLE_PROMPTS['3d-clay'];
    const userPrompt =
      typeof prompt === 'string' ? prompt.trim().slice(0, 600) : '';
    const ratio =
      typeof aspectRatio === 'string' && ALLOWED_ASPECT_RATIOS.has(aspectRatio)
        ? aspectRatio
        : '1:1';

    const parts: Array<
      { inlineData: { data: string; mimeType: string } } | { text: string }
    > = [];

    if (imageBase64) {
      const imgCheck = validateImageInput(imageBase64, mimeType);
      if (!imgCheck.ok) {
        res.status(400).json({ code: 'INVALID_INPUT', error: imgCheck.error });
        return;
      }
      parts.push({
        inlineData: {
          data: imgCheck.data,
          mimeType: imgCheck.mime,
        },
      });
      parts.push({
        text: `${styleDirective}${userPrompt ? ` Additional user direction: ${userPrompt}` : ''} Keep the core subject recognizable and centered as an iconic asset.`,
      });
    } else {
      if (!userPrompt) {
        res.status(400).json({
          code: 'INVALID_INPUT',
          error: 'กรุณาพิมพ์คำอธิบายไอคอน/ภาพที่ต้องการสร้าง หรืออัปโหลดรูปภาพต้นแบบ',
        });
        return;
      }
      parts.push({
        text: `Create a high-craft standalone icon/graphic asset: ${userPrompt}. ${styleDirective}`,
      });
    }

    try {
      const ai = createGeminiClient(apiKey);
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: ratio,
          },
        },
      });

      const extracted = extractImageFromResponse(response);
      if (!extracted) {
        res.status(502).json({
          code: 'NO_IMAGE_RETURNED',
          error: 'โมเดลไม่ได้ส่งรูปภาพกลับมา กรุณาลองปรับคำสั่งแล้วลองใหม่อีกครั้ง',
        });
        return;
      }

      res.json({
        imageDataUrl: extracted.dataUrl,
        mimeType: extracted.mimeType,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ code: mapped.code, error: mapped.error });
    }
  });

  // Frontend middleware (Vite dev in development, static dist in production)
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IconCraft Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

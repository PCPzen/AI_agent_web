import { generateText } from 'ai';
import { z } from 'zod';
import { getModel } from '@/lib/model';
import type {
  AnimeAtmosphere,
  SceneLayout,
  VideoStoryboard,
  VideoStyle,
} from '@/lib/video/types';

export const maxDuration = 60;

const requestSchema = z.object({
  topic: z.string().trim().min(2).max(12000),
  style: z.enum(['motion', 'anime']).default('motion'),
  sceneCount: z.number().int().min(3).max(6).default(4),
});

function normalizeCameraMove(val: unknown): 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' {
  if (typeof val !== 'string') return 'zoom-in';
  const s = val.toLowerCase();
  if (s.includes('out')) return 'zoom-out';
  if (s.includes('left')) return 'pan-left';
  if (s.includes('right')) return 'pan-right';
  return 'zoom-in';
}

function normalizeAtmosphere(val: unknown): AnimeAtmosphere {
  if (typeof val !== 'string') return 'shonen-energy';
  const s = val.toLowerCase();
  if (s.includes('sakura') || s.includes('sunset') || s.includes('dawn')) return 'sakura-sunset';
  if (s.includes('cosmic') || s.includes('nebula') || s.includes('space') || s.includes('abyss')) return 'cosmic-nebula';
  if (s.includes('neon') || s.includes('rain') || s.includes('cyber')) return 'neon-rain';
  return 'shonen-energy';
}

function normalizeLayout(val: unknown): SceneLayout {
  if (typeof val !== 'string') return 'title';
  const s = val.toLowerCase();
  if (s.includes('bullet')) return 'bullets';
  if (s.includes('stat') || s.includes('chart')) return 'stats';
  if (s.includes('anime') || s.includes('cinematic')) return 'anime-cinematic';
  if (s.includes('outro') || s.includes('end')) return 'outro';
  return 'title';
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

const sceneSchema = z.object({
  id: z.string().optional(),
  layout: z.unknown().optional().transform(normalizeLayout),
  durationSec: z.unknown().optional().transform((v) => clampNumber(v, 2.5, 8, 4.5)),
  badge: z.string().optional().catch(undefined),
  headline: z.string().min(1).catch('Scene'),
  subtext: z.string().catch(''),
  bullets: z.array(z.string()).max(4).optional().catch(undefined),
  stats: z
    .array(
      z.object({
        label: z.string().catch('Metric'),
        value: z.unknown().optional().transform((v) => clampNumber(v, 5, 100, 75)),
        displayValue: z.string().catch('75%'),
      })
    )
    .max(4)
    .optional()
    .catch(undefined),
  subtitle: z.string().optional().catch(undefined),
  cameraMove: z.unknown().optional().transform(normalizeCameraMove),
  atmosphere: z.unknown().optional().transform(normalizeAtmosphere),
  accentColor: z.string().catch('#f59e0b'),
  klingPrompt: z.string().optional().catch(undefined),
});

const storyboardSchema = z.object({
  title: z.string().min(1).catch('AI Video Storyboard'),
  scenes: z.array(sceneSchema).min(2).max(6),
});

function buildPrompt(topic: string, style: VideoStyle, sceneCount: number): string {
  const targetDurationPerScene = sceneCount >= 6 ? 6.6 : 4.2;

  if (style === 'anime') {
    return [
      'You are an elite Anime Director & Cinematic Storyboard Designer (ufotable / Makoto Shinkai / MAPPA quality).',
      `Create a dramatic ${sceneCount}-scene ANIME CINEMATIC storyboard for the topic: "${topic}".`,
      `Target about ${targetDurationPerScene} seconds per scene.`,
      'Match the user\'s language (Thai if topic is Thai, English if English) for title, headline, subtext, badge, and dramatic anime subtitles.',
      'For EVERY scene, ALSO write a high-detail English `klingPrompt` (for Kling AI / Veo / Midjourney) describing camera motion, lighting, Sakuga anime effects, atmosphere, and composition.',
      'Return ONLY valid raw JSON (no markdown fences, no commentary) matching this exact schema:',
      '{',
      '  "title": "string",',
      '  "scenes": [',
      '    {',
      '      "id": "scene-1",',
      '      "layout": "anime-cinematic",',
      `      "durationSec": ${targetDurationPerScene},`,
      '      "badge": "ACT I · PROLOGUE",',
      '      "headline": "Short dramatic title (max 36 chars)",',
      '      "subtext": "Short poetic narrative line",',
      '      "subtitle": "Cinematic anime dialogue/narration subtitle at bottom",',
      '      "cameraMove": "zoom-in" | "zoom-out" | "pan-left" | "pan-right",',
      '      "atmosphere": "neon-rain" | "sakura-sunset" | "shonen-energy" | "cosmic-nebula",',
      '      "accentColor": "#f43f5e" | "#38bdf8" | "#f59e0b" | "#a855f7",',
      '      "klingPrompt": "Detailed English cinematic anime prompt with camera movement and lighting"',
      '    }',
      '  ]',
      '}',
    ].join('\n');
  }

  return [
    'You are an Apple-keynote / Claude-artifact-level Motion Graphics Director.',
    `Create a crisp, visually engaging ${sceneCount}-scene MOTION GRAPHICS explainer video storyboard for: "${topic}".`,
    'Match the user\'s language (Thai if topic is Thai, English if English). Keep headlines punchy (under 36 chars) and bullets concise so they look razor-sharp on 60fps video.',
    'Vary layouts across scenes: start with "title", include at least one "bullets" and one "stats" (with 3-4 realistic visual metrics 0..100), and end with "outro".',
    'Return ONLY valid raw JSON (no markdown fences, no commentary) matching this exact schema:',
    '{',
    '  "title": "string",',
    '  "scenes": [',
    '    {',
    '      "id": "scene-1",',
    '      "layout": "title" | "bullets" | "stats" | "outro",',
    `      "durationSec": ${targetDurationPerScene},`,
    '      "badge": "01 · INTRO",',
    '      "headline": "Punchy headline",',
    '      "subtext": "Short supporting tagline",',
    '      "bullets": ["Point 1", "Point 2", "Point 3"],',
    '      "stats": [{"label": "Metric", "value": 88, "displayValue": "88%"}],',
    '      "accentColor": "#f59e0b" | "#38bdf8" | "#10b981" | "#818cf8"',
    '    }',
    '  ]',
    '}',
  ].join('\n');
}

function extractJsonObject(raw: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}

export async function POST(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const parsedReq = requestSchema.safeParse(body);
  if (!parsedReq.success) {
    const rawTopic = typeof (body as { topic?: unknown })?.topic === 'string'
      ? (body as { topic: string }).topic.trim()
      : '';
    const errMsg =
      rawTopic.length > 12000
        ? 'ข้อความยาวเกินไป (รองรับสูงสุด 12,000 ตัวอักษร)'
        : 'กรุณาระบุหัวข้อวิดีโออย่างน้อย 2 ตัวอักษร';
    return Response.json({ error: errMsg }, { status: 400 });
  }

  const { topic, style, sceneCount } = parsedReq.data;

  try {
    const model = getModel('fast');
    const result = await generateText({
      model,
      prompt: buildPrompt(topic, style, sceneCount),
      temperature: style === 'anime' ? 0.6 : 0.35,
    });

    const jsonText = extractJsonObject(result.text);
    const rawJson = JSON.parse(jsonText);
    const validated = storyboardSchema.parse(rawJson);

    const storyboard: VideoStoryboard = {
      title: validated.title,
      style,
      scenes: validated.scenes.map((sc, idx) => ({
        ...sc,
        id: sc.id || `scene-${idx + 1}`,
        layout: style === 'anime' ? 'anime-cinematic' : sc.layout,
        accentColor: /^#[0-9a-fA-F]{6}$/.test(sc.accentColor)
          ? sc.accentColor
          : '#f59e0b',
      })),
    };

    return Response.json({ storyboard });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to generate video storyboard.';
    return Response.json(
      { error: `สร้าง Storyboard ไม่สำเร็จ: ${msg.slice(0, 180)}` },
      { status: 502 }
    );
  }
}

import { generateText } from 'ai';
import { z } from 'zod';
import { getModel } from '@/lib/model';

export const maxDuration = 600;

const COMFY_BASE_URL = (process.env.COMFYUI_URL || 'http://127.0.0.1:8188').replace(/\/$/, '');

const generateSchema = z.object({
  prompt: z.string().trim().min(2).max(4000),
  negativePrompt: z.string().max(1000).optional(),
  mode: z.enum(['anime-image', 'wan-video']).default('anime-image'),
  aspect: z.enum(['16:9', '9:16']).default('16:9'),
  frames: z.number().int().min(17).max(81).optional(),
  qualityPreset: z.enum(['fast-smooth', 'ultra-smooth']).optional(),
  segmentIndex: z.number().int().min(1).max(6).optional(),
  totalSegments: z.number().int().min(1).max(6).optional(),
  baseSeed: z.number().int().optional(),
  autoEnhance: z.boolean().optional(),
  checkpoint: z.string().optional(),
  diffusionModel: z.string().optional(),
});

async function fetchJsonWithTimeout(url: string, timeoutMs = 2500) {
  const res = await fetch(url, {
    method: 'GET',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function extractInputChoices(objectInfo: unknown, nodeName: string, fieldName: string): string[] {
  try {
    const node = (objectInfo as Record<string, { input?: { required?: Record<string, unknown[]> } }>)?.[nodeName];
    const choices = node?.input?.required?.[fieldName]?.[0];
    return Array.isArray(choices) ? choices.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function GET(): Promise<Response> {
  try {
    const stats = await fetchJsonWithTimeout(`${COMFY_BASE_URL}/system_stats`, 2500);
    const device = Array.isArray(stats?.devices) ? stats.devices[0] : null;

    const [ckptInfo, unetInfo] = await Promise.allSettled([
      fetchJsonWithTimeout(`${COMFY_BASE_URL}/object_info/CheckpointLoaderSimple`, 2500),
      fetchJsonWithTimeout(`${COMFY_BASE_URL}/object_info/UNETLoader`, 2500),
    ]);

    const checkpoints =
      ckptInfo.status === 'fulfilled'
        ? extractInputChoices(ckptInfo.value, 'CheckpointLoaderSimple', 'ckpt_name')
        : [];
    const diffusionModels =
      unetInfo.status === 'fulfilled'
        ? extractInputChoices(unetInfo.value, 'UNETLoader', 'unet_name')
        : [];

    const vramTotalGB = device?.vram_total
      ? +(device.vram_total / 1024 ** 3).toFixed(1)
      : null;
    const vramFreeGB = device?.vram_free
      ? +(device.vram_free / 1024 ** 3).toFixed(1)
      : null;

    return Response.json({
      online: true,
      url: COMFY_BASE_URL,
      gpuName: typeof device?.name === 'string' ? device.name : 'Local GPU',
      vramTotalGB,
      vramFreeGB,
      checkpoints,
      diffusionModels,
    });
  } catch {
    return Response.json({
      online: false,
      url: COMFY_BASE_URL,
      gpuName: null,
      vramTotalGB: null,
      vramFreeGB: null,
      checkpoints: [],
      diffusionModels: [],
    });
  }
}

function buildAnimeImageWorkflow(opts: {
  prompt: string;
  negativePrompt: string;
  checkpoint: string;
  width: number;
  height: number;
  seed: number;
}) {
  return {
    '1': {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: opts.checkpoint },
    },
    '2': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: `masterpiece, best quality, anime film keyframe, cinematic lighting, ${opts.prompt}`,
        clip: ['1', 1],
      },
    },
    '3': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: opts.negativePrompt,
        clip: ['1', 1],
      },
    },
    '4': {
      class_type: 'EmptyLatentImage',
      inputs: {
        width: opts.width,
        height: opts.height,
        batch_size: 1,
      },
    },
    '5': {
      class_type: 'KSampler',
      inputs: {
        seed: opts.seed,
        steps: 24,
        cfg: 6,
        sampler_name: 'euler_ancestral',
        scheduler: 'normal',
        denoise: 1,
        model: ['1', 0],
        positive: ['2', 0],
        negative: ['3', 0],
        latent_image: ['4', 0],
      },
    },
    '6': {
      class_type: 'VAEDecode',
      inputs: {
        samples: ['5', 0],
        vae: ['1', 2],
      },
    },
    '7': {
      class_type: 'SaveImage',
      inputs: {
        filename_prefix: 'ai_studio_anime',
        images: ['6', 0],
      },
    },
  };
}

function buildWanVideoWorkflow(opts: {
  prompt: string;
  negativePrompt: string;
  diffusionModel: string;
  width: number;
  height: number;
  frames: number;
  steps: number;
  fps: number;
  shift: number;
  seed: number;
}) {
  return {
    '1': {
      class_type: 'UNETLoader',
      inputs: {
        unet_name: opts.diffusionModel,
        weight_dtype: 'fp8_e4m3fn',
      },
    },
    '10': {
      class_type: 'ModelSamplingSD3',
      inputs: {
        model: ['1', 0],
        shift: opts.shift,
      },
    },
    '2': {
      class_type: 'CLIPLoader',
      inputs: {
        clip_name: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
        type: 'wan',
      },
    },
    '3': {
      class_type: 'VAELoader',
      inputs: {
        vae_name: 'wan_2.1_vae.safetensors',
      },
    },
    '4': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: `masterpiece anime film, ultra-smooth fluid sakuga animation, dynamic volumetric lighting, crisp lineart, temporal consistency, ${opts.prompt}`,
        clip: ['2', 0],
      },
    },
    '5': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: opts.negativePrompt,
        clip: ['2', 0],
      },
    },
    '6': {
      class_type: 'EmptyHunyuanLatentVideo',
      inputs: {
        width: opts.width,
        height: opts.height,
        length: opts.frames,
        batch_size: 1,
      },
    },
    '7': {
      class_type: 'KSampler',
      inputs: {
        seed: opts.seed,
        steps: opts.steps,
        cfg: 6,
        sampler_name: 'uni_pc',
        scheduler: 'simple',
        denoise: 1,
        model: ['10', 0],
        positive: ['4', 0],
        negative: ['5', 0],
        latent_image: ['6', 0],
      },
    },
    '8': {
      class_type: 'VAEDecode',
      inputs: {
        samples: ['7', 0],
        vae: ['3', 0],
      },
    },
    '9': {
      class_type: 'SaveAnimatedWEBP',
      inputs: {
        filename_prefix: 'ai_studio_wan',
        fps: opts.fps,
        lossless: false,
        quality: 92,
        method: 'default',
        images: ['8', 0],
      },
    },
  };
}


async function interruptAndFreeComfyGPU(): Promise<{ interrupted: boolean }> {
  try {
    await Promise.allSettled([
      fetch(`${COMFY_BASE_URL}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clear: true }),
        signal: AbortSignal.timeout(3000),
      }),
      fetch(`${COMFY_BASE_URL}/interrupt`, {
        method: 'POST',
        signal: AbortSignal.timeout(3000),
      }),
    ]);

    // Give ComfyUI a brief moment to stop the active step, then unload models & free VRAM
    await new Promise((r) => setTimeout(r, 350));
    await fetch(`${COMFY_BASE_URL}/free`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unload_models: true, free_memory: true }),
      signal: AbortSignal.timeout(4000),
    }).catch(() => {});

    return { interrupted: true };
  } catch {
    return { interrupted: false };
  }
}

export async function DELETE(): Promise<Response> {
  const result = await interruptAndFreeComfyGPU();
  return Response.json(result);
}

export async function POST(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = generateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: 'ข้อมูล Prompt ไม่ถูกต้อง' }, { status: 400 });
  }

  const {
    prompt: rawPrompt,
    mode,
    aspect,
    autoEnhance,
    qualityPreset = 'ultra-smooth',
    segmentIndex = 1,
    totalSegments = 1,
    baseSeed,
  } = parsed.data;
  const frames = parsed.data.frames ?? 49;

  // Optional Thai->English / cinematic prompt enhancement for better Wan 2.1 & Animagine quality
  let prompt = rawPrompt;
  const hasThai = /[\u0E00-\u0E7F]/.test(rawPrompt);
  if (autoEnhance || hasThai || totalSegments > 1) {
    try {
      const continuityNote =
        totalSegments > 1
          ? `This is continuous shot ${segmentIndex} of ${totalSegments} in a single epic ${totalSegments * 5}-second anime sequence. Keep the EXACT same character design, outfit, lighting palette, and environment, while advancing the camera and action smoothly (opening buildup -> rising intensity -> explosive climax -> dramatic aftermath).`
          : '';

      const enhanced = await generateText({
        model: getModel('fast'),
        prompt: [
          'Convert the following video/anime idea into ONE concise, ultra-epic English cinematic prompt optimized for Wan 2.1 anime video generation.',
          continuityNote,
          'Include: fluid high-frame-rate motion, dramatic camera choreography (orbit/tracking/push-in), volumetric lighting, particles/aura, ufotable/MAPPA movie sakuga quality, zero flicker.',
          'Return ONLY the English prompt paragraph (no quotes, no explanation, max 85 words).',
          `Idea: ${rawPrompt}`,
        ]
          .filter(Boolean)
          .join('\n'),
        temperature: 0.45,
      });
      if (enhanced.text.trim()) {
        prompt = enhanced.text.trim().replace(/^["']|["']$/g, '');
      }
    } catch {
      // Fallback to raw prompt if enhancement fails
    }
  }
  const negativePrompt =
    parsed.data.negativePrompt ||
    'lowres, flickering, jitter, static freeze, morphing artifacts, bad anatomy, bad hands, blurry, watermark, text, signature, deformed, ugly, worst quality';

  // Check ComfyUI availability and discover models if not explicitly provided
  let checkpoints: string[] = [];
  let diffusionModels: string[] = [];
  try {
    const [ckptInfo, unetInfo] = await Promise.all([
      fetchJsonWithTimeout(`${COMFY_BASE_URL}/object_info/CheckpointLoaderSimple`, 3000),
      fetchJsonWithTimeout(`${COMFY_BASE_URL}/object_info/UNETLoader`, 3000),
    ]);
    checkpoints = extractInputChoices(ckptInfo, 'CheckpointLoaderSimple', 'ckpt_name');
    diffusionModels = extractInputChoices(unetInfo, 'UNETLoader', 'unet_name');
  } catch {
    return Response.json(
      {
        error: `เชื่อมต่อ ComfyUI ไม่ได้ (${COMFY_BASE_URL}) กรุณาเปิด ComfyUI ด้วย --lowvram --port 8188 ก่อนครับ`,
      },
      { status: 503 }
    );
  }

  const seed = typeof baseSeed === 'number' ? baseSeed + (segmentIndex - 1) : Math.floor(Math.random() * 2_000_000_000);
  let workflow: Record<string, unknown>;

  if (mode === 'wan-video') {
    const selectedWan =
      parsed.data.diffusionModel ||
      diffusionModels.find((m) => /wan.*1.3b/i.test(m)) ||
      diffusionModels.find((m) => /wan/i.test(m)) ||
      diffusionModels[0];

    if (!selectedWan) {
      return Response.json(
        {
          error:
            'ไม่พบไฟล์โมเดล Wan 2.1 ใน ComfyUI/models/diffusion_models/ (แนะนำ wan2.1_t2v_1.3B_bf16.safetensors)',
        },
        { status: 400 }
      );
    }

    const isUltra = qualityPreset === 'ultra-smooth';
    workflow = buildWanVideoWorkflow({
      prompt,
      negativePrompt,
      diffusionModel: selectedWan,
      width: isUltra
        ? (aspect === '16:9' ? 832 : 480)
        : (aspect === '16:9' ? 640 : 384),
      height: isUltra
        ? (aspect === '16:9' ? 480 : 832)
        : (aspect === '16:9' ? 384 : 640),
      frames,
      steps: isUltra ? 20 : 12,
      fps: isUltra ? 24 : 16,
      shift: isUltra ? 8.0 : 6.0,
      seed,
    });
  } else {
    const selectedCkpt =
      parsed.data.checkpoint ||
      checkpoints.find((c) => /animagine|illustrious|pony|anime/i.test(c)) ||
      checkpoints[0];

    if (!selectedCkpt) {
      return Response.json(
        {
          error:
            'ไม่พบไฟล์โมเดลภาพอนิเมะใน ComfyUI/models/checkpoints/ (แนะนำ animagine-xl-4.0-opt.safetensors)',
        },
        { status: 400 }
      );
    }

    workflow = buildAnimeImageWorkflow({
      prompt,
      negativePrompt,
      checkpoint: selectedCkpt,
      width: aspect === '16:9' ? 1024 : 576,
      height: aspect === '16:9' ? 576 : 1024,
      seed,
    });
  }

  try {
    const submitRes = await fetch(`${COMFY_BASE_URL}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!submitRes.ok) {
      const errTxt = await submitRes.text();
      return Response.json(
        { error: `ComfyUI ปฏิเสธ Workflow: ${errTxt.slice(0, 200)}` },
        { status: 502 }
      );
    }

    const { prompt_id: promptId } = (await submitRes.json()) as { prompt_id?: string };
    if (!promptId) {
      return Response.json({ error: 'ComfyUI ไม่ได้ส่ง prompt_id กลับมา' }, { status: 502 });
    }

    // Poll history until finished
    const maxWaitMs = mode === 'wan-video' ? 600_000 : 90_000;
    const deadline = Date.now() + maxWaitMs;
    let outputFile: { filename: string; subfolder: string; type: string } | null = null;

    while (Date.now() < deadline) {
      if (req.signal.aborted) {
        await interruptAndFreeComfyGPU();
        return Response.json({ error: 'ยกเลิกการเจนวิดีโอและหยุดการทำงานของ GPU แล้ว' }, { status: 499 });
      }
      await new Promise((r) => setTimeout(r, 1200));
      const histRes = await fetch(`${COMFY_BASE_URL}/history/${encodeURIComponent(promptId)}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!histRes.ok) continue;
      const hist = await histRes.json();
      const entry = hist?.[promptId];
      if (!entry) continue;

      if (entry?.status?.status_str === 'error') {
        return Response.json(
          { error: 'ComfyUI เกิดข้อผิดพลาดระหว่างเจน (ตรวจสอบว่ามีโมเดลครบและรัน --lowvram)' },
          { status: 502 }
        );
      }

      const outputs = entry?.outputs as Record<string, { images?: Array<{ filename: string; subfolder?: string; type?: string }> }> | undefined;
      if (outputs) {
        for (const nodeOut of Object.values(outputs)) {
          if (Array.isArray(nodeOut?.images) && nodeOut.images.length > 0) {
            const first = nodeOut.images[0];
            outputFile = {
              filename: first.filename,
              subfolder: first.subfolder || '',
              type: first.type || 'output',
            };
            break;
          }
        }
      }
      if (outputFile) break;
    }

    if (!outputFile) {
      return Response.json(
        { error: 'ComfyUI ใช้เวลานานเกินกำหนด (Timeout)' },
        { status: 504 }
      );
    }

    const viewUrl = `${COMFY_BASE_URL}/view?filename=${encodeURIComponent(outputFile.filename)}&subfolder=${encodeURIComponent(outputFile.subfolder)}&type=${encodeURIComponent(outputFile.type)}`;
    const fileRes = await fetch(viewUrl, { signal: AbortSignal.timeout(15_000) });
    if (!fileRes.ok) {
      return Response.json({ error: 'ไม่สามารถดึงไฟล์ผลลัพธ์จาก ComfyUI ได้' }, { status: 502 });
    }

    const mediaType =
      fileRes.headers.get('content-type') ||
      (outputFile.filename.endsWith('.webp') ? 'image/webp' : 'image/png');
    const arrayBuf = await fileRes.arrayBuffer();
    const base64 = Buffer.from(arrayBuf).toString('base64');

    return Response.json({
      dataUrl: `data:${mediaType};base64,${base64}`,
      mediaType,
      filename: outputFile.filename,
      usedPrompt: prompt,
      mode,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown ComfyUI error';
    return Response.json(
      { error: `เกิดข้อผิดพลาดในการเชื่อมต่อ ComfyUI: ${msg.slice(0, 180)}` },
      { status: 502 }
    );
  }
}

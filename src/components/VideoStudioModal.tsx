'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clapperboard,
  Copy,
  Cpu,
  Download,
  Film,
  ImagePlus,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { renderVideoFrame } from '@/lib/video/renderScene';
import type {
  AspectRatio,
  VideoScene,
  VideoStoryboard,
  VideoStyle,
} from '@/lib/video/types';


interface ComfyStatus {
  online: boolean;
  gpuName: string | null;
  vramTotalGB: number | null;
  vramFreeGB: number | null;
  checkpoints: string[];
  diffusionModels: string[];
}

interface VideoStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_STORYBOARDS: Record<VideoStyle, VideoStoryboard> = {
  motion: {
    title: 'AI Agent Builder ใน 15 วินาที',
    style: 'motion',
    scenes: [
      {
        id: 'demo-m-1',
        layout: 'title',
        durationSec: 3.5,
        badge: '01 · INTRO',
        headline: 'AI Agent Studio',
        subtext: 'เปลี่ยนไอเดียให้เป็นระบบอัตโนมัติและวิดีโอในไม่กี่วินาที',
        accentColor: '#f59e0b',
      },
      {
        id: 'demo-m-2',
        layout: 'bullets',
        durationSec: 4.5,
        badge: '02 · CORE CAPABILITIES',
        headline: '3 พลังหลักของ AI Agent',
        subtext: '',
        bullets: [
          'คิดวิเคราะห์หลายขั้นตอนด้วย Deep Reasoning',
          'เรียกใช้เครื่องมือจริง (คำนวณ, อ่านเว็บ, วิเคราะห์ภาพ)',
          'สร้างแผนภาพและวิดีโอ Motion Graphics ได้ทันที',
        ],
        accentColor: '#38bdf8',
      },
      {
        id: 'demo-m-3',
        layout: 'stats',
        durationSec: 4.5,
        badge: '03 · PERFORMANCE',
        headline: 'ความแม่นยำและประสิทธิภาพ',
        subtext: '',
        stats: [
          { label: 'ความแม่นยำเมื่อใช้ Tools', value: 100, displayValue: '100%' },
          { label: 'ความเร็วในการตอบ (Fast)', value: 92, displayValue: '92%' },
          { label: 'การเข้าใจบริบทภาษาไทย', value: 95, displayValue: '95%' },
        ],
        accentColor: '#10b981',
      },
      {
        id: 'demo-m-4',
        layout: 'outro',
        durationSec: 3.5,
        badge: '04 · READY',
        headline: 'พร้อมสร้างผลงานของคุณแล้ว',
        subtext: 'พิมพ์หัวข้อด้านบนเพื่อเจนวิดีโอใหม่และ Export เป็นไฟล์ .webm ได้เลย',
        accentColor: '#818cf8',
      },
    ],
  },
  anime: {
    title: 'Cyber Ronin: Awakening',
    style: 'anime',
    scenes: [
      {
        id: 'demo-a-1',
        layout: 'anime-cinematic',
        durationSec: 4,
        badge: 'ACT I · NEON RAIN',
        headline: 'ค่ำคืนแห่งนีออน',
        subtext: 'ท่ามกลางสายฝนแห่งเมืองไซเบอร์ปี 2099',
        subtitle: '“ในเมืองที่ไม่เคยหลับใหล มีเพียงดาบเล่มนี้ที่ยังคงตื่นอยู่...”',
        cameraMove: 'zoom-in',
        atmosphere: 'neon-rain',
        accentColor: '#38bdf8',
        klingPrompt:
          'Cinematic anime wide shot, lone cyber samurai standing on a rain-soaked neon skyscraper rooftop at night, glowing cyan reflections, ufotable lighting, slow dramatic push-in camera, 4k anime film',
      },
      {
        id: 'demo-a-2',
        layout: 'anime-cinematic',
        durationSec: 4,
        badge: 'ACT II · AWAKENING',
        headline: 'ปลุกพลังเปลวเพลิง',
        subtext: 'จังหวะปะทะระดับ Sakuga ความเร็วเหนือแสง',
        subtitle: '“ขีดจำกัดมีไว้เพื่อก้าวข้าม — เปิดใช้งานโหมดโอเวอร์ไดรฟ์!”',
        cameraMove: 'zoom-out',
        atmosphere: 'shonen-energy',
        accentColor: '#f43f5e',
        klingPrompt:
          'Dynamic shonen anime action cut, crimson energy aura exploding around hero, intense radial speed lines, flying sparks and embers, dramatic dutch angle zoom-out, MAPPA sakuga animation',
      },
      {
        id: 'demo-a-3',
        layout: 'anime-cinematic',
        durationSec: 4,
        badge: 'ACT III · DAWN',
        headline: 'รุ่งอรุณใต้กลีบซากุระ',
        subtext: 'บทสรุปแห่งการเดินทางครั้งใหม่',
        subtitle: '“และนี่คือจุดเริ่มต้นของตำนานบทใหม่...”',
        cameraMove: 'pan-right',
        atmosphere: 'sakura-sunset',
        accentColor: '#f59e0b',
        klingPrompt:
          'Makoto Shinkai anime golden hour sunset, glowing sakura petals drifting across orange-violet sky, lens flare, slow cinematic pan right, emotional anime finale',
      },
    ],
  },
};

const QUICK_TOPICS: Record<VideoStyle, string[]> = {
  motion: [
    'อธิบายการทำงานของ AI Agent ใน 4 ขั้นตอน',
    'เปรียบเทียบ AI Agent Builder vs AI Researcher',
    'สรุปเทรนด์เทคโนโลยีเว็บและ AI ปี 2026',
  ],
  anime: [
    'นักรบไซเบอร์ซามูไรปกป้องเมืองนีออนจาก AI ยักษ์',
    'จอมเวทย์สาวแห่งหอคอยดวงดาวปลุกพลังมิติเวลา',
    'การแข่งขันหุ่นยนต์เมกะกลางพายุสายฟ้า',
  ],
};

export function VideoStudioModal({ isOpen, onClose }: VideoStudioModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const rafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number>(0);

  const [studioTab, setStudioTab] = useState<'direct' | VideoStyle>('direct');
  const [style, setStyle] = useState<VideoStyle>('anime');
  const [directPrompt, setDirectPrompt] = useState<string>('');
  const [directDurationSec, setDirectDurationSec] = useState<5 | 10 | 15 | 20 | 30>(5);
  const [qualityPreset, setQualityPreset] = useState<'fast-smooth' | 'ultra-smooth'>('fast-smooth');
  const [autoEnhance, setAutoEnhance] = useState<boolean>(true);
  const [directGenerating, setDirectGenerating] = useState<boolean>(false);
  const [directProgress, setDirectProgress] = useState<{ current: number; total: number }>({ current: 0, total: 1 });
  const [directElapsed, setDirectElapsed] = useState<number>(0);
  const [directSegments, setDirectSegments] = useState<Array<{ url: string; usedPrompt: string; filename: string }>>([]);
  const [activeSegmentPlayIdx, setActiveSegmentPlayIdx] = useState<number>(0);
  const directAbortRef = useRef<AbortController | null>(null);
  const [aspect, setAspect] = useState<AspectRatio>('16:9');
  const [topic, setTopic] = useState<string>('');
  const [storyboard, setStoryboard] = useState<VideoStoryboard>(
    DEFAULT_STORYBOARDS.motion
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [selectedSceneIdx, setSelectedSceneIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [comfyStatus, setComfyStatus] = useState<ComfyStatus | null>(null);
  const [checkingComfy, setCheckingComfy] = useState(false);
  const [generatingSceneId, setGeneratingSceneId] = useState<string | null>(null);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [wanClipUrl, setWanClipUrl] = useState<{ url: string; title: string } | null>(null);

  const currentTimeRef = useRef(0);
  currentTimeRef.current = currentTime;

  const dims = useMemo(
    () =>
      aspect === '16:9'
        ? { width: 1280, height: 720 }
        : { width: 720, height: 1280 },
    [aspect]
  );

  const sceneOffsets = useMemo(() => {
    const offsets: Array<{ start: number; end: number; scene: VideoScene; index: number }> = [];
    let acc = 0;
    storyboard.scenes.forEach((scene, index) => {
      const dur = Math.max(1, scene.durationSec);
      offsets.push({ start: acc, end: acc + dur, scene, index });
      acc += dur;
    });
    return { offsets, totalDuration: Math.max(1, acc) };
  }, [storyboard]);

  const drawAtTime = useCallback(
    (t: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      const clamped = Math.max(0, Math.min(sceneOffsets.totalDuration - 0.001, t));
      const active =
        sceneOffsets.offsets.find((o) => clamped >= o.start && clamped < o.end) ??
        sceneOffsets.offsets[sceneOffsets.offsets.length - 1];
      if (!active) return;

      const localTime = clamped - active.start;
      renderVideoFrame(
        ctx,
        canvas.width,
        canvas.height,
        active.scene,
        localTime,
        active.index,
        storyboard.scenes.length,
        loadedImagesRef.current
      );
    },
    [sceneOffsets, storyboard.scenes.length]
  );

  // Draw frame whenever time, storyboard, or aspect changes
  useEffect(() => {
    if (!isOpen) return;
    drawAtTime(currentTime);
  }, [isOpen, currentTime, dims, drawAtTime]);

  // Animation playback loop
  useEffect(() => {
    if (!isOpen || !isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    lastFrameTsRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = now;

      let nextTime = currentTimeRef.current + dt;
      if (nextTime >= sceneOffsets.totalDuration) {
        if (isExporting) {
          setCurrentTime(sceneOffsets.totalDuration);
          setIsPlaying(false);
          return;
        }
        nextTime = 0;
      }

      currentTimeRef.current = nextTime;
      setCurrentTime(nextTime);
      drawAtTime(nextTime);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isOpen, isPlaying, isExporting, sceneOffsets.totalDuration, drawAtTime]);


  const checkComfyStatus = useCallback(async () => {
    setCheckingComfy(true);
    try {
      const res = await fetch('/api/comfy');
      if (res.ok) {
        const data = (await res.json()) as ComfyStatus;
        setComfyStatus(data);
      }
    } catch {
      setComfyStatus({
        online: false,
        gpuName: null,
        vramTotalGB: null,
        vramFreeGB: null,
        checkpoints: [],
        diffusionModels: [],
      });
    } finally {
      setCheckingComfy(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void checkComfyStatus();
  }, [isOpen, checkComfyStatus]);


  useEffect(() => {
    if (!directGenerating) {
      setDirectElapsed(0);
      return;
    }
    const start = Date.now();
    const id = setInterval(() => {
      setDirectElapsed(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [directGenerating]);


  useEffect(() => {
    if (!isOpen || directSegments.length <= 1 || directGenerating) return;
    const segMs = qualityPreset === 'ultra-smooth' ? 3400 : 5000;
    const timer = setInterval(() => {
      setActiveSegmentPlayIdx((prev) => (prev + 1) % directSegments.length);
    }, segMs);
    return () => clearInterval(timer);
  }, [isOpen, directSegments.length, directGenerating, qualityPreset]);

  // Escape key closes modal (when not exporting)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isExporting, onClose]);

  if (!isOpen) return null;

  const handleStopDirectGenerate = async () => {
    directAbortRef.current?.abort();
    directAbortRef.current = null;
    setDirectGenerating(false);
    try {
      await fetch('/api/comfy', { method: 'DELETE' });
      void checkComfyStatus();
    } catch {
      // Ignore network errors on stop
    }
  };

  const handleDirectGenerate = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? directPrompt).trim();
    if (text.length < 2) {
      setError('กรุณาพิมพ์คำสั่ง (Prompt) สำหรับสร้างวิดีโอก่อนครับ');
      return;
    }

    const totalSegments = Math.max(1, Math.min(6, Math.round(directDurationSec / 5)));
    const framesPerSegment = qualityPreset === 'ultra-smooth' ? 81 : 49;
    const baseSeed = Math.floor(Math.random() * 1_500_000_000);
    const controller = new AbortController();
    directAbortRef.current = controller;

    setError(null);
    setDirectSegments([]);
    setActiveSegmentPlayIdx(0);
    setDirectProgress({ current: 1, total: totalSegments });
    setDirectGenerating(true);

    try {
      for (let seg = 1; seg <= totalSegments; seg++) {
        if (controller.signal.aborted) break;
        setDirectProgress({ current: seg, total: totalSegments });

        const res = await fetch('/api/comfy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: text,
            mode: 'wan-video',
            aspect,
            frames: framesPerSegment,
            qualityPreset,
            segmentIndex: seg,
            totalSegments,
            baseSeed,
            autoEnhance,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.dataUrl) {
          throw new Error(data?.error || 'ไม่สามารถสร้างวิดีโอจาก ComfyUI ได้');
        }
        const item = {
          url: data.dataUrl as string,
          usedPrompt: (data.usedPrompt as string) || text,
          filename: (data.filename as string) || `wan-part-${seg}-${Date.now()}.webp`,
        };
        setDirectSegments((prev) => [...prev, item]);
        setActiveSegmentPlayIdx(seg - 1);
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเจนวิดีโอ');
      }
    } finally {
      directAbortRef.current = null;
      setDirectGenerating(false);
    }
  };

  const handleStyleSwitch = (nextStyle: VideoStyle) => {
    setStudioTab(nextStyle);
    setStyle(nextStyle);
    setIsPlaying(false);
    setCurrentTime(0);
    setSelectedSceneIdx(0);
    setStoryboard(DEFAULT_STORYBOARDS[nextStyle]);
    setError(null);
  };

  const handleGenerate = async (overrideTopic?: string) => {
    const query = (overrideTopic ?? topic).trim();
    if (query.length < 2) {
      setError('กรุณาพิมพ์หัวข้อหรือพล็อตเรื่องที่ต้องการสร้างวิดีโอก่อนครับ');
      return;
    }
    setError(null);
    setIsGenerating(true);
    setIsPlaying(false);

    try {
      const res = await fetch('/api/video-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: query, style, sceneCount: 4 }),
      });
      const data = await res.json();
      if (!res.ok || !data?.storyboard) {
        throw new Error(data?.error || 'ไม่สามารถสร้าง Storyboard ได้');
      }

      setStoryboard(data.storyboard);
      setCurrentTime(0);
      setSelectedSceneIdx(0);
      setIsPlaying(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้างวิดีโอ'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAttachSceneImage = (sceneId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        loadedImagesRef.current.set(dataUrl, img);
        setStoryboard((prev) => ({
          ...prev,
          scenes: prev.scenes.map((sc) =>
            sc.id === sceneId ? { ...sc, customImageUrl: dataUrl } : sc
          ),
        }));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };


  const applyDataUrlToScene = (sceneId: string, dataUrl: string) => {
    const img = new Image();
    img.onload = () => {
      loadedImagesRef.current.set(dataUrl, img);
      setStoryboard((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) =>
          sc.id === sceneId ? { ...sc, customImageUrl: dataUrl } : sc
        ),
      }));
    };
    img.src = dataUrl;
  };

  const handleGenerateSceneWithComfy = async (
    scene: VideoScene,
    comfyMode: 'anime-image' | 'wan-video'
  ) => {
    const promptToUse = scene.klingPrompt || `${scene.headline}, ${scene.subtext}`;
    setError(null);
    setGeneratingSceneId(`${scene.id}:${comfyMode}`);
    try {
      const res = await fetch('/api/comfy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptToUse,
          mode: comfyMode,
          aspect,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.dataUrl) {
        throw new Error(data?.error || 'ComfyUI เจนไม่สำเร็จ');
      }

      if (comfyMode === 'wan-video') {
        setWanClipUrl({ url: data.dataUrl, title: scene.headline });
      } else {
        applyDataUrlToScene(scene.id, data.dataUrl);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดจาก ComfyUI'
      );
    } finally {
      setGeneratingSceneId(null);
    }
  };

  const handleGenerateAllAnimeImages = async () => {
    if (batchGenerating || generatingSceneId) return;
    setError(null);
    setBatchGenerating(true);
    try {
      for (const sc of storyboard.scenes) {
        await handleGenerateSceneWithComfy(sc, 'anime-image');
      }
    } finally {
      setBatchGenerating(false);
    }
  };

  const handleExportWebM = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setError('เบราว์เซอร์นี้ไม่รองรับการบันทึกวิดีโอ MediaRecorder');
      return;
    }

    setError(null);
    setIsExporting(true);
    setIsPlaying(false);
    setCurrentTime(0);
    currentTimeRef.current = 0;

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 4_000_000,
      });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const stopped = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });

      recorder.start(100);
      setIsPlaying(true);

      // Wait until full duration elapses
      await new Promise((resolve) =>
        setTimeout(resolve, Math.ceil(sceneOffsets.totalDuration * 1000) + 250)
      );

      setIsPlaying(false);
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      const blob = await stopped;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeTitle =
        storyboard.title
          .replace(/[^a-zA-Z0-9\u0E00-\u0E7F-_ ]/g, '')
          .trim()
          .slice(0, 36) || 'ai-video';
      a.download = `${safeTitle}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถ Export ไฟล์วิดีโอได้'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const activeScene = storyboard.scenes[selectedSceneIdx] ?? storyboard.scenes[0];

  const handleCopyPrompt = async (sceneId: string, prompt: string) => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPromptId(sceneId);
      setTimeout(() => setCopiedPromptId(null), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Video Studio"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="flex max-h-[95dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0d121d] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0f1523] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/25 to-rose-500/25 text-amber-300 ring-1 ring-amber-400/30">
              <Clapperboard className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">
                AI Video Studio (Motion & Anime Cinematic)
              </h2>
              <p className="text-[11px] text-slate-400">
                สร้างวิดีโอ 60fps แบบ Claude Motion Graphics หรือแนว Anime Cinematic + Kling Prompt Pack พร้อม Export .webm
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Local GPU (ComfyUI) Status Pill */}
            <button
              type="button"
              onClick={() => void checkComfyStatus()}
              title={
                comfyStatus?.online
                  ? `ComfyUI Online · ${comfyStatus.gpuName || 'Local GPU'} (VRAM ว่าง ${comfyStatus.vramFreeGB ?? '?'} / ${comfyStatus.vramTotalGB ?? '?'} GB) · คลิกเพื่อรีเฟรช`
                  : 'ComfyUI ยังไม่ได้เปิด (พอร์ต 8188) · คลิกเพื่อเช็กสถานะใหม่'
              }
              className={`hidden items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors md:inline-flex ${
                comfyStatus?.online
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>
                {checkingComfy
                  ? 'กำลังเช็ก GPU...'
                  : comfyStatus?.online
                    ? `GPU พร้อม (${comfyStatus.vramFreeGB ?? '?'}GB)`
                    : 'ComfyUI Offline'}
              </span>
            </button>

            {/* Style Switcher */}
            <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900 p-0.5 text-xs">
              <button
                type="button"
                disabled={isGenerating || isExporting || directGenerating}
                onClick={() => {
                  setStudioTab('direct');
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  studioTab === 'direct'
                    ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Direct Video</span>
              </button>
              <button
                type="button"
                disabled={isGenerating || isExporting}
                onClick={() => handleStyleSwitch('motion')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  studioTab === 'motion'
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Film className="h-3.5 w-3.5" />
                <span>Motion Graphics</span>
              </button>
              <button
                type="button"
                disabled={isGenerating || isExporting}
                onClick={() => handleStyleSwitch('anime')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  studioTab === 'anime'
                    ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Swords className="h-3.5 w-3.5" />
                <span>Anime Cinematic</span>
              </button>
            </div>

            {/* Aspect Ratio Switcher */}
            <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900 p-0.5 font-mono text-[11px]">
              {(['16:9', '9:16'] as AspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setAspect(ratio)}
                  className={`rounded-lg px-2 py-1 font-medium transition-colors ${
                    aspect === ratio
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              aria-label="ปิด Video Studio"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {studioTab === 'direct' ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#070b14] p-4 sm:p-6">
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
              {/* Direct Prompt Card */}
              <div className="rounded-2xl border border-slate-800 bg-[#0f1523] p-4 shadow-lg">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      ⚡ เจนวิดีโอจาก Prompt เดียวจบ (Wan 2.1 · RTX 5060)
                    </h3>
                    <p className="text-xs text-slate-400">
                      พิมพ์สิ่งที่อยากเห็น (ไทยหรืออังกฤษก็ได้) ไม่ต้องแบ่งซีน — รอรับวิดีโอเคลื่อนไหวทีละเฟรมจริงได้เลย
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={autoEnhance}
                      onChange={(e) => setAutoEnhance(e.target.checked)}
                      className="accent-indigo-400"
                    />
                    <span>แปลและขยาย Prompt อัตโนมัติ</span>
                  </label>
                </div>

                <textarea
                  rows={3}
                  value={directPrompt}
                  onChange={(e) => setDirectPrompt(e.target.value)}
                  disabled={directGenerating}
                  placeholder="เช่น แอสต้าจาก Black Clover ถือดาบใหญ่ปลดปล่อยออร่าสีดำแดงฟันคลื่นพลังกลางพายุสายฟ้า สไตล์อนิเมะ ufotable อลังการ กล้องหมุนรอบตัว..."
                  className="w-full resize-y rounded-xl border border-slate-700/80 bg-slate-950 px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 placeholder-slate-500 focus:border-indigo-400/60 focus:outline-none"
                />

                <div className="mt-3 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Duration Selector up to 30s */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-slate-400">ความยาวคลิป:</span>
                      {([5, 10, 15, 20, 30] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={directGenerating}
                          onClick={() => setDirectDurationSec(sec)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            directDurationSec === sec
                              ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                              : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {sec} วิ{sec === 30 ? ' (สูงสุด)' : ''}
                        </button>
                      ))}
                    </div>

                    {/* Ultra Smooth vs Fast Smooth Preset */}
                    <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                      <button
                        type="button"
                        disabled={directGenerating}
                        onClick={() => setQualityPreset('fast-smooth')}
                        className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                          qualityPreset === 'fast-smooth'
                            ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        ⚡ Fast (ไวสุด)
                      </button>
                      <button
                        type="button"
                        disabled={directGenerating}
                        onClick={() => setQualityPreset('ultra-smooth')}
                        className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                          qualityPreset === 'ultra-smooth'
                            ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        ✨ Ultra Smooth (24fps)
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      {directDurationSec > 5
                        ? `ระบบจะเจนต่อเนื่อง ${Math.round(directDurationSec / 5)} ช่วง × 5 วิ อัตโนมัติ (คุม VRAM ≤ 6GB ไม่ค้าง)`
                        : 'เจนจบใน 1 ช่วง (ModelSamplingSD3 Shift 8.0 + 24fps Ultra Smooth)'}
                    </span>

                    <div className="flex items-center gap-2">
                      {directGenerating && (
                        <button
                          type="button"
                          onClick={handleStopDirectGenerate}
                          className="rounded-xl border border-rose-500/40 bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
                        >
                          หยุดเจน
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={directGenerating}
                        onClick={() => void handleDirectGenerate()}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-rose-500 px-5 py-2 text-xs font-semibold text-white shadow-lg transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {directGenerating ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>
                              ช่วงที่ {directProgress.current}/{directProgress.total} ({directElapsed}s)...
                            </span>
                          </>
                        ) : (
                          <>
                            <Zap className="h-4 w-4" />
                            <span>สร้างวิดีโอ {directDurationSec} วิ (RTX 5060)</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Quick Anime Direct Prompts */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500">ตัวอย่างเร็ว:</span>
                  {[
                    'แอสต้า Black Clover ปลดปล่อยพลัง Anti-Magic สีดำแดง ฟันดาบกลางสนามรบ สไตล์อนิเมะ ufotable อลังการ',
                    'ซามูไรไซเบอร์ยืนบนตึกสูงกลางสายฝนสีนีออน ลมพัดเสื้อคลุมปลิว กล้องซูมเข้าช้าๆ สไตล์อนิเมะ 4K',
                    'มังกรไฟยักษ์บินผ่านหมู่เมฆยามพระอาทิตย์ตก ปล่อยเปลวเพลิงสีทอง สไตล์ภาพยนตร์อนิเมะ',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      disabled={directGenerating}
                      onClick={() => setDirectPrompt(sample)}
                      className="rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-0.5 text-[11px] text-slate-300 hover:border-indigo-400/50 hover:text-indigo-200"
                    >
                      {sample.slice(0, 42)}…
                    </button>
                  ))}
                </div>

                {error && (
                  <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                    {error}
                  </div>
                )}
              </div>

              {/* Result / Live Rendering Stage */}
              <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-slate-800 bg-[#0b101b] p-5">
                {directSegments.length > 0 ? (
                  <div className="flex w-full flex-col items-center gap-3">
                    {directGenerating && (
                      <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-3 py-1 text-xs text-indigo-200">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>
                          กำลังเจนต่อเนื่องช่วงที่ {directProgress.current} / {directProgress.total} ({directElapsed}s)...
                        </span>
                      </div>
                    )}
                    <img
                      src={(directSegments[activeSegmentPlayIdx] ?? directSegments[0]).url}
                      alt="Generated Wan 2.1 Ultra Smooth Video"
                      className="max-h-[420px] rounded-xl border border-slate-700 bg-black object-contain shadow-2xl"
                    />
                    {directSegments.length > 1 && (
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {directSegments.map((seg, idx) => (
                          <button
                            key={seg.filename}
                            type="button"
                            onClick={() => setActiveSegmentPlayIdx(idx)}
                            className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                              activeSegmentPlayIdx === idx
                                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            ช่วง {idx + 1} ({(idx + 1) * 5}s)
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5">
                      <p
                        className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-400"
                        title={(directSegments[activeSegmentPlayIdx] ?? directSegments[0]).usedPrompt}
                      >
                        Prompt: {(directSegments[activeSegmentPlayIdx] ?? directSegments[0]).usedPrompt}
                      </p>
                      <a
                        href={(directSegments[activeSegmentPlayIdx] ?? directSegments[0]).url}
                        download={(directSegments[activeSegmentPlayIdx] ?? directSegments[0]).filename}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          ดาวน์โหลด{directSegments.length > 1 ? `ช่วง ${activeSegmentPlayIdx + 1}` : 'วิดีโอ'}
                        </span>
                      </a>
                    </div>
                  </div>
                ) : directGenerating ? (
                  <div className="flex flex-col items-center gap-3 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/40 bg-indigo-500/15 text-indigo-300">
                      <Loader2 className="h-7 w-7 animate-spin" />
                    </div>
                    <div className="text-sm font-semibold text-white">
                      กำลังเจนวิดีโอ Ultra Smooth ช่วงที่ {directProgress.current}/{directProgress.total} บน RTX 5060... ({directElapsed}s)
                    </div>
                    <p className="max-w-md text-xs text-slate-400">
                      ใช้ ModelSamplingSD3 Shift 8.0 + --lowvram เพื่อความลื่นไหลและคุม VRAM ไม่ให้ค้างครับ
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-center text-slate-400">
                    <Film className="h-10 w-10 text-slate-600" />
                    <p className="text-sm font-medium text-slate-300">
                      วิดีโอที่เจนจาก Prompt จะแสดงตรงนี้
                    </p>
                    <p className="max-w-md text-xs text-slate-500">
                      ตรวจสอบให้แถบด้านบนขึ้นสีเขียว <strong>GPU พร้อม</strong> (เปิด <code>run_nvidia_gpu.bat</code> + วางไฟล์ Wan 2.1 ครบ 3 ไฟล์) แล้วกดสร้างได้เลยครับ
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
        <>
        {/* Prompt Bar */}
        <div className="border-b border-slate-800/80 bg-[#0b101b] px-4 py-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleGenerate();
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <textarea
              rows={2}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleGenerate();
                }
              }}
              disabled={isGenerating || isExporting}
              placeholder={
                style === 'anime'
                  ? 'พิมพ์พล็อตเรื่องหรือวาง Prompt อนิเมะยาวๆ ได้เลย (Enter เพื่อสร้าง · Shift+Enter ขึ้นบรรทัดใหม่)...'
                  : 'พิมพ์หัวข้อหรือสคริปต์วิดีโอ เช่น อธิบายการทำงานของ AI Agent 4 ขั้นตอน...'
              }
              className="flex-1 resize-y rounded-xl border border-slate-700/80 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isGenerating || isExporting}
              aria-label="สร้างวิดีโอด้วย AI"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังสร้างซีน...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>สร้าง Storyboard & วิดีโอ</span>
                </>
              )}
            </button>
          </form>

          {/* Quick Idea Chips */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500">ไอเดียเร็ว:</span>
            {QUICK_TOPICS[style].map((idea) => (
              <button
                key={idea}
                type="button"
                disabled={isGenerating || isExporting}
                onClick={() => {
                  setTopic(idea);
                  void handleGenerate(idea);
                }}
                className="rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-0.5 text-[11px] text-slate-300 transition-colors hover:border-amber-500/40 hover:text-amber-200"
              >
                {idea}
              </button>
            ))}
          </div>

          {error && (
            <div className="mt-2 rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>

        {/* Main Studio Body: Player Left + Scene Inspector Right */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          {/* Canvas Video Player */}
          <div className="flex flex-1 flex-col items-center justify-between gap-3 overflow-auto bg-[#070b14] p-4">
            <div className="flex w-full flex-1 items-center justify-center">
              <canvas
                ref={canvasRef}
                width={dims.width}
                height={dims.height}
                className={`rounded-xl border border-slate-800 bg-black shadow-2xl ${
                  aspect === '16:9'
                    ? 'max-h-[420px] w-full max-w-[746px] aspect-video'
                    : 'max-h-[440px] aspect-[9/16]'
                }`}
              />
            </div>

            {wanClipUrl && (
              <div className="w-full max-w-[746px] rounded-xl border border-indigo-500/40 bg-indigo-950/30 p-3">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-indigo-200">
                    🎬 คลิปอนิเมะ Wan 2.1 (RTX 5060): {wanClipUrl.title}
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={wanClipUrl.url}
                      download={`wan-anime-${Date.now()}.webp`}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/25 px-2.5 py-1 text-[11px] font-medium text-indigo-100 hover:bg-indigo-500/40"
                    >
                      <Download className="h-3 w-3" />
                      <span>ดาวน์โหลดคลิป</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setWanClipUrl(null)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <img
                  src={wanClipUrl.url}
                  alt={wanClipUrl.title}
                  className="mx-auto max-h-64 rounded-lg border border-slate-800 object-contain"
                />
              </div>
            )}

            {/* Playback & Export Controls */}
            <div className="w-full max-w-[746px] space-y-2 rounded-xl border border-slate-800/90 bg-[#0f1523] p-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'หยุดชั่วคราว' : 'เล่นวิดีโอ'}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => {
                    setCurrentTime(0);
                    setIsPlaying(true);
                  }}
                  title="เล่นใหม่ตั้งแต่ต้น"
                  aria-label="เล่นใหม่"
                  className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <input
                  type="range"
                  min={0}
                  max={sceneOffsets.totalDuration}
                  step={0.05}
                  disabled={isExporting}
                  value={Math.min(currentTime, sceneOffsets.totalDuration)}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setCurrentTime(Number(e.target.value));
                  }}
                  aria-label="แถบเวลาวิดีโอ"
                  className="flex-1 accent-amber-400"
                />

                <span className="shrink-0 font-mono text-[11px] text-slate-400">
                  {currentTime.toFixed(1)}s / {sceneOffsets.totalDuration.toFixed(1)}s
                </span>

                <button
                  type="button"
                  disabled={isGenerating || isExporting}
                  onClick={() => void handleExportWebM()}
                  aria-label="Export วิดีโอ WebM"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>กำลังบันทึก .webm...</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      <span>Export .webm</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Panel: Scene List + Kling Prompt + Custom Artwork */}
          <div className="flex w-full shrink-0 flex-col border-t border-slate-800 bg-[#0f1523] lg:w-88 lg:border-t-0 lg:border-l">
            <div className="border-b border-slate-800 px-3.5 py-2.5">
              <div className="truncate text-xs font-semibold text-white">
                {storyboard.title}
              </div>
              <div className="text-[11px] text-slate-400">
                {storyboard.scenes.length} ซีน · รวม {sceneOffsets.totalDuration.toFixed(1)} วินาที
              </div>
              {style === 'anime' && (
                <button
                  type="button"
                  disabled={batchGenerating || Boolean(generatingSceneId) || isGenerating}
                  onClick={() => void handleGenerateAllAnimeImages()}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 transition-colors hover:bg-rose-500/25 disabled:opacity-50"
                >
                  {batchGenerating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>กำลังเจนภาพอนิเมะทุกซีนด้วย GPU...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="h-3.5 w-3.5" />
                      <span>เจนภาพอนิเมะจริงทุกซีน (RTX 5060)</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {sceneOffsets.offsets.map(({ scene, start, index }) => {
                const isSelected = index === selectedSceneIdx;
                return (
                  <div
                    key={scene.id}
                    onClick={() => {
                      setSelectedSceneIdx(index);
                      setIsPlaying(false);
                      setCurrentTime(start + 0.6);
                    }}
                    className={`cursor-pointer rounded-xl border p-2.5 transition-all ${
                      isSelected
                        ? 'border-amber-400/50 bg-slate-800/80'
                        : 'border-slate-800/80 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-semibold text-amber-300">
                        SCENE {index + 1} · {scene.durationSec}s
                      </span>
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: scene.accentColor }}
                      />
                    </div>
                    <div className="mt-1 text-xs font-medium text-white">
                      {scene.headline}
                    </div>
                    {scene.subtitle && (
                      <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">
                        {scene.subtitle}
                      </div>
                    )}

                    {/* Custom Anime Artwork Upload per Scene */}
                    {style === 'anime' && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <label
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] text-slate-300 hover:border-amber-400/50 hover:text-amber-200"
                        >
                          <ImagePlus className="h-3 w-3" />
                          <span>
                            {scene.customImageUrl ? 'เปลี่ยนภาพซีนนี้' : 'ใส่ภาพอนิเมะเอง'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleAttachSceneImage(scene.id, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          disabled={Boolean(generatingSceneId) || batchGenerating}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleGenerateSceneWithComfy(scene, 'anime-image');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-45"
                        >
                          {generatingSceneId === `${scene.id}:anime-image` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Wand2 className="h-3 w-3" />
                          )}
                          <span>เจนภาพ GPU</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(generatingSceneId) || batchGenerating}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleGenerateSceneWithComfy(scene, 'wan-video');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/35 bg-indigo-500/15 px-2 py-1 text-[10px] font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-45"
                        >
                          {generatingSceneId === `${scene.id}:wan-video` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Film className="h-3 w-3" />
                          )}
                          <span>คลิป Wan 2.1</span>
                        </button>
                      </div>
                    )}

                    {/* Kling AI / Veo Pro Prompt Copy */}
                    {scene.klingPrompt && (
                      <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950/90 p-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-300">
                            Kling / Veo Prompt
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCopyPrompt(scene.id, scene.klingPrompt!);
                            }}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                          >
                            {copiedPromptId === scene.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                <span className="text-emerald-300">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="mt-1 line-clamp-3 font-mono text-[10px] leading-relaxed text-slate-400">
                          {scene.klingPrompt}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}

              {activeScene && style === 'anime' && (
                <div className="rounded-xl border border-indigo-500/20 bg-indigo-950/20 p-2.5 text-[11px] leading-relaxed text-indigo-200/80">
                  💡 <strong>Tip:</strong> คุณสามารถอัปโหลดภาพอนิเมะเข้าแต่ละซีนเพื่อให้ระบบใส่ Ken Burns Camera + ซับไตเติลแล้ว Export เป็น <code>.webm</code> หรือกด Copy <strong>Kling / Veo Prompt</strong> ไปเจนคลิป 3D/2D ระดับภาพยนตร์ได้ทันที
                </div>
              )}
            </div>
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
}

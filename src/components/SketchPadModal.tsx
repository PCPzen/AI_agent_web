'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calculator,
  Eraser,
  GitBranch,
  Grid3X3,
  Layout,
  PenTool,
  Redo2,
  Send,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';

export type SketchIntent = 'math' | 'ui' | 'diagram';

export interface SketchSubmission {
  dataUrl: string;
  mimeType: 'image/png';
  width: number;
  height: number;
  sizeKB: number;
  fileName: string;
  intent: SketchIntent;
  prompt: string;
}

interface SketchPadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitSketch: (submission: SketchSubmission) => void;
  disabled?: boolean;
}

const CANVAS_WIDTH = 1000;
const CANVAS_HEIGHT = 600;
const MAX_HISTORY = 30;

const PEN_COLORS = [
  { name: 'หมึกดำ', value: '#0f172a' },
  { name: 'น้ำเงิน', value: '#1d4ed8' },
  { name: 'แดง', value: '#dc2626' },
  { name: 'เขียว', value: '#047857' },
];

const STROKE_SIZES = [
  { label: 'บาง', value: 2.5 },
  { label: 'กลาง', value: 4.5 },
  { label: 'หนา', value: 8 },
];

const INTENT_OPTIONS: Array<{
  id: SketchIntent;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultPrompt: string;
}> = [
  {
    id: 'math',
    label: 'แก้โจทย์ & คำนวณแม่นยำ',
    shortDesc: 'แกะลายมือ/รูปทรง + ใช้ calculateExpression + แสดงสูตร KaTeX',
    icon: Calculator,
    defaultPrompt:
      'ช่วยแกะลายมือ สมการ หรือรูปทรงเรขาคณิตจากภาพวาดนี้ทีละขั้นตอน โดยระบุสิ่งที่อ่านได้ก่อน จากนั้นใช้เครื่องมือ calculateExpression คำนวณตัวเลขทุกขั้นอย่างแม่นยำ 100% แล้วสรุปคำตอบพร้อมสูตร LaTeX ให้ชัดเจน',
  },
  {
    id: 'ui',
    label: 'แปลงเป็นหน้าเว็บจริง (HTML)',
    shortDesc: 'แกะ Wireframe ที่วาดแล้วเด้งเปิดบน Live Canvas ด้านขวา',
    icon: Layout,
    defaultPrompt:
      'ช่วยแกะโครงร่างหน้าเว็บ (Wireframe) จากภาพวาดนี้ แล้วสร้างเป็นหน้าเว็บ HTML + CSS แบบสวยงาม ทันสมัย ครบจบในไฟล์เดียว (ใช้ fenced code block html) เพื่อให้แสดงผลบน Live Artifact Canvas ได้ทันที',
  },
  {
    id: 'diagram',
    label: 'แปลงเป็นแผนภาพ (Mermaid)',
    shortDesc: 'แกะผังที่วาดด้วยมือเป็น Mermaid Flowchart คมกริบ',
    icon: GitBranch,
    defaultPrompt:
      'ช่วยแกะโครงสร้างกล่อง ลูกศร และข้อความจากภาพวาดนี้ แล้วแปลงเป็นแผนภาพ Mermaid (ใช้ fenced code block mermaid) ที่ถูกต้องตามไวยากรณ์ (ครอบข้อความใน label ด้วยเครื่องหมายคำพูดทุกอัน) เพื่อให้แสดงผลบน Live Artifact Canvas ได้ทันที',
  },
];

function estimateDataUrlSizeKB(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bytes = Math.max(0, Math.floor((base64.length * 3) / 4));
  return Math.max(1, Math.round(bytes / 1024));
}

export function SketchPadModal({
  isOpen,
  onClose,
  onSubmitSketch,
  disabled,
}: SketchPadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const historyRef = useRef<ImageData[]>([]);
  const historyIndexRef = useRef<number>(-1);

  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].value);
  const [strokeSize, setStrokeSize] = useState<number>(STROKE_SIZES[1].value);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [intent, setIntent] = useState<SketchIntent>('math');
  const [extraNote, setExtraNote] = useState<string>('');
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);
  const [hasDrawing, setHasDrawing] = useState<boolean>(false);
  const [warning, setWarning] = useState<string | null>(null);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
    setHasDrawing(historyIndexRef.current > 0);
  }, []);

  const pushSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    nextHistory.push(snap);

    if (nextHistory.length > MAX_HISTORY) {
      nextHistory.shift();
    }

    historyRef.current = nextHistory;
    historyIndexRef.current = nextHistory.length - 1;
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    historyIndexRef.current -= 1;
    ctx.putImageData(historyRef.current[historyIndexRef.current], 0, 0);
    setWarning(null);
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    historyIndexRef.current += 1;
    ctx.putImageData(historyRef.current[historyIndexRef.current], 0, 0);
    setWarning(null);
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  const handleClear = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pushSnapshot();
    setHasDrawing(false);
    setWarning(null);
  }, [pushSnapshot]);

  // Initialize blank canvas snapshot when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const blank = ctx.getImageData(0, 0, canvas.width, canvas.height);
    historyRef.current = [blank];
    historyIndexRef.current = 0;
    setCanUndo(false);
    setCanRedo(false);
    setHasDrawing(false);
    setWarning(null);
  }, [isOpen]);

  // Keyboard shortcuts while open (Esc, Ctrl+Z, Ctrl+Y)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (document.activeElement?.tagName === 'INPUT') return;
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (document.activeElement?.tagName === 'INPUT') return;
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, handleUndo, handleRedo]);

  if (!isOpen) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    isDrawingRef.current = true;
    setWarning(null);

    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = strokeSize * 4.5;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = strokeSize;
      ctx.strokeStyle = penColor;
    }

    // Draw initial dot so taps/periods register cleanly
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, (tool === 'eraser' ? strokeSize * 2.25 : strokeSize / 2), 0, Math.PI * 2);
    ctx.fillStyle = tool === 'eraser' ? 'rgba(0,0,0,1)' : penColor;
    ctx.fill();
    ctx.restore();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    const prev = lastPointRef.current;
    if (!canvas || !ctx || !prev) return;

    e.preventDefault();
    const curr = getCanvasPoint(e);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = strokeSize * 4.5;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = strokeSize;
      ctx.strokeStyle = penColor;
    }

    const midX = (prev.x + curr.x) / 2;
    const midY = (prev.y + curr.y) / 2;

    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    ctx.lineTo(curr.x, curr.y);
    ctx.stroke();
    ctx.restore();

    lastPointRef.current = curr;
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    lastPointRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
    pushSnapshot();
  };

  const isCanvasVisiblyEmpty = (): boolean => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return true;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] > 10) return false;
    }
    return true;
  };

  const handleSubmit = () => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (isCanvasVisiblyEmpty()) {
      setWarning('กรุณาวาดรูปหรือเขียนโจทย์ลงบนกระดานก่อนส่งครับ');
      return;
    }

    // Composite strokes onto a clean pure-white canvas (no grid noise for Gemini Vision!)
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = CANVAS_WIDTH;
    exportCanvas.height = CANVAS_HEIGHT;
    const exportCtx = exportCanvas.getContext('2d');
    if (!exportCtx) {
      setWarning('ไม่สามารถส่งออกภาพวาดได้');
      return;
    }

    exportCtx.fillStyle = '#ffffff';
    exportCtx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    exportCtx.drawImage(canvas, 0, 0);

    const dataUrl = exportCanvas.toDataURL('image/png');
    const sizeKB = estimateDataUrlSizeKB(dataUrl);

    const selectedIntent =
      INTENT_OPTIONS.find((opt) => opt.id === intent) ?? INTENT_OPTIONS[0];

    const finalPrompt = extraNote.trim()
      ? `${selectedIntent.defaultPrompt}\n\nคำสั่งเพิ่มเติมจากผู้ใช้: ${extraNote.trim()}`
      : selectedIntent.defaultPrompt;

    onSubmitSketch({
      dataUrl,
      mimeType: 'image/png',
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      sizeKB,
      fileName: `sketch-${intent}-${Date.now()}.png`,
      intent,
      prompt: finalPrompt,
    });
    setExtraNote('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Interactive Sketch Pad"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="flex max-h-[95dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0f1523] text-slate-100 shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
              <PenTool className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Interactive Sketch Pad
              </h2>
              <p className="text-[11px] text-slate-400">
                วาดโจทย์คณิต รูปทรงเรขาคณิต Wireframe หรือผังงาน แล้วให้ AI คำนวณและสร้างของจริง
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดกระดานวาดรูป"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawing Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0b101b] px-4 py-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Pen / Eraser */}
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => setTool('pen')}
                aria-label="ปากกา"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  tool === 'pen'
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <PenTool className="h-3.5 w-3.5" />
                <span>ปากกา</span>
              </button>
              <button
                type="button"
                onClick={() => setTool('eraser')}
                aria-label="ยางลบ"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  tool === 'eraser'
                    ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>ยางลบ</span>
              </button>
            </div>

            {/* Colors */}
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1">
              {PEN_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.name}
                  aria-label={`สี${c.name}`}
                  onClick={() => {
                    setPenColor(c.value);
                    setTool('pen');
                  }}
                  className={`h-5 w-5 rounded-full border-2 transition-transform ${
                    tool === 'pen' && penColor === c.value
                      ? 'scale-110 border-amber-400 ring-2 ring-amber-400/30'
                      : 'border-slate-600 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>

            {/* Stroke Width */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
              {STROKE_SIZES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setStrokeSize(s.value)}
                  className={`rounded-md px-2 py-1 font-medium transition-colors ${
                    strokeSize === s.value
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title="เปิด/ปิดเส้นตาราง (ไม่ติดไปในภาพที่ส่ง)"
              aria-label="สลับเส้นตาราง"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                showGrid
                  ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Grid</span>
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="ย้อนกลับ (Ctrl+Z)"
              aria-label="ย้อนกลับ"
              className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-35"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="ทำซ้ำ (Ctrl+Y)"
              aria-label="ทำซ้ำ"
              className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-35"
            >
              <Redo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={!hasDrawing}
              title="ล้างกระดาน"
              aria-label="ล้างกระดาน"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:border-rose-500/40 hover:bg-rose-950/40 hover:text-rose-200 disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ล้าง</span>
            </button>
          </div>
        </div>

        {/* Canvas Workspace */}
        <div className="flex-1 overflow-auto bg-[#090d16] p-3 sm:p-4">
          <div
            className="relative mx-auto w-full max-w-[920px] overflow-hidden rounded-xl border-2 border-slate-700/80 bg-white shadow-inner"
            style={
              showGrid
                ? {
                    backgroundImage:
                      'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
                    backgroundSize: '28px 28px',
                  }
                : undefined
            }
          >
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              style={{ touchAction: 'none' }}
              className={`block aspect-[1000/600] w-full select-none ${
                tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
              }`}
            />
          </div>
        </div>

        {/* Intent Selector + Submit Footer */}
        <div className="space-y-3 border-t border-slate-800 bg-[#0f1523] px-4 py-3">
          {/* 3 Sketch Intents */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {INTENT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = intent === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIntent(opt.id)}
                  className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                    active
                      ? 'border-amber-400/60 bg-amber-500/10 text-white ring-1 ring-amber-400/30'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:bg-slate-800/70'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                      {opt.shortDesc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {warning && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 text-xs text-rose-200">
              {warning}
            </div>
          )}

          {/* Optional Note + Action Buttons */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={extraNote}
              onChange={(e) => setExtraNote(e.target.value)}
              placeholder="คำสั่งเพิ่มเติม (ไม่บังคับ) เช่น หาพื้นที่สามเหลี่ยม, ทำธีมสีเข้ม..."
              className="flex-1 rounded-xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
            <div className="flex shrink-0 items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={disabled}
                aria-label="ส่งภาพวาดให้ Agent วิเคราะห์"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 shadow-sm transition-colors hover:bg-amber-300 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>ส่งให้ Agent วิเคราะห์</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

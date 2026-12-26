'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CloudSun,
  FileText,
  Globe,
  Loader2,
  ScanText,
  StickyNote,
  Wrench,
} from 'lucide-react';

export interface ToolTraceCardProps {
  toolName: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
}

interface ToolVisualMeta {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TOOL_META: Record<string, ToolVisualMeta> = {
  getCurrentTime: { label: 'ตรวจสอบเวลาปัจจุบัน', icon: Clock },
  calculateExpression: { label: 'คำนวณคณิตศาสตร์', icon: Calculator },
  analyzeText: { label: 'วิเคราะห์และนับตัวอักษร', icon: ScanText },
  saveNote: { label: 'บันทึกโน้ต', icon: StickyNote },
  listNotes: { label: 'เรียกดูโน้ตทั้งหมด', icon: FileText },
  getWeather: { label: 'ตรวจสอบสภาพอากาศ', icon: CloudSun },
  fetchWebPage: { label: 'ดึงข้อมูลจากหน้าเว็บ', icon: Globe },
};

function formatJson(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function ToolTraceCard({
  toolName,
  state,
  input,
  output,
  errorText,
}: ToolTraceCardProps) {
  const [isOpen, setIsOpen] = useState(false);

  const meta = TOOL_META[toolName] ?? { label: toolName, icon: Wrench };
  const Icon = meta.icon;

  const isCompleted = state === 'output-available';
  const isError = state === 'output-error' || state === 'output-denied';
  const isRunning = !isCompleted && !isError;

  const statusText = isCompleted
    ? 'สำเร็จ'
    : isError
      ? 'ผิดพลาด'
      : 'กำลังทำงาน...';

  const hasDetails =
    input !== undefined || output !== undefined || Boolean(errorText);

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-slate-700/70 bg-slate-900/70 text-xs shadow-sm transition-colors">
      <button
        type="button"
        onClick={() => hasDetails && setIsOpen((prev) => !prev)}
        disabled={!hasDetails}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-slate-800/60 disabled:cursor-default"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300 ring-1 ring-slate-700/70">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-medium text-slate-200">{meta.label}</span>
            <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] text-slate-400">
              {toolName}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              isCompleted
                ? 'bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-500/20'
                : isError
                  ? 'bg-rose-500/10 text-rose-300 ring-1 ring-rose-500/20'
                  : 'bg-amber-500/10 text-amber-300 ring-1 ring-amber-500/20'
            }`}
          >
            {isRunning && <Loader2 className="h-3 w-3 animate-spin" />}
            {isCompleted && <CheckCircle2 className="h-3 w-3" />}
            {isError && <AlertCircle className="h-3 w-3" />}
            <span>{statusText}</span>
          </span>
          {hasDetails && (
            <span className="text-slate-400">
              {isOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </span>
          )}
        </div>
      </button>

      {isOpen && hasDetails && (
        <div className="space-y-2.5 border-t border-slate-800/80 bg-slate-950/60 px-3 py-2.5">
          {input !== undefined && (
            <div>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Input
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-2 font-mono text-[11px] leading-relaxed text-slate-300">
                {formatJson(input)}
              </pre>
            </div>
          )}

          {output !== undefined && (
            <div>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400/90">
                Output
              </div>
              <pre className="max-h-56 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-2 font-mono text-[11px] leading-relaxed text-emerald-200/90">
                {formatJson(output)}
              </pre>
            </div>
          )}

          {errorText && (
            <div>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-rose-400">
                Error
              </div>
              <pre className="max-h-40 overflow-auto rounded-lg border border-rose-500/30 bg-rose-950/40 p-2 font-mono text-[11px] leading-relaxed text-rose-200">
                {errorText}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

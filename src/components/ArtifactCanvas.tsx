'use client';

import React, { useEffect, useId, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  RotateCcw,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface ArtifactItem {
  id: string;
  type: 'mermaid' | 'html' | 'svg';
  title: string;
  code: string;
}

interface ArtifactCanvasProps {
  artifact: ArtifactItem;
  onClose: () => void;
}

let mermaidInitialized = false;

export function ArtifactCanvas({ artifact, onClose }: ArtifactCanvasProps) {
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);
  const [renderedSvg, setRenderedSvg] = useState<string>('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const reactId = useId();

  useEffect(() => {
    setZoom(1);
    setRenderError(null);
  }, [artifact.id, artifact.code, artifact.type]);

  useEffect(() => {
    if (artifact.type !== 'mermaid') {
      setRenderedSvg('');
      setRenderError(null);
      return;
    }

    let cancelled = false;

    async function renderDiagram() {
      try {
        const mermaidModule = await import('mermaid');
        const mermaid = mermaidModule.default;

        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            theme: 'dark',
            securityLevel: 'strict',
            fontFamily: 'Inter, system-ui, sans-serif',
            themeVariables: {
              darkMode: true,
              background: '#0b0f17',
              primaryColor: '#1e293b',
              primaryTextColor: '#f1f5f9',
              primaryBorderColor: '#f59e0b',
              lineColor: '#94a3b8',
              secondaryColor: '#1e1b4b',
              tertiaryColor: '#0f172a',
            },
          });
          mermaidInitialized = true;
        }

        const safeId = `mmd-${reactId.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now()}`;
        const { svg } = await mermaid.render(safeId, artifact.code.trim());

        if (!cancelled) {
          setRenderedSvg(svg);
          setRenderError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setRenderedSvg('');
          setRenderError(
            err instanceof Error
              ? err.message
              : 'ไม่สามารถเรนเดอร์แผนภาพ Mermaid ได้'
          );
        }
      }
    }

    void renderDiagram();

    return () => {
      cancelled = true;
    };
  }, [artifact.type, artifact.code, reactId]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleDownload = () => {
    let content = artifact.code;
    let mime = 'text/plain;charset=utf-8';
    let ext = 'txt';

    if (artifact.type === 'mermaid' && renderedSvg) {
      content = renderedSvg;
      mime = 'image/svg+xml;charset=utf-8';
      ext = 'svg';
    } else if (artifact.type === 'svg') {
      mime = 'image/svg+xml;charset=utf-8';
      ext = 'svg';
    } else if (artifact.type === 'html') {
      mime = 'text/html;charset=utf-8';
      ext = 'html';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `artifact-${artifact.type}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const typeLabel =
    artifact.type === 'mermaid'
      ? 'Mermaid Diagram'
      : artifact.type === 'html'
        ? 'Live HTML Preview'
        : 'SVG Canvas';

  return (
    <aside
      aria-label="Live Artifact Canvas"
      className="fixed inset-0 z-40 flex flex-col border-l border-slate-800 bg-[#0d121d] text-slate-100 shadow-2xl lg:static lg:z-auto lg:w-[46%] lg:min-w-[400px] lg:max-w-[680px]"
    >
      {/* Canvas Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0f1523] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-white">
              {artifact.title}
            </div>
            <div className="text-[10px] text-slate-400">{typeLabel}</div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Preview / Code Tabs */}
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                tab === 'preview'
                  ? 'bg-slate-800 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="h-3 w-3" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('code')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                tab === 'code'
                  ? 'bg-slate-800 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code2 className="h-3 w-3" />
              <span>Code</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            title="คัดลอกโค้ด"
            aria-label="คัดลอกโค้ด Canvas"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            title="ดาวน์โหลดไฟล์"
            aria-label="ดาวน์โหลด Artifact"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="ปิด Canvas"
            aria-label="ปิด Canvas"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Zoom Toolbar for Mermaid / SVG */}
      {tab === 'preview' && (artifact.type === 'mermaid' || artifact.type === 'svg') && (
        <div className="flex items-center justify-end gap-1 border-b border-slate-800/70 bg-[#0b101b] px-3 py-1.5 text-[11px] text-slate-400">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
            aria-label="ซูมออก"
            className="rounded p-1 hover:bg-slate-800 hover:text-slate-100"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[44px] text-center font-mono text-[11px]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))}
            aria-label="ซูมเข้า"
            className="rounded p-1 hover:bg-slate-800 hover:text-slate-100"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="รีเซ็ตซูม"
            className="rounded p-1 hover:bg-slate-800 hover:text-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Canvas Body */}
      <div className="relative flex-1 overflow-auto bg-[#0b0f17] p-4">
        {tab === 'code' ? (
          <pre className="overflow-auto rounded-xl border border-slate-800 bg-[#0d1117] p-4 font-mono text-xs leading-relaxed text-slate-200">
            <code>{artifact.code}</code>
          </pre>
        ) : artifact.type === 'mermaid' ? (
          renderError ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-4 text-xs text-rose-200">
              <p className="font-semibold">ไม่สามารถเรนเดอร์แผนภาพ Mermaid ได้</p>
              <p className="mt-1 font-mono text-[11px] text-rose-300/90">
                {renderError}
              </p>
              <button
                type="button"
                onClick={() => setTab('code')}
                className="mt-3 rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                ดูโค้ดดิบ
              </button>
            </div>
          ) : renderedSvg ? (
            <div className="flex min-h-full items-center justify-center overflow-auto">
              <div
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top center',
                }}
                className="transition-transform duration-150 [&_svg]:max-w-full"
                dangerouslySetInnerHTML={{ __html: renderedSvg }}
              />
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              กำลังวาดแผนภาพ Mermaid...
            </div>
          )
        ) : artifact.type === 'html' ? (
          <iframe
            title={artifact.title}
            sandbox="allow-scripts"
            srcDoc={artifact.code}
            className="h-full min-h-[420px] w-full rounded-xl border border-slate-800 bg-white"
          />
        ) : (
          <div className="flex min-h-full items-center justify-center overflow-auto">
            <div
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'top center',
              }}
              className="transition-transform duration-150"
              dangerouslySetInnerHTML={{ __html: artifact.code }}
            />
          </div>
        )}
      </div>
    </aside>
  );
}

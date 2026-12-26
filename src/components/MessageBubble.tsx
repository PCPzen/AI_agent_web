'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  isFileUIPart,
  isReasoningUIPart,
  isTextUIPart,
  isToolUIPart,
  getToolName,
  type UIMessage,
} from 'ai';
import {
  Bot,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  Pencil,
  Maximize2,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';
import { ToolTraceCard } from './ToolTraceCard';
import type { ArtifactItem } from './ArtifactCanvas';

interface MessageBubbleProps {
  message: UIMessage;
  isStreaming?: boolean;
  canRegenerate?: boolean;
  disableActions?: boolean;
  onRegenerate?: () => void;
  onEditUserMessage?: (newText: string) => void;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
}

function CodeBlock({
  language,
  code,
  onOpenArtifact,
}: {
  language: string;
  code: string;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
}) {
  const normLang = language.toLowerCase();
  const artifactType: ArtifactItem['type'] | null =
    normLang === 'mermaid'
      ? 'mermaid'
      : normLang === 'html'
        ? 'html'
        : normLang === 'svg'
          ? 'svg'
          : null;
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in insecure contexts
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-700/80 bg-[#0d1117] shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3.5 py-1.5 text-xs">
        <span className="font-mono text-[11px] text-slate-400">
          {language || 'code'}
        </span>
        <div className="flex items-center gap-1.5">
          {artifactType && onOpenArtifact && (
            <button
              type="button"
              onClick={() =>
                onOpenArtifact({
                  id: `art-${artifactType}-${code.length}`,
                  type: artifactType,
                  title:
                    artifactType === 'mermaid'
                      ? 'แผนภาพ Mermaid'
                      : artifactType === 'html'
                        ? 'Live HTML Preview'
                        : 'SVG Graphic',
                  code,
                })
              }
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-500/25"
            >
              <Maximize2 className="h-3 w-3" />
              <span>เปิดใน Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-300">คัดลอกแล้ว</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>คัดลอก</span>
            </>
          )}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function ReasoningBlock({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (!text.trim()) return null;

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-indigo-500/25 bg-indigo-950/20 text-xs">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-indigo-300 transition-colors hover:bg-indigo-950/40"
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Brain className="h-3.5 w-3.5" />
          <span>กระบวนการคิด (Reasoning)</span>
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" />
        )}
      </button>
      {open && (
        <div className="border-t border-indigo-500/20 px-3 py-2.5 whitespace-pre-wrap leading-relaxed text-indigo-100/80">
          {text}
        </div>
      )}
    </div>
  );
}

function MarkdownContent({ content, onOpenArtifact }: { content: string; onOpenArtifact?: (artifact: ArtifactItem) => void }) {
  return (
    <div className="markdown-body space-y-2.5 text-[15px] leading-[1.75] text-slate-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-4 mb-2 text-xl font-semibold tracking-tight text-white">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 mb-2 border-b border-slate-800 pb-1 text-lg font-semibold text-white">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3 mb-1.5 text-base font-semibold text-slate-100">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="leading-[1.75] text-slate-200">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="my-2 list-disc space-y-1.5 pl-5 text-slate-200">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 list-decimal space-y-1.5 pl-5 text-slate-200">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="leading-[1.7] marker:text-slate-500">{children}</li>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-3 border-l-2 border-amber-400/70 bg-slate-900/60 py-1.5 pr-3 pl-4 text-slate-300 italic">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-4 border-slate-800" />,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-amber-300 underline decoration-amber-400/40 underline-offset-2 transition-colors hover:text-amber-200"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full border-collapse text-left text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-900/90 text-xs font-semibold uppercase tracking-wide text-slate-300">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-slate-800/80 bg-slate-950/40">
              {children}
            </tbody>
          ),
          tr: ({ children }) => (
            <tr className="transition-colors hover:bg-slate-900/40">
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="px-3.5 py-2.5 text-slate-200">{children}</th>
          ),
          td: ({ children }) => (
            <td className="px-3.5 py-2.5 text-slate-300">{children}</td>
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }) => {
            const match = /language-([\w-]+)/.exec(className || '');
            const raw = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || raw.includes('\n');

            if (isBlock) {
              return <CodeBlock language={match?.[1] || ''} code={raw} onOpenArtifact={onOpenArtifact} />;
            }

            return (
              <code className="rounded-md border border-slate-700/70 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[13px] text-amber-200">
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}


interface DebateSegment {
  role: 'advocate' | 'critic' | 'judge';
  content: string;
}

function parseDebateSegments(text: string): DebateSegment[] | null {
  if (!text.includes('<<<AGENT:')) return null;
  const regex = /<<<AGENT:(advocate|critic|judge)>>>/g;
  const matches = Array.from(text.matchAll(regex));
  if (matches.length === 0) return null;

  const segments: DebateSegment[] = [];
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const role = match[1] as DebateSegment['role'];
    const start = (match.index ?? 0) + match[0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? text.length) : text.length;
    segments.push({
      role,
      content: text.slice(start, end).trim(),
    });
  }
  return segments;
}

const DEBATE_CARD_STYLES: Record<
  DebateSegment['role'],
  {
    title: string;
    subtitle: string;
    border: string;
    bg: string;
    badgeBg: string;
    iconColor: string;
  }
> = {
  advocate: {
    title: 'Agent 1 · ฝ่ายสนับสนุน (Advocate)',
    subtitle: 'ชูจุดแข็ง โอกาส และผลลัพธ์เชิงบวก',
    border: 'border-emerald-500/30',
    bg: 'bg-emerald-950/15',
    badgeBg: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30',
    iconColor: 'text-emerald-300',
  },
  critic: {
    title: "Agent 2 · ฝ่ายค้านจับผิด (Devil's Advocate)",
    subtitle: 'ขุดความเสี่ยง ช่องโหว่ และข้อโต้แย้ง',
    border: 'border-rose-500/30',
    bg: 'bg-rose-950/15',
    badgeBg: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30',
    iconColor: 'text-rose-300',
  },
  judge: {
    title: 'Agent 3 · กรรมการผู้ตัดสิน (Judge & Verdict)',
    subtitle: 'ชั่งน้ำหนักทั้งสองฝั่ง + สรุปแผนภาพตัดสินใจ',
    border: 'border-amber-500/35',
    bg: 'bg-gradient-to-br from-amber-950/20 to-indigo-950/20',
    badgeBg: 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/30',
    iconColor: 'text-amber-300',
  },
};

function DebateMessageView({
  segments,
  isStreaming,
  onOpenArtifact,
}: {
  segments: DebateSegment[];
  isStreaming?: boolean;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
}) {
  return (
    <div className="space-y-3">
      {segments.map((seg, idx) => {
        const style = DEBATE_CARD_STYLES[seg.role];
        const isActiveStreaming = Boolean(isStreaming && idx === segments.length - 1);
        return (
          <div
            key={`${seg.role}-${idx}`}
            className={`overflow-hidden rounded-2xl border ${style.border} ${style.bg} shadow-sm`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/60 bg-slate-950/40 px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${style.badgeBg}`}>
                  {seg.role === 'advocate' && <ShieldCheck className="h-4 w-4" />}
                  {seg.role === 'critic' && <ShieldAlert className="h-4 w-4" />}
                  {seg.role === 'judge' && <Scale className="h-4 w-4" />}
                </span>
                <div>
                  <div className={`text-xs font-semibold ${style.iconColor}`}>
                    {style.title}
                  </div>
                  <div className="text-[11px] text-slate-400">{style.subtitle}</div>
                </div>
              </div>
              {isActiveStreaming && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800/90 px-2.5 py-0.5 text-[10px] font-medium text-amber-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                  กำลังวิเคราะห์...
                </span>
              )}
            </div>
            <div className="px-4 py-3">
              {seg.content ? (
                <MarkdownContent content={seg.content} onOpenArtifact={onOpenArtifact} />
              ) : (
                <div className="py-1 text-xs text-slate-400">กำลังเรียบเรียงเหตุผล...</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MessageBubble({ message, isStreaming, canRegenerate, disableActions, onRegenerate, onEditUserMessage, onOpenArtifact }: MessageBubbleProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [copiedMessage, setCopiedMessage] = useState(false);
  const isUser = message.role === 'user';

  const parts = message.parts ?? [];

  const fullText = parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join('\n');

  const rawMeta = (message as { metadata?: unknown }).metadata as
    | {
        usage?: {
          inputTokens?: number;
          outputTokens?: number;
          totalTokens?: number;
        };
      }
    | undefined;
  const usageMeta =
    rawMeta?.usage &&
    typeof rawMeta.usage.totalTokens === 'number' &&
    rawMeta.usage.totalTokens > 0
      ? {
          inputTokens: rawMeta.usage.inputTokens ?? 0,
          outputTokens: rawMeta.usage.outputTokens ?? 0,
          totalTokens: rawMeta.usage.totalTokens,
        }
      : null;

  const handleCopyMessage = async () => {
    if (!fullText.trim()) return;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  if (isUser) {
    const imageParts = parts.filter(
      (part) => isFileUIPart(part) && part.mediaType.startsWith('image/')
    );
    const docParts = parts.filter(
      (part) => isFileUIPart(part) && !part.mediaType.startsWith('image/')
    );
    const textParts = parts.filter(isTextUIPart);
    const joinedUserText = textParts.map((part) => part.text).join('\n');

    const startEdit = () => {
      setEditDraft(joinedUserText);
      setIsEditing(true);
    };

    const submitEdit = () => {
      const cleaned = editDraft.trim();
      if (!cleaned) return;
      setIsEditing(false);
      onEditUserMessage?.(cleaned);
    };

    return (
      <div className="group flex justify-end gap-3">
        <div className="max-w-[85%] space-y-2 sm:max-w-[75%]">
          {imageParts.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {imageParts.map((part, idx) =>
                isFileUIPart(part) ? (
                  <a
                    key={`${message.id}-img-${idx}`}
                    href={part.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group/img relative block overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-md"
                  >
                    <img
                      src={part.url}
                      alt={part.filename || `Uploaded image ${idx + 1}`}
                      className="max-h-64 max-w-[260px] object-contain transition-transform duration-200 group-hover/img:scale-[1.02]"
                    />
                  </a>
                ) : null
              )}
            </div>
          )}

          {docParts.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {docParts.map((part, idx) =>
                isFileUIPart(part) ? (
                  <div
                    key={`${message.id}-doc-${idx}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-950/40 px-3 py-2 text-xs text-indigo-200 shadow-sm"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-indigo-300" />
                    <span className="max-w-[220px] truncate font-medium">
                      {part.filename || 'document.pdf'}
                    </span>
                  </div>
                ) : null
              )}
            </div>
          )}

          {isEditing ? (
            <div className="rounded-2xl border border-amber-500/40 bg-slate-900/95 p-3 shadow-lg">
              <textarea
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                rows={3}
                aria-label="แก้ไขข้อความ"
                className="w-full min-w-[260px] resize-y rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm leading-relaxed text-slate-100 focus:border-amber-400/60 focus:outline-none sm:min-w-[380px]"
              />
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="rounded-lg px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={submitEdit}
                  disabled={!editDraft.trim()}
                  className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-medium text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  บันทึกและส่งใหม่
                </button>
              </div>
            </div>
          ) : (
            textParts.length > 0 && (
              <div className="flex flex-col items-end gap-1">
                <div className="rounded-2xl rounded-tr-md border border-slate-700/70 bg-slate-800/90 px-4 py-3 text-[15px] leading-[1.7] whitespace-pre-wrap text-slate-100 shadow-sm">
                  {joinedUserText}
                </div>
                {onEditUserMessage && !disableActions && (
                  <button
                    type="button"
                    onClick={startEdit}
                    aria-label="แก้ไขข้อความนี้"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-slate-800 hover:text-slate-200 focus:opacity-100"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>แก้ไข</span>
                  </button>
                )}
              </div>
            )
          )}
        </div>

        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-slate-300">
          <User className="h-4 w-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-start gap-3.5">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-500/20 to-indigo-500/20 text-amber-300 shadow-sm">
        <Bot className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        {parts.map((part, index) => {
          if (isReasoningUIPart(part)) {
            return (
              <ReasoningBlock
                key={`${message.id}-reason-${index}`}
                text={part.text}
              />
            );
          }

          if (isToolUIPart(part)) {
            const toolName = getToolName(part);
            const toolInput = 'input' in part ? part.input : undefined;
            const toolOutput = 'output' in part ? part.output : undefined;
            const toolError =
              'errorText' in part && typeof part.errorText === 'string'
                ? part.errorText
                : undefined;

            return (
              <ToolTraceCard
                key={`${message.id}-tool-${part.toolCallId || index}`}
                toolName={toolName}
                state={part.state}
                input={toolInput}
                output={toolOutput}
                errorText={toolError}
              />
            );
          }

          if (isFileUIPart(part) && part.mediaType.startsWith('image/')) {
            return (
              <div key={`${message.id}-aimg-${index}`} className="my-2">
                <img
                  src={part.url}
                  alt={part.filename || 'Assistant image'}
                  className="max-h-72 rounded-xl border border-slate-800 object-contain"
                />
              </div>
            );
          }

          if (isTextUIPart(part) && part.text) {
            const debateSegments = parseDebateSegments(part.text);
            if (debateSegments) {
              return (
                <DebateMessageView
                  key={`${message.id}-debate-${index}`}
                  segments={debateSegments}
                  isStreaming={isStreaming}
                  onOpenArtifact={onOpenArtifact}
                />
              );
            }
            return (
              <MarkdownContent
                key={`${message.id}-text-${index}`}
                content={part.text}
                onOpenArtifact={onOpenArtifact}
              />
            );
          }

          return null;
        })}

        {isStreaming && parts.length === 0 && (
          <div className="flex items-center gap-2 py-2 text-sm text-slate-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
            <span>กำลังคิดและเตรียมคำตอบ...</span>
          </div>
        )}

        {!isStreaming && (fullText.trim() || usageMeta) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
            <div className="flex items-center gap-1.5">
              {fullText.trim() && (
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 opacity-80 transition-all hover:bg-slate-800/80 hover:text-slate-200 hover:opacity-100"
                >
                  {copiedMessage ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-emerald-300">คัดลอกคำตอบแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>คัดลอก</span>
                    </>
                  )}
                </button>
              )}
              {canRegenerate && onRegenerate && !disableActions && (
                <button
                  type="button"
                  onClick={onRegenerate}
                  aria-label="สร้างคำตอบใหม่"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 opacity-80 transition-all hover:bg-slate-800/80 hover:text-amber-300 hover:opacity-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>สร้างคำตอบใหม่</span>
                </button>
              )}
            </div>
            {usageMeta && (
              <div
                title="จำนวน Token ที่ใช้ในรอบนี้"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-800/90 bg-slate-900/70 px-2.5 py-1 font-mono text-[11px] text-slate-400"
              >
                <span>In: {usageMeta.inputTokens.toLocaleString()}</span>
                <span className="text-slate-600">·</span>
                <span>Out: {usageMeta.outputTokens.toLocaleString()}</span>
                <span className="text-slate-600">·</span>
                <span className="text-amber-300/90">
                  Total: {usageMeta.totalTokens.toLocaleString()} tokens
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

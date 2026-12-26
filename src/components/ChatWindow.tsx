'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useChat } from '@ai-sdk/react';
import {
  DefaultChatTransport,
  isTextUIPart,
  type FileUIPart,
  type UIMessage,
} from 'ai';
import {
  AlertTriangle,
  ArrowUp,
  BrainCircuit,
  Clapperboard,
  Coins,
  Download,
  Image as ImageIcon,
  MessageSquare,
  PanelLeft,
  PanelLeftClose,
  PenTool,
  Plus,
  Sparkles,
  Square,
  Swords,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  ImageAttachButton,
  ImagePreviewStrip,
  processAttachedFiles,
  type AttachedDocument,
  type AttachedImage,
} from './ImageUploader';
import { VoiceInputButton } from './VoiceInputButton';
import { SketchPadModal, type SketchSubmission } from './SketchPadModal';
import { VideoStudioModal } from './VideoStudioModal';
import { MessageBubble } from './MessageBubble';
import { ArtifactCanvas, type ArtifactItem } from './ArtifactCanvas';

type ModelMode = 'fast' | 'deep' | 'debate';

interface ConversationRecord {
  id: string;
  title: string;
  mode: ModelMode;
  messages: UIMessage[];
  updatedAt: number;
}

const STORAGE_KEY = 'aiagent-researcher-conversations-v1';

const MODE_OPTIONS: Array<{
  value: ModelMode;
  label: string;
  shortLabel: string;
  modelName: string;
  description: string;
}> = [
  {
    value: 'fast',
    label: 'Fast',
    shortLabel: 'Fast',
    modelName: 'Gemini 3.5 Flash-Lite',
    description: 'ตอบไว เหมาะกับถาม-ตอบ สรุป และเรียกใช้เครื่องมือ',
  },
  {
    value: 'deep',
    label: 'Deep Reasoning',
    shortLabel: 'Deep',
    modelName: 'Gemini 3 Flash',
    description: 'วิเคราะห์เชิงลึก วางแผนหลายขั้นตอน และอ่านรายละเอียดรูปภาพ',
  },
  {
    value: 'debate',
    label: '3-Agent Debate',
    shortLabel: 'Debate',
    modelName: 'Advocate · Critic · Judge',
    description: '3 เอเจนต์ถกเถียงสองด้าน + กรรมการสรุปพร้อมแผนภาพ Mermaid',
  },
];

interface StarterPrompt {
  title: string;
  subtitle: string;
  prompt: string;
  mode: ModelMode;
  tag: string;
  icon: 'reasoning' | 'tools' | 'weather' | 'vision';
}

const STARTER_PROMPTS: StarterPrompt[] = [
  {
    title: '⚔️ Multi-Agent Debate + แผนภาพ',
    subtitle: 'ให้ 3 เอเจนต์ (ฝ่ายเสนอ vs ฝ่ายค้าน + กรรมการ) ถกกันสดๆ พร้อมวาด Flow',
    prompt:
      'ระหว่างเริ่มต้นสาย AI Agent Builder กับสาย AI Researcher สำหรับนักศึกษาจบใหม่ ควรเลือกทางไหนดี? ช่วยให้ทั้งสองฝั่งถกเถียงกันและสรุปเป็นแผนภาพตัดสินใจ',
    mode: 'debate',
    tag: '3-Agent Debate',
    icon: 'reasoning',
  },
  {
    title: 'เรียกใช้หลายเครื่องมือ (ReAct)',
    subtitle: 'เช็กเวลา คำนวณงบประมาณ และบันทึกลงโน้ตอัตโนมัติ',
    prompt:
      'ช่วยตรวจสอบเวลาปัจจุบันของกรุงเทพฯ แล้วคำนวณว่าถ้ามีงบ 45,000 บาท ลดราคา 12% แล้วบวก VAT 7% จะเป็นเงินสุทธิเท่าไหร่ จากนั้นช่วยบันทึกผลสรุปลงโน้ตในหมวด finance ให้หน่อย',
    mode: 'fast',
    tag: 'Multi-Tool',
    icon: 'tools',
  },
  {
    title: 'เช็กสภาพอากาศ & วางแผนเดินทาง',
    subtitle: 'ดึงข้อมูลพยากรณ์อากาศจริงแบบเรียลไทม์',
    prompt:
      'ช่วยเช็กสภาพอากาศที่เชียงใหม่ตอนนี้ให้หน่อย แล้วแนะนำว่าควรเตรียมเสื้อผ้าหรือวางแผนเที่ยวกลางแจ้งอย่างไรดี',
    mode: 'fast',
    tag: 'Live Weather',
    icon: 'weather',
  },
  {
    title: 'วิเคราะห์ภาพ & สกรีนช็อต',
    subtitle: 'วางภาพด้วย Ctrl+V หรือลากวางลงช่องแชทได้เลย',
    prompt:
      'ช่วยวิเคราะห์รายละเอียดจากรูปภาพที่แนบมา โดยแยกส่วนที่สังเกตเห็นชัดเจน ข้อมูลที่ดึงได้ และข้อสรุปหรือคำแนะนำเพิ่มเติม (สามารถแนบภาพหรือกด Ctrl+V ก่อนส่งได้เลย)',
    mode: 'deep',
    tag: 'Vision',
    icon: 'vision',
  },
];

function createConversationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `conv-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function deriveConversationTitle(messages: UIMessage[]): string {
  const firstUser = messages.find((m) => m.role === 'user');
  if (!firstUser) return 'แชทใหม่';

  const text = (firstUser.parts ?? [])
    .filter(isTextUIPart)
    .map((p) => p.text)
    .join(' ')
    .trim();

  if (text) {
    return text.length > 42 ? `${text.slice(0, 42)}…` : text;
  }

  return 'การวิเคราะห์รูปภาพ';
}

function stripLargeImagesForStorage(
  conversations: ConversationRecord[]
): ConversationRecord[] {
  return conversations.map((conv) => ({
    ...conv,
    messages: conv.messages.map((msg) => ({
      ...msg,
      parts: (msg.parts ?? []).map((part) => {
        if (
          part.type === 'file' &&
          'url' in part &&
          typeof part.url === 'string' &&
          part.url.startsWith('data:') &&
          part.url.length > 50_000
        ) {
          return {
            type: 'text' as const,
            text: `[แนบรูปภาพ: ${part.filename || 'image'}]`,
          };
        }
        return part;
      }),
    })),
  }));
}

function saveConversationsToStorage(conversations: ConversationRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  } catch {
    try {
      const compact = stripLargeImagesForStorage(conversations).slice(0, 20);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore if localStorage is completely unavailable or full
    }
  }
}


function extractLatestArtifactFromMessages(messages: UIMessage[]): ArtifactItem | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== 'assistant') continue;
    const text = (msg.parts ?? [])
      .filter(isTextUIPart)
      .map((p) => p.text)
      .join('\n');
    const regex = /```(mermaid|html|svg)\s*\n([\s\S]*?)```/gi;
    const matches = Array.from(text.matchAll(regex));
    if (matches.length > 0) {
      const last = matches[matches.length - 1];
      const type = last[1].toLowerCase() as ArtifactItem['type'];
      const code = last[2].trim();
      if (code) {
        return {
          id: `${msg.id}-${type}-${code.length}`,
          type,
          title:
            type === 'mermaid'
              ? 'แผนภาพ Mermaid'
              : type === 'html'
                ? 'Live HTML Preview'
                : 'SVG Graphic',
          code,
        };
      }
    }
  }
  return null;
}

export function ChatWindow() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeId, setActiveId] = useState<string>('initial');
  const [mode, setMode] = useState<ModelMode>('deep');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [inputText, setInputText] = useState('');
  const [attachedImages, setAttachedImages] = useState<AttachedImage[]>([]);
  const [attachedDocs, setAttachedDocs] = useState<AttachedDocument[]>([]);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [videoStudioOpen, setVideoStudioOpen] = useState(false);
  const [activeArtifact, setActiveArtifact] = useState<ArtifactItem | null>(null);
  const prevBusyRef = useRef(false);
  const lastAutoOpenedIdRef = useRef<string | null>(null);

  const modeRef = useRef<ModelMode>(mode);
  modeRef.current = mode;

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const dragCounterRef = useRef(0);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/chat',
        body: () => ({ mode: modeRef.current }),
      }),
    []
  );

  const {
    messages,
    sendMessage,
    regenerate,
    setMessages,
    status,
    stop,
    error,
    clearError,
  } = useChat({
    id: 'research-studio-chat',
    transport,
    onError: (err) => {
      setLocalError(err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อกับ AI');
    },
  });

  const isBusy = status === 'submitted' || status === 'streaming';
  const didHydrateRef = useRef(false);

  // Hydrate conversations from localStorage once on mount (hydration-safe)
  useEffect(() => {
    if (didHydrateRef.current) return;
    didHydrateRef.current = true;

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ConversationRecord[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sorted = [...parsed].sort((a, b) => b.updatedAt - a.updatedAt);
          setConversations(sorted);
          const latest = sorted[0];
          setActiveId(latest.id);
          setMode(latest.mode === 'fast' || latest.mode === 'debate' ? latest.mode : 'deep');
          setMessages(latest.messages ?? []);
          setHasHydrated(true);
          return;
        }
      }
    } catch {
      // Ignore corrupted localStorage
    }

    const firstId = createConversationId();
    const initialConv: ConversationRecord = {
      id: firstId,
      title: 'แชทใหม่',
      mode: 'deep',
      messages: [],
      updatedAt: Date.now(),
    };
    setConversations([initialConv]);
    setActiveId(firstId);
    setHasHydrated(true);
  }, [setMessages]);

  // Sync active chat messages back into conversations & persist to localStorage
  useEffect(() => {
    if (!hasHydrated || !activeId || activeId === 'initial') return;

    setConversations((prev) => {
      const idx = prev.findIndex((c) => c.id === activeId);
      const nextTitle = deriveConversationTitle(messages);
      const now = Date.now();

      let updated: ConversationRecord[];
      if (idx === -1) {
        updated = [
          {
            id: activeId,
            title: nextTitle,
            mode,
            messages,
            updatedAt: now,
          },
          ...prev,
        ];
      } else {
        const current = prev[idx];
        const sameMessages = current.messages === messages;
        const sameMode = current.mode === mode;
        if (sameMessages && sameMode) return prev;

        const nextRecord: ConversationRecord = {
          ...current,
          title: messages.length > 0 ? nextTitle : current.title,
          mode,
          messages,
          updatedAt: sameMessages ? current.updatedAt : now,
        };
        updated = [...prev];
        updated[idx] = nextRecord;
      }

      saveConversationsToStorage(updated);
      return updated;
    });
  }, [messages, mode, activeId, hasHydrated]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [inputText]);

  // Track user scroll position so auto-scroll doesn't fight manual reading
  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 120;
  }, []);

  // Auto-scroll when new messages/chunks arrive
  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, status]);

  // Auto-open Live Artifact Canvas when an assistant finishes streaming a Mermaid/HTML/SVG block
  useEffect(() => {
    const justFinished = prevBusyRef.current && !isBusy;
    prevBusyRef.current = isBusy;
    if (!justFinished) return;

    const latest = extractLatestArtifactFromMessages(messages);
    if (latest && latest.id !== lastAutoOpenedIdRef.current) {
      lastAutoOpenedIdRef.current = latest.id;
      setActiveArtifact(latest);
    }
  }, [isBusy, messages]);

  const handleNewChat = useCallback(() => {
    if (isBusy) stop();
    const newId = createConversationId();
    const newConv: ConversationRecord = {
      id: newId,
      title: 'แชทใหม่',
      mode,
      messages: [],
      updatedAt: Date.now(),
    };
    setConversations((prev) => {
      const next = [newConv, ...prev];
      saveConversationsToStorage(next);
      return next;
    });
    setActiveId(newId);
    setMessages([]);
    setActiveArtifact(null);
    setInputText('');
    setAttachedImages([]);
    setAttachedDocs([]);
    setLocalError(null);
    clearError();
    setMobileDrawerOpen(false);
    textareaRef.current?.focus();
  }, [isBusy, stop, mode, setMessages, clearError]);

  const handleSelectConversation = useCallback(
    (conv: ConversationRecord) => {
      if (conv.id === activeId) {
        setMobileDrawerOpen(false);
        return;
      }
      if (isBusy) stop();
      setActiveId(conv.id);
      setMode(conv.mode === 'fast' || conv.mode === 'debate' ? conv.mode : 'deep');
      setMessages(conv.messages ?? []);
      setAttachedImages([]);
    setAttachedDocs([]);
      setLocalError(null);
      clearError();
      setMobileDrawerOpen(false);
      shouldAutoScrollRef.current = true;
    },
    [activeId, isBusy, stop, setMessages, clearError]
  );

  const handleDeleteConversation = useCallback(
    (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      if (id === activeId && isBusy) stop();

      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const freshId = createConversationId();
          const fresh: ConversationRecord = {
            id: freshId,
            title: 'แชทใหม่',
            mode,
            messages: [],
            updatedAt: Date.now(),
          };
          setActiveId(freshId);
          setMessages([]);
          saveConversationsToStorage([fresh]);
          return [fresh];
        }

        if (id === activeId) {
          const nextActive = remaining[0];
          setActiveId(nextActive.id);
          setMode(nextActive.mode === 'fast' || nextActive.mode === 'debate' ? nextActive.mode : 'deep');
          setMessages(nextActive.messages ?? []);
        }

        saveConversationsToStorage(remaining);
        return remaining;
      });
    },
    [activeId, isBusy, stop, mode, setMessages]
  );

  const handleClearAllConversations = useCallback(() => {
    if (isBusy) stop();
    const freshId = createConversationId();
    const fresh: ConversationRecord = {
      id: freshId,
      title: 'แชทใหม่',
      mode,
      messages: [],
      updatedAt: Date.now(),
    };
    setConversations([fresh]);
    setActiveId(freshId);
    setMessages([]);
    setAttachedImages([]);
    setAttachedDocs([]);
    setLocalError(null);
    clearError();
    setConfirmClearAll(false);
    saveConversationsToStorage([fresh]);
  }, [isBusy, stop, mode, setMessages, clearError]);

  const handleAddImageFiles = useCallback(
    async (files: FileList | File[]) => {
      setLocalError(null);
      setIsProcessingImages(true);
      try {
        const { images, documents, errors } = await processAttachedFiles(
          files,
          attachedImages.length,
          attachedDocs.length
        );
        if (images.length > 0) {
          setAttachedImages((prev) => [...prev, ...images]);
        }
        if (documents.length > 0) {
          setAttachedDocs((prev) => [...prev, ...documents]);
        }
        if (errors.length > 0) {
          setLocalError(errors.join(' · '));
        }
      } finally {
        setIsProcessingImages(false);
      }
    },
    [attachedImages.length, attachedDocs.length]
  );

  const handleRemoveImage = useCallback((id: string) => {
    setAttachedImages((prev) => prev.filter((img) => img.id !== id));
  }, []);

  const handleRemoveDoc = useCallback((id: string) => {
    setAttachedDocs((prev) => prev.filter((doc) => doc.id !== id));
  }, []);

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }

      if (imageFiles.length > 0) {
        e.preventDefault();
        void handleAddImageFiles(imageFiles);
      }
    },
    [handleAddImageFiles]
  );

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer?.types?.includes('Files')) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current = 0;
      setIsDragging(false);

      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        void handleAddImageFiles(e.dataTransfer.files);
      }
    },
    [handleAddImageFiles]
  );

  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (isBusy || isProcessingImages) return;

      const trimmedText = inputText.trim();
      if (!trimmedText && attachedImages.length === 0 && attachedDocs.length === 0) return;

      setLocalError(null);
      clearError();
      shouldAutoScrollRef.current = true;

      const files: FileUIPart[] = [
        ...attachedImages.map((img) => ({
          type: 'file' as const,
          url: img.dataUrl,
          mediaType: img.mimeType,
          filename: img.fileName,
        })),
        ...attachedDocs
          .filter((doc) => doc.kind === 'pdf' && doc.dataUrl)
          .map((doc) => ({
            type: 'file' as const,
            url: doc.dataUrl!,
            mediaType: 'application/pdf',
            filename: doc.fileName,
          })),
      ];

      const textDocSections = attachedDocs
        .filter((doc) => doc.kind === 'text' && doc.textContent)
        .map(
          (doc) =>
            `[เอกสารแนบ: ${doc.fileName}]\n${doc.textContent}\n[/เอกสารแนบ]`
        );

      const defaultPrompt =
        attachedDocs.length > 0 && attachedImages.length === 0
          ? 'ช่วยสรุปและวิเคราะห์เนื้อหาสำคัญจากเอกสารที่แนบมานี้ให้หน่อย'
          : 'ช่วยวิเคราะห์รูปภาพที่แนบมานี้ให้หน่อย';

      const baseText = trimmedText || defaultPrompt;
      const textToSend =
        textDocSections.length > 0
          ? `${textDocSections.join('\n\n')}\n\n${baseText}`
          : baseText;

      setInputText('');
      setAttachedImages([]);
      setAttachedDocs([]);

      try {
        await sendMessage(
          files.length > 0 ? { text: textToSend, files } : { text: textToSend },
          { body: { mode: modeRef.current } }
        );
      } catch (err) {
        setLocalError(
          err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งข้อความ'
        );
      }
    },
    [
      isBusy,
      isProcessingImages,
      inputText,
      attachedImages,
      attachedDocs,
      clearError,
      sendMessage,
    ]
  );

  const handleRegenerate = useCallback(() => {
    if (isBusy) return;
    setLocalError(null);
    clearError();
    shouldAutoScrollRef.current = true;
    void regenerate({ body: { mode: modeRef.current } });
  }, [isBusy, clearError, regenerate]);

  const handleEditUserMessage = useCallback(
    (messageIndex: number, newText: string) => {
      if (isBusy) return;
      const targetMsg = messages[messageIndex];
      if (!targetMsg || targetMsg.role !== 'user') return;

      const preservedFiles = (targetMsg.parts ?? []).filter(
        (p): p is FileUIPart => p.type === 'file'
      );

      setLocalError(null);
      clearError();
      shouldAutoScrollRef.current = true;
      setMessages(messages.slice(0, messageIndex));

      void sendMessage(
        preservedFiles.length > 0
          ? { text: newText, files: preservedFiles }
          : { text: newText },
        { body: { mode: modeRef.current } }
      );
    },
    [isBusy, messages, clearError, setMessages, sendMessage]
  );

  let sessionTotalTokens = 0;
  for (const msg of messages) {
    const meta = (msg as { metadata?: { usage?: { totalTokens?: number } } })
      .metadata;
    if (meta?.usage?.totalTokens) {
      sessionTotalTokens += meta.usage.totalTokens;
    }
  }

  const handleExportMarkdown = useCallback(() => {
    if (messages.length === 0) return;
    const title = conversations.find((c) => c.id === activeId)?.title || 'AI Research Chat';
    const lines: string[] = [
      `# ${title}`,
      `> Exported from AI Research Studio · ${new Date().toLocaleString('th-TH')}`,
      '',
    ];

    for (const msg of messages) {
      const roleHeading = msg.role === 'user' ? '## ผู้ใช้' : '## AI Research Agent';
      const text = (msg.parts ?? [])
        .filter(isTextUIPart)
        .map((p) => p.text)
        .join('\n')
        .trim();
      lines.push(roleHeading, '', text || '*(แนบไฟล์/ภาพ)*', '', '---', '');
    }

    const blob = new Blob([lines.join('\n')], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-zA-Z0-9\u0E00-\u0E7F-_ ]/g, '').trim().slice(0, 40) || 'research-chat'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [messages, conversations, activeId]);

  const handleStarterClick = useCallback(
    (starter: StarterPrompt) => {
      setMode(starter.mode);
      modeRef.current = starter.mode;

      if (starter.icon === 'vision') {
        setInputText(starter.prompt);
        textareaRef.current?.focus();
        return;
      }

      setLocalError(null);
      clearError();
      shouldAutoScrollRef.current = true;
      void sendMessage(
        { text: starter.prompt },
        { body: { mode: starter.mode } }
      );
    },
    [clearError, sendMessage]
  );

  const handleSketchSubmit = useCallback(
    (submission: SketchSubmission) => {
      if (isBusy) return;
      // Switch to Deep Reasoning for accurate vision + tool calculation / artifact generation
      const targetMode: ModelMode = 'deep';
      setMode(targetMode);
      modeRef.current = targetMode;

      setLocalError(null);
      clearError();
      shouldAutoScrollRef.current = true;

      const sketchFile: FileUIPart = {
        type: 'file',
        url: submission.dataUrl,
        mediaType: submission.mimeType,
        filename: submission.fileName,
      };

      void sendMessage(
        { text: submission.prompt, files: [sketchFile] },
        { body: { mode: targetMode } }
      );
    },
    [isBusy, clearError, sendMessage]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        void handleSubmit();
      }
    },
    [handleSubmit]
  );

  const activeConversation = conversations.find((c) => c.id === activeId);
  const activeModeMeta =
    MODE_OPTIONS.find((m) => m.value === mode) ?? MODE_OPTIONS[1];
  const displayError = localError || error?.message || null;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0f141e] text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/25 to-indigo-500/25 text-amber-300 ring-1 ring-amber-400/30">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-white">
              Research Studio
            </h1>
            <p className="text-[11px] text-slate-400">AI Agent · Gemini</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false);
            setMobileDrawerOpen(false);
          }}
          aria-label="ซ่อนแถบด้านข้าง"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-800/70 px-3 py-2.5 text-sm font-medium text-slate-100 shadow-sm transition-all hover:border-amber-500/40 hover:bg-slate-800"
        >
          <Plus className="h-4 w-4 text-amber-300" />
          <span>แชทใหม่</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3">
        <div className="mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
          ประวัติการสนทนา
        </div>
        <div className="space-y-1">
          {conversations.map((conv) => {
            const isActive = conv.id === activeId;
            return (
              <div
                key={conv.id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectConversation(conv)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectConversation(conv);
                  }
                }}
                className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-slate-800/90 text-white ring-1 ring-slate-700/80'
                    : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <MessageSquare
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isActive ? 'text-amber-300' : 'text-slate-500'
                    }`}
                  />
                  <span className="truncate text-[13px]">{conv.title}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteConversation(e, conv.id)}
                  aria-label="ลบแชทนี้"
                  className="rounded-md p-1 text-slate-500 opacity-0 transition-all group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="border-t border-slate-800/80 p-3">
        {confirmClearAll ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-950/30 px-2.5 py-2 text-xs">
            <span className="text-rose-200">ลบประวัติทั้งหมด?</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClearAllConversations}
                className="rounded-md bg-rose-500/80 px-2 py-1 font-medium text-white hover:bg-rose-500"
              >
                ยืนยัน
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="rounded-md px-2 py-1 text-slate-300 hover:bg-slate-800"
              >
                ยกเลิก
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs text-slate-400 transition-colors hover:bg-slate-800/70 hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>ล้างประวัติทั้งหมด</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div
      className="relative flex h-dvh w-full overflow-hidden bg-[#0b0f17] text-slate-100"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Drag & Drop Full-Window Overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-amber-400/80 bg-slate-900/90 px-10 py-8 text-center shadow-2xl">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300">
              <ImageIcon className="h-7 w-7" />
            </div>
            <p className="text-base font-semibold text-white">
              วางรูปภาพหรือเอกสาร (PDF / TXT / MD) เพื่อแนบลงในแชท
            </p>
            <p className="text-xs text-slate-400">
              ระบบจะย่อขนาดและบีบอัดอัตโนมัติ (รองรับสูงสุด 15 MB)
            </p>
          </div>
        </div>
      )}

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-800/80 transition-all duration-200 md:block ${
          sidebarOpen ? 'w-68' : 'w-0 overflow-hidden border-r-0'
        }`}
      >
        <div className="h-full w-68">{sidebarContent}</div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 border-r border-slate-800 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Studio Column */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0b0f17]/90 px-4 py-2.5 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2.5">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="เปิดแถบด้านข้าง"
                className="hidden rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 md:flex"
              >
                <PanelLeft className="h-4.5 w-4.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="เปิดเมนู"
              className="flex rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 md:hidden"
            >
              <PanelLeft className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-slate-100">
                {activeConversation?.title || 'แชทใหม่'}
              </div>
              <div className="hidden truncate text-[11px] text-slate-400 xl:block">
                {activeModeMeta.modelName} · {activeModeMeta.description}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {sessionTotalTokens > 0 && (
              <div
                title="ยอดรวม Token ทั้งหมดในห้องแชทนี้"
                className="hidden items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 font-mono text-[11px] text-slate-300 lg:inline-flex"
              >
                <Coins className="h-3.5 w-3.5 text-amber-300" />
                <span>{sessionTotalTokens.toLocaleString()} tok</span>
              </div>
            )}

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleExportMarkdown}
                title="ดาวน์โหลดบทสนทนาเป็นไฟล์ Markdown (.md)"
                aria-label="Export Markdown"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:bg-slate-800 hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                {!activeArtifact && <span className="hidden md:inline">Export .md</span>}
              </button>
            )}

          {/* Fast vs Deep Reasoning Mode Selector */}
          <div
            role="radiogroup"
            aria-label="เลือกโหมดการทำงาน"
            className="flex shrink-0 items-center rounded-xl border border-slate-800 bg-slate-900/90 p-1"
          >
            {MODE_OPTIONS.map((opt) => {
              const selected = mode === opt.value;
              const isDeep = opt.value === 'deep';
              const isDebate = opt.value === 'debate';
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={isBusy}
                  onClick={() => setMode(opt.value)}
                  title={`${opt.label} (${opt.modelName}) — ${opt.description}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all disabled:opacity-60 ${
                    selected
                      ? isDebate
                        ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
                        : isDeep
                          ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/40'
                          : 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isDebate ? (
                    <Swords className="h-3.5 w-3.5" />
                  ) : isDeep ? (
                    <BrainCircuit className="h-3.5 w-3.5" />
                  ) : (
                    <Zap className="h-3.5 w-3.5" />
                  )}
                  {activeArtifact ? (
                    <span>{opt.shortLabel}</span>
                  ) : (
                    <>
                      <span className="hidden sm:inline">{opt.label}</span>
                      <span className="sm:hidden">{opt.shortLabel}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
          </div>
        </header>

        {/* Messages / Welcome Feed */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 py-6"
        >
          <div className="mx-auto max-w-3xl">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center pt-6 pb-8 sm:pt-12">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/20 to-indigo-500/20 text-amber-300 shadow-lg">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h2 className="text-center text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  สวัสดีครับ มีอะไรให้ช่วยวิจัยหรือวิเคราะห์ไหม?
                </h2>
                <p className="mt-2 max-w-lg text-center text-sm leading-relaxed text-slate-400">
                  รองรับการคิดวิเคราะห์เชิงลึก การเรียกใช้เครื่องมืออัตโนมัติ
                  และการวิเคราะห์รูปภาพ (แนบไฟล์ ลากวาง หรือกด{' '}
                  <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                    Ctrl+V
                  </kbd>
                  )
                </p>

                <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => handleStarterClick(item)}
                      className="group flex flex-col items-start gap-2 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 text-left transition-all hover:border-slate-700 hover:bg-slate-800/70"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-800 text-amber-300 ring-1 ring-slate-700/70 transition-colors group-hover:bg-amber-500/15">
                          {item.icon === 'reasoning' && (
                            <BrainCircuit className="h-4 w-4" />
                          )}
                          {item.icon === 'tools' && (
                            <Wrench className="h-4 w-4" />
                          )}
                          {item.icon === 'weather' && (
                            <Zap className="h-4 w-4" />
                          )}
                          {item.icon === 'vision' && (
                            <ImageIcon className="h-4 w-4" />
                          )}
                        </span>
                        <span className="rounded-full border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                          {item.tag}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-slate-100">
                          {item.title}
                        </div>
                        <div className="mt-0.5 text-xs leading-relaxed text-slate-400">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6 pb-4">
                {messages.map((msg, idx) => {
                  const isLastAssistant =
                    idx === messages.length - 1 && msg.role === 'assistant';
                  return (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      isStreaming={isLastAssistant && isBusy}
                      canRegenerate={isLastAssistant}
                      disableActions={isBusy}
                      onRegenerate={isLastAssistant ? handleRegenerate : undefined}
                      onOpenArtifact={(art) => setActiveArtifact(art)}
                      onEditUserMessage={
                        msg.role === 'user'
                          ? (newText) => handleEditUserMessage(idx, newText)
                          : undefined
                      }
                    />
                  );
                })}
                {isBusy &&
                  messages.length > 0 &&
                  messages[messages.length - 1]?.role === 'user' && (
                    <div className="flex items-center gap-3 text-sm text-slate-400">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300">
                        <Sparkles className="h-4 w-4 animate-pulse" />
                      </div>
                      <span>กำลังประมวลผล...</span>
                    </div>
                  )}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Composer Area */}
        <div className="shrink-0 bg-gradient-to-t from-[#0b0f17] via-[#0b0f17] to-transparent px-4 pt-2 pb-4">
          <div className="mx-auto max-w-3xl">
            {/* Error Banner */}
            {displayError && (
              <div className="mb-2.5 flex items-start justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span className="leading-relaxed">{displayError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLocalError(null);
                    clearError();
                  }}
                  aria-label="ปิดการแจ้งเตือน"
                  className="rounded-md p-0.5 text-rose-300 hover:bg-rose-500/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="overflow-hidden rounded-2xl border border-slate-700/80 bg-[#121826] shadow-xl transition-colors focus-within:border-amber-500/50"
            >
              <ImagePreviewStrip
                images={attachedImages}
                documents={attachedDocs}
                onRemove={handleRemoveImage}
                onRemoveDocument={handleRemoveDoc}
                disabled={isBusy}
              />

              <div className="flex items-end gap-2 p-2.5">
                <ImageAttachButton
                  disabled={isBusy}
                  isProcessing={isProcessingImages}
                  onSelectFiles={(files) => void handleAddImageFiles(files)}
                />

                <VoiceInputButton
                  disabled={isBusy}
                  onTranscript={(spoken) =>
                    setInputText((prev) =>
                      prev.trim() ? `${prev.trim()} ${spoken}` : spoken
                    )
                  }
                  onError={(msg) => setLocalError(msg)}
                />

                <button
                  type="button"
                  onClick={() => setSketchOpen(true)}
                  disabled={isBusy}
                  title="เปิดกระดานวาดรูป (Interactive Sketch Pad)"
                  aria-label="เปิดกระดานวาดรูป"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <PenTool className="h-4.5 w-4.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setVideoStudioOpen(true)}
                  disabled={isBusy}
                  title="เปิด AI Video Studio (Motion Graphics & Anime Cinematic)"
                  aria-label="เปิด AI Video Studio"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Clapperboard className="h-4.5 w-4.5" />
                </button>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onPaste={handlePaste}
                  placeholder="พิมพ์คำถาม หรือวางรูปภาพด้วย Ctrl+V..."
                  disabled={isBusy}
                  className="max-h-44 min-h-[38px] flex-1 resize-none bg-transparent py-2 text-[15px] leading-relaxed text-slate-100 placeholder-slate-500 focus:outline-none disabled:opacity-60"
                />

                {isBusy ? (
                  <button
                    type="button"
                    onClick={() => stop()}
                    title="หยุดการสร้างคำตอบ"
                    aria-label="หยุดการสร้างคำตอบ"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40 transition-colors hover:bg-rose-500/30"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={
                      isProcessingImages ||
                      (!inputText.trim() && attachedImages.length === 0 && attachedDocs.length === 0)
                    }
                    title="ส่งข้อความ (Enter)"
                    aria-label="ส่งข้อความ"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950 transition-all hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <ArrowUp className="h-4.5 w-4.5 stroke-[2.5]" />
                  </button>
                )}
              </div>
            </form>

            <div className="mt-2 flex items-center justify-between px-1 text-[11px] text-slate-500">
              <span>
                Enter เพื่อส่ง · Shift+Enter ขึ้นบรรทัดใหม่ · ลากวางหรือ Ctrl+V เพื่อแนบภาพ
              </span>
              <span className="hidden sm:inline">
                {mode === 'debate' ? '3-Agent Debate' : mode === 'deep' ? 'Deep Reasoning' : 'Fast Mode'}
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Live Artifact & Diagram Canvas (Split View) */}
      {activeArtifact && (
        <ArtifactCanvas
          artifact={activeArtifact}
          onClose={() => setActiveArtifact(null)}
        />
      )}

      {/* Interactive Sketch Pad Modal */}
      <SketchPadModal
        isOpen={sketchOpen}
        onClose={() => setSketchOpen(false)}
        onSubmitSketch={handleSketchSubmit}
        disabled={isBusy}
      />

      {/* AI Video Studio Modal */}
      <VideoStudioModal
        isOpen={videoStudioOpen}
        onClose={() => setVideoStudioOpen(false)}
      />
    </div>
  );
}

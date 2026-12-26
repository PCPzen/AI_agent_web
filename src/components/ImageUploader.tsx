'use client';

import React, { useRef } from 'react';
import { FileText, Loader2, Paperclip, X } from 'lucide-react';
import {
  compressImage,
  type CompressedImage,
} from '@/lib/vision/compressImage';

export interface AttachedImage extends CompressedImage {
  id: string;
}

export interface AttachedDocument {
  id: string;
  kind: 'pdf' | 'text';
  fileName: string;
  mimeType: string;
  sizeKB: number;
  dataUrl?: string;
  textContent?: string;
}

export const MAX_ATTACHED_IMAGES = 4;
export const MAX_ATTACHED_DOCS = 3;
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_TEXT_BYTES = 500 * 1024; // 500 KB
const MAX_TEXT_CHARS = 30_000;

const TEXT_EXTENSIONS = ['.txt', '.md', '.markdown', '.csv', '.json'];

function isPdfFile(file: File): boolean {
  return (
    file.type === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf')
  );
}

function isTextDocFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  return (
    file.type.startsWith('text/') ||
    file.type === 'application/json' ||
    TEXT_EXTENSIONS.some((ext) => lowerName.endsWith(ext))
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ไม่สามารถอ่านไฟล์ PDF ได้'));
      }
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ PDF ได้'));
    reader.readAsDataURL(file);
  });
}

export async function processImageFiles(
  files: FileList | File[],
  existingCount: number
): Promise<{ images: AttachedImage[]; errors: string[] }> {
  const res = await processAttachedFiles(files, existingCount, 0);
  return { images: res.images, errors: res.errors };
}

export async function processAttachedFiles(
  files: FileList | File[],
  existingImageCount: number,
  existingDocCount: number
): Promise<{
  images: AttachedImage[];
  documents: AttachedDocument[];
  errors: string[];
}> {
  const fileArray = Array.from(files);
  const images: AttachedImage[] = [];
  const documents: AttachedDocument[] = [];
  const errors: string[] = [];

  if (fileArray.length === 0) {
    return { images, documents, errors };
  }

  let imgSlots = Math.max(0, MAX_ATTACHED_IMAGES - existingImageCount);
  let docSlots = Math.max(0, MAX_ATTACHED_DOCS - existingDocCount);

  for (const file of fileArray) {
    if (file.type.startsWith('image/')) {
      if (imgSlots <= 0) {
        errors.push(`แนบรูปภาพได้สูงสุด ${MAX_ATTACHED_IMAGES} รูปต่อข้อความ`);
        continue;
      }
      try {
        const compressed = await compressImage(file);
        images.push({
          ...compressed,
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        });
        imgSlots -= 1;
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : 'ไม่สามารถประมวลผลรูปภาพได้'
        );
      }
      continue;
    }

    if (isPdfFile(file)) {
      if (docSlots <= 0) {
        errors.push(`แนบเอกสารได้สูงสุด ${MAX_ATTACHED_DOCS} ไฟล์ต่อข้อความ`);
        continue;
      }
      if (file.size > MAX_PDF_BYTES) {
        const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
        errors.push(`ไฟล์ PDF "${file.name}" ใหญ่เกินไป (${sizeMB} MB) รองรับสูงสุด 10 MB`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        documents.push({
          id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind: 'pdf',
          fileName: file.name || 'document.pdf',
          mimeType: 'application/pdf',
          sizeKB: Math.max(1, Math.round(file.size / 1024)),
          dataUrl,
        });
        docSlots -= 1;
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `ไม่สามารถอ่านไฟล์ ${file.name} ได้`
        );
      }
      continue;
    }

    if (isTextDocFile(file)) {
      if (docSlots <= 0) {
        errors.push(`แนบเอกสารได้สูงสุด ${MAX_ATTACHED_DOCS} ไฟล์ต่อข้อความ`);
        continue;
      }
      if (file.size > MAX_TEXT_BYTES) {
        const sizeKB = Math.round(file.size / 1024);
        errors.push(`ไฟล์ "${file.name}" ใหญ่เกินไป (${sizeKB} KB) รองรับไฟล์ข้อความสูงสุด 500 KB`);
        continue;
      }
      try {
        const rawText = await file.text();
        const truncated =
          rawText.length > MAX_TEXT_CHARS
            ? `${rawText.slice(0, MAX_TEXT_CHARS)}\n\n[ตัดทอนเนื้อหาที่ ${MAX_TEXT_CHARS} ตัวอักษร]`
            : rawText;
        documents.push({
          id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind: 'text',
          fileName: file.name || 'document.txt',
          mimeType: file.type || 'text/plain',
          sizeKB: Math.max(1, Math.round(file.size / 1024)),
          textContent: truncated,
        });
        docSlots -= 1;
      } catch {
        errors.push(`ไม่สามารถอ่านไฟล์ข้อความ ${file.name} ได้`);
      }
      continue;
    }

    errors.push(
      `ไม่รองรับไฟล์ "${file.name}" (รองรับรูปภาพ, PDF, TXT, MD, CSV, JSON)`
    );
  }

  return { images, documents, errors };
}

interface ImageAttachButtonProps {
  disabled?: boolean;
  isProcessing?: boolean;
  onSelectFiles: (files: FileList | File[]) => void;
}

export function ImageAttachButton({
  disabled,
  isProcessing,
  onSelectFiles,
}: ImageAttachButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,application/pdf,.pdf,.txt,.md,.markdown,.csv,.json"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            const selectedFiles = Array.from(e.target.files);
            e.target.value = '';
            onSelectFiles(selectedFiles);
            return;
          }
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || isProcessing}
        title="แนบรูปภาพหรือเอกสาร PDF/TXT/MD (หรือ Drag & Drop / Ctrl+V)"
        aria-label="แนบรูปภาพหรือเอกสาร"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isProcessing ? (
          <Loader2 className="h-4.5 w-4.5 animate-spin text-amber-400" />
        ) : (
          <Paperclip className="h-4.5 w-4.5" />
        )}
      </button>
    </>
  );
}

interface ImagePreviewStripProps {
  images: AttachedImage[];
  documents?: AttachedDocument[];
  onRemove: (id: string) => void;
  onRemoveDocument?: (id: string) => void;
  disabled?: boolean;
}

export function ImagePreviewStrip({
  images,
  documents = [],
  onRemove,
  onRemoveDocument,
  disabled,
}: ImagePreviewStripProps) {
  if (images.length === 0 && documents.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2.5 border-b border-slate-800/80 px-3.5 pt-3 pb-2.5">
      {images.map((img) => (
        <div
          key={img.id}
          className="group relative flex items-center gap-2.5 rounded-xl border border-slate-700/70 bg-slate-900/90 p-1.5 pr-7 shadow-sm"
        >
          <img
            src={img.dataUrl}
            alt={img.fileName || 'Attached image'}
            className="h-12 w-12 rounded-lg object-cover ring-1 ring-slate-700/60"
          />
          <div className="min-w-0 max-w-[140px]">
            <p className="truncate text-xs font-medium text-slate-200">
              {img.fileName || 'ภาพที่แนบ'}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-400">
              {img.width}×{img.height} · {img.sizeKB} KB
            </p>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemove(img.id)}
            aria-label="ลบรูปภาพ"
            className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-slate-400 transition-colors hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-40"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}

      {documents.map((doc) => (
        <div
          key={doc.id}
          className="group relative flex items-center gap-2.5 rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-2 pr-8 shadow-sm"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/30">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0 max-w-[160px]">
            <p className="truncate text-xs font-medium text-slate-100">
              {doc.fileName}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-indigo-300/80 uppercase">
              {doc.kind === 'pdf' ? 'PDF' : 'TEXT'} · {doc.sizeKB} KB
            </p>
          </div>
          {onRemoveDocument && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onRemoveDocument(doc.id)}
              aria-label="ลบเอกสาร"
              className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-slate-400 transition-colors hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-40"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

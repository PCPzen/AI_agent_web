export interface CompressedImage {
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  sizeKB: number;
  fileName?: string;
}

const MAX_DIMENSION = 1280;
const MAX_RAW_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const DEFAULT_QUALITY = 0.8;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
]);

export class ImageCompressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageCompressionError';
  }
}

function loadImage(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new ImageCompressionError('ไม่สามารถอ่านไฟล์รูปภาพได้ กรุณาลองไฟล์อื่น'));
    img.src = objectUrl;
  });
}

function estimateDataUrlSizeKB(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const bytes = Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
  return Math.max(1, Math.round(bytes / 1024));
}

/**
 * Resizes and compresses an image file on the client using HTML5 Canvas.
 * - Validates MIME type and rejects files > 15MB.
 * - Scales down proportionally so the longest side is at most 1280px.
 * - Encodes to WebP (for PNG/WebP when supported) or JPEG at quality 0.8.
 */
export async function compressImage(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<CompressedImage> {
  if (!file) {
    throw new ImageCompressionError('ไม่พบไฟล์รูปภาพ');
  }

  const normalizedType = file.type.toLowerCase();
  if (!normalizedType || !ALLOWED_MIME_TYPES.has(normalizedType)) {
    throw new ImageCompressionError(
      `ไม่รองรับไฟล์ประเภท "${file.type || 'unknown'}" (รองรับเฉพาะ JPEG, PNG, WebP, GIF, BMP, AVIF)`
    );
  }

  if (file.size > MAX_RAW_SIZE_BYTES) {
    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
    throw new ImageCompressionError(
      `ไฟล์รูปภาพมีขนาดใหญ่เกินไป (${sizeMB} MB) รองรับสูงสุด 15 MB`
    );
  }

  const maxDim = options?.maxDimension ?? MAX_DIMENSION;
  const quality = options?.quality ?? DEFAULT_QUALITY;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImage(objectUrl);
    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;

    if (!naturalWidth || !naturalHeight) {
      throw new ImageCompressionError('ขนาดรูปภาพไม่ถูกต้อง');
    }

    let targetWidth = naturalWidth;
    let targetHeight = naturalHeight;

    if (naturalWidth > maxDim || naturalHeight > maxDim) {
      const ratio = Math.min(maxDim / naturalWidth, maxDim / naturalHeight);
      targetWidth = Math.max(1, Math.round(naturalWidth * ratio));
      targetHeight = Math.max(1, Math.round(naturalHeight * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new ImageCompressionError('เบราว์เซอร์ไม่รองรับ Canvas 2D สำหรับย่อขนาดรูปภาพ');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Prefer WebP for transparent-capable inputs if browser supports WebP encoding, else JPEG
    const preferWebP = normalizedType === 'image/png' || normalizedType === 'image/webp';
    let outputMimeType = preferWebP ? 'image/webp' : 'image/jpeg';

    if (outputMimeType === 'image/jpeg') {
      // Fill white background for JPEG so transparent pixels don't turn black
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let dataUrl = canvas.toDataURL(outputMimeType, quality);

    // Fallback to JPEG if browser does not support WebP encoding
    if (outputMimeType === 'image/webp' && !dataUrl.startsWith('data:image/webp')) {
      outputMimeType = 'image/jpeg';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      dataUrl = canvas.toDataURL(outputMimeType, quality);
    }

    const sizeKB = estimateDataUrlSizeKB(dataUrl);

    return {
      dataUrl,
      mimeType: outputMimeType,
      width: targetWidth,
      height: targetHeight,
      sizeKB,
      fileName: file.name || `image.${outputMimeType === 'image/webp' ? 'webp' : 'jpg'}`,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface CompressedImageResult {
  dataUrl: string;
  originalKb: number;
  compressedKb: number;
  savedPercent: number;
  format: 'webp' | 'jpeg' | 'original';
}

export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  targetMaxKb?: number;
  initialQuality?: number;
  minQuality?: number;
}

export function estimateDataUrlKb(dataUrl?: string): number {
  if (!dataUrl || !dataUrl.startsWith('data:')) return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64Length = dataUrl.length - commaIdx - 1;
  const bytes = Math.floor((base64Length * 3) / 4);
  return Math.max(1, Math.round(bytes / 1024));
}

export function getImageStorageLabel(src?: string): string {
  if (!src) return 'No image';
  if (src.startsWith('data:')) {
    return `Compressed (~${estimateDataUrlKb(src)} KB)`;
  }
  if (/^https?:\/\//i.test(src) || src.startsWith('/')) {
    return 'Linked URL (0 KB DB)';
  }
  return 'Image set';
}

export function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  return /^https?:\/\/.+/i.test(trimmed) || trimmed.startsWith('/');
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file'));
    img.src = src;
  });
}

function readRawDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Automatically resizes and compresses an uploaded image file into a tiny WebP/JPEG data URL
 * so Supabase/localStorage never fills up with multi-megabyte raw base64 images.
 * Non-image files (e.g. PDF KYC docs) are returned unchanged.
 */
export async function compressImageFile(
  file: File,
  options: CompressOptions = {}
): Promise<CompressedImageResult> {
  const originalKb = Math.max(1, Math.round(file.size / 1024));
  const rawUrl = await readRawDataUrl(file);

  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return {
      dataUrl: rawUrl,
      originalKb,
      compressedKb: estimateDataUrlKb(rawUrl),
      savedPercent: 0,
      format: 'original',
    };
  }

  const maxWidth = options.maxWidth ?? 900;
  const maxHeight = options.maxHeight ?? 900;
  const targetMaxKb = options.targetMaxKb ?? 45;
  const initialQuality = options.initialQuality ?? 0.72;
  const minQuality = options.minQuality ?? 0.32;

  try {
    const img = await loadImageElement(rawUrl);

    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;

    if (targetW > maxWidth) {
      targetH = Math.round((targetH * maxWidth) / targetW);
      targetW = maxWidth;
    }
    if (targetH > maxHeight) {
      targetW = Math.round((targetW * maxHeight) / targetH);
      targetH = maxHeight;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        dataUrl: rawUrl,
        originalKb,
        compressedKb: estimateDataUrlKb(rawUrl),
        savedPercent: 0,
        format: 'original',
      };
    }

    // Detect WebP encoding support cleanly
    let mime: 'image/webp' | 'image/jpeg' = 'image/webp';
    canvas.width = 4;
    canvas.height = 4;
    const probe = canvas.toDataURL('image/webp', 0.5);
    if (!probe.startsWith('data:image/webp')) {
      mime = 'image/jpeg';
    }

    let bestUrl = rawUrl;
    let bestKb = estimateDataUrlKb(rawUrl);
    let scale = 1;

    for (let pass = 0; pass < 3; pass++) {
      const w = Math.max(120, Math.round(targetW * scale));
      const h = Math.max(120, Math.round(targetH * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      let q = initialQuality - pass * 0.1;
      while (q >= minQuality) {
        const candidate = canvas.toDataURL(mime, Number(q.toFixed(2)));
        const kb = estimateDataUrlKb(candidate);
        if (kb < bestKb) {
          bestUrl = candidate;
          bestKb = kb;
        }
        if (kb <= targetMaxKb) {
          break;
        }
        q -= 0.12;
      }

      if (bestKb <= targetMaxKb) break;
      scale *= 0.78;
    }

    const savedPercent =
      originalKb > 0 ? Math.max(0, Math.round(((originalKb - bestKb) / originalKb) * 100)) : 0;

    return {
      dataUrl: bestUrl,
      originalKb,
      compressedKb: bestKb,
      savedPercent,
      format: mime === 'image/webp' ? 'webp' : 'jpeg',
    };
  } catch {
    return {
      dataUrl: rawUrl,
      originalKb,
      compressedKb: estimateDataUrlKb(rawUrl),
      savedPercent: 0,
      format: 'original',
    };
  }
}

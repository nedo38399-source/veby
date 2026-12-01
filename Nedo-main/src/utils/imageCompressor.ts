/**
 * Client-side image compression to optimize bandwidth and fit safely inside
 * Firestore document limits without requiring paid storage buckets.
 */
export async function compressImageFile(
  file: File,
  maxWidth = 1080,
  maxBytes = 140000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selected file is not an image.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image file.'));
      el.src = bitmapUrl;
    });

    const baseScale = Math.min(1, maxWidth / Math.max(img.width, img.height, 1));
    let width = Math.max(1, Math.round(img.width * baseScale));
    let height = Math.max(1, Math.round(img.height * baseScale));

    const encodeAt = (w: number, h: number, quality: number): string => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas context unavailable.');
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', quality);
    };

    let dataUrl = '';
    for (let pass = 0; pass < 5; pass++) {
      let quality = 0.84;
      dataUrl = encodeAt(width, height, quality);
      while (dataUrl.length > maxBytes && quality > 0.34) {
        quality = Math.max(0.3, quality - 0.12);
        dataUrl = encodeAt(width, height, quality);
      }
      if (dataUrl.length <= maxBytes) {
        return dataUrl;
      }
      width = Math.max(64, Math.round(width * 0.72));
      height = Math.max(64, Math.round(height * 0.72));
    }

    if (dataUrl.length > maxBytes) {
      throw new Error(
        `Image exceeds maximum size (${Math.round(maxBytes / 1000)} KB) after compression.`
      );
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function sanitizeMediaUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;

  const dataMatch = trimmed.match(
    /^data:(image\/(?:png|jpeg|jpg|pjpeg|gif|webp|avif|bmp|heic|heif|x-icon|vnd\.microsoft\.icon))(?:;charset=[a-z0-9_-]+)?;base64,([A-Za-z0-9+/=\s]+)$/i
  );
  if (dataMatch) {
    const cleanPayload = dataMatch[2].replace(/\s+/g, '');
    if (cleanPayload.length > 0) {
      return `data:${dataMatch[1].toLowerCase()};base64,${cleanPayload}`;
    }
    return '';
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizeExternalUrl(raw?: string): string {
  if (!raw) return '#';
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '#';
  }
  return '#';
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#([a-zA-Z0-9_\u0600-\u06FF]{2,32})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 15);
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9_.]{2,30})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 15);
}

export function formatRelativeTime(ts: any, lang: 'en' | 'ar'): string {
  if (!ts) return lang === 'ar' ? 'الآن' : 'Just now';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return lang === 'ar' ? 'الآن' : 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return lang === 'ar' ? `منذ ${mins} د` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === 'ar' ? `منذ ${hrs} س` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return lang === 'ar' ? `منذ ${days} ي` : `${days}d`;
  return date.toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US', {
    month: 'short',
    day: 'numeric',
  });
}

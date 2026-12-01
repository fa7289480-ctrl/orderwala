export const MAX_IMAGE_STRING_LENGTH = 65000;
export const MAX_RAW_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export type ImageUploadPreset = 'dish' | 'logo' | 'payment-qr';

const DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isValidImageUrlInput(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_IMAGE_STRING_LENGTH) return false;
  if (DATA_IMAGE_REGEX.test(trimmed)) return true;
  return /^https?:\/\/.+/.test(trimmed);
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the selected image file.'));
    img.src = objectUrl;
  });
}

function renderScaledCanvas(
  img: HTMLImageElement,
  maxDimension: number,
  fillWhiteBackground: boolean
): HTMLCanvasElement {
  const srcW = img.naturalWidth || img.width || maxDimension;
  const srcH = img.naturalHeight || img.height || maxDimension;
  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not supported in this browser.');
  }

  if (fillWhiteBackground) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas;
}

export async function compressImageFileToDataUrl(
  file: File,
  preset: ImageUploadPreset
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, or WebP image file.');
  }
  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    throw new Error('Image file is too large (max 10 MB).');
  }

  const maxChars = 60000;
  const maxDimension = preset === 'logo' ? 256 : preset === 'payment-qr' ? 320 : 420;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);

    // 1. Try WebP first (supports alpha for logos and gives smallest size)
    const transparentCanvas = renderScaledCanvas(img, maxDimension, false);
    const webpQualities = preset === 'logo' ? [0.86, 0.76, 0.64, 0.5] : [0.82, 0.72, 0.62, 0.5];
    for (const q of webpQualities) {
      const candidate = transparentCanvas.toDataURL('image/webp', q);
      if (candidate.startsWith('data:image/webp;base64,') && candidate.length <= maxChars && DATA_IMAGE_REGEX.test(candidate)) {
        return candidate;
      }
    }

    // 2. For logos, try PNG if small enough to preserve transparency
    if (preset === 'logo') {
      const pngCandidate = transparentCanvas.toDataURL('image/png');
      if (pngCandidate.startsWith('data:image/png;base64,') && pngCandidate.length <= maxChars && DATA_IMAGE_REGEX.test(pngCandidate)) {
        return pngCandidate;
      }
    }

    // 3. Fallback to JPEG on white background at progressive scales/qualities
    const dimensions = preset === 'logo' ? [maxDimension, 192] : preset === 'payment-qr' ? [320, 256, 192] : [maxDimension, 320];
    for (const dim of dimensions) {
      const jpegCanvas = renderScaledCanvas(img, dim, true);
      for (const q of [0.82, 0.7, 0.58, 0.45]) {
        const candidate = jpegCanvas.toDataURL('image/jpeg', q);
        if (candidate.startsWith('data:image/jpeg;base64,') && candidate.length <= maxChars && DATA_IMAGE_REGEX.test(candidate)) {
          return candidate;
        }
      }
    }

    throw new Error('Could not compress image small enough. Please choose a simpler image or paste an image URL.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

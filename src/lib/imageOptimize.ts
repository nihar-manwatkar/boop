export interface OptimizedImage {
  blob: Blob;
  contentType: string;
  extension: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

const WEBP_QUALITY = 0.82;
const JPEG_QUALITY = 0.84;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function decodeImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Fall through to an HTML image decode for formats the bitmap path rejects.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sourceSize(source: ImageBitmap | HTMLImageElement) {
  if ('naturalWidth' in source) {
    return { width: source.naturalWidth || source.width, height: source.naturalHeight || source.height };
  }
  return { width: source.width, height: source.height };
}

/** Re-encode for the web while keeping the photo's pixel width and height. */
export async function optimizeImageForWeb(file: File): Promise<OptimizedImage> {
  let decoded: ImageBitmap | HTMLImageElement;
  try {
    decoded = await decodeImage(file);
  } catch {
    throw new Error('This photo format isn’t supported. Try a JPEG or PNG.');
  }

  const { width, height } = sourceSize(decoded);
  if (!width || !height) {
    throw new Error('Could not read this photo. Try another image.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare this photo. Try again.');
  ctx.drawImage(decoded, 0, 0, width, height);
  if ('close' in decoded && typeof decoded.close === 'function') decoded.close();

  let blob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY);
  let contentType = 'image/webp';
  let extension = 'webp';

  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY);
    contentType = 'image/jpeg';
    extension = 'jpg';
  }

  if (!blob) throw new Error('Could not optimize this photo. Try again.');

  return {
    blob,
    contentType,
    extension,
    width,
    height,
    originalBytes: file.size,
    compressedBytes: blob.size,
  };
}

export function friendlyPhotoError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'QuotaExceededError' || /quota/i.test(message)) {
    return 'This photo could not be saved on this device. Try again.';
  }
  if (/payload|too large|maximum/i.test(message)) {
    return 'This photo is too large to upload. Try another photo.';
  }
  if (/not signed in|jwt|auth/i.test(message)) {
    return 'Please sign in again, then add the photo.';
  }
  if (/bucket|not found/i.test(message)) {
    return 'Photo storage is not ready yet. Try again shortly.';
  }
  if (/network|fetch|failed to fetch/i.test(message)) {
    return 'Could not upload the photo. Check your connection and try again.';
  }
  return message || 'Upload failed. Try again.';
}

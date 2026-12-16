/**
 * Host user photos outside the shared account document.
 * Mantle state has a hard size ceiling (~tens of KB free), so data-URL photos
 * cannot live in the directory blob. Public HTTPS URLs restore on every device.
 */

function parseDataUrl(dataUrl: string): { contentType: string; buffer: Buffer } | null {
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(dataUrl);
  if (!match) return null;
  try {
    return { contentType: match[1], buffer: Buffer.from(match[2], 'base64') };
  } catch {
    return null;
  }
}

async function uploadToVercelBlob(dataUrl: string): Promise<string | null> {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return null;
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return null;
  try {
    const { put } = await import('@vercel/blob');
    const ext = parsed.contentType.includes('webp')
      ? 'webp'
      : parsed.contentType.includes('png')
        ? 'png'
        : 'jpg';
    const result = await put(`boop/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`, parsed.buffer, {
      access: 'public',
      contentType: parsed.contentType,
      token,
    });
    return result.url;
  } catch (error) {
    console.error('Vercel Blob upload failed', error);
    return null;
  }
}

async function uploadToFreeimage(dataUrl: string): Promise<string> {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) throw new Error('Invalid photo data');
  if (parsed.buffer.length > 4_500_000) throw new Error('Photo is too large to upload');

  const key = process.env.FREEIMAGE_API_KEY?.trim() || '6d207e02198a847aa98d0a2a901485a5';
  const body = new URLSearchParams({
    key,
    action: 'upload',
    source: parsed.buffer.toString('base64'),
    format: 'json',
  });
  const response = await fetch('https://freeimage.host/api/1/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const payload = (await response.json().catch(() => ({}))) as {
    status_code?: number;
    image?: { url?: string; display_url?: string };
    status_txt?: string;
  };
  const url = payload.image?.display_url || payload.image?.url;
  if (!response.ok || !url) {
    throw new Error(payload.status_txt || 'Could not upload photo to shared storage');
  }
  return url;
}

/** Turn a data URL (or pass-through https URL) into a durable public photo URL. */
export async function hostPhoto(source: string): Promise<string> {
  const value = String(source || '').trim();
  if (!value) throw new Error('Photo is empty');
  if (/^https:\/\//i.test(value)) return value.slice(0, 500);
  if (!value.startsWith('data:')) throw new Error('Unsupported photo format');

  const fromBlob = await uploadToVercelBlob(value);
  if (fromBlob) return fromBlob;
  return uploadToFreeimage(value);
}

export async function hostPhotos(sources: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const source of sources) {
    if (!source) continue;
    out.push(await hostPhoto(source));
  }
  return out;
}

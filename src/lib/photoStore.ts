import { isDemoMode } from './config';
import { supabase } from './supabase';

const STORAGE_PREFIX = 'storage://pet-photos/';
const IDB_PREFIX = 'idb://';
const DB_NAME = 'boop-photos';
const STORE_NAME = 'photos';
const SIGNED_TTL_SEC = 60 * 60 * 24 * 7;

const signedCache = new Map<string, { url: string; expiresAt: number }>();
const objectUrlCache = new Map<string, string>();

function openPhotoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open photo storage'));
  });
}

async function idbPut(id: string, blob: Blob) {
  const db = await openPhotoDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not save photo'));
  });
  db.close();
}

async function idbGet(id: string): Promise<Blob | null> {
  const db = await openPhotoDb();
  const blob = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).get(id);
    request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error('Could not read photo'));
  });
  db.close();
  return blob;
}

export async function storeOptimizedPhotoLocally(blob: Blob): Promise<string> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await idbPut(id, blob);
  return `${IDB_PREFIX}${id}`;
}

export async function persistDataUrlLocally(dataUrl: string): Promise<string> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return storeOptimizedPhotoLocally(blob);
}

export function storageRef(path: string) {
  return `${STORAGE_PREFIX}${path}`;
}

export function isDirectPhotoSrc(src: string) {
  return (
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('data:') ||
    src.startsWith('blob:') ||
    src.startsWith('/api/')
  );
}

export async function resolvePhotoUrl(src: string): Promise<string> {
  if (!src) return src;
  if (isDirectPhotoSrc(src)) return src;

  if (src.startsWith(IDB_PREFIX)) {
    const id = src.slice(IDB_PREFIX.length);
    const cached = objectUrlCache.get(id);
    if (cached) return cached;
    const blob = await idbGet(id);
    if (!blob) return '';
    const url = URL.createObjectURL(blob);
    objectUrlCache.set(id, url);
    return url;
  }

  if (src.startsWith(STORAGE_PREFIX) || (!isDemoMode && !src.includes('://'))) {
    const path = src.startsWith(STORAGE_PREFIX) ? src.slice(STORAGE_PREFIX.length) : src;
    const cached = signedCache.get(path);
    if (cached && cached.expiresAt > Date.now() + 60_000) return cached.url;
    if (!supabase) return '';
    const { data, error } = await supabase.storage.from('pet-photos').createSignedUrl(path, SIGNED_TTL_SEC);
    if (error || !data?.signedUrl) return '';
    signedCache.set(path, { url: data.signedUrl, expiresAt: Date.now() + SIGNED_TTL_SEC * 1000 });
    return data.signedUrl;
  }

  return src;
}

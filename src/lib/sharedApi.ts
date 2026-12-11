import { friendlyPhotoError, optimizeImageForWeb } from './imageOptimize';
import type {
  AdminStats,
  AdminUserRow,
  AppNotification,
  ChatMessage,
  DogProfile,
  Filters,
  Match,
  MeetPurpose,
  ReportRow,
  SwipeAction,
  TrainingLevel,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types';

const TOKEN_KEY = 'boop-session';

function token(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setToken(value: string | null) {
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode can block storage; the request still carries the in-memory result */
  }
}

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      const session = token();
      if (session) headers.authorization = `Bearer ${session}`;
      const response = await fetch('/api/rpc', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action, ...payload }),
      });
      const data = (await response.json().catch(() => ({}))) as T & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong. Try again.');
      }
      return data;
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : '';
      const network = error instanceof TypeError || /fetch|network/i.test(message);
      if (!network || attempt === 1) break;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  if (lastError instanceof TypeError) {
    throw new Error('Could not reach BOOP. Check your connection and try again.');
  }
  throw lastError instanceof Error ? lastError : new Error('Something went wrong. Try again.');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read this photo. Try another image.'));
    reader.readAsDataURL(blob);
  });
}

async function shrinkIfNeeded(blob: Blob): Promise<Blob> {
  if (blob.size <= 450_000) return blob;
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return blob;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const next = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.78));
  return next ?? blob;
}

export const sharedApi = {
  async loginAdmin(phone: string, password: string): Promise<UserProfile> {
    const result = await call<{ profile: UserProfile; token: string }>('loginAdmin', { phone, password });
    setToken(result.token);
    return result.profile;
  },

  async requestOtp(phone: string): Promise<{ ok: true; demoCode?: string }> {
    return call('requestOtp', { phone });
  },

  async verifyOtp(phone: string, code: string): Promise<UserProfile> {
    const result = await call<{ profile: UserProfile; token: string }>('verifyOtp', { phone, code });
    setToken(result.token);
    return result.profile;
  },

  async getCurrentUser(): Promise<UserProfile | null> {
    if (!token()) return null;
    const result = await call<{ profile: UserProfile | null }>('getCurrentUser');
    if (!result.profile) setToken(null);
    return result.profile;
  },

  async logout() {
    try {
      await call('logout');
    } finally {
      setToken(null);
    }
  },

  async savePet(data: {
    name: string;
    breed: string;
    age: number;
    size: DogProfile['size'];
    energy: DogProfile['energy'];
    trainingLevel: TrainingLevel;
    bio: string;
    traits: string[];
    purposes: MeetPurpose[];
    photos: string[];
  }): Promise<UserProfile> {
    const result = await call<{ profile: UserProfile }>('savePet', { data });
    return result.profile;
  },

  async saveParent(data: {
    name: string;
    age: number;
    gender?: string;
    interests: string[];
    bio: string;
    photo?: string;
    neighborhood: string;
    latitude?: number;
    longitude?: number;
  }): Promise<UserProfile> {
    const result = await call<{ profile: UserProfile }>('saveParent', { data });
    return result.profile;
  },

  async savePrefs(prefs: Filters & { notificationsEnabled?: boolean }): Promise<UserProfile> {
    const result = await call<{ profile: UserProfile }>('savePrefs', { prefs });
    return result.profile;
  },

  async getFilters(): Promise<Filters> {
    const result = await call<{ filters: Filters }>('getFilters');
    return result.filters;
  },

  async setFilters(filters: Filters): Promise<void> {
    await call('setFilters', { filters });
  },

  async getFeed(): Promise<DogProfile[]> {
    const result = await call<{ dogs: DogProfile[] }>('getFeed');
    return result.dogs;
  },

  async swipe(dog: DogProfile, action: SwipeAction): Promise<{ isMatch: boolean; match?: Match }> {
    return call('swipe', { dog, swipeAction: action });
  },

  async getMatches(): Promise<Match[]> {
    const result = await call<{ matches: Match[] }>('getMatches');
    return result.matches;
  },

  async getMessages(matchId: string): Promise<ChatMessage[]> {
    const result = await call<{ messages: ChatMessage[] }>('getMessages', { matchId });
    return result.messages;
  },

  async sendMessage(matchId: string, text: string): Promise<ChatMessage> {
    await call('sendMessage', { matchId, text });
    return {
      id: 'pending',
      matchId,
      sender: 'me',
      text,
      timestamp: new Date().toISOString(),
    };
  },

  async getNotifications(): Promise<AppNotification[]> {
    const result = await call<{ notifications: AppNotification[] }>('getNotifications');
    return result.notifications;
  },

  async markNotificationsRead(): Promise<void> {
    await call('markNotificationsRead');
  },

  async report(reportedId: string, reason: string, details?: string, matchId?: string) {
    await call('report', { reportedId, reason, details, matchId });
  },

  async block(blockedId: string) {
    await call('block', { blockedId });
  },

  async unmatch(matchId: string) {
    await call('unmatch', { matchId });
  },

  async track(eventName: string, properties: Record<string, unknown> = {}) {
    try {
      await call('track', { eventName, properties });
    } catch {
      /* analytics must not block the tester */
    }
  },

  async adminStats(): Promise<AdminStats> {
    const result = await call<{ stats: AdminStats; databaseClaimUrl?: string | null; databaseExpiresAt?: string | null }>(
      'adminStats',
    );
    return Object.assign(result.stats, {
      databaseClaimUrl: result.databaseClaimUrl,
      databaseExpiresAt: result.databaseExpiresAt,
    });
  },

  async adminUsers(query = ''): Promise<AdminUserRow[]> {
    const result = await call<{ users: AdminUserRow[] }>('adminUsers', { query });
    return result.users;
  },

  async adminUpdateUser(
    userId: string,
    patch: Partial<{ status: UserStatus; role: UserRole; isVerified: boolean }>,
  ) {
    await call('adminUpdateUser', { userId, patch });
  },

  async adminReports(): Promise<ReportRow[]> {
    const result = await call<{ reports: ReportRow[] }>('adminReports');
    return result.reports;
  },

  async adminResolveReport(reportId: string, status: 'resolved' | 'dismissed') {
    await call('adminResolveReport', { reportId, status });
  },

  async uploadPhoto(file: File): Promise<string> {
    try {
      const optimized = await optimizeImageForWeb(file);
      const blob = await shrinkIfNeeded(optimized.blob);
      const dataUrl = await blobToDataUrl(blob);
      const result = await call<{ url: string }>('uploadPhoto', {
        dataUrl,
        contentType: blob.type || optimized.contentType,
      });
      await this.track('photo_upload_success', {
        originalBytes: optimized.originalBytes,
        compressedBytes: blob.size,
        storage: 'shared',
      });
      return result.url;
    } catch (error) {
      const reason = friendlyPhotoError(error);
      await this.track('photo_upload_failed', { reason }).catch(() => undefined);
      throw new Error(reason);
    }
  },
};

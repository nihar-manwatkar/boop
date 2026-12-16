import type { Filters, MeetPurpose, TrainingLevel, UserProfile, UserStatus, OnboardingStep } from '../types';
import { photoToDataUrl } from './photoStore';

const USER_TOKEN_KEY = 'boop-user-session-token';

export type ServerProfile = {
  id: string;
  phone: string;
  email?: string | null;
  role?: 'user' | 'admin';
  status?: UserStatus;
  city?: string;
  neighborhood?: string | null;
  onboardingStep?: OnboardingStep;
  notificationsEnabled?: boolean;
  createdAt?: string;
  pet?: {
    id: string;
    name: string;
    breed: string;
    age: number;
    size: 'small' | 'medium' | 'large';
    energy: 'chill' | 'moderate' | 'high';
    trainingLevel?: TrainingLevel;
    bio: string;
    traits: string[];
    purposes: MeetPurpose[];
    photos: string[];
  };
  parent?: {
    name: string;
    age: number;
    gender?: string;
    interests: string[];
    bio: string;
    photo?: string;
  };
  prefs?: Filters;
  latitude?: number;
  longitude?: number;
};

async function post(body: Record<string, unknown>, token?: string | null) {
  const response = await fetch('/api/directory', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Account request failed');
  }
  return data;
}

export function getUserSessionToken() {
  try {
    return sessionStorage.getItem(USER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function clearUserSessionToken() {
  try {
    sessionStorage.removeItem(USER_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

function setUserSessionToken(token: string) {
  sessionStorage.setItem(USER_TOKEN_KEY, token);
}

export function profileFromServer(profile: ServerProfile): UserProfile {
  return {
    id: profile.id,
    phone: profile.phone,
    email: profile.email ?? undefined,
    role: 'user',
    status: profile.status ?? 'active',
    setupComplete: profile.onboardingStep === 'done',
    onboardingStep: profile.onboardingStep ?? 'pet',
    notificationsEnabled: profile.notificationsEnabled !== false,
    dog: profile.pet
      ? {
          id: profile.pet.id,
          name: profile.pet.name,
          breed: profile.pet.breed,
          age: profile.pet.age,
          size: profile.pet.size,
          energy: profile.pet.energy,
          trainingLevel: profile.pet.trainingLevel,
          bio: profile.pet.bio,
          traits: profile.pet.traits,
          purposes: profile.pet.purposes,
          photos: profile.pet.photos,
          distanceKm: 0,
          owner: {
            name: profile.parent?.name ?? '',
            age: profile.parent?.age ?? 0,
            bio: profile.parent?.bio ?? '',
            photos: profile.parent?.photo ? [profile.parent.photo] : [],
            neighborhood: profile.neighborhood ?? 'Mumbai',
          },
        }
      : {},
    owner: {
      name: profile.parent?.name,
      age: profile.parent?.age,
      bio: profile.parent?.bio,
      photos: profile.parent?.photo ? [profile.parent.photo] : [],
      neighborhood: profile.neighborhood ?? undefined,
      gender: profile.parent?.gender,
      interests: profile.parent?.interests,
    },
  };
}

function readProfile(data: Record<string, unknown>): ServerProfile {
  if (!data.profile || typeof data.profile !== 'object') {
    throw new Error('Could not load account');
  }
  return data.profile as ServerProfile;
}

export async function serverRequestOtp(phone: string) {
  const data = await post({ action: 'user-request-otp', phone });
  return {
    ok: true as const,
    demoCode: typeof data.demoCode === 'string' ? data.demoCode : '',
  };
}

export async function serverVerifyOtp(phone: string, code: string) {
  const data = await post({ action: 'user-verify-otp', phone, code });
  if (typeof data.token !== 'string') throw new Error('Could not sign in');
  setUserSessionToken(data.token);
  return readProfile(data);
}

export async function serverGetMe(): Promise<ServerProfile | null> {
  const token = getUserSessionToken();
  if (!token) return null;
  try {
    const data = await post({ action: 'user-me' }, token);
    return readProfile(data);
  } catch {
    clearUserSessionToken();
    return null;
  }
}

export async function serverUploadPhoto(dataUrl: string) {
  const token = getUserSessionToken();
  if (!token) throw new Error('Not signed in');
  const data = await post({ action: 'user-upload-photo', dataUrl }, token);
  if (typeof data.url !== 'string' || !data.url) throw new Error('Could not upload photo');
  return data.url;
}

export async function serverSavePet(input: {
  name: string;
  breed: string;
  age: number;
  size: 'small' | 'medium' | 'large';
  energy: 'chill' | 'moderate' | 'high';
  trainingLevel: TrainingLevel;
  bio: string;
  traits: string[];
  purposes: MeetPurpose[];
  photos: string[];
}) {
  const token = getUserSessionToken();
  if (!token) throw new Error('Not signed in');
  const photos = [];
  for (const photo of input.photos) {
    if (photo.startsWith('data:')) {
      photos.push(photo);
      continue;
    }
    const encoded = await photoToDataUrl(photo);
    photos.push(encoded || photo);
  }
  const data = await post({ action: 'user-save-pet', ...input, photos }, token);
  return readProfile(data);
}

export async function serverSaveParent(input: {
  name: string;
  age: number;
  gender?: string;
  interests: string[];
  bio: string;
  photo?: string;
  neighborhood: string;
  latitude?: number;
  longitude?: number;
}) {
  const token = getUserSessionToken();
  if (!token) throw new Error('Not signed in');
  let photo = input.photo;
  if (photo && !photo.startsWith('data:')) {
    photo = (await photoToDataUrl(photo)) || photo;
  }
  const data = await post({ action: 'user-save-parent', ...input, photo }, token);
  return readProfile(data);
}

export async function serverSavePrefs(input: Filters & { notificationsEnabled?: boolean }) {
  const token = getUserSessionToken();
  if (!token) throw new Error('Not signed in');
  const data = await post({ action: 'user-save-prefs', ...input }, token);
  return readProfile(data);
}

export async function serverDeleteAccount(reason: string, details?: string) {
  const token = getUserSessionToken();
  if (!token) throw new Error('Not signed in');
  await post({ action: 'user-delete', reason, details: details ?? null }, token);
  clearUserSessionToken();
}

export async function serverLogout() {
  const token = getUserSessionToken();
  if (token) {
    try {
      await post({ action: 'user-logout' }, token);
    } catch {
      /* ignore */
    }
  }
  clearUserSessionToken();
}

export async function serverListDiscover(excludePhone?: string) {
  const data = await post({ action: 'list-discover', phone: excludePhone });
  return Array.isArray(data.profiles) ? (data.profiles as ServerProfile[]) : [];
}

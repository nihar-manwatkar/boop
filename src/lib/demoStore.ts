import { TEST_COHORT } from '../data/testCohort';
import { friendlyPhotoError, optimizeImageForWeb } from './imageOptimize';
import { photoToDataUrl } from './photoStore';
import {
  buildDailySeries,
  countByOnboarding,
  countEvents,
  daysAgoIso,
  finalizeAdminStats,
  neighborhoodBreakdown,
  pct,
} from './adminHealth';
import type {
  AdminStaffRow,
  AdminStats,
  AdminUserRow,
  DeletedAccountRow,
  AppNotification,
  ChatMessage,
  DogProfile,
  Filters,
  Match,
  MeetPurpose,
  OnboardingStep,
  ReportRow,
  SwipeAction,
  TrainingLevel,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types';

/** Bumped to drop legacy localStorage user dumps (accounts live on the server). */
const STORAGE_KEY = 'boop-demo-v3';
const LEGACY_STORAGE_KEYS = ['boop-demo-v2', 'boop-demo'];
export const PRIMARY_ADMIN_PHONE = '+919999999999';

interface StaffAdmin {
  id: string;
  phone: string;
  name: string | null;
  passwordHash: string | null;
  createdAt: string;
  isPrimary?: boolean;
}

interface DemoUser {
  id: string;
  phone: string;
  email?: string;
  role: UserRole;
  status: UserStatus;
  city: string;
  neighborhood?: string;
  onboardingStep: OnboardingStep;
  notificationsEnabled: boolean;
  /** QA cohort parents seeded into the demo backend (not frontend-only cards). */
  isTestCohort?: boolean;
  /** Session shell for staff admins — never shown in Users. */
  isStaffAdmin?: boolean;
  createdAt: string;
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
}

interface DemoState {
  sessionUserId: string | null;
  pendingOtp: { email: string; code: string } | null;
  users: Record<string, DemoUser>;
  admins: Record<string, StaffAdmin>;
  swipes: { swiperId: string; targetPetId: string; action: SwipeAction }[];
  matches: {
    id: string;
    userId: string;
    dog: DogProfile;
    matchedAt: string;
    isSeed: boolean;
    unmatched?: boolean;
    otherUserId?: string;
  }[];
  messages: Record<string, ChatMessage[]>;
  notifications: AppNotification[];
  reports: ReportRow[];
  blocks: { blockerId: string; blockedId: string }[];
  events: { eventName: string; userId?: string; properties: Record<string, unknown>; createdAt: string }[];
  deletedAccounts: DeletedAccountRow[];
}

/** Real parent accounts for this tab only — never written to localStorage/IndexedDB. */
const runtimeUsers: Record<string, DemoUser> = {};
let runtimeSessionUserId: string | null = null;

function isDeviceLocalUser(user: DemoUser) {
  return Boolean(user.isTestCohort || user.isStaffAdmin);
}

async function compactDemoPhoto(photo: string) {
  // Keep photos as data URLs in memory/server — do not park user photos in IndexedDB.
  if (photo.startsWith('data:')) return photo;
  const encoded = await photoToDataUrl(photo);
  return encoded || photo;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error ?? new Error('Could not encode photo'));
    reader.readAsDataURL(blob);
  });
}

function clearLegacyUserStorage() {
  try {
    for (const key of LEGACY_STORAGE_KEYS) localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function emptyDemoState(): DemoState {
  return {
    sessionUserId: null,
    pendingOtp: null,
    users: {},
    admins: {},
    swipes: [],
    matches: [],
    messages: {},
    notifications: [],
    reports: [],
    blocks: [],
    events: [],
    deletedAccounts: [],
  };
}

function load(): DemoState {
  clearLegacyUserStorage();
  let state = emptyDemoState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (!parsed.deletedAccounts) parsed.deletedAccounts = [];
      if (!parsed.admins) parsed.admins = {};
      // Drop any parent accounts that were ever written to this browser.
      const users: Record<string, DemoUser> = {};
      for (const [id, user] of Object.entries(parsed.users ?? {})) {
        if (isDeviceLocalUser(user)) users[id] = user;
      }
      parsed.users = users;
      const sessionUser = parsed.sessionUserId ? users[parsed.sessionUserId] : null;
      if (!sessionUser || !isDeviceLocalUser(sessionUser)) parsed.sessionUserId = null;
      parsed.pendingOtp = null;
      state = parsed;
    }
  } catch {
    /* ignore */
  }
  for (const [id, user] of Object.entries(runtimeUsers)) {
    state.users[id] = structuredClone(user);
  }
  if (runtimeSessionUserId && state.users[runtimeSessionUserId]) {
    state.sessionUserId = runtimeSessionUserId;
  }
  return state;
}

function save(state: DemoState) {
  // Keep real parent accounts in memory for this tab; never persist them.
  for (const id of Object.keys(runtimeUsers)) {
    if (!state.users[id] || isDeviceLocalUser(state.users[id])) delete runtimeUsers[id];
  }
  for (const [id, user] of Object.entries(state.users)) {
    if (!isDeviceLocalUser(user)) runtimeUsers[id] = structuredClone(user);
  }
  runtimeSessionUserId = state.sessionUserId;

  const persist = structuredClone(state);
  persist.pendingOtp = null;
  persist.users = {};
  for (const [id, user] of Object.entries(state.users)) {
    if (isDeviceLocalUser(user)) persist.users[id] = structuredClone(user);
  }
  const sessionUser = state.sessionUserId ? state.users[state.sessionUserId] : null;
  persist.sessionUserId = sessionUser && isDeviceLocalUser(sessionUser) ? sessionUser.id : null;
  // Local delete audit is unused once accounts live on the server.
  persist.deletedAccounts = [];

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persist));
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    const message = error instanceof Error ? error.message : '';
    if (name === 'QuotaExceededError' || /quota/i.test(message)) {
      throw new Error('Could not save on this device. Remove a photo and try again.');
    }
    throw error;
  }
}

const ADMIN_PASS_KEY = 'boop-demo-admin-pass';

async function hashSecret(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function makeOtpCode(): string {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(value).padStart(6, '0');
}

function ensureStaffAdmins(state: DemoState) {
  if (!state.admins) state.admins = {};
  if (!state.admins[PRIMARY_ADMIN_PHONE]) {
    let migrated: string | null = null;
    try {
      migrated = localStorage.getItem(ADMIN_PASS_KEY);
    } catch {
      migrated = null;
    }
    state.admins[PRIMARY_ADMIN_PHONE] = {
      id: 'admin_primary',
      phone: PRIMARY_ADMIN_PHONE,
      name: 'Primary Admin',
      passwordHash: migrated,
      createdAt: '2024-01-01T00:00:00.000Z',
      isPrimary: true,
    };
  }
  // Legacy parent-shaped admin rows stay out of Users / Discover.
  for (const user of Object.values(state.users)) {
    if (user.phone === PRIMARY_ADMIN_PHONE || user.email === 'admin@boop.app' || user.role === 'admin') {
      user.role = 'admin';
      user.isStaffAdmin = true;
    }
  }
  ensureTestCohort(state);
}

function ensureAdmin(state: DemoState) {
  ensureStaffAdmins(state);
}

function staffToRow(admin: StaffAdmin): AdminStaffRow {
  return {
    id: admin.id,
    phone: admin.phone,
    name: admin.name,
    createdAt: admin.createdAt,
    isPrimary: Boolean(admin.isPrimary),
    hasPassword: Boolean(admin.passwordHash),
  };
}

function ensureStaffSessionUser(state: DemoState, admin: StaffAdmin): DemoUser {
  const existing = state.users[admin.id];
  if (existing) {
    existing.role = 'admin';
    existing.isStaffAdmin = true;
    existing.phone = admin.phone;
    existing.parent = {
      name: admin.name || 'Admin',
      age: existing.parent?.age ?? 0,
      bio: existing.parent?.bio ?? '',
      interests: existing.parent?.interests ?? [],
      photo: existing.parent?.photo,
      gender: existing.parent?.gender,
    };
    return existing;
  }
  const user: DemoUser = {
    id: admin.id,
    phone: admin.phone,
    email: admin.isPrimary ? 'admin@boop.app' : undefined,
    role: 'admin',
    status: 'active',
    city: 'Mumbai',
    onboardingStep: 'done',
    notificationsEnabled: false,
    isStaffAdmin: true,
    createdAt: admin.createdAt,
    parent: {
      name: admin.name || 'Admin',
      age: 0,
      bio: '',
      interests: [],
    },
  };
  state.users[admin.id] = user;
  return user;
}

function normalizeAdminPhone(phone: string) {
  const digits = phone.replace(/\D/g, '').slice(-10);
  return `+91${digits}`;
}

/** Persist 5 real Mumbai test parents into the demo backend (discover + admin). */
function ensureTestCohort(state: DemoState) {
  const now = Date.now();
  for (let i = 0; i < TEST_COHORT.length; i += 1) {
    const c = TEST_COHORT[i];
    const existing = state.users[c.userId];
    if (existing) {
      existing.isTestCohort = true;
      continue;
    }
    state.users[c.userId] = {
      id: c.userId,
      phone: c.phone,
      role: 'user',
      status: 'active',
      city: 'Mumbai',
      neighborhood: c.neighborhood,
      onboardingStep: 'done',
      notificationsEnabled: true,
      isTestCohort: true,
      createdAt: new Date(now - (i + 1) * 36e5).toISOString(),
      pet: {
        id: c.petId,
        name: c.pet.name,
        breed: c.pet.breed,
        age: c.pet.age,
        size: c.pet.size,
        energy: c.pet.energy,
        trainingLevel: c.pet.trainingLevel,
        bio: c.pet.bio,
        traits: c.pet.traits,
        purposes: c.pet.purposes,
        photos: c.pet.photos,
      },
      parent: {
        name: c.parent.name,
        age: c.parent.age,
        bio: c.parent.bio,
        interests: c.parent.interests,
        photo: c.parent.photo,
      },
      prefs: { maxDistanceKm: 25, purposes: [] },
    };
    state.events.push({
      eventName: 'onboarding_prefs_complete',
      userId: c.userId,
      properties: { testCohort: true },
      createdAt: new Date(now - (i + 1) * 36e5).toISOString(),
    });
  }
}

function toUserProfile(u: DemoUser): UserProfile {
  return {
    id: u.id,
    phone: u.phone,
    email: u.email,
    role: u.role,
    status: u.status,
    setupComplete: u.onboardingStep === 'done',
    onboardingStep: u.onboardingStep,
    notificationsEnabled: u.notificationsEnabled,
    dog: u.pet
      ? {
          id: u.pet.id,
          name: u.pet.name,
          breed: u.pet.breed,
          age: u.pet.age,
          size: u.pet.size,
          energy: u.pet.energy,
          trainingLevel: u.pet.trainingLevel,
          bio: u.pet.bio,
          traits: u.pet.traits,
          purposes: u.pet.purposes,
          photos: u.pet.photos,
          distanceKm: 0,
          owner: {
            name: u.parent?.name ?? '',
            age: u.parent?.age ?? 0,
            bio: u.parent?.bio ?? '',
            photos: u.parent?.photo ? [u.parent.photo] : [],
            neighborhood: u.neighborhood ?? 'Mumbai',
          },
        }
      : {},
    owner: {
      name: u.parent?.name,
      age: u.parent?.age,
      bio: u.parent?.bio,
      photos: u.parent?.photo ? [u.parent.photo] : [],
      neighborhood: u.neighborhood,
      gender: u.parent?.gender,
      interests: u.parent?.interests,
    },
  };
}

const SEED_REPLIES = [
  'Saturday morning at the park sounds perfect!',
  'How about 10am at Juhu Beach? Our pup loves it there.',
  'I can bring treats — what does your pup like?',
  'Let me check my calendar and get back to you!',
  'Sounds great! Should we exchange numbers?',
];

export const demoApi = {
  getSessionUserId(): string | null {
    return load().sessionUserId;
  },

  async loginAdmin(phone: string, password: string): Promise<UserProfile> {
    const state = load();
    ensureStaffAdmins(state);
    const normalized = normalizeAdminPhone(phone);
    const trimmedPassword = password.trim();
    const admin = state.admins[normalized];

    if (!admin || trimmedPassword.length < 8) {
      state.events.push({
        eventName: 'admin_login_failed',
        properties: { phone: normalized },
        createdAt: new Date().toISOString(),
      });
      save(state);
      throw new Error('Invalid admin phone or password');
    }

    const passwordHash = await hashSecret(trimmedPassword);
    if (!admin.passwordHash) {
      admin.passwordHash = passwordHash;
      if (admin.isPrimary) {
        try {
          localStorage.setItem(ADMIN_PASS_KEY, passwordHash);
        } catch {
          /* ignore */
        }
      }
    } else if (admin.passwordHash !== passwordHash) {
      state.events.push({
        eventName: 'admin_login_failed',
        properties: { phone: normalized },
        createdAt: new Date().toISOString(),
      });
      save(state);
      throw new Error('Invalid admin phone or password');
    }

    const user = ensureStaffSessionUser(state, admin);
    state.sessionUserId = user.id;
    state.events.push({
      eventName: 'admin_login',
      userId: user.id,
      properties: {},
      createdAt: new Date().toISOString(),
    });
    save(state);
    return toUserProfile(user);
  },

  async requestOtp(phone: string): Promise<{ ok: true; demoCode: string }> {
    const state = load();
    ensureStaffAdmins(state);
    const digits = phone.replace(/\D/g, '').slice(-10);
    const normalized = `+91${digits || '0000000000'}`;
    if (state.admins[normalized]) {
      throw new Error('This number is a staff admin login. Open /admin instead.');
    }
    const code = makeOtpCode();
    state.pendingOtp = { email: normalized, code };
    state.events.push({
      eventName: 'otp_requested',
      properties: { phone: normalized },
      createdAt: new Date().toISOString(),
    });
    save(state);
    return { ok: true, demoCode: code };
  },

  assertOtp(phone: string, code: string) {
    const state = load();
    ensureStaffAdmins(state);
    const digits = phone.replace(/\D/g, '').slice(-10);
    const normalized = `+91${digits || '0000000000'}`;
    const expected = state.pendingOtp?.email === normalized ? state.pendingOtp.code : null;
    if (!expected || code.trim() !== expected) {
      throw new Error('Invalid or expired OTP. Request a new code.');
    }
    if (state.admins[normalized]) {
      throw new Error('This number is a staff admin login. Open /admin instead.');
    }
    return normalized;
  },

  async verifyOtp(phone: string, code: string): Promise<UserProfile> {
    const state = load();
    ensureAdmin(state);
    const normalized = this.assertOtp(phone, code);

    let user = Object.values(state.users).find((u) => u.phone === normalized && !u.isStaffAdmin);
    if (!user) {
      const id = uid('user');
      user = {
        id,
        phone: normalized,
        role: 'user',
        status: 'active',
        city: 'Mumbai',
        onboardingStep: 'pet',
        notificationsEnabled: true,
        createdAt: new Date().toISOString(),
      };
      state.users[id] = user;
    }
    if (user.status === 'banned' || user.status === 'suspended') {
      throw new Error(`Account is ${user.status}. Contact support.`);
    }
    state.sessionUserId = user.id;
    state.pendingOtp = null;
    state.events.push({
      eventName: 'otp_verified',
      userId: user.id,
      properties: { phone: normalized },
      createdAt: new Date().toISOString(),
    });
    save(state);
    return toUserProfile(user);
  },

  async getCurrentUser(): Promise<UserProfile | null> {
    const state = load();
    ensureAdmin(state);
    save(state);
    if (!state.sessionUserId) return null;
    const user = state.users[state.sessionUserId];
    return user ? toUserProfile(user) : null;
  },

  async logout() {
    const state = load();
    state.sessionUserId = null;
    save(state);
  },

  async deleteAccount(reason: string, details?: string) {
    const state = load();
    const user = state.users[state.sessionUserId ?? ''];
    if (!user) throw new Error('Not signed in');
    const trimmed = reason.trim();
    if (!trimmed) throw new Error('Choose a reason to delete your profile');

    state.deletedAccounts.unshift({
      id: uid('del'),
      userId: user.id,
      phone: user.phone,
      email: user.email ?? null,
      parentName: user.parent?.name ?? null,
      petName: user.pet?.name ?? null,
      reason: trimmed,
      details: details?.trim() || null,
      deletedAt: new Date().toISOString(),
    });

    const petId = user.pet?.id;
    state.swipes = state.swipes.filter((s) => s.swiperId !== user.id && s.targetPetId !== petId);
    const removedMatchIds = new Set(
      state.matches
        .filter((m) => m.userId === user.id || m.otherUserId === user.id)
        .map((m) => m.id),
    );
    state.matches = state.matches.filter((m) => !removedMatchIds.has(m.id));
    for (const matchId of removedMatchIds) delete state.messages[matchId];
    state.notifications = state.notifications.filter((n) => (n as { userId?: string }).userId !== user.id);

    user.pet = undefined;
    user.parent = undefined;
    user.prefs = undefined;
    user.neighborhood = undefined;
    user.onboardingStep = 'pet';
    user.status = 'active';
    user.notificationsEnabled = true;

    state.events.push({
      eventName: 'account_deleted',
      userId: user.id,
      properties: { reason: trimmed },
      createdAt: new Date().toISOString(),
    });
    state.sessionUserId = null;
    save(state);
  },

  async directorySnapshot() {
    // Parent accounts are owned by the server directory — browsers never push them.
    return { accounts: [], deleted: [] };
  },

  /** Mirror a server account into tab memory for feed/swipes (not localStorage). */
  applyServerProfile(profile: Record<string, unknown>, options?: { setSession?: boolean }): UserProfile {
    const state = load();
    ensureStaffAdmins(state);
    const phone = String(profile.phone || '');
    if (!phone) throw new Error('Remote profile missing phone');

    const petIn = (profile.pet as DemoUser['pet'] | undefined) ?? undefined;
    const parentIn = (profile.parent as DemoUser['parent'] | undefined) ?? undefined;
    const id = String(profile.id || uid('user'));

    for (const [key, existing] of Object.entries(state.users)) {
      if (existing.phone === phone && !existing.isStaffAdmin && !existing.isTestCohort && key !== id) {
        delete state.users[key];
        delete runtimeUsers[key];
      }
    }

    const user: DemoUser = {
      id,
      phone,
      email: typeof profile.email === 'string' ? profile.email : undefined,
      role: 'user',
      status: (profile.status as UserStatus) || 'active',
      city: typeof profile.city === 'string' ? profile.city : 'Mumbai',
      neighborhood: typeof profile.neighborhood === 'string' ? profile.neighborhood : undefined,
      onboardingStep: (profile.onboardingStep as OnboardingStep) || 'pet',
      notificationsEnabled: profile.notificationsEnabled !== false,
      createdAt: typeof profile.createdAt === 'string' ? profile.createdAt : new Date().toISOString(),
      pet: petIn
        ? {
            ...petIn,
            photos: Array.isArray(petIn.photos) ? petIn.photos : [],
          }
        : undefined,
      parent: parentIn
        ? {
            ...parentIn,
            interests: parentIn.interests || [],
          }
        : undefined,
      prefs: (profile.prefs as Filters | undefined) || undefined,
    };

    if (typeof (profile as { latitude?: number }).latitude === 'number') {
      (user as DemoUser & { latitude?: number }).latitude = (profile as { latitude: number }).latitude;
    }
    if (typeof (profile as { longitude?: number }).longitude === 'number') {
      (user as DemoUser & { longitude?: number }).longitude = (profile as { longitude: number }).longitude;
    }

    state.users[id] = user;
    if (options?.setSession !== false) {
      state.sessionUserId = id;
      state.pendingOtp = null;
    }
    save(state);
    return toUserProfile(user);
  },

  /** @deprecated Prefer applyServerProfile — kept for older call sites. */
  async hydrateFromRemoteProfile(profile: Record<string, unknown>): Promise<UserProfile> {
    return this.applyServerProfile(profile, { setSession: true });
  },

  importDiscoverProfiles(profiles: Record<string, unknown>[], excludeUserId?: string) {
    for (const profile of profiles) {
      const phone = String(profile.phone || '');
      const id = String(profile.id || '');
      if (!phone || !id) continue;
      if (excludeUserId && id === excludeUserId) continue;
      const existing = Object.values(load().users).find((u) => u.phone === phone);
      if (existing?.isTestCohort) continue;
      this.applyServerProfile(profile, { setSession: false });
    }
  },

  async adminDeletedUsers(): Promise<DeletedAccountRow[]> {
    const state = load();
    ensureAdmin(state);
    save(state);
    return state.deletedAccounts ?? [];
  },

  async savePet(
    data: {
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
    }
  ): Promise<UserProfile> {
    const state = load();
    const user = state.users[state.sessionUserId!];
    if (!user) throw new Error('Not signed in');
    const photos = await Promise.all(data.photos.map((photo) => compactDemoPhoto(photo)));
    user.pet = { id: user.pet?.id ?? uid('pet'), ...data, photos };
    user.onboardingStep = 'parent';
    state.events.push({
      eventName: 'onboarding_pet_complete',
      userId: user.id,
      properties: { trainingLevel: data.trainingLevel },
      createdAt: new Date().toISOString(),
    });
    save(state);
    return toUserProfile(user);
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
    const state = load();
    const user = state.users[state.sessionUserId!];
    if (!user) throw new Error('Not signed in');
    user.parent = {
      name: data.name,
      age: data.age,
      gender: data.gender,
      interests: data.interests,
      bio: data.bio,
      photo: data.photo ? await compactDemoPhoto(data.photo) : data.photo,
    };
    user.neighborhood = data.neighborhood;
    // Store coords on user object for demo discover later
    (user as DemoUser & { latitude?: number; longitude?: number }).latitude = data.latitude;
    (user as DemoUser & { latitude?: number; longitude?: number }).longitude = data.longitude;
    user.onboardingStep = 'prefs';
    state.events.push({
      eventName: 'onboarding_parent_complete',
      userId: user.id,
      properties: { neighborhood: data.neighborhood },
      createdAt: new Date().toISOString(),
    });
    save(state);
    return toUserProfile(user);
  },

  async savePrefs(prefs: Filters & { notificationsEnabled?: boolean }): Promise<UserProfile> {
    const state = load();
    const user = state.users[state.sessionUserId!];
    if (!user) throw new Error('Not signed in');
    user.prefs = {
      maxDistanceKm: prefs.maxDistanceKm,
      purposes: prefs.purposes,
      minPetAge: prefs.minPetAge,
      maxPetAge: prefs.maxPetAge,
    };
    if (prefs.notificationsEnabled !== undefined) {
      user.notificationsEnabled = prefs.notificationsEnabled;
    }
    user.onboardingStep = 'done';
    state.events.push({
      eventName: 'onboarding_prefs_complete',
      userId: user.id,
      properties: {},
      createdAt: new Date().toISOString(),
    });
    save(state);
    return toUserProfile(user);
  },

  async getFilters(): Promise<Filters> {
    const state = load();
    const user = state.users[state.sessionUserId!];
    return user?.prefs ?? { maxDistanceKm: 10, purposes: [] };
  },

  async setFilters(filters: Filters): Promise<void> {
    const state = load();
    const user = state.users[state.sessionUserId!];
    if (!user) return;
    user.prefs = filters;
    save(state);
  },

  async getFeed(): Promise<DogProfile[]> {
    const state = load();
    ensureAdmin(state);
    save(state);
    const uid_ = state.sessionUserId!;
    const user = state.users[uid_];
    const prefs = user?.prefs ?? { maxDistanceKm: 10, purposes: [] as MeetPurpose[] };
    const swiped = new Set(state.swipes.filter((s) => s.swiperId === uid_).map((s) => s.targetPetId));
    const blocked = new Set(
      state.blocks.flatMap((b) => {
        if (b.blockerId === uid_) return [b.blockedId];
        if (b.blockedId === uid_) return [b.blockerId];
        return [];
      })
    );

    const cohortDistance = new Map(TEST_COHORT.map((c) => [c.userId, c.distanceKm]));

    // Discover is backed only by real persisted users (admin + 5 test cohort + anyone who signs up).
    const realDogs: DogProfile[] = Object.values(state.users)
      .filter(
        (u) =>
          u.id !== uid_ &&
          u.role !== 'admin' &&
          u.onboardingStep === 'done' &&
          u.status === 'active' &&
          u.pet
      )
      .filter((u) => !blocked.has(u.id))
      .map((u) => ({
        id: u.pet!.id,
        name: u.pet!.name,
        breed: u.pet!.breed,
        age: u.pet!.age,
        size: u.pet!.size,
        energy: u.pet!.energy,
        trainingLevel: u.pet!.trainingLevel,
        bio: u.pet!.bio,
        photos: u.pet!.photos,
        traits: u.pet!.traits,
        purposes: u.pet!.purposes,
        distanceKm: cohortDistance.get(u.id) ?? 1 + Math.random() * 8,
        ownerId: u.id,
        isSeed: false,
        owner: {
          name: u.parent?.name ?? 'Pet Parent',
          age: u.parent?.age ?? 28,
          bio: u.parent?.bio ?? '',
          photos: u.parent?.photo ? [u.parent.photo] : [],
          neighborhood: u.neighborhood ?? 'Mumbai',
        },
      }));

    return realDogs
      .filter((d) => !swiped.has(d.id))
      .filter((d) => {
        const keys = [d.ownerId, d.id].filter((key): key is string => Boolean(key));
        return !keys.some((key) => blocked.has(key));
      })
      .filter((d) => d.distanceKm <= prefs.maxDistanceKm)
      .filter(
        (d) =>
          prefs.purposes.length === 0 || prefs.purposes.some((p) => d.purposes.includes(p))
      )
      .sort((a, b) => a.distanceKm - b.distanceKm);
  },

  async swipe(
    dog: DogProfile,
    action: SwipeAction
  ): Promise<{ isMatch: boolean; match?: Match }> {
    const state = load();
    const swiperId = state.sessionUserId!;
    state.swipes.push({ swiperId, targetPetId: dog.id, action });
    state.events.push({
      eventName:
        action === 'like'
          ? 'swipe_like'
          : action === 'pass'
            ? 'swipe_pass'
            : action === 'superlike'
              ? 'super_like'
              : 'save',
      userId: swiperId,
      properties: { petId: dog.id },
      createdAt: new Date().toISOString(),
    });

    let isMatch = false;
    let match: Match | undefined;

    if (action === 'like' || action === 'superlike') {
      const targetUser = dog.ownerId ? state.users[dog.ownerId] : undefined;
      if (dog.isSeed || targetUser?.isTestCohort) {
        // Test cohort always boops back so QA can exercise match + chat.
        isMatch = true;
      } else if (dog.ownerId) {
        const myPetId = state.users[swiperId]?.pet?.id;
        if (myPetId) {
          isMatch = state.swipes.some(
            (s) =>
              s.swiperId === dog.ownerId &&
              s.targetPetId === myPetId &&
              (s.action === 'like' || s.action === 'superlike')
          );
        }
      }

      if (isMatch) {
        const matchId = uid('match');
        const treatAsSeedChat = !!(dog.isSeed || targetUser?.isTestCohort);
        match = {
          id: matchId,
          dog: { ...dog, isSeed: treatAsSeedChat },
          matchedAt: new Date().toISOString(),
          isSeed: treatAsSeedChat,
          otherUserId: dog.ownerId,
        };
        state.matches.unshift({
          id: matchId,
          userId: swiperId,
          dog: match.dog,
          matchedAt: match.matchedAt,
          isSeed: treatAsSeedChat,
          otherUserId: dog.ownerId,
        });
        state.messages[matchId] = [
          {
            id: uid('msg'),
            matchId,
            sender: 'them',
            text: `Hey! ${dog.owner.name} here — ${dog.name} would love to meet up! When works for you? 🐾`,
            timestamp: new Date().toISOString(),
          },
        ];
        state.notifications.unshift({
          id: uid('notif'),
          type: 'match',
          title: "It's a Boop!",
          body: `You matched with ${dog.name}`,
          data: { matchId },
          createdAt: new Date().toISOString(),
          readAt: null,
        });
        state.events.push({
          eventName: 'match_created',
          userId: swiperId,
          properties: { matchId },
          createdAt: new Date().toISOString(),
        });
      }
    }

    save(state);
    return { isMatch, match };
  },

  async getMatches(): Promise<Match[]> {
    const state = load();
    const uid_ = state.sessionUserId!;
    return state.matches
      .filter((m) => m.userId === uid_ && !m.unmatched)
      .map((m) => ({
        id: m.id,
        dog: m.dog,
        matchedAt: m.matchedAt,
        isSeed: m.isSeed,
      }));
  },

  async getMessages(matchId: string): Promise<ChatMessage[]> {
    return load().messages[matchId] ?? [];
  },

  async sendMessage(matchId: string, text: string): Promise<ChatMessage> {
    const state = load();
    const msg: ChatMessage = {
      id: uid('msg'),
      matchId,
      sender: 'me',
      text,
      timestamp: new Date().toISOString(),
    };
    state.messages[matchId] = [...(state.messages[matchId] ?? []), msg];
    state.events.push({
      eventName: 'chat_message_sent',
      userId: state.sessionUserId ?? undefined,
      properties: { matchId },
      createdAt: new Date().toISOString(),
    });

    const match = state.matches.find((m) => m.id === matchId);
    if (match?.isSeed) {
      const reply: ChatMessage = {
        id: uid('msg'),
        matchId,
        sender: 'them',
        text: SEED_REPLIES[Math.floor(Math.random() * SEED_REPLIES.length)],
        timestamp: new Date().toISOString(),
      };
      // Delay reply via storing scheduled - caller can wait; we add immediately after short timeout in UI
      setTimeout(() => {
        const s = load();
        s.messages[matchId] = [...(s.messages[matchId] ?? []), reply];
        s.notifications.unshift({
          id: uid('notif'),
          type: 'message',
          title: match.dog.name,
          body: reply.text,
          data: { matchId },
          createdAt: new Date().toISOString(),
          readAt: null,
        });
        save(s);
        window.dispatchEvent(new CustomEvent('boop-demo-message', { detail: { matchId } }));
      }, 1400);
    }

    save(state);
    return msg;
  },

  async getNotifications(): Promise<AppNotification[]> {
    const state = load();
    return state.notifications;
  },

  async markNotificationsRead(): Promise<void> {
    const state = load();
    state.notifications = state.notifications.map((n) => ({
      ...n,
      readAt: n.readAt ?? new Date().toISOString(),
    }));
    save(state);
  },

  async report(reportedId: string, reason: string, details?: string, matchId?: string) {
    const state = load();
    state.reports.unshift({
      id: uid('report'),
      reporterId: state.sessionUserId!,
      reportedId,
      reason,
      details,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    state.events.push({
      eventName: 'report_submitted',
      userId: state.sessionUserId ?? undefined,
      properties: { reportedId, reason, matchId },
      createdAt: new Date().toISOString(),
    });
    save(state);
  },

  async block(blockedId: string) {
    const state = load();
    state.blocks.push({ blockerId: state.sessionUserId!, blockedId });
    state.matches = state.matches.map((m) => {
      const related =
        m.otherUserId === blockedId ||
        m.dog.ownerId === blockedId ||
        (m.isSeed && (blockedId === `seed_${m.dog.id}` || blockedId === m.dog.id));
      return related ? { ...m, unmatched: true } : m;
    });
    state.events.push({
      eventName: 'user_blocked',
      userId: state.sessionUserId ?? undefined,
      properties: { blockedId },
      createdAt: new Date().toISOString(),
    });
    save(state);
  },

  async unmatch(matchId: string) {
    const state = load();
    state.matches = state.matches.map((m) => (m.id === matchId ? { ...m, unmatched: true } : m));
    save(state);
  },

  async track(eventName: string, properties: Record<string, unknown> = {}) {
    const state = load();
    state.events.push({
      eventName,
      userId: state.sessionUserId ?? undefined,
      properties,
      createdAt: new Date().toISOString(),
    });
    save(state);
  },

  // ─── Admin ─────────────────────────────────────────────
  async adminStats(): Promise<AdminStats> {
    const state = load();
    ensureStaffAdmins(state);
    save(state);
    const users = Object.values(state.users).filter((u) => !u.isStaffAdmin && u.role !== 'admin');
    const since7d = daysAgoIso(7);
    const since30d = daysAgoIso(30);
    const activeMatches = state.matches.filter((m) => !m.unmatched);
    const messageEntries = Object.entries(state.messages);
    const messageCount = messageEntries.reduce((n, [, arr]) => n + arr.length, 0);
    const messageAts = messageEntries.flatMap(([, arr]) => arr.map((m) => m.timestamp));
    const matchesWithChat = activeMatches.filter((m) => (state.messages[m.id] ?? []).length > 0).length;
    const likes = state.swipes.filter((s) => s.action === 'like' || s.action === 'superlike').length;
    const passes = state.swipes.filter((s) => s.action === 'pass').length;
    const superlikes = state.swipes.filter((s) => s.action === 'superlike').length;
    const saves = state.swipes.filter((s) => s.action === 'save').length;
    const openReports = state.reports.filter((r) => r.status === 'open').length;
    const events7d = state.events.filter((e) => e.createdAt >= since7d);
    const dauIds = new Set(events7d.map((e) => e.userId).filter(Boolean) as string[]);

    return finalizeAdminStats({
      users: users.length,
      activeUsers: users.filter((u) => u.status === 'active').length,
      suspendedUsers: users.filter((u) => u.status === 'suspended').length,
      bannedUsers: users.filter((u) => u.status === 'banned').length,
      newUsers7d: users.filter((u) => u.createdAt >= since7d).length,
      newUsers30d: users.filter((u) => u.createdAt >= since30d).length,
      onboarding: countByOnboarding(users.map((u) => u.onboardingStep)),
      onboardingCompletionRate: pct(users.filter((u) => u.onboardingStep === 'done').length, users.length),
      matches: activeMatches.length,
      matches7d: activeMatches.filter((m) => m.matchedAt >= since7d).length,
      realMatches: activeMatches.filter((m) => !m.isSeed).length,
      seedMatches: activeMatches.filter((m) => m.isSeed).length,
      messages: messageCount,
      messages7d: messageAts.filter((t) => t >= since7d).length,
      matchesWithChat,
      chatActivationRate: pct(matchesWithChat, activeMatches.length),
      avgMessagesPerMatch:
        activeMatches.length === 0
          ? 0
          : Math.round((messageCount / activeMatches.length) * 10) / 10,
      swipes: state.swipes.length,
      likes,
      passes,
      superlikes,
      saves,
      likeToMatchRate: pct(activeMatches.length, likes),
      openReports,
      resolvedReports: state.reports.filter((r) => r.status === 'resolved').length,
      dismissedReports: state.reports.filter((r) => r.status === 'dismissed').length,
      blocks: state.blocks.length,
      reportRatePer1k: users.length === 0 ? 0 : Math.round((openReports / users.length) * 1000 * 10) / 10,
      pets: users.filter((u) => u.pet).length,
      neighborhoods: neighborhoodBreakdown(users.map((u) => u.neighborhood)),
      dau7d: dauIds.size,
      events7d: events7d.length,
      funnel7d: {
        otpRequested: countEvents(state.events, 'otp_requested', since7d),
        otpVerified: countEvents(state.events, 'otp_verified', since7d),
        onboardingPet: countEvents(state.events, 'onboarding_pet_complete', since7d),
        onboardingParent: countEvents(state.events, 'onboarding_parent_complete', since7d),
        onboardingPrefs: countEvents(state.events, 'onboarding_prefs_complete', since7d),
        swipeLike: countEvents(state.events, 'swipe_like', since7d) + countEvents(state.events, 'super_like', since7d),
        matchCreated: countEvents(state.events, 'match_created', since7d),
        chatSent: countEvents(state.events, 'chat_message_sent', since7d),
      },
      daily: buildDailySeries({
        signups: users.map((u) => u.createdAt),
        matches: activeMatches.map((m) => m.matchedAt),
        messages: messageAts,
        swipes: state.events
          .filter((e) => ['swipe_like', 'swipe_pass', 'super_like', 'save'].includes(e.eventName))
          .map((e) => e.createdAt),
        activeEvents: state.events.map((e) => ({ at: e.createdAt, userId: e.userId })),
      }),
    });
  },

  async adminUsers(query = ''): Promise<AdminUserRow[]> {
    const state = load();
    ensureStaffAdmins(state);
    save(state);
    const q = query.toLowerCase();
    return Object.values(state.users)
      .filter((u) => !u.isStaffAdmin && u.role !== 'admin')
      .filter(
        (u) =>
          !q ||
          u.phone.includes(q) ||
          u.parent?.name?.toLowerCase().includes(q) ||
          u.pet?.name?.toLowerCase().includes(q)
      )
      .map((u) => ({
        id: u.id,
        phone: u.phone,
        email: u.email ?? null,
        role: 'user' as UserRole,
        status: u.status,
        neighborhood: u.neighborhood ?? null,
        city: u.city,
        onboardingStep: u.onboardingStep,
        createdAt: u.createdAt,
        petName: u.pet?.name,
        parentName: u.parent?.name,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async adminUpdateUser(userId: string, patch: Partial<{ status: UserStatus }>) {
    const state = load();
    const user = state.users[userId];
    if (!user || user.isStaffAdmin || user.role === 'admin') throw new Error('User not found');
    if (patch.status) user.status = patch.status;
    state.events.push({
      eventName: 'admin_user_action',
      userId: state.sessionUserId ?? undefined,
      properties: { target: userId, ...patch },
      createdAt: new Date().toISOString(),
    });
    save(state);
  },

  async adminDeleteUser(userId: string) {
    const state = load();
    ensureStaffAdmins(state);
    const user = state.users[userId];
    if (!user || user.isStaffAdmin || user.role === 'admin') throw new Error('User not found');

    state.deletedAccounts.unshift({
      id: uid('del'),
      userId: user.id,
      phone: user.phone,
      email: user.email ?? null,
      parentName: user.parent?.name ?? null,
      petName: user.pet?.name ?? null,
      reason: 'Deleted by admin',
      details: null,
      deletedAt: new Date().toISOString(),
    });

    const petId = user.pet?.id;
    state.swipes = state.swipes.filter((s) => s.swiperId !== user.id && s.targetPetId !== petId);
    const removedMatchIds = new Set(
      state.matches
        .filter((m) => m.userId === user.id || m.otherUserId === user.id)
        .map((m) => m.id),
    );
    state.matches = state.matches.filter((m) => !removedMatchIds.has(m.id));
    for (const matchId of removedMatchIds) delete state.messages[matchId];
    state.notifications = state.notifications.filter((n) => (n as { userId?: string }).userId !== user.id);
    state.blocks = state.blocks.filter((b) => b.blockerId !== user.id && b.blockedId !== user.id);
    state.reports = state.reports.filter((r) => r.reporterId !== user.id && r.reportedId !== user.id);

    delete state.users[user.id];
    if (state.sessionUserId === user.id) state.sessionUserId = null;

    state.events.push({
      eventName: 'admin_user_deleted',
      userId: state.sessionUserId ?? undefined,
      properties: { target: userId, phone: user.phone },
      createdAt: new Date().toISOString(),
    });
    save(state);
  },

  async adminListStaff(): Promise<AdminStaffRow[]> {
    const state = load();
    ensureStaffAdmins(state);
    save(state);
    return Object.values(state.admins)
      .map(staffToRow)
      .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)) || a.createdAt.localeCompare(b.createdAt));
  },

  async adminCreateStaff(input: { phone: string; name?: string; password: string }): Promise<AdminStaffRow> {
    const state = load();
    ensureStaffAdmins(state);
    const phone = normalizeAdminPhone(input.phone);
    const password = input.password.trim();
    if (!/^\+91[6-9]\d{9}$/.test(phone) && phone !== PRIMARY_ADMIN_PHONE) {
      throw new Error('Enter a valid Indian mobile number');
    }
    if (password.length < 8) throw new Error('Password must be at least 8 characters');
    if (state.admins[phone]) throw new Error('That phone is already an admin');
    if (Object.values(state.users).some((u) => u.phone === phone && !u.isStaffAdmin)) {
      throw new Error('That phone belongs to a parent account. Use a different number for staff.');
    }
    const admin: StaffAdmin = {
      id: uid('admin'),
      phone,
      name: input.name?.trim().slice(0, 80) || null,
      passwordHash: await hashSecret(password),
      createdAt: new Date().toISOString(),
    };
    state.admins[phone] = admin;
    state.events.push({
      eventName: 'admin_created',
      userId: state.sessionUserId ?? undefined,
      properties: { phone, name: admin.name },
      createdAt: new Date().toISOString(),
    });
    save(state);
    return staffToRow(admin);
  },

  async adminRemoveStaff(adminId: string) {
    const state = load();
    ensureStaffAdmins(state);
    const admin = Object.values(state.admins).find((a) => a.id === adminId);
    if (!admin) throw new Error('Admin not found');
    if (admin.isPrimary) throw new Error('Cannot delete the primary admin');
    await this.adminRemoveStaffByPhone(admin.phone);
  },

  async adminRemoveStaffByPhone(phone: string) {
    const state = load();
    ensureStaffAdmins(state);
    const normalized = normalizeAdminPhone(phone);
    const admin = state.admins[normalized];
    if (!admin) return;
    if (admin.isPrimary) throw new Error('Cannot delete the primary admin');
    delete state.admins[admin.phone];
    delete state.users[admin.id];
    state.events.push({
      eventName: 'admin_removed',
      userId: state.sessionUserId ?? undefined,
      properties: { phone: admin.phone },
      createdAt: new Date().toISOString(),
    });
    save(state);
  },

  async adminResetStaffPassword(adminId: string, password: string) {
    const state = load();
    ensureStaffAdmins(state);
    const admin = Object.values(state.admins).find((a) => a.id === adminId);
    if (!admin) throw new Error('Admin not found');
    const trimmed = password.trim();
    if (trimmed.length < 8) throw new Error('Password must be at least 8 characters');
    admin.passwordHash = await hashSecret(trimmed);
    if (admin.isPrimary) {
      try {
        localStorage.setItem(ADMIN_PASS_KEY, admin.passwordHash);
      } catch {
        /* ignore */
      }
    }
    state.events.push({
      eventName: 'admin_password_reset',
      userId: state.sessionUserId ?? undefined,
      properties: { phone: admin.phone },
      createdAt: new Date().toISOString(),
    });
    save(state);
  },

  async adminResetStaffPasswordByPhone(phone: string, password: string) {
    const state = load();
    ensureStaffAdmins(state);
    const normalized = normalizeAdminPhone(phone);
    let admin = state.admins[normalized];
    const trimmed = password.trim();
    if (trimmed.length < 8) throw new Error('Password must be at least 8 characters');
    const passwordHash = await hashSecret(trimmed);
    if (!admin) {
      admin = {
        id: uid('admin'),
        phone: normalized,
        name: null,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      state.admins[normalized] = admin;
    } else {
      admin.passwordHash = passwordHash;
    }
    if (admin.isPrimary) {
      try {
        localStorage.setItem(ADMIN_PASS_KEY, passwordHash);
      } catch {
        /* ignore */
      }
    }
    state.events.push({
      eventName: 'admin_password_reset',
      userId: state.sessionUserId ?? undefined,
      properties: { phone: normalized },
      createdAt: new Date().toISOString(),
    });
    save(state);
  },

  /** After a successful shared-directory login, materialize a local staff session. */
  async claimStaffSession(phone: string, password: string, meta?: { name?: string | null }): Promise<UserProfile> {
    const state = load();
    ensureStaffAdmins(state);
    const normalized = normalizeAdminPhone(phone);
    const trimmed = password.trim();
    if (trimmed.length < 8) throw new Error('Invalid admin phone or password');
    const passwordHash = await hashSecret(trimmed);
    let admin = state.admins[normalized];
    if (!admin) {
      admin = {
        id: uid('admin'),
        phone: normalized,
        name: meta?.name ?? null,
        passwordHash,
        createdAt: new Date().toISOString(),
        isPrimary: normalized === PRIMARY_ADMIN_PHONE,
      };
      state.admins[normalized] = admin;
    } else {
      admin.passwordHash = passwordHash;
      if (meta?.name) admin.name = meta.name;
    }
    if (admin.isPrimary) {
      try {
        localStorage.setItem(ADMIN_PASS_KEY, passwordHash);
      } catch {
        /* ignore */
      }
    }
    const user = ensureStaffSessionUser(state, admin);
    state.sessionUserId = user.id;
    state.events.push({
      eventName: 'admin_login',
      userId: user.id,
      properties: { source: 'directory' },
      createdAt: new Date().toISOString(),
    });
    save(state);
    return toUserProfile(user);
  },

  async adminReports(): Promise<ReportRow[]> {
    return load().reports;
  },

  async adminResolveReport(reportId: string, status: 'resolved' | 'dismissed') {
    const state = load();
    state.reports = state.reports.map((r) => (r.id === reportId ? { ...r, status } : r));
    save(state);
  },

  async uploadPhoto(file: File): Promise<string> {
    try {
      const optimized = await optimizeImageForWeb(file);
      const dataUrl = await blobToDataUrl(optimized.blob);
      const state = load();
      state.events.push({
        eventName: 'photo_upload_success',
        userId: state.sessionUserId ?? undefined,
        properties: {
          originalBytes: optimized.originalBytes,
          compressedBytes: optimized.compressedBytes,
          width: optimized.width,
          height: optimized.height,
          storage: 'memory',
        },
        createdAt: new Date().toISOString(),
      });
      save(state);
      return dataUrl;
    } catch (error) {
      throw new Error(friendlyPhotoError(error));
    }
  },
};

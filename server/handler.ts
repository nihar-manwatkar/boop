import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  buildDailySeries,
  countByOnboarding,
  countEvents,
  daysAgoIso,
  finalizeAdminStats,
  neighborhoodBreakdown,
  pct,
} from '../src/lib/adminHealth.ts';
import type { AdminUserRow, DogProfile, MeetPurpose, SwipeAction, UserRole, UserStatus } from '../src/types.ts';
import { hashOtp, hashPassword, hashToken, randomOtp, randomToken, safeEqual, uid, verifyPassword } from './ids.ts';
import { databaseClaimInfo, databaseConfigured, readPhoto, savePhoto, storageKind, withState } from './store.ts';
import type { AlphaState, StoredMatch, StoredUser } from './types.ts';

class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const SEED_REPLIES = [
  'Sounds good! Which park works for you?',
  'Saturday morning is perfect for us.',
  'We can meet near the gate if that helps.',
  'My pup is friendly with other dogs.',
  'Let me check and confirm a time.',
];

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    return req.body ? (JSON.parse(req.body) as Record<string, unknown>) : {};
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 3_500_000) throw new AppError('This photo is too large to upload. Try another photo.', 413);
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new AppError('Could not read that request. Try again.');
  }
}

function clientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return (raw?.split(',')[0] || req.socket.remoteAddress || 'unknown').trim();
}

function bearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function clean(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '') // strip control characters from tester input
    .trim()
    .slice(0, max);
}

function normalizePhone(input: unknown): string {
  const digits = String(input ?? '').replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.slice(-10);
  if (local.length !== 10 || !/^[6-9]/.test(local)) {
    throw new AppError('Enter a valid 10-digit Indian mobile number.');
  }
  return `+91${local}`;
}

function bumpRate(state: AlphaState, key: string, limit: number, windowMs: number) {
  const now = Date.now();
  state.rates = state.rates.filter((item) => Date.parse(item.resetAt) > now);
  const existing = state.rates.find((item) => item.key === key);
  if (!existing) {
    state.rates.push({ key, count: 1, resetAt: new Date(now + windowMs).toISOString() });
    return;
  }
  if (existing.count >= limit) {
    throw new AppError('Too many attempts. Wait a few minutes and try again.', 429);
  }
  existing.count += 1;
}

function track(state: AlphaState, eventName: string, userId?: string, properties?: Record<string, unknown>) {
  state.events.push({ eventName, userId, properties, createdAt: new Date().toISOString() });
  if (state.events.length > 8000) state.events = state.events.slice(-6000);
}

function toProfile(user: StoredUser) {
  return {
    id: user.id,
    phone: user.phone,
    email: user.email,
    role: user.role,
    status: user.status,
    dog: user.pet
      ? {
          id: user.pet.id,
          name: user.pet.name,
          breed: user.pet.breed,
          age: user.pet.age,
          size: user.pet.size,
          energy: user.pet.energy,
          trainingLevel: user.pet.trainingLevel,
          bio: user.pet.bio,
          photos: user.pet.photos,
          traits: user.pet.traits,
          purposes: user.pet.purposes,
        }
      : {},
    owner: {
      name: user.parent?.name,
      age: user.parent?.age,
      gender: user.parent?.gender,
      interests: user.parent?.interests,
      bio: user.parent?.bio,
      photos: user.parent?.photo ? [user.parent.photo] : [],
      neighborhood: user.neighborhood,
    },
    setupComplete: user.onboardingStep === 'done',
    onboardingStep: user.onboardingStep,
    notificationsEnabled: user.notificationsEnabled,
    isVerified: user.isVerified,
  };
}

function requireUser(state: AlphaState, token: string | null, opts?: { allowInactive?: boolean }): StoredUser {
  if (!token) throw new AppError('Please sign in again.', 401);
  const tokenHash = hashToken(token);
  const now = Date.now();
  state.sessions = state.sessions.filter((session) => Date.parse(session.expiresAt) > now);
  const session = state.sessions.find((item) => item.tokenHash === tokenHash);
  if (!session) throw new AppError('Please sign in again.', 401);
  const user = state.users[session.userId];
  if (!user) throw new AppError('Please sign in again.', 401);
  if (!opts?.allowInactive && (user.status === 'banned' || user.status === 'suspended')) {
    throw new AppError(`Account is ${user.status}. Contact support.`, 403);
  }
  return user;
}

function requireAdmin(state: AlphaState, token: string | null): StoredUser {
  const user = requireUser(state, token);
  if (user.role !== 'admin') throw new AppError('Admin access required.', 403);
  return user;
}

function issueSession(state: AlphaState, userId: string): string {
  const token = randomToken();
  const now = Date.now();
  state.sessions.push({
    tokenHash: hashToken(token),
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(),
  });
  if (state.sessions.length > 2000) state.sessions = state.sessions.slice(-1500);
  return token;
}

function blockedIds(state: AlphaState, userId: string): Set<string> {
  const ids = new Set<string>();
  for (const block of state.blocks) {
    if (block.blockerId === userId) ids.add(block.blockedId);
    if (block.blockedId === userId) ids.add(block.blockerId);
  }
  return ids;
}

function haversine(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (n: number) => (n * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function stableDistance(a: string, b: string): number {
  let hash = 0;
  const source = `${a}:${b}`;
  for (let i = 0; i < source.length; i += 1) hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
  return Math.round((1 + (hash % 70) / 10) * 10) / 10;
}

function distanceKm(viewer: StoredUser, other: StoredUser): number {
  if (
    typeof viewer.latitude === 'number' &&
    typeof viewer.longitude === 'number' &&
    typeof other.latitude === 'number' &&
    typeof other.longitude === 'number'
  ) {
    return Math.round(haversine(viewer.latitude, viewer.longitude, other.latitude, other.longitude) * 10) / 10;
  }
  if (other.isTestCohort && typeof other.cohortDistanceKm === 'number') return other.cohortDistanceKm;
  return stableDistance(viewer.id, other.id);
}

function toDog(viewer: StoredUser, other: StoredUser): DogProfile | null {
  if (!other.pet) return null;
  return {
    id: other.pet.id,
    name: other.pet.name,
    breed: other.pet.breed,
    age: other.pet.age,
    size: other.pet.size,
    energy: other.pet.energy,
    trainingLevel: other.pet.trainingLevel,
    bio: other.pet.bio,
    photos: other.pet.photos,
    traits: other.pet.traits,
    purposes: other.pet.purposes,
    distanceKm: distanceKm(viewer, other),
    ownerId: other.id,
    isSeed: Boolean(other.isTestCohort),
    owner: {
      name: other.parent?.name ?? 'Pet Parent',
      age: other.parent?.age ?? 28,
      bio: other.parent?.bio ?? '',
      photos: other.parent?.photo ? [other.parent.photo] : [],
      neighborhood: other.neighborhood ?? 'Mumbai',
    },
  };
}

function findUserByPet(state: AlphaState, petId: string): StoredUser | undefined {
  return Object.values(state.users).find((user) => user.pet?.id === petId);
}

function participant(match: StoredMatch, userId: string): boolean {
  return match.userA === userId || match.userB === userId;
}

function otherId(match: StoredMatch, userId: string): string {
  return match.userA === userId ? match.userB : match.userA;
}

function notify(
  state: AlphaState,
  userId: string,
  type: string,
  title: string,
  body: string,
  data?: Record<string, unknown>,
) {
  state.notifications.unshift({
    id: uid('notif'),
    userId,
    type,
    title,
    body,
    data,
    createdAt: new Date().toISOString(),
    readAt: null,
  });
  const mine = state.notifications.filter((item) => item.userId === userId);
  if (mine.length > 80) {
    const drop = new Set(mine.slice(80).map((item) => item.id));
    state.notifications = state.notifications.filter((item) => !drop.has(item.id));
  }
}

function createMatch(state: AlphaState, userA: string, userB: string, cohortChat: boolean): StoredMatch {
  const existing = state.matches.find(
    (match) =>
      !match.unmatched &&
      ((match.userA === userA && match.userB === userB) || (match.userA === userB && match.userB === userA)),
  );
  if (existing) return existing;
  const match: StoredMatch = {
    id: uid('match'),
    userA,
    userB,
    createdAt: new Date().toISOString(),
    unmatched: false,
    cohortChat,
  };
  state.matches.unshift(match);
  return match;
}

function resolveReportedId(state: AlphaState, reportedId: string): string {
  if (state.users[reportedId]) return reportedId;
  const byPet = findUserByPet(state, reportedId);
  if (byPet) return byPet.id;
  if (reportedId.startsWith('seed_')) {
    const bySeedPet = findUserByPet(state, reportedId.slice(5));
    if (bySeedPet) return bySeedPet.id;
  }
  return reportedId;
}

function photoList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item ?? ''))
    .filter((item) => item.startsWith('/api/photo') || item.startsWith('https://') || item.startsWith('http://') || item.startsWith('data:image/'))
    .slice(0, 4);
}

async function persistIncomingPhotos(ownerId: string, photos: string[]): Promise<string[]> {
  const saved: string[] = [];
  for (const photo of photos) {
    if (!photo.startsWith('data:image/')) {
      saved.push(photo);
      continue;
    }
    const match = photo.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) continue;
    const bytes = Buffer.from(match[2], 'base64');
    if (bytes.length > 900_000) throw new AppError('This photo is too large to upload. Try another photo.', 413);
    const id = uid('photo');
    await savePhoto({ id, ownerId, contentType: match[1], bytes });
    saved.push(`/api/photo?id=${id}`);
  }
  return saved;
}

function adminStats(state: AlphaState) {
  const users = Object.values(state.users);
  const since7d = daysAgoIso(7);
  const since30d = daysAgoIso(30);
  const activeMatches = state.matches.filter((match) => !match.unmatched);
  const likes = state.swipes.filter((swipe) => swipe.action === 'like' || swipe.action === 'superlike').length;
  const messagesByMatch = new Map<string, number>();
  for (const message of state.messages) {
    messagesByMatch.set(message.matchId, (messagesByMatch.get(message.matchId) ?? 0) + 1);
  }
  const matchesWithChat = activeMatches.filter((match) => (messagesByMatch.get(match.id) ?? 0) > 0).length;
  const openReports = state.reports.filter((report) => report.status === 'open').length;
  const events7d = state.events.filter((event) => event.createdAt >= since7d);
  const dauIds = new Set(events7d.map((event) => event.userId).filter(Boolean) as string[]);

  return finalizeAdminStats({
    users: users.length,
    activeUsers: users.filter((user) => user.status === 'active').length,
    suspendedUsers: users.filter((user) => user.status === 'suspended').length,
    bannedUsers: users.filter((user) => user.status === 'banned').length,
    verifiedUsers: users.filter((user) => user.isVerified).length,
    newUsers7d: users.filter((user) => user.createdAt >= since7d).length,
    newUsers30d: users.filter((user) => user.createdAt >= since30d).length,
    onboarding: countByOnboarding(users.map((user) => user.onboardingStep)),
    onboardingCompletionRate: pct(users.filter((user) => user.onboardingStep === 'done').length, users.length),
    matches: activeMatches.length,
    matches7d: activeMatches.filter((match) => match.createdAt >= since7d).length,
    realMatches: activeMatches.filter((match) => !match.cohortChat).length,
    seedMatches: activeMatches.filter((match) => match.cohortChat).length,
    messages: state.messages.length,
    messages7d: state.messages.filter((message) => message.createdAt >= since7d).length,
    matchesWithChat,
    chatActivationRate: pct(matchesWithChat, activeMatches.length),
    avgMessagesPerMatch:
      activeMatches.length === 0 ? 0 : Math.round((state.messages.length / activeMatches.length) * 10) / 10,
    swipes: state.swipes.length,
    likes,
    passes: state.swipes.filter((swipe) => swipe.action === 'pass').length,
    superlikes: state.swipes.filter((swipe) => swipe.action === 'superlike').length,
    saves: state.swipes.filter((swipe) => swipe.action === 'save').length,
    likeToMatchRate: pct(activeMatches.length, likes),
    openReports,
    resolvedReports: state.reports.filter((report) => report.status === 'resolved').length,
    dismissedReports: state.reports.filter((report) => report.status === 'dismissed').length,
    blocks: state.blocks.length,
    reportRatePer1k: users.length === 0 ? 0 : Math.round((openReports / users.length) * 1000 * 10) / 10,
    pets: users.filter((user) => user.pet).length,
    neighborhoods: neighborhoodBreakdown(users.map((user) => user.neighborhood)),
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
      signups: users.map((user) => user.createdAt),
      matches: activeMatches.map((match) => match.createdAt),
      messages: state.messages.map((message) => message.createdAt),
      swipes: state.swipes.map((swipe) => swipe.createdAt),
      activeEvents: state.events.map((event) => ({ at: event.createdAt, userId: event.userId })),
    }),
  });
}

async function dispatch(
  action: string,
  body: Record<string, unknown>,
  token: string | null,
  ip: string,
): Promise<unknown> {
  switch (action) {
    case 'requestOtp': {
      const phone = normalizePhone(body.phone);
      if (phone === '+919999999999') {
        throw new AppError('Use the admin login for this number.');
      }
      return withState((state) => {
        bumpRate(state, `otp:${phone}`, 5, 15 * 60 * 1000);
        bumpRate(state, `otp-ip:${ip}`, 20, 15 * 60 * 1000);
        const existing = Object.values(state.users).find((user) => user.phone === phone);
        if (existing && (existing.status === 'banned' || existing.status === 'suspended')) {
          throw new AppError(`Account is ${existing.status}. Contact support.`, 403);
        }
        const code = randomOtp();
        state.otps = state.otps.filter((item) => item.phone !== phone && Date.parse(item.expiresAt) > Date.now());
        state.otps.push({
          phone,
          codeHash: hashOtp(phone, code),
          expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          attempts: 0,
          createdAt: new Date().toISOString(),
        });
        track(state, 'otp_requested', existing?.id, { phone });
        // SMS is not connected for alpha, so the code is returned to the requesting device only.
        return { ok: true, demoCode: code };
      });
    }

    case 'verifyOtp': {
      const phone = normalizePhone(body.phone);
      const code = clean(body.code, 8);
      if (!/^\d{6}$/.test(code)) throw new AppError('Enter the 6-digit code.');
      return withState((state) => {
        const otp = state.otps.find((item) => item.phone === phone);
        if (!otp || Date.parse(otp.expiresAt) < Date.now()) {
          throw new AppError('Invalid or expired OTP. Request a new code.');
        }
        otp.attempts += 1;
        if (otp.attempts > 5) {
          state.otps = state.otps.filter((item) => item.phone !== phone);
          throw new AppError('Too many incorrect codes. Request a new one.', 429);
        }
        if (!safeEqual(otp.codeHash, hashOtp(phone, code))) {
          throw new AppError('Invalid or expired OTP. Request a new code.');
        }
        state.otps = state.otps.filter((item) => item.phone !== phone);

        let user = Object.values(state.users).find((item) => item.phone === phone);
        if (!user) {
          user = {
            id: uid('user'),
            phone,
            role: 'user',
            status: 'active',
            city: 'Mumbai',
            onboardingStep: 'pet',
            notificationsEnabled: true,
            isVerified: false,
            createdAt: new Date().toISOString(),
          };
          state.users[user.id] = user;
        }
        if (user.status === 'banned' || user.status === 'suspended') {
          throw new AppError(`Account is ${user.status}. Contact support.`, 403);
        }
        const sessionToken = issueSession(state, user.id);
        track(state, 'otp_verified', user.id, { phone });
        return { profile: toProfile(user), token: sessionToken };
      });
    }

    case 'loginAdmin': {
      const phone = normalizePhone(body.phone);
      const password = String(body.password ?? '').trim();
      if (phone !== '+919999999999' || password.length < 8) {
        throw new AppError('Invalid admin phone or password.', 401);
      }
      return withState((state) => {
        bumpRate(state, `admin:${ip}`, 8, 15 * 60 * 1000);
        const envPassword = process.env.ADMIN_PASSWORD?.trim();
        if (envPassword) {
          if (password !== envPassword) throw new AppError('Invalid admin phone or password.', 401);
        } else if (!state.adminPasswordHash) {
          state.adminPasswordHash = hashPassword(password);
          state.adminClaimedAt = new Date().toISOString();
        } else if (!verifyPassword(password, state.adminPasswordHash)) {
          track(state, 'admin_login_failed', undefined, { phone });
          throw new AppError('Invalid admin phone or password.', 401);
        }
        const admin =
          Object.values(state.users).find((user) => user.phone === phone && user.role === 'admin') ||
          state.users.user_admin_boop;
        if (!admin || admin.role !== 'admin') throw new AppError('Admin account not found.', 404);
        if (admin.status === 'banned' || admin.status === 'suspended') {
          throw new AppError(`Account is ${admin.status}.`, 403);
        }
        const sessionToken = issueSession(state, admin.id);
        track(state, 'admin_login', admin.id);
        return { profile: toProfile(admin), token: sessionToken };
      });
    }

    case 'getCurrentUser': {
      if (!token) return { profile: null };
      return withState((state) => {
        try {
          const user = requireUser(state, token, { allowInactive: true });
          if (user.status === 'banned' || user.status === 'suspended') {
            state.sessions = state.sessions.filter((session) => session.tokenHash !== hashToken(token));
            return { profile: null, signedOutReason: `Account is ${user.status}. Contact support.` };
          }
          return { profile: toProfile(user) };
        } catch (error) {
          if (error instanceof AppError && error.status === 401) return { profile: null };
          throw error;
        }
      });
    }

    case 'logout': {
      if (!token) return { ok: true };
      return withState((state) => {
        const tokenHash = hashToken(token);
        state.sessions = state.sessions.filter((session) => session.tokenHash !== tokenHash);
        return { ok: true };
      });
    }

    case 'savePet': {
      const data = (body.data ?? {}) as Record<string, unknown>;
      const name = clean(data.name, 60);
      if (!name) throw new AppError('Dog name is required');
      const photos = photoList(data.photos);
      if (photos.length < 1) throw new AppError('Add at least 1 photo of your pup');
      const trainingLevel = clean(data.trainingLevel, 40);
      if (!trainingLevel) throw new AppError('Choose a training level');
      const userId = await withState((state) => requireUser(state, token).id);
      const storedPhotos = await persistIncomingPhotos(userId, photos);
      return withState((state) => {
        const user = requireUser(state, token);
        user.pet = {
          id: user.pet?.id ?? uid('pet'),
          name,
          breed: clean(data.breed, 60) || 'Mixed Breed',
          age: Math.min(30, Math.max(0, Number(data.age) || 1)),
          size: (['small', 'medium', 'large'].includes(String(data.size)) ? data.size : 'medium') as 'small' | 'medium' | 'large',
          energy: (['chill', 'moderate', 'high'].includes(String(data.energy)) ? data.energy : 'moderate') as
            | 'chill'
            | 'moderate'
            | 'high',
          trainingLevel: trainingLevel as StoredUser['pet'] extends { trainingLevel?: infer T } ? T : never,
          bio: clean(data.bio, 500),
          traits: Array.isArray(data.traits) ? data.traits.map((item) => clean(item, 40)).filter(Boolean).slice(0, 8) : [],
          purposes: Array.isArray(data.purposes)
            ? (data.purposes.map((item) => clean(item, 40)).filter(Boolean).slice(0, 6) as MeetPurpose[])
            : [],
          photos: storedPhotos,
        };
        user.onboardingStep = 'parent';
        track(state, 'onboarding_pet_complete', user.id, { trainingLevel });
        return { profile: toProfile(user) };
      });
    }

    case 'saveParent': {
      const data = (body.data ?? {}) as Record<string, unknown>;
      const name = clean(data.name, 60);
      if (!name) throw new AppError('Your name is required');
      const age = Number(data.age);
      if (!Number.isFinite(age) || age < 18) throw new AppError('You must be 18+');
      const neighborhood = clean(data.neighborhood, 80);
      if (!neighborhood) throw new AppError('Pick your neighborhood');
      const userId = await withState((state) => requireUser(state, token).id);
      const photo = data.photo ? (await persistIncomingPhotos(userId, photoList([data.photo])))[0] : undefined;
      return withState((state) => {
        const user = requireUser(state, token);
        user.parent = {
          name,
          age: Math.min(90, Math.max(18, age)),
          gender: clean(data.gender, 30) || undefined,
          interests: Array.isArray(data.interests)
            ? data.interests.map((item) => clean(item, 40)).filter(Boolean).slice(0, 12)
            : [],
          bio: clean(data.bio, 500),
          photo,
        };
        user.neighborhood = neighborhood;
        const lat = Number(data.latitude);
        const lng = Number(data.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
          user.latitude = lat;
          user.longitude = lng;
        }
        user.onboardingStep = 'prefs';
        track(state, 'onboarding_parent_complete', user.id, { neighborhood });
        return { profile: toProfile(user) };
      });
    }

    case 'savePrefs': {
      const prefs = (body.prefs ?? {}) as Record<string, unknown>;
      return withState((state) => {
        const user = requireUser(state, token);
        user.prefs = {
          maxDistanceKm: Math.min(50, Math.max(1, Number(prefs.maxDistanceKm) || 10)),
          purposes: Array.isArray(prefs.purposes)
            ? (prefs.purposes.map((item) => clean(item, 40)).filter(Boolean) as MeetPurpose[])
            : [],
          minPetAge: prefs.minPetAge === undefined ? undefined : Math.max(0, Number(prefs.minPetAge) || 0),
          maxPetAge: prefs.maxPetAge === undefined ? undefined : Math.min(30, Number(prefs.maxPetAge) || 15),
        };
        if (typeof prefs.notificationsEnabled === 'boolean') user.notificationsEnabled = prefs.notificationsEnabled;
        user.onboardingStep = 'done';
        track(state, 'onboarding_prefs_complete', user.id);
        return { profile: toProfile(user) };
      });
    }

    case 'getFilters': {
      return withState((state) => {
        const user = requireUser(state, token);
        return { filters: user.prefs ?? { maxDistanceKm: 10, purposes: [] } };
      });
    }

    case 'setFilters': {
      const filters = (body.filters ?? {}) as Record<string, unknown>;
      return withState((state) => {
        const user = requireUser(state, token);
        user.prefs = {
          maxDistanceKm: Math.min(50, Math.max(1, Number(filters.maxDistanceKm) || 10)),
          purposes: Array.isArray(filters.purposes)
            ? (filters.purposes.map((item) => clean(item, 40)).filter(Boolean) as MeetPurpose[])
            : [],
          minPetAge: filters.minPetAge === undefined ? undefined : Number(filters.minPetAge),
          maxPetAge: filters.maxPetAge === undefined ? undefined : Number(filters.maxPetAge),
        };
        return { ok: true };
      });
    }

    case 'getFeed': {
      return withState((state) => {
        const user = requireUser(state, token);
        const prefs = user.prefs ?? { maxDistanceKm: 10, purposes: [] as MeetPurpose[] };
        const swiped = new Set(state.swipes.filter((swipe) => swipe.swiperId === user.id).map((swipe) => swipe.targetPetId));
        const blocked = blockedIds(state, user.id);
        const dogs = Object.values(state.users)
          .filter(
            (other) =>
              other.id !== user.id &&
              other.role !== 'admin' &&
              other.onboardingStep === 'done' &&
              other.status === 'active' &&
              other.pet &&
              !blocked.has(other.id),
          )
          .map((other) => toDog(user, other))
          .filter((dog): dog is DogProfile => Boolean(dog))
          .filter((dog) => !swiped.has(dog.id))
          .filter((dog) => dog.distanceKm <= prefs.maxDistanceKm)
          .filter((dog) => prefs.purposes.length === 0 || prefs.purposes.some((purpose) => dog.purposes.includes(purpose)))
          .filter((dog) => prefs.minPetAge === undefined || dog.age >= prefs.minPetAge)
          .filter((dog) => prefs.maxPetAge === undefined || dog.age <= prefs.maxPetAge)
          .sort((a, b) => a.distanceKm - b.distanceKm);
        return { dogs };
      });
    }

    case 'swipe': {
      const dog = (body.dog ?? {}) as Partial<DogProfile>;
      const action = String(body.swipeAction ?? '') as SwipeAction;
      if (!['pass', 'like', 'superlike', 'save'].includes(action)) throw new AppError('Unknown swipe.');
      if (!dog.id) throw new AppError('That profile is no longer available.');
      return withState((state) => {
        const user = requireUser(state, token);
        const target = findUserByPet(state, String(dog.id));
        if (!target || !target.pet || target.id === user.id) throw new AppError('That profile is no longer available.');
        if (target.status !== 'active' || target.role === 'admin') throw new AppError('That profile is no longer available.');
        if (blockedIds(state, user.id).has(target.id)) throw new AppError('That profile is no longer available.');

        const existing = state.swipes.find((swipe) => swipe.swiperId === user.id && swipe.targetPetId === target.pet!.id);
        if (existing) existing.action = action;
        else {
          state.swipes.push({
            swiperId: user.id,
            targetPetId: target.pet.id,
            targetUserId: target.id,
            action,
            createdAt: new Date().toISOString(),
          });
        }
        track(
          state,
          action === 'like' ? 'swipe_like' : action === 'pass' ? 'swipe_pass' : action === 'superlike' ? 'super_like' : 'save',
          user.id,
          { petId: target.pet.id },
        );

        if (action !== 'like' && action !== 'superlike') return { isMatch: false };

        const cohort = Boolean(target.isTestCohort);
        const theirPetId = user.pet?.id;
        const reciprocal = theirPetId
          ? state.swipes.some(
              (swipe) =>
                swipe.swiperId === target.id &&
                swipe.targetPetId === theirPetId &&
                (swipe.action === 'like' || swipe.action === 'superlike'),
            )
          : false;
        if (!cohort && !reciprocal) {
          if (!target.isTestCohort) {
            notify(state, target.id, 'like', 'A new like', `${user.pet?.name ?? 'A pup'} liked ${target.pet.name}`, {});
          }
          return { isMatch: false };
        }

        const match = createMatch(state, user.id, target.id, cohort);
        const shown = toDog(user, target);
        if (shown && cohort) shown.isSeed = true;
        if (cohort && !state.messages.some((message) => message.matchId === match.id)) {
          state.messages.push({
            id: uid('msg'),
            matchId: match.id,
            senderId: target.id,
            text: `Hey! ${target.parent?.name ?? 'Pet Parent'} here — ${target.pet.name} would love to meet up! When works for you?`,
            createdAt: new Date().toISOString(),
          });
        }
        notify(state, user.id, 'match', "It's a Boop!", `You matched with ${target.pet.name}`, { matchId: match.id });
        if (!cohort) {
          notify(state, target.id, 'match', "It's a Boop!", `You matched with ${user.pet?.name ?? 'a pup'}`, {
            matchId: match.id,
          });
        }
        track(state, 'match_created', user.id, { matchId: match.id });
        return {
          isMatch: true,
          match: shown
            ? {
                id: match.id,
                dog: shown,
                matchedAt: match.createdAt,
                isSeed: cohort,
                otherUserId: target.id,
              }
            : undefined,
        };
      });
    }

    case 'getMatches': {
      return withState((state) => {
        const user = requireUser(state, token);
        const blocked = blockedIds(state, user.id);
        const matches = state.matches
          .filter((match) => !match.unmatched && participant(match, user.id))
          .map((match) => {
            const other = state.users[otherId(match, user.id)];
            if (!other || blocked.has(other.id) || other.status === 'banned') return null;
            const dog = toDog(user, other);
            if (!dog) return null;
            if (match.cohortChat) dog.isSeed = true;
            return {
              id: match.id,
              dog,
              matchedAt: match.createdAt,
              isSeed: match.cohortChat,
              otherUserId: other.id,
            };
          })
          .filter(Boolean);
        return { matches };
      });
    }

    case 'getMessages': {
      const matchId = clean(body.matchId, 80);
      return withState((state) => {
        const user = requireUser(state, token);
        const match = state.matches.find((item) => item.id === matchId);
        if (!match || !participant(match, user.id)) throw new AppError('Match not found.', 404);
        const messages = state.messages
          .filter((message) => message.matchId === matchId)
          .map((message) => ({
            id: message.id,
            matchId,
            sender: message.senderId === user.id ? 'me' : 'them',
            text: message.text,
            timestamp: message.createdAt,
          }));
        return { messages };
      });
    }

    case 'sendMessage': {
      const matchId = clean(body.matchId, 80);
      const text = clean(body.text, 1000);
      if (!text) throw new AppError('Message cannot be empty.');
      return withState((state) => {
        const user = requireUser(state, token);
        const match = state.matches.find((item) => item.id === matchId && !matchUnmatched(item));
        if (!match || !participant(match, user.id)) throw new AppError('Match not found.', 404);
        const other = state.users[otherId(match, user.id)];
        if (!other || other.status !== 'active') throw new AppError('This chat is no longer available.');
        if (blockedIds(state, user.id).has(other.id)) throw new AppError('This chat is no longer available.');
        const recent = state.messages.filter(
          (message) => message.senderId === user.id && Date.parse(message.createdAt) > Date.now() - 10_000,
        );
        if (recent.length >= 8) throw new AppError('You are sending messages too quickly. Wait a moment.', 429);
        state.messages.push({
          id: uid('msg'),
          matchId,
          senderId: user.id,
          text,
          createdAt: new Date().toISOString(),
        });
        track(state, 'chat_message_sent', user.id, { matchId });
        if (!match.cohortChat) {
          notify(state, other.id, 'message', user.pet?.name ?? 'New message', text, { matchId });
        } else {
          const reply = SEED_REPLIES[Math.floor(Math.random() * SEED_REPLIES.length)];
          state.messages.push({
            id: uid('msg'),
            matchId,
            senderId: other.id,
            text: reply,
            createdAt: new Date(Date.now() + 1000).toISOString(),
          });
          notify(state, user.id, 'message', other.pet?.name ?? 'New message', reply, { matchId });
        }
        return { ok: true };
      });
    }

    case 'getNotifications': {
      return withState((state) => {
        const user = requireUser(state, token);
        return {
          notifications: state.notifications
            .filter((item) => item.userId === user.id)
            .map((item) => ({
              id: item.id,
              type: item.type,
              title: item.title,
              body: item.body,
              data: item.data,
              readAt: item.readAt,
              createdAt: item.createdAt,
            })),
        };
      });
    }

    case 'markNotificationsRead': {
      return withState((state) => {
        const user = requireUser(state, token);
        const now = new Date().toISOString();
        for (const item of state.notifications) {
          if (item.userId === user.id && !item.readAt) item.readAt = now;
        }
        return { ok: true };
      });
    }

    case 'report': {
      const reason = clean(body.reason, 80);
      if (!reason) throw new AppError('Choose a reason.');
      return withState((state) => {
        const user = requireUser(state, token);
        const reportedId = resolveReportedId(state, clean(body.reportedId, 80));
        if (!reportedId || reportedId === user.id) throw new AppError('Could not submit that report.');
        state.reports.unshift({
          id: uid('report'),
          reporterId: user.id,
          reportedId,
          reason,
          details: clean(body.details, 500) || undefined,
          status: 'open',
          createdAt: new Date().toISOString(),
        });
        track(state, 'report_submitted', user.id, { reportedId, reason, matchId: body.matchId });
        return { ok: true };
      });
    }

    case 'block': {
      return withState((state) => {
        const user = requireUser(state, token);
        const blockedId = resolveReportedId(state, clean(body.blockedId, 80));
        if (!blockedId || blockedId === user.id) throw new AppError('Could not block that profile.');
        if (!state.blocks.some((block) => block.blockerId === user.id && block.blockedId === blockedId)) {
          state.blocks.push({ blockerId: user.id, blockedId, createdAt: new Date().toISOString() });
        }
        for (const match of state.matches) {
          if (participant(match, user.id) && participant(match, blockedId)) match.unmatched = true;
        }
        track(state, 'user_blocked', user.id, { blockedId });
        return { ok: true };
      });
    }

    case 'unmatch': {
      const matchId = clean(body.matchId, 80);
      return withState((state) => {
        const user = requireUser(state, token);
        const match = state.matches.find((item) => item.id === matchId);
        if (!match || !participant(match, user.id)) throw new AppError('Match not found.', 404);
        match.unmatched = true;
        return { ok: true };
      });
    }

    case 'track': {
      return withState((state) => {
        let userId: string | undefined;
        try {
          userId = token ? requireUser(state, token, { allowInactive: true }).id : undefined;
        } catch {
          userId = undefined;
        }
        const properties =
          body.properties && typeof body.properties === 'object'
            ? (body.properties as Record<string, unknown>)
            : {};
        track(state, clean(body.eventName, 60) || 'event', userId, properties);
        return { ok: true };
      });
    }

    case 'uploadPhoto': {
      const dataUrl = String(body.dataUrl ?? '');
      const userId = await withState((state) => requireUser(state, token).id);
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) throw new AppError('This photo format isn’t supported. Try a JPEG or PNG.');
      const bytes = Buffer.from(match[2], 'base64');
      if (bytes.length < 32) throw new AppError('Could not read this photo. Try another image.');
      if (bytes.length > 900_000) throw new AppError('This photo is too large to upload. Try another photo.', 413);
      const id = uid('photo');
      await savePhoto({ id, ownerId: userId, contentType: match[1], bytes });
      await withState((state) => {
        track(state, 'photo_upload_success', userId, { bytes: bytes.length, storage: 'shared' });
      });
      return { url: `/api/photo?id=${id}` };
    }

    case 'adminStats': {
      return withState((state) => {
        requireAdmin(state, token);
        const claim = databaseClaimInfo();
        return {
          stats: adminStats(state),
          databaseClaimUrl: claim?.claimUrl ?? null,
          databaseExpiresAt: claim?.expiresAt ?? null,
        };
      });
    }

    case 'adminUsers': {
      const query = clean(body.query, 80).toLowerCase();
      const digits = query.replace(/\D/g, '');
      return withState((state) => {
        requireAdmin(state, token);
        const rows: AdminUserRow[] = Object.values(state.users)
          .filter((user) => {
            if (!query) return true;
            const phone = user.phone.toLowerCase();
            return (
              phone.includes(query) ||
              (digits.length >= 3 && phone.replace(/\D/g, '').includes(digits)) ||
              (user.parent?.name ?? '').toLowerCase().includes(query) ||
              (user.pet?.name ?? '').toLowerCase().includes(query) ||
              (user.neighborhood ?? '').toLowerCase().includes(query)
            );
          })
          .map((user) => ({
            id: user.id,
            phone: user.phone,
            email: user.email ?? null,
            role: user.role,
            status: user.status,
            neighborhood: user.neighborhood ?? null,
            city: user.city,
            onboardingStep: user.onboardingStep,
            isVerified: user.isVerified,
            createdAt: user.createdAt,
            petName: user.pet?.name,
            parentName: user.parent?.name,
          }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return { users: rows };
      });
    }

    case 'adminUpdateUser': {
      const userId = clean(body.userId, 80);
      const patch = (body.patch ?? {}) as Partial<{ status: UserStatus; role: UserRole; isVerified: boolean }>;
      return withState((state) => {
        const admin = requireAdmin(state, token);
        const user = state.users[userId];
        if (!user) throw new AppError('User not found.', 404);
        if (patch.status && !['active', 'suspended', 'banned'].includes(patch.status)) {
          throw new AppError('Unknown status.');
        }
        if (user.role === 'admin' && patch.status && patch.status !== 'active') {
          const activeAdmins = Object.values(state.users).filter(
            (item) => item.role === 'admin' && item.status === 'active' && item.id !== user.id,
          );
          if (activeAdmins.length === 0) throw new AppError('Keep at least one active admin.');
        }
        if (patch.status) user.status = patch.status;
        if (patch.role === 'admin' || patch.role === 'user') user.role = patch.role;
        if (typeof patch.isVerified === 'boolean') user.isVerified = patch.isVerified;
        if (patch.status === 'suspended' || patch.status === 'banned' || patch.role === 'user') {
          if (patch.status === 'suspended' || patch.status === 'banned') {
            state.sessions = state.sessions.filter((session) => session.userId !== user.id);
          }
        }
        track(state, 'admin_user_action', admin.id, { target: userId, ...patch });
        return { ok: true };
      });
    }

    case 'adminReports': {
      return withState((state) => {
        requireAdmin(state, token);
        return {
          reports: state.reports.map((report) => ({
            id: report.id,
            reporterId: report.reporterId,
            reportedId: report.reportedId,
            reason: report.reason,
            details: report.details ?? null,
            status: report.status,
            createdAt: report.createdAt,
          })),
        };
      });
    }

    case 'adminResolveReport': {
      const reportId = clean(body.reportId, 80);
      const status = body.status === 'dismissed' ? 'dismissed' : body.status === 'resolved' ? 'resolved' : null;
      if (!status) throw new AppError('Unknown report status.');
      return withState((state) => {
        requireAdmin(state, token);
        const report = state.reports.find((item) => item.id === reportId);
        if (!report) throw new AppError('Report not found.', 404);
        report.status = status;
        return { ok: true };
      });
    }

    default:
      throw new AppError('Unknown action.', 404);
  }
}

function matchUnmatched(match: StoredMatch): boolean {
  return match.unmatched;
}

function requestPath(req: IncomingMessage): string {
  const url = new URL(req.url || '/', 'http://boop.local');
  return url.pathname;
}

export async function handleApi(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  try {
    const url = new URL(req.url || '/', 'http://boop.local');
    const pathName = requestPath(req);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method === 'GET' && (pathName === '/api/health' || pathName === '/health' || url.searchParams.get('path') === 'health')) {
      send(res, 200, {
        ok: true,
        shared: true,
        storage: storageKind(),
        databaseConfigured: databaseConfigured(),
      });
      return;
    }

    if (req.method === 'GET' && (pathName === '/api/photo' || pathName === '/photo' || pathName.startsWith('/api/photo'))) {
      const id = url.searchParams.get('id') || '';
      const photo = await readPhoto(id);
      if (!photo) {
        send(res, 404, { error: 'Photo not found.' });
        return;
      }
      res.statusCode = 200;
      res.setHeader('content-type', photo.contentType);
      res.setHeader('cache-control', 'public, max-age=86400');
      res.setHeader('x-content-type-options', 'nosniff');
      res.end(photo.bytes);
      return;
    }

    if (req.method !== 'POST') {
      send(res, 405, { error: 'Method not allowed.' });
      return;
    }

    const body = await readBody(req);
    const action = clean(body.action, 40);
    if (!action) throw new AppError('Missing action.');
    const result = await dispatch(action, body, bearer(req), clientIp(req));
    send(res, 200, result ?? { ok: true });
  } catch (error) {
    const status = error instanceof AppError ? error.status : 500;
    const message =
      error instanceof AppError
        ? error.message
        : error instanceof Error && /database|connect|ECONN|timeout/i.test(error.message)
          ? 'BOOP could not reach the shared database. Try again in a moment.'
          : 'Something went wrong. Try again.';
    if (!(error instanceof AppError)) console.error('boop api error', error);
    if (!res.headersSent) send(res, status, { error: message });
  }
}

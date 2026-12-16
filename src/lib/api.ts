import {
  buildDailySeries,
  countByOnboarding,
  daysAgoIso,
  finalizeAdminStats,
  neighborhoodBreakdown,
  pct,
} from './adminHealth';
import { demoApi } from './demoStore';
import {
  clearUserSessionToken,
  getUserSessionToken,
  serverDeleteAccount,
  serverGetMe,
  serverListDiscover,
  serverLogout,
  serverRequestOtp,
  serverSaveParent,
  serverSavePet,
  serverSavePrefs,
  serverUploadPhoto,
  serverVerifyOtp,
} from './accountClient';
import {
  clearAdminDirectorySession,
  createRemoteAdmin,
  deleteRemoteAccount,
  hasAdminDirectorySession,
  listRemoteAdmins,
  loginAdminDirectory,
  mergeAdminStaff,
  mergeAdminUsers,
  mergeDeletedUsers,
  removeRemoteAdmin,
  requireAdminDirectory,
  resetRemoteAdminPassword,
  updateAdminDirectory,
} from './adminDirectory';
import { isDemoMode } from './config';
import { supabase } from './supabase';
import { friendlyPhotoError, optimizeImageForWeb } from './imageOptimize';
import { storageRef } from './photoStore';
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
  UserStatus,
} from '../types';

function mapFeedRow(row: Record<string, unknown>): DogProfile {
  return {
    id: String(row.pet_id),
    name: String(row.name),
    breed: String(row.breed),
    age: Number(row.age),
    size: row.size as DogProfile['size'],
    energy: row.energy as DogProfile['energy'],
    trainingLevel: (row.training_level as TrainingLevel | undefined) ?? undefined,
    bio: String(row.bio ?? ''),
    photos: (row.photos as string[]) ?? [],
    traits: (row.traits as string[]) ?? [],
    purposes: (row.purposes as MeetPurpose[]) ?? [],
    distanceKm: Number(row.distance_km ?? 5),
    ownerId: String(row.owner_id),
    isSeed: Boolean(row.is_seed),
    owner: {
      name: String(row.owner_name ?? 'Pet Parent'),
      age: Number(row.owner_age ?? 28),
      bio: String(row.owner_bio ?? ''),
      photos: row.owner_photo ? [String(row.owner_photo)] : [],
      neighborhood: String(row.neighborhood ?? 'Mumbai'),
    },
  };
}

async function loadSupabaseUser(): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data: sessionData } = await supabase.auth.getSession();
  const session = sessionData.session;
  if (!session) return null;

  const userId = session.user.id;
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (!profile) {
    return {
      id: userId,
      phone: session.user.phone,
      email: session.user.email ?? undefined,
      setupComplete: false,
      onboardingStep: 'pet',
      dog: {},
      owner: {},
    };
  }

  const [{ data: pet }, { data: parent }] = await Promise.all([
    supabase.from('pets').select('*').eq('owner_id', userId).eq('is_primary', true).maybeSingle(),
    supabase.from('parent_details').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  return {
    id: userId,
    phone: profile.phone ?? session.user.phone,
    email: profile.email ?? session.user.email ?? undefined,
    role: profile.role,
    status: profile.status,
    setupComplete: profile.onboarding_step === 'done',
    onboardingStep: profile.onboarding_step,
    notificationsEnabled: profile.notifications_enabled,
    dog: pet
      ? {
          id: pet.id,
          name: pet.name,
          breed: pet.breed,
          age: pet.age,
          size: pet.size,
          energy: pet.energy,
          trainingLevel: (pet.training_level as TrainingLevel | undefined) ?? undefined,
          bio: pet.bio,
          traits: pet.traits ?? [],
          purposes: pet.purposes ?? [],
          photos: pet.photos ?? [],
          distanceKm: 0,
          owner: {
            name: parent?.name ?? '',
            age: parent?.age ?? 0,
            bio: parent?.bio ?? '',
            photos: parent?.photo ? [parent.photo] : [],
            neighborhood: profile.neighborhood ?? profile.city,
          },
        }
      : {},
    owner: {
      name: parent?.name,
      age: parent?.age,
      bio: parent?.bio,
      photos: parent?.photo ? [parent.photo] : [],
      neighborhood: profile.neighborhood ?? profile.city,
      gender: parent?.gender ?? undefined,
      interests: parent?.interests ?? [],
    },
  };
}

const supabaseApi = {
  async loginAdmin(_phone: string, _password: string): Promise<UserProfile> {
    throw new Error('Admin password login is available in demo mode.');
  },

  async requestOtp(email: string) {
    if (!supabase) throw new Error('Supabase not configured');
    const normalized = email.trim().toLowerCase();
    if (!normalized.includes('@')) throw new Error('Enter a valid email address');
    const { error } = await supabase.auth.signInWithOtp({
      email: normalized,
      options: { shouldCreateUser: true },
    });
    if (error) throw error;
    await this.track('otp_requested', { email: normalized });
    return { ok: true as const, demoCode: undefined as string | undefined };
  },

  async verifyOtp(email: string, code: string) {
    if (!supabase) throw new Error('Supabase not configured');
    const normalized = email.trim().toLowerCase();
    const { error } = await supabase.auth.verifyOtp({
      email: normalized,
      token: code.trim(),
      type: 'email',
    });
    if (error) throw error;
    await this.track('otp_verified', { email: normalized });
    const user = await loadSupabaseUser();
    if (!user) throw new Error('Failed to load profile');
    return user;
  },

  async getCurrentUser() {
    return loadSupabaseUser();
  },

  async logout() {
    if (!supabase) return;
    await supabase.auth.signOut();
  },

  async deleteAccount(reason: string, details?: string) {
    if (!supabase) throw new Error('Supabase not configured');
    const trimmed = reason.trim();
    if (!trimmed) throw new Error('Choose a reason to delete your profile');
    const { error } = await supabase.rpc('delete_own_account', {
      p_reason: trimmed,
      p_details: details?.trim() || null,
    });
    if (error) throw error;
    await this.track('account_deleted', { reason: trimmed });
    await supabase.auth.signOut();
  },

  async adminDeletedUsers(): Promise<DeletedAccountRow[]> {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('deleted_accounts')
      .select('*')
      .order('deleted_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return ((data as Record<string, unknown>[]) ?? []).map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      phone: (row.phone as string | null) ?? null,
      email: (row.email as string | null) ?? null,
      parentName: (row.parent_name as string | null) ?? null,
      petName: (row.pet_name as string | null) ?? null,
      reason: String(row.reason),
      details: (row.details as string | null) ?? null,
      deletedAt: String(row.deleted_at),
    }));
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
  }) {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await loadSupabaseUser();
    if (!user?.id) throw new Error('Not signed in');

    const payload = {
      name: data.name,
      breed: data.breed,
      age: data.age,
      size: data.size,
      energy: data.energy,
      training_level: data.trainingLevel,
      bio: data.bio,
      traits: data.traits,
      purposes: data.purposes,
      photos: data.photos,
      is_primary: true,
    };
    const existing = user.dog?.id;
    if (existing) {
      const { error } = await supabase.from('pets').update(payload).eq('id', existing);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('pets').insert({
        owner_id: user.id,
        ...payload,
      });
      if (error) throw error;
    }

    await supabase.from('profiles').update({ onboarding_step: 'parent' }).eq('id', user.id);
    await this.track('onboarding_pet_complete');
    return (await loadSupabaseUser())!;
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
  }) {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await loadSupabaseUser();
    if (!user?.id) throw new Error('Not signed in');

    const { error } = await supabase.from('parent_details').upsert({
      user_id: user.id,
      name: data.name,
      age: data.age,
      gender: data.gender ?? null,
      interests: data.interests,
      bio: data.bio,
      photo: data.photo ?? null,
    });
    if (error) throw error;

    await supabase
      .from('profiles')
      .update({
        neighborhood: data.neighborhood,
        onboarding_step: 'prefs',
        ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
        ...(data.longitude !== undefined ? { longitude: data.longitude } : {}),
      })
      .eq('id', user.id);
    await this.track('onboarding_parent_complete');
    return (await loadSupabaseUser())!;
  },

  async savePrefs(prefs: Filters & { notificationsEnabled?: boolean }) {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await loadSupabaseUser();
    if (!user?.id) throw new Error('Not signed in');

    const { error } = await supabase.from('discover_preferences').upsert({
      user_id: user.id,
      max_distance_km: prefs.maxDistanceKm,
      intents: prefs.purposes,
      min_pet_age: prefs.minPetAge ?? 0,
      max_pet_age: prefs.maxPetAge ?? 20,
    });
    if (error) throw error;

    await supabase
      .from('profiles')
      .update({
        onboarding_step: 'done',
        notifications_enabled: prefs.notificationsEnabled ?? true,
      })
      .eq('id', user.id);
    await this.track('onboarding_prefs_complete');
    return (await loadSupabaseUser())!;
  },

  async getFilters(): Promise<Filters> {
    if (!supabase) return { maxDistanceKm: 10, purposes: [] };
    const user = await loadSupabaseUser();
    if (!user?.id) return { maxDistanceKm: 10, purposes: [] };
    const { data } = await supabase
      .from('discover_preferences')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();
    return {
      maxDistanceKm: data?.max_distance_km ?? 10,
      purposes: (data?.intents as MeetPurpose[]) ?? [],
      minPetAge: data?.min_pet_age,
      maxPetAge: data?.max_pet_age,
    };
  },

  async setFilters(filters: Filters) {
    if (!supabase) return;
    const user = await loadSupabaseUser();
    if (!user?.id) return;
    await supabase.from('discover_preferences').upsert({
      user_id: user.id,
      max_distance_km: filters.maxDistanceKm,
      intents: filters.purposes,
      min_pet_age: filters.minPetAge ?? 0,
      max_pet_age: filters.maxPetAge ?? 20,
    });
  },

  async getFeed(): Promise<DogProfile[]> {
    if (!supabase) return [];
    const { data, error } = await supabase.rpc('get_discover_feed', { p_limit: 30 });
    if (error) throw error;
    return ((data as Record<string, unknown>[]) ?? []).map(mapFeedRow);
  },

  async swipe(dog: DogProfile, action: SwipeAction): Promise<{ isMatch: boolean; match?: Match }> {
    if (!supabase) throw new Error('Supabase not configured');
    const event =
      action === 'like'
        ? 'swipe_like'
        : action === 'pass'
          ? 'swipe_pass'
          : action === 'superlike'
            ? 'super_like'
            : 'save';
    await this.track(event, { petId: dog.id });

    const { data, error } = await supabase.rpc('process_swipe', {
      p_target_pet_id: dog.id,
      p_action: action,
    });
    if (error) throw error;

    const result = data as { is_match?: boolean; match_id?: string; is_seed?: boolean; seed_pet_id?: string };
    if (!result?.is_match) return { isMatch: false };

    if (result.is_seed) {
      const user = await loadSupabaseUser();
      const { data: seedMatch, error: smErr } = await supabase
        .from('seed_matches')
        .upsert(
          { user_id: user!.id, seed_pet_id: dog.id },
          { onConflict: 'user_id,seed_pet_id' }
        )
        .select('*')
        .single();
      if (smErr) throw smErr;

      await supabase.from('seed_messages').insert({
        seed_match_id: seedMatch.id,
        sender: 'them',
        text: `Hey! ${dog.owner.name} here — ${dog.name} would love to meet up! When works for you? 🐾`,
      });

      await this.track('match_created', { seed: true, matchId: seedMatch.id });
      return {
        isMatch: true,
        match: { id: seedMatch.id, dog, matchedAt: seedMatch.created_at, isSeed: true },
      };
    }

    await this.track('match_created', { matchId: result.match_id });
    return {
      isMatch: true,
      match: {
        id: String(result.match_id),
        dog,
        matchedAt: new Date().toISOString(),
        isSeed: false,
        otherUserId: dog.ownerId,
      },
    };
  },

  async getMatches(): Promise<Match[]> {
    if (!supabase) return [];
    const user = await loadSupabaseUser();
    if (!user?.id) return [];

    const [{ data: realMatches }, { data: seedMatches }] = await Promise.all([
      supabase
        .from('matches')
        .select('*, pet_a:pets!matches_pet_a_id_fkey(*), pet_b:pets!matches_pet_b_id_fkey(*)')
        .is('unmatched_at', null)
        .or(`user_a_id.eq.${user.id},user_b_id.eq.${user.id}`)
        .order('created_at', { ascending: false }),
      supabase
        .from('seed_matches')
        .select('*, seed:seed_catalog(*)')
        .eq('user_id', user.id)
        .is('unmatched_at', null)
        .order('created_at', { ascending: false }),
    ]);

    const mappedReal: Match[] = ((realMatches as Record<string, unknown>[]) ?? []).map((m) => {
      const isA = m.user_a_id === user.id;
      const pet = (isA ? m.pet_b : m.pet_a) as Record<string, unknown>;
      return {
        id: String(m.id),
        matchedAt: String(m.created_at),
        isSeed: false,
        otherUserId: String(isA ? m.user_b_id : m.user_a_id),
        dog: {
          id: String(pet.id),
          name: String(pet.name),
          breed: String(pet.breed),
          age: Number(pet.age),
          size: pet.size as DogProfile['size'],
          energy: pet.energy as DogProfile['energy'],
          trainingLevel: (pet.training_level as TrainingLevel | undefined) ?? undefined,
          bio: String(pet.bio ?? ''),
          photos: (pet.photos as string[]) ?? [],
          traits: (pet.traits as string[]) ?? [],
          purposes: (pet.purposes as MeetPurpose[]) ?? [],
          distanceKm: 0,
          owner: { name: 'Match', age: 0, bio: '', photos: [], neighborhood: 'Mumbai' },
        },
      };
    });

    // Enrich owner details
    for (const match of mappedReal) {
      if (!match.otherUserId) continue;
      const { data: parent } = await supabase
        .from('parent_details')
        .select('*')
        .eq('user_id', match.otherUserId)
        .maybeSingle();
      const { data: profile } = await supabase
        .from('profile_public')
        .select('neighborhood, city')
        .eq('id', match.otherUserId)
        .maybeSingle();
      match.dog.owner = {
        name: parent?.name ?? 'Pet Parent',
        age: parent?.age ?? 28,
        bio: parent?.bio ?? '',
        photos: parent?.photo ? [parent.photo] : [],
        neighborhood: profile?.neighborhood ?? profile?.city ?? 'Mumbai',
      };
    }

    const mappedSeed: Match[] = ((seedMatches as Record<string, unknown>[]) ?? []).map((m) => {
      const seed = m.seed as Record<string, unknown>;
      return {
        id: String(m.id),
        matchedAt: String(m.created_at),
        isSeed: true,
        dog: {
          id: String(seed.id),
          name: String(seed.name),
          breed: String(seed.breed),
          age: Number(seed.age),
          size: seed.size as DogProfile['size'],
          energy: seed.energy as DogProfile['energy'],
          trainingLevel: (seed.training_level as TrainingLevel | undefined) ?? undefined,
          bio: String(seed.bio ?? ''),
          photos: (seed.photos as string[]) ?? [],
          traits: (seed.traits as string[]) ?? [],
          purposes: (seed.purposes as MeetPurpose[]) ?? [],
          distanceKm: Number(seed.distance_km ?? 2),
          isSeed: true,
          owner: {
            name: String(seed.owner_name),
            age: Number(seed.owner_age),
            bio: String(seed.owner_bio ?? ''),
            photos: seed.owner_photo ? [String(seed.owner_photo)] : [],
            neighborhood: String(seed.neighborhood),
          },
        },
      };
    });

    return [...mappedReal, ...mappedSeed].sort((a, b) => b.matchedAt.localeCompare(a.matchedAt));
  },

  async getMessages(matchId: string, isSeed = false): Promise<ChatMessage[]> {
    if (!supabase) return [];
    if (isSeed) {
      const { data } = await supabase
        .from('seed_messages')
        .select('*')
        .eq('seed_match_id', matchId)
        .order('created_at', { ascending: true });
      return ((data as Record<string, unknown>[]) ?? []).map((m) => ({
        id: String(m.id),
        matchId,
        sender: m.sender as 'me' | 'them',
        text: String(m.text),
        timestamp: String(m.created_at),
      }));
    }

    const user = await loadSupabaseUser();
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('match_id', matchId)
      .order('created_at', { ascending: true });
    return ((data as Record<string, unknown>[]) ?? []).map((m) => ({
      id: String(m.id),
      matchId,
      sender: m.sender_id === user?.id ? 'me' : 'them',
      text: String(m.text),
      timestamp: String(m.created_at),
    }));
  },

  async sendMessage(matchId: string, text: string, isSeed = false): Promise<ChatMessage> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await loadSupabaseUser();
    if (!user?.id) throw new Error('Not signed in');

    if (isSeed) {
      const { data, error } = await supabase
        .from('seed_messages')
        .insert({ seed_match_id: matchId, sender: 'me', text })
        .select('*')
        .single();
      if (error) throw error;
      await this.track('chat_message_sent', { matchId, seed: true });

      // Auto-reply for seed
      setTimeout(async () => {
        const replies = [
          'Saturday morning at the park sounds perfect!',
          'How about 10am at Juhu Beach?',
          'I can bring treats — what does your pup like?',
        ];
        await supabase!.from('seed_messages').insert({
          seed_match_id: matchId,
          sender: 'them',
          text: replies[Math.floor(Math.random() * replies.length)],
        });
        window.dispatchEvent(new CustomEvent('boop-demo-message', { detail: { matchId } }));
      }, 1400);

      return {
        id: data.id,
        matchId,
        sender: 'me',
        text,
        timestamp: data.created_at,
      };
    }

    const { data, error } = await supabase
      .from('messages')
      .insert({ match_id: matchId, sender_id: user.id, text })
      .select('*')
      .single();
    if (error) throw error;
    await this.track('chat_message_sent', { matchId });

    // Notify other participant
    const { data: match } = await supabase.from('matches').select('*').eq('id', matchId).single();
    if (match) {
      const other = match.user_a_id === user.id ? match.user_b_id : match.user_a_id;
      await supabase.from('notifications').insert({
        user_id: other,
        type: 'message',
        title: 'New message',
        body: text.slice(0, 80),
        data: { match_id: matchId },
      });
    }

    return {
      id: data.id,
      matchId,
      sender: 'me',
      text,
      timestamp: data.created_at,
    };
  },

  async getNotifications(): Promise<AppNotification[]> {
    if (!supabase) return [];
    const user = await loadSupabaseUser();
    if (!user?.id) return [];
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    return ((data as Record<string, unknown>[]) ?? []).map((n) => ({
      id: String(n.id),
      type: String(n.type),
      title: String(n.title),
      body: String(n.body ?? ''),
      data: (n.data as Record<string, unknown>) ?? {},
      readAt: (n.read_at as string | null) ?? null,
      createdAt: String(n.created_at),
    }));
  },

  async markNotificationsRead() {
    if (!supabase) return;
    const user = await loadSupabaseUser();
    if (!user?.id) return;
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .is('read_at', null);
  },

  async report(reportedId: string, reason: string, details?: string, matchId?: string) {
    if (!supabase) return;
    const user = await loadSupabaseUser();
    if (!user?.id) throw new Error('Not signed in');
    const { error } = await supabase.from('reports').insert({
      reporter_id: user.id,
      reported_id: reportedId,
      reason,
      details: details ?? null,
      match_id: matchId ?? null,
    });
    if (error) throw error;
    await this.track('report_submitted', { reportedId, reason });
  },

  async block(blockedId: string) {
    if (!supabase) return;
    const user = await loadSupabaseUser();
    if (!user?.id) throw new Error('Not signed in');
    const { error } = await supabase.from('blocks').upsert({
      blocker_id: user.id,
      blocked_id: blockedId,
    });
    if (error) throw error;
    await this.track('user_blocked', { blockedId });
  },

  async unmatch(matchId: string, isSeed = false) {
    if (!supabase) return;
    const user = await loadSupabaseUser();
    if (!user?.id) throw new Error('Not signed in');
    if (isSeed) {
      await supabase
        .from('seed_matches')
        .update({ unmatched_at: new Date().toISOString() })
        .eq('id', matchId);
      return;
    }
    await supabase
      .from('matches')
      .update({ unmatched_at: new Date().toISOString(), unmatched_by: user.id })
      .eq('id', matchId);
  },

  async track(eventName: string, properties: Record<string, unknown> = {}) {
    if (!supabase) return;
    const user = await loadSupabaseUser();
    await supabase.from('analytics_events').insert({
      user_id: user?.id ?? null,
      event_name: eventName,
      properties,
    });
  },

  async adminStats(): Promise<AdminStats> {
    if (!supabase) throw new Error('Supabase not configured');
    const since7d = daysAgoIso(7);
    const since30d = daysAgoIso(30);

    const [
      profilesRes,
      matchesRes,
      seedMatchesRes,
      messagesRes,
      seedMessagesRes,
      reportsRes,
      blocksRes,
      petsRes,
      swipesRes,
      eventsRes,
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, status, onboarding_step, neighborhood, created_at')
        .or('is_seed.is.null,is_seed.eq.false')
        .order('created_at', { ascending: false })
        .limit(5000),
      supabase.from('matches').select('id, created_at, unmatched_at').is('unmatched_at', null).limit(5000),
      supabase.from('seed_matches').select('id, created_at, unmatched_at').is('unmatched_at', null).limit(5000),
      supabase.from('messages').select('id, match_id, created_at').limit(8000),
      supabase.from('seed_messages').select('id, seed_match_id, created_at').limit(8000),
      supabase.from('reports').select('id, status').limit(2000),
      supabase.from('blocks').select('id', { count: 'exact', head: true }),
      supabase.from('pets').select('id', { count: 'exact', head: true }),
      supabase.from('swipes').select('id, action, created_at').limit(8000),
      supabase
        .from('analytics_events')
        .select('event_name, user_id, created_at')
        .gte('created_at', since7d)
        .limit(8000),
    ]);

    const profiles = profilesRes.data ?? [];
    const matches = matchesRes.data ?? [];
    const seedMatches = seedMatchesRes.data ?? [];
    const messages = messagesRes.data ?? [];
    const seedMessages = seedMessagesRes.data ?? [];
    const reports = reportsRes.data ?? [];
    const swipes = swipesRes.data ?? [];
    const events = eventsRes.data ?? [];

    const activeMatches = [...matches, ...seedMatches];
    const realChatIds = new Set(messages.map((m) => m.match_id));
    const seedChatIds = new Set(seedMessages.map((m) => m.seed_match_id));
    const matchesWithChat =
      matches.filter((m) => realChatIds.has(m.id)).length +
      seedMatches.filter((m) => seedChatIds.has(m.id)).length;
    const totalMessages = messages.length + seedMessages.length;
    const likes = swipes.filter((s) => s.action === 'like' || s.action === 'superlike').length;
    const openReports = reports.filter((r) => r.status === 'open').length;
    const dauIds = new Set(events.map((e) => e.user_id).filter(Boolean) as string[]);
    const eventCount = (name: string) => events.filter((e) => e.event_name === name).length;

    return finalizeAdminStats({
      users: profiles.length,
      activeUsers: profiles.filter((u) => u.status === 'active').length,
      suspendedUsers: profiles.filter((u) => u.status === 'suspended').length,
      bannedUsers: profiles.filter((u) => u.status === 'banned').length,
      newUsers7d: profiles.filter((u) => u.created_at >= since7d).length,
      newUsers30d: profiles.filter((u) => u.created_at >= since30d).length,
      onboarding: countByOnboarding(profiles.map((u) => u.onboarding_step as OnboardingStep)),
      onboardingCompletionRate: pct(
        profiles.filter((u) => u.onboarding_step === 'done').length,
        profiles.length
      ),
      matches: activeMatches.length,
      matches7d: activeMatches.filter((m) => m.created_at >= since7d).length,
      realMatches: matches.length,
      seedMatches: seedMatches.length,
      messages: totalMessages,
      messages7d:
        messages.filter((m) => m.created_at >= since7d).length +
        seedMessages.filter((m) => m.created_at >= since7d).length,
      matchesWithChat,
      chatActivationRate: pct(matchesWithChat, activeMatches.length),
      avgMessagesPerMatch:
        activeMatches.length === 0 ? 0 : Math.round((totalMessages / activeMatches.length) * 10) / 10,
      swipes: swipes.length,
      likes,
      passes: swipes.filter((s) => s.action === 'pass').length,
      superlikes: swipes.filter((s) => s.action === 'superlike').length,
      saves: swipes.filter((s) => s.action === 'save').length,
      likeToMatchRate: pct(activeMatches.length, likes),
      openReports,
      resolvedReports: reports.filter((r) => r.status === 'resolved').length,
      dismissedReports: reports.filter((r) => r.status === 'dismissed').length,
      blocks: blocksRes.count ?? 0,
      reportRatePer1k:
        profiles.length === 0 ? 0 : Math.round((openReports / profiles.length) * 1000 * 10) / 10,
      pets: petsRes.count ?? 0,
      neighborhoods: neighborhoodBreakdown(profiles.map((u) => u.neighborhood)),
      dau7d: dauIds.size,
      events7d: events.length,
      funnel7d: {
        otpRequested: eventCount('otp_requested'),
        otpVerified: eventCount('otp_verified'),
        onboardingPet: eventCount('onboarding_pet_complete'),
        onboardingParent: eventCount('onboarding_parent_complete'),
        onboardingPrefs: eventCount('onboarding_prefs_complete'),
        swipeLike: eventCount('swipe_like') + eventCount('super_like'),
        matchCreated: eventCount('match_created'),
        chatSent: eventCount('chat_message_sent'),
      },
      daily: buildDailySeries({
        signups: profiles.map((u) => u.created_at),
        matches: activeMatches.map((m) => m.created_at),
        messages: [...messages.map((m) => m.created_at), ...seedMessages.map((m) => m.created_at)],
        swipes: swipes.map((s) => s.created_at),
        activeEvents: events.map((e) => ({ at: e.created_at, userId: e.user_id })),
      }),
    });
  },

  async adminUsers(query = ''): Promise<AdminUserRow[]> {
    if (!supabase) return [];
    let q = supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100);
    if (query) q = q.or(`phone.ilike.%${query}%,neighborhood.ilike.%${query}%`);
    const { data } = await q;
    const rows: AdminUserRow[] = [];
    for (const p of data ?? []) {
      const [{ data: pet }, { data: parent }] = await Promise.all([
        supabase.from('pets').select('name').eq('owner_id', p.id).eq('is_primary', true).maybeSingle(),
        supabase.from('parent_details').select('name').eq('user_id', p.id).maybeSingle(),
      ]);
      rows.push({
        id: p.id,
        phone: p.phone,
        email: p.email,
        role: p.role,
        status: p.status,
        neighborhood: p.neighborhood,
        city: p.city,
        onboardingStep: p.onboarding_step,
        createdAt: p.created_at,
        petName: pet?.name,
        parentName: parent?.name,
      });
    }
    return rows;
  },

  async adminUpdateUser(userId: string, patch: Partial<{ status: UserStatus }>) {
    if (!supabase) return;
    const dbPatch: Record<string, unknown> = {};
    if (patch.status) dbPatch.status = patch.status;
    const { error } = await supabase.from('profiles').update(dbPatch).eq('id', userId);
    if (error) throw error;
    await this.track('admin_user_action', { target: userId, ...patch });
  },

  async adminDeleteUser(_userId: string) {
    throw new Error('Admin delete user is available in demo mode');
  },

  async adminListStaff(): Promise<AdminStaffRow[]> {
    return [];
  },

  async adminCreateStaff(_input: { phone: string; name?: string; password: string }): Promise<AdminStaffRow> {
    throw new Error('Staff admin management is available in demo mode');
  },

  async adminRemoveStaff(_adminId: string) {
    throw new Error('Staff admin management is available in demo mode');
  },

  async adminResetStaffPassword(_adminId: string, _password: string) {
    throw new Error('Staff admin management is available in demo mode');
  },

  async adminReports(): Promise<ReportRow[]> {
    if (!supabase) return [];
    const { data } = await supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    return ((data as Record<string, unknown>[]) ?? []).map((r) => ({
      id: String(r.id),
      reporterId: String(r.reporter_id),
      reportedId: String(r.reported_id),
      reason: String(r.reason),
      details: (r.details as string | null) ?? null,
      status: r.status as ReportRow['status'],
      createdAt: String(r.created_at),
    }));
  },

  async adminResolveReport(reportId: string, status: 'resolved' | 'dismissed') {
    if (!supabase) return;
    const user = await loadSupabaseUser();
    await supabase
      .from('reports')
      .update({
        status,
        resolved_by: user?.id,
        resolved_at: new Date().toISOString(),
      })
      .eq('id', reportId);
  },

  async uploadPhoto(file: File): Promise<string> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await loadSupabaseUser();
    if (!user?.id) throw new Error('Not signed in');

    try {
      const optimized = await optimizeImageForWeb(file);
      const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${optimized.extension}`;
      const { error } = await supabase.storage.from('pet-photos').upload(path, optimized.blob, {
        upsert: false,
        contentType: optimized.contentType,
        cacheControl: '3600',
      });
      if (error) throw error;
      await this.track('photo_upload_success', {
        originalBytes: optimized.originalBytes,
        compressedBytes: optimized.compressedBytes,
        width: optimized.width,
        height: optimized.height,
        contentType: optimized.contentType,
      });
      return storageRef(path);
    } catch (error) {
      const reason = friendlyPhotoError(error);
      await this.track('photo_upload_failed', { reason }).catch(() => undefined);
      throw new Error(reason);
    }
  },
};

const demoAdminApi = {
  ...demoApi,
  async loginAdmin(phone: string, password: string) {
    clearAdminDirectorySession();
    clearUserSessionToken();
    // Shared directory session is required so Users shows live signups from every device.
    try {
      await loginAdminDirectory(phone, password);
      const remote = await listRemoteAdmins();
      const normalized = `+91${phone.replace(/\D/g, '').slice(-10)}`;
      const match = remote?.find((a) => a.phone === normalized);
      const profile = await demoApi.claimStaffSession(phone, password, { name: match?.name ?? null });
      if (!hasAdminDirectorySession()) {
        throw new Error('Could not open the shared user directory. Try again.');
      }
      return profile;
    } catch (remoteError) {
      const message = remoteError instanceof Error ? remoteError.message : '';
      if (/invalid admin phone or password/i.test(message)) {
        throw remoteError instanceof Error ? remoteError : new Error(message);
      }
      console.error('Shared admin directory login unavailable, trying local staff list', remoteError);
    }

    const profile = await demoApi.loginAdmin(phone, password);
    try {
      await loginAdminDirectory(phone, password);
    } catch (error) {
      clearAdminDirectorySession();
      throw new Error(
        error instanceof Error
          ? `Signed in locally, but shared users are unavailable (${error.message}). Check your connection and try again.`
          : 'Signed in locally, but shared users are unavailable. Check your connection and try again.',
      );
    }
    return profile;
  },
  async requestOtp(phone: string) {
    return serverRequestOtp(phone);
  },
  async logout() {
    clearAdminDirectorySession();
    await serverLogout();
    return demoApi.logout();
  },
  async verifyOtp(phone: string, code: string) {
    clearAdminDirectorySession();
    const remote = await serverVerifyOtp(phone, code);
    return demoApi.applyServerProfile(remote, { setSession: true });
  },
  async savePet(data: Parameters<typeof demoApi.savePet>[0]) {
    const remote = await serverSavePet(data);
    return demoApi.applyServerProfile(remote, { setSession: true });
  },
  async saveParent(data: Parameters<typeof demoApi.saveParent>[0]) {
    const remote = await serverSaveParent(data);
    return demoApi.applyServerProfile(remote, { setSession: true });
  },
  async savePrefs(data: Parameters<typeof demoApi.savePrefs>[0]) {
    const remote = await serverSavePrefs(data);
    return demoApi.applyServerProfile(remote, { setSession: true });
  },
  async deleteAccount(reason: string, details?: string) {
    await serverDeleteAccount(reason, details);
    await demoApi.logout();
  },
  async getCurrentUser() {
    const local = await demoApi.getCurrentUser();
    if (local?.role === 'admin') return local;

    const remote = await serverGetMe();
    if (remote) {
      return demoApi.applyServerProfile(remote, { setSession: true });
    }

    // Stale browser-only parent session must not keep someone signed in.
    if (local) {
      await demoApi.logout();
    }
    return null;
  },
  async getFeed() {
    const me = await this.getCurrentUser();
    if (me?.phone && me.role !== 'admin') {
      try {
        const profiles = await serverListDiscover(me.phone);
        demoApi.importDiscoverProfiles(profiles as Record<string, unknown>[], me.id);
      } catch (error) {
        console.error('Could not load shared discover profiles', error);
      }
    }
    return demoApi.getFeed();
  },
  async getFilters() {
    const me = await serverGetMe();
    if (me?.prefs) return me.prefs;
    return demoApi.getFilters();
  },
  async setFilters(filters: Filters) {
    if (getUserSessionToken()) {
      const remote = await serverSavePrefs(filters);
      demoApi.applyServerProfile(remote, { setSession: true });
      return;
    }
    return demoApi.setFilters(filters);
  },
  async uploadPhoto(file: File) {
    const optimized = await optimizeImageForWeb(file);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error ?? new Error('Could not encode photo'));
      reader.readAsDataURL(optimized.blob);
    });
    if (!getUserSessionToken()) {
      // Still signed-in via admin/local shell — keep in-memory data URL.
      return demoApi.uploadPhoto(file);
    }
    try {
      return await serverUploadPhoto(dataUrl);
    } catch (error) {
      throw new Error(friendlyPhotoError(error));
    }
  },
  async adminUsers(query = '') {
    const remote = await requireAdminDirectory();
    const local = await demoApi.adminUsers(query);
    // Server directory is the source of truth for live parent accounts.
    return mergeAdminUsers(local, remote.accounts, query);
  },
  async adminDeletedUsers() {
    const remote = await requireAdminDirectory();
    const local = await demoApi.adminDeletedUsers();
    return mergeDeletedUsers(local, remote.deleted);
  },
  async adminUpdateUser(userId: string, patch: Partial<{ status: UserStatus }>) {
    const local = await demoApi.adminUsers();
    const remote = await requireAdminDirectory();
    const match =
      local.find((row) => row.id === userId) || remote.accounts.find((row) => row.id === userId) || null;
    if (!match) throw new Error('User not found');
    if (local.some((row) => row.id === userId)) {
      await demoApi.adminUpdateUser(userId, patch);
    }
    await updateAdminDirectory(match.phone, patch);
  },
  async adminDeleteUser(userId: string) {
    const local = await demoApi.adminUsers();
    const remote = await requireAdminDirectory();
    const match =
      local.find((row) => row.id === userId) ||
      remote.accounts.find((row) => row.id === userId) ||
      null;
    if (!match) throw new Error('User not found');
    if (local.some((row) => row.id === userId)) {
      await demoApi.adminDeleteUser(userId);
    }
    await deleteRemoteAccount(match.phone, 'Deleted by admin');
  },
  async adminListStaff() {
    const local = await demoApi.adminListStaff();
    const remote = await listRemoteAdmins();
    if (!remote) return local;
    const remotePhones = new Set(remote.map((a) => a.phone));
    for (const row of local) {
      if (!row.isPrimary && !remotePhones.has(row.phone)) {
        try {
          await demoApi.adminRemoveStaffByPhone(row.phone);
        } catch {
          /* ignore prune errors */
        }
      }
    }
    const pruned = await demoApi.adminListStaff();
    return mergeAdminStaff(pruned, remote);
  },
  async adminCreateStaff(input: { phone: string; name?: string; password: string }) {
    // Shared directory first so other devices can sign in immediately.
    try {
      await createRemoteAdmin(input);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (/already an admin|parent account|limit reached|required/i.test(message)) throw error;
      console.error('Could not sync new admin to shared directory', error);
    }
    return demoApi.adminCreateStaff(input);
  },
  async adminRemoveStaff(adminId: string) {
    const local = await demoApi.adminListStaff();
    const remote = (await listRemoteAdmins()) ?? [];
    const row =
      local.find((a) => a.id === adminId) ||
      remote.find((a) => a.id === adminId) ||
      mergeAdminStaff(local, remote).find((a) => a.id === adminId);
    if (!row) throw new Error('Admin not found');
    if (row.isPrimary) throw new Error('Cannot delete the primary admin');
    try {
      await demoApi.adminRemoveStaffByPhone(row.phone);
    } catch (error) {
      if (!(error instanceof Error && /not found|Cannot remove/i.test(error.message))) throw error;
    }
    try {
      await removeRemoteAdmin({ adminId: row.id, phone: row.phone });
    } catch (error) {
      console.error('Could not sync admin deletion', error);
    }
  },
  async adminResetStaffPassword(adminId: string, password: string) {
    const local = await demoApi.adminListStaff();
    const remote = (await listRemoteAdmins()) ?? [];
    const row =
      local.find((a) => a.id === adminId) ||
      remote.find((a) => a.id === adminId) ||
      mergeAdminStaff(local, remote).find((a) => a.id === adminId);
    if (!row) throw new Error('Admin not found');
    await demoApi.adminResetStaffPasswordByPhone(row.phone, password);
    try {
      await resetRemoteAdminPassword({ adminId: row.id, phone: row.phone, password });
    } catch (error) {
      console.error('Could not sync admin password reset', error);
    }
  },
};

export const api = isDemoMode ? demoAdminApi : supabaseApi;

export { isDemoMode };

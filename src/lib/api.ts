import type { ChatMessage, DogProfile, Match, UserProfile } from '../types';

export type ApiUser = UserProfile & {
  id: string;
  email: string;
  createdAt?: string;
  lastActiveAt?: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error || `Request failed (${response.status})`);
  }
  return payload as T;
}

export function signup(email: string, name: string) {
  return request<{ user: ApiUser; existing: boolean }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, name }),
  });
}

export function login(email: string) {
  return request<{ user: ApiUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function updateUser(userId: string, profile: Partial<UserProfile>) {
  return request<{ user: ApiUser }>(`/api/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(profile),
  });
}

export function fetchUserState(userId: string) {
  return request<{
    matches: Match[];
    chats: Record<string, ChatMessage[]>;
    swipedIds: string[];
  }>(`/api/users/${userId}/matches`);
}

export function recordSwipe(userId: string, dog: DogProfile, liked: boolean) {
  return request<{
    isMatch: boolean;
    match?: Match;
    welcomeMessage?: ChatMessage;
  }>('/api/swipes', {
    method: 'POST',
    body: JSON.stringify({ userId, dog, liked }),
  });
}

export function sendMatchMessage(matchId: string, userId: string, text: string) {
  return request<{ message: ChatMessage; reply: ChatMessage }>(`/api/matches/${matchId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ userId, text }),
  });
}

export function trackEvent(name: string, userId?: string | null, properties: Record<string, unknown> = {}) {
  return request<{ ok: boolean }>('/api/events', {
    method: 'POST',
    body: JSON.stringify({ name, userId: userId || null, properties }),
  }).catch(() => ({ ok: false }));
}

export function fetchSetupStatus() {
  return request<{
    ready: boolean;
    database: 'postgres' | 'pglite' | 'missing';
    adminReady: boolean;
    message: string;
  }>('/api/setup');
}

export function adminLogin(username: string, password: string) {
  return request<{ token: string; username: string; name: string }>('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function adminLogout(token: string) {
  return request<{ ok: boolean }>('/api/admin/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => ({ ok: false }));
}

export function adminOverview(token: string) {
  return request<{
    northStar: {
      key: string;
      label: string;
      value: number;
      unit: string;
      detail: string;
      why: string;
    };
    metrics: {
      totalUsers: number;
      activeUsers7d: number;
      signups7d: number;
      totalMatches: number;
      matches7d: number;
      totalSwipes: number;
      totalLikes: number;
      likes7d: number;
      matchRate: number;
      matchRate7d: number;
      messagesSent: number;
    };
    signupsByDay: Array<{ day: string; count: number }>;
    topNeighborhoods: Array<{ neighborhood: string; count: number }>;
    recentEvents: Array<{ id: string; user_id: string | null; name: string; created_at: string }>;
  }>('/api/admin/overview', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function adminUsers(token: string) {
  return request<{
    users: Array<
      ApiUser & {
        matchCount: number;
        swipeCount: number;
      }
    >;
  }>('/api/admin/users', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function adminMatches(token: string) {
  return request<{
    matches: Array<{
      id: string;
      matchedAt: string;
      userName: string;
      userEmail: string;
      dogName: string;
      dogBreed: string | null;
      dogPhoto: string | null;
      ownerName: string | null;
      neighborhood: string | null;
      messageCount: number;
    }>;
  }>('/api/admin/matches', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

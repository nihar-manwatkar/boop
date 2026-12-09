import type { AdminStats, AdminNeighborhoodStat, AdminDailyPoint, OnboardingStep } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysAgoIso(days: number, from = Date.now()): string {
  return new Date(from - days * DAY_MS).toISOString();
}

export function startOfUtcDay(isoOrMs: string | number): string {
  const d = new Date(typeof isoOrMs === 'number' ? isoOrMs : isoOrMs);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString().slice(0, 10);
}

export function lastNDayKeys(n: number, from = Date.now()): string[] {
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    keys.push(startOfUtcDay(from - i * DAY_MS));
  }
  return keys;
}

export function pct(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

export function countByOnboarding(steps: OnboardingStep[]): AdminStats['onboarding'] {
  const onboarding = { pet: 0, parent: 0, prefs: 0, done: 0 };
  for (const step of steps) {
    if (step in onboarding) onboarding[step as keyof typeof onboarding] += 1;
  }
  return onboarding;
}

export function neighborhoodBreakdown(
  neighborhoods: Array<string | null | undefined>,
  limit = 8
): AdminNeighborhoodStat[] {
  const counts = new Map<string, number>();
  for (const raw of neighborhoods) {
    const name = (raw || 'Unspecified').trim() || 'Unspecified';
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export function emptyDailySeries(n = 7): AdminDailyPoint[] {
  return lastNDayKeys(n).map((date) => ({
    date,
    signups: 0,
    matches: 0,
    messages: 0,
    swipes: 0,
    activeUsers: 0,
  }));
}

export function buildDailySeries(input: {
  signups: string[];
  matches: string[];
  messages: string[];
  swipes: string[];
  activeEvents: Array<{ at: string; userId?: string | null }>;
  days?: number;
}): AdminDailyPoint[] {
  const days = input.days ?? 7;
  const keys = lastNDayKeys(days);
  const map = new Map(keys.map((date) => [date, { date, signups: 0, matches: 0, messages: 0, swipes: 0, activeUsers: 0 }]));
  const actives = new Map<string, Set<string>>();

  const bump = (list: string[], field: 'signups' | 'matches' | 'messages' | 'swipes') => {
    for (const at of list) {
      const key = startOfUtcDay(at);
      const row = map.get(key);
      if (row) row[field] += 1;
    }
  };

  bump(input.signups, 'signups');
  bump(input.matches, 'matches');
  bump(input.messages, 'messages');
  bump(input.swipes, 'swipes');

  for (const ev of input.activeEvents) {
    if (!ev.userId) continue;
    const key = startOfUtcDay(ev.at);
    if (!map.has(key)) continue;
    if (!actives.has(key)) actives.set(key, new Set());
    actives.get(key)!.add(ev.userId);
  }

  for (const [key, set] of actives) {
    const row = map.get(key);
    if (row) row.activeUsers = set.size;
  }

  return keys.map((k) => map.get(k)!);
}

/** 0–100 composite: completion, chat activation, safety, activity, match quality. */
export function computeHealthScore(stats: Omit<AdminStats, 'healthScore' | 'healthLabel' | 'generatedAt'>): {
  healthScore: number;
  healthLabel: AdminStats['healthLabel'];
} {
  const completion = Math.min(100, stats.onboardingCompletionRate);
  const chat = Math.min(100, stats.chatActivationRate);
  const safety =
    stats.users === 0
      ? 100
      : Math.max(0, 100 - Math.min(100, stats.openReports * 18 + stats.bannedUsers * 8 + stats.suspendedUsers * 4));
  const activity = stats.users === 0 ? 0 : Math.min(100, pct(stats.dau7d, Math.max(1, stats.activeUsers)) * 1.2);
  const matchQuality = Math.min(100, stats.likeToMatchRate * 4);

  const healthScore = Math.round(
    completion * 0.25 + chat * 0.25 + safety * 0.2 + activity * 0.15 + matchQuality * 0.15
  );

  let healthLabel: AdminStats['healthLabel'] = 'Critical';
  if (healthScore >= 80) healthLabel = 'Strong';
  else if (healthScore >= 60) healthLabel = 'Stable';
  else if (healthScore >= 40) healthLabel = 'Watch';

  return { healthScore, healthLabel };
}

export function finalizeAdminStats(
  partial: Omit<AdminStats, 'healthScore' | 'healthLabel' | 'generatedAt'> & { generatedAt?: string }
): AdminStats {
  const { healthScore, healthLabel } = computeHealthScore(partial);
  return {
    ...partial,
    generatedAt: partial.generatedAt ?? new Date().toISOString(),
    healthScore,
    healthLabel,
  };
}

export function countEvents(
  events: Array<{ eventName: string; createdAt: string }>,
  name: string,
  sinceIso?: string
): number {
  return events.filter((e) => e.eventName === name && (!sinceIso || e.createdAt >= sinceIso)).length;
}

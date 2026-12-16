import { demoApi } from './demoStore';
import type { AdminStaffRow, AdminUserRow, DeletedAccountRow, UserStatus } from '../types';

const TOKEN_KEY = 'boop-admin-directory-token';

interface DirectoryList {
  accounts: AdminUserRow[];
  deleted: DeletedAccountRow[];
  admins: AdminStaffRow[];
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
    throw new Error(typeof data.error === 'string' ? data.error : 'Could not reach the account directory');
  }
  return data;
}

/** Push local parent accounts into the shared directory (Mantle via /api/directory). */
export async function lookupRemoteAccount(phone: string) {
  const data = await post({ action: 'lookup-account', phone });
  const account = data.account;
  if (!account || typeof account !== 'object') return null;
  return account as {
    id: string;
    phone: string;
    onboardingStep?: string;
    parentName?: string;
    petName?: string;
    profile?: Record<string, unknown>;
    status?: string;
  };
}

export async function syncAdminDirectory(options?: { critical?: boolean; attempts?: number }) {
  const attempts = options?.attempts ?? (options?.critical ? 3 : 2);
  const snapshot = await demoApi.directorySnapshot();
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      await post({ action: 'sync', ...snapshot });
      return true;
    } catch (error) {
      lastError = error;
      if (i < attempts - 1) await sleep(250 * (i + 1));
    }
  }
  console.error('Could not share account updates with admin', lastError);
  if (options?.critical) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Could not save this account to the shared directory. Check your connection and try again.');
  }
  return false;
}

export function hasAdminDirectorySession() {
  return Boolean(sessionStorage.getItem(TOKEN_KEY));
}

export function clearAdminDirectorySession() {
  sessionStorage.removeItem(TOKEN_KEY);
}

export async function loginAdminDirectory(phone: string, password: string) {
  const data = await post({ action: 'admin-login', phone, password });
  if (typeof data.token !== 'string' || !data.token) {
    throw new Error('Could not open the shared admin directory');
  }
  sessionStorage.setItem(TOKEN_KEY, data.token);
}

export async function readAdminDirectory(): Promise<DirectoryList | null> {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  const data = await post({ action: 'list' }, token);
  return {
    accounts: Array.isArray(data.accounts) ? (data.accounts as AdminUserRow[]) : [],
    deleted: Array.isArray(data.deleted) ? (data.deleted as DeletedAccountRow[]) : [],
    admins: Array.isArray(data.admins) ? (data.admins as AdminStaffRow[]) : [],
  };
}

/** Shared directory is required for live admin user lists. */
export async function requireAdminDirectory(): Promise<DirectoryList> {
  if (!hasAdminDirectorySession()) {
    throw new Error('Shared user directory session expired. Log out of admin and sign in again.');
  }
  try {
    const remote = await readAdminDirectory();
    if (!remote) throw new Error('Could not load shared users');
    return remote;
  } catch (error) {
    clearAdminDirectorySession();
    throw new Error(
      error instanceof Error
        ? `${error.message}. Log out of admin and sign in again.`
        : 'Could not load shared users. Log out of admin and sign in again.',
    );
  }
}

export async function updateAdminDirectory(
  phone: string | null | undefined,
  patch: Partial<{ status: UserStatus }>,
) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token || !phone) return;
  await post({ action: 'update', phone, patch }, token);
}

export async function deleteRemoteAccount(phone: string | null | undefined, reason = 'Deleted by admin') {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token || !phone) return;
  await post({ action: 'delete-account', phone, reason }, token);
}

export async function listRemoteAdmins(): Promise<AdminStaffRow[] | null> {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  try {
    const data = await post({ action: 'list-admins' }, token);
    return Array.isArray(data.admins) ? (data.admins as AdminStaffRow[]) : [];
  } catch (error) {
    console.error('Could not load staff admins', error);
    return null;
  }
}

export async function createRemoteAdmin(input: { phone: string; name?: string; password: string }) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) throw new Error('Sign in again to add an admin.');
  const data = await post({ action: 'create-admin', ...input }, token);
  return data.admin as AdminStaffRow;
}

export async function removeRemoteAdmin(input: { adminId: string; phone: string }) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) throw new Error('Sign in again to remove an admin.');
  await post({ action: 'remove-admin', ...input }, token);
}

export async function resetRemoteAdminPassword(input: { adminId: string; phone: string; password: string }) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) throw new Error('Sign in again to reset a password.');
  await post({ action: 'reset-admin-password', ...input }, token);
}

export function mergeAdminUsers(local: AdminUserRow[], remote: AdminUserRow[], query = '') {
  const byPhone = new Map<string, AdminUserRow>();
  // Remote (shared directory) is the source of truth for live signups.
  for (const row of remote) {
    if (row.phone) byPhone.set(row.phone, { ...row, role: 'user' });
  }
  for (const row of local) {
    if (!row.phone) continue;
    const shared = byPhone.get(row.phone);
    if (!shared) {
      byPhone.set(row.phone, row);
      continue;
    }
    byPhone.set(row.phone, {
      ...shared,
      ...row,
      role: 'user',
      // Prefer whichever side has real profile names filled in.
      parentName: row.parentName || shared.parentName,
      petName: row.petName || shared.petName,
      neighborhood: row.neighborhood || shared.neighborhood,
      onboardingStep:
        row.onboardingStep === 'done' || shared.onboardingStep === 'done'
          ? 'done'
          : row.onboardingStep || shared.onboardingStep,
      createdAt: row.createdAt <= shared.createdAt ? row.createdAt : shared.createdAt,
    });
  }
  const q = query.toLowerCase();
  return [...byPhone.values()]
    .filter(
      (u) =>
        !q ||
        (u.phone ?? '').includes(q) ||
        u.parentName?.toLowerCase().includes(q) ||
        u.petName?.toLowerCase().includes(q),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function mergeAdminStaff(local: AdminStaffRow[], remote: AdminStaffRow[]) {
  const byPhone = new Map<string, AdminStaffRow>();
  for (const row of [...remote, ...local]) byPhone.set(row.phone, row);
  return [...byPhone.values()].sort(
    (a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)) || a.createdAt.localeCompare(b.createdAt),
  );
}

export function mergeDeletedUsers(local: DeletedAccountRow[], remote: DeletedAccountRow[]) {
  const byKey = new Map<string, DeletedAccountRow>();
  for (const row of [...remote, ...local]) {
    const key = row.phone || row.id;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, row);
      continue;
    }
    byKey.set(key, {
      ...(row.deletedAt >= prev.deletedAt ? row : prev),
      parentName: row.parentName || prev.parentName,
      petName: row.petName || prev.petName,
      email: row.email || prev.email,
      reason: row.reason || prev.reason,
      details: row.details || prev.details,
    });
  }
  return [...byKey.values()].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

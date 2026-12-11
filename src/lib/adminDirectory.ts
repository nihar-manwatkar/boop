import { demoApi } from './demoStore';
import type { AdminUserRow, DeletedAccountRow, UserRole, UserStatus } from '../types';

const TOKEN_KEY = 'boop-admin-directory-token';

interface DirectoryList {
  accounts: AdminUserRow[];
  deleted: DeletedAccountRow[];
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

export async function syncAdminDirectory() {
  try {
    const snapshot = await demoApi.directorySnapshot();
    await post({ action: 'sync', ...snapshot });
  } catch (error) {
    console.error('Could not share account updates with admin', error);
  }
}

export async function loginAdminDirectory(phone: string, password: string) {
  const data = await post({ action: 'admin-login', phone, password });
  if (typeof data.token === 'string') sessionStorage.setItem(TOKEN_KEY, data.token);
}

export async function readAdminDirectory(): Promise<DirectoryList | null> {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  try {
    const data = await post({ action: 'list' }, token);
    return {
      accounts: Array.isArray(data.accounts) ? (data.accounts as AdminUserRow[]) : [],
      deleted: Array.isArray(data.deleted) ? (data.deleted as DeletedAccountRow[]) : [],
    };
  } catch (error) {
    console.error('Could not load the shared admin directory', error);
    return null;
  }
}

export async function updateAdminDirectory(
  phone: string | null | undefined,
  patch: Partial<{ status: UserStatus; role: UserRole; isVerified: boolean }>,
) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token || !phone) return;
  await post({ action: 'update', phone, patch }, token);
}

export function mergeAdminUsers(local: AdminUserRow[], remote: AdminUserRow[], query = '') {
  const byPhone = new Map<string, AdminUserRow>();
  for (const row of remote) {
    if (row.phone) byPhone.set(row.phone, row);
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
      parentName: row.parentName || shared.parentName,
      petName: row.petName || shared.petName,
      neighborhood: row.neighborhood || shared.neighborhood,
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

export function mergeDeletedUsers(local: DeletedAccountRow[], remote: DeletedAccountRow[]) {
  const byId = new Map<string, DeletedAccountRow>();
  for (const row of [...remote, ...local]) byId.set(row.id, row);
  return [...byId.values()].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

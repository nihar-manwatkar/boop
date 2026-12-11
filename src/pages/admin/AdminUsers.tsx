import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import type { AdminUserRow, UserStatus } from '../../types';

export default function AdminUsers() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const queryRef = useRef(query);
  queryRef.current = query;

  const load = async (q = queryRef.current) => {
    try {
      setUsers(await api.adminUsers(q));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load users');
    }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 10000);
    return () => window.clearInterval(timer);
    // Refresh keeps newly signed-up testers visible without reopening the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = async (id: string, patch: Parameters<typeof api.adminUpdateUser>[1]) => {
    setBusyId(id);
    try {
      await api.adminUpdateUser(id, patch);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  const summary = {
    total: users.length,
    active: users.filter((u) => u.status === 'active').length,
    suspended: users.filter((u) => u.status === 'suspended').length,
    banned: users.filter((u) => u.status === 'banned').length,
    verified: users.filter((u) => u.isVerified).length,
    incomplete: users.filter((u) => u.onboardingStep !== 'done').length,
  };

  return (
    <div>
      <h1>Users</h1>
      <p className="admin-sub">Search, verify, suspend, or ban accounts.</p>
      {error && <div className="error-banner">{error}</div>}

      <div className="admin-inline-stats" style={{ marginBottom: 16, borderTop: 'none', paddingTop: 0 }}>
        <span>
          Shown: <strong>{summary.total}</strong>
        </span>
        <span>
          Active: <strong>{summary.active}</strong>
        </span>
        <span>
          Verified: <strong>{summary.verified}</strong>
        </span>
        <span>
          Incomplete onboarding: <strong>{summary.incomplete}</strong>
        </span>
        <span>
          Suspended: <strong>{summary.suspended}</strong>
        </span>
        <span>
          Banned: <strong>{summary.banned}</strong>
        </span>
      </div>

      <div className="admin-toolbar">
        <input
          className="form-input"
          placeholder="Search phone, pet, or parent name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && load()}
        />
        <button className="btn btn-primary" onClick={() => load()}>
          Search
        </button>
        <button className="btn btn-secondary" onClick={() => load()}>
          Refresh
        </button>
      </div>

      {users.length === 0 && <p className="muted">No users match this search.</p>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Parent / Pet</th>
              <th>Phone</th>
              <th>Status</th>
              <th>Role</th>
              <th>Onboarding</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <strong>{u.parentName || '—'}</strong>
                  <div className="muted">{u.petName || 'No pet'} · {u.neighborhood || u.city}</div>
                  {u.isVerified && <span className="badge-verified">Verified</span>}
                </td>
                <td>
                  {u.phone || '—'}
                  <div className="muted">
                    {new Date(u.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </div>
                </td>
                <td>
                  <span className={`status-pill status-${u.status}`}>{u.status}</span>
                </td>
                <td>{u.role}</td>
                <td>{u.onboardingStep}</td>
                <td className="admin-actions">
                  <button
                    className="btn btn-ghost"
                    disabled={busyId === u.id}
                    onClick={() => update(u.id, { isVerified: !u.isVerified })}
                  >
                    {u.isVerified ? 'Unverify' : 'Verify'}
                  </button>
                  {u.status === 'active' ? (
                    <button
                      className="btn btn-ghost"
                      disabled={busyId === u.id}
                      onClick={() => update(u.id, { status: 'suspended' as UserStatus })}
                    >
                      Suspend
                    </button>
                  ) : (
                    <button
                      className="btn btn-ghost"
                      disabled={busyId === u.id}
                      onClick={() => update(u.id, { status: 'active' as UserStatus })}
                    >
                      Restore
                    </button>
                  )}
                  <button
                    className="btn btn-ghost"
                    style={{ color: 'var(--pass)' }}
                    disabled={busyId === u.id || u.status === 'banned'}
                    onClick={() => update(u.id, { status: 'banned' as UserStatus })}
                  >
                    Ban
                  </button>
                  {u.role !== 'admin' && (
                    <button
                      className="btn btn-ghost"
                      disabled={busyId === u.id}
                      onClick={() => update(u.id, { role: 'admin' })}
                    >
                      Make admin
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

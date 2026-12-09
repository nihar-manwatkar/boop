import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { AdminUserRow, UserStatus } from '../../types';

export default function AdminUsers() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async (q = query) => {
    try {
      setUsers(await api.adminUsers(q));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load users');
    }
  };

  useEffect(() => {
    load();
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

  return (
    <div>
      <h1>Users</h1>
      <p className="admin-sub">Search, verify, suspend, or ban accounts.</p>
      {error && <div className="error-banner">{error}</div>}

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
      </div>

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
                <td>{u.phone || '—'}</td>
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

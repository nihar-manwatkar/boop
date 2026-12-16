import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { AdminStaffRow } from '../../types';

export default function AdminStaff() {
  const [admins, setAdmins] = useState<AdminStaffRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  const load = async () => {
    try {
      setAdmins(await api.adminListStaff());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load admins');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      await api.adminCreateStaff({ phone, name: name.trim() || undefined, password });
      setPhone('');
      setName('');
      setPassword('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create admin');
    } finally {
      setCreating(false);
    }
  };

  const remove = async (a: AdminStaffRow) => {
    if (a.isPrimary) {
      setError('Cannot delete the primary admin');
      return;
    }
    const label = a.name || a.phone;
    if (!window.confirm(`Delete admin ${label}? They will no longer be able to open /admin.`)) return;
    setBusyId(a.id);
    setError(null);
    try {
      await api.adminRemoveStaff(a.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete admin');
    } finally {
      setBusyId(null);
    }
  };

  const reset = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await api.adminResetStaffPassword(id, resetPassword);
      setResetId(null);
      setResetPassword('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <h1>Admins</h1>
      <p className="admin-sub">
        Staff who can open /admin directly. They are not Boop parent accounts and do not appear in Users.
      </p>
      {error && <div className="error-banner">{error}</div>}

      <section className="admin-section" style={{ marginBottom: 28 }}>
        <div className="admin-section-head">
          <h2>Add admin</h2>
          <p>Share the mobile number and password. They sign in at /admin — no app onboarding.</p>
        </div>
        <form className="admin-staff-form" onSubmit={create}>
          <div className="form-group">
            <label className="form-label">Name (optional)</label>
            <input
              className="form-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ops lead"
              maxLength={80}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Mobile number</label>
            <div className="phone-row">
              <span className="phone-prefix">+91</span>
              <input
                className="form-input"
                type="tel"
                inputMode="numeric"
                placeholder="10-digit number"
                value={phone}
                maxLength={10}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                required
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Password</label>
            <input
              className="form-input"
              type="password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={creating || phone.length !== 10}>
            {creating ? 'Adding…' : 'Add admin'}
          </button>
        </form>
      </section>

      <div className="admin-inline-stats" style={{ marginBottom: 16, borderTop: 'none', paddingTop: 0 }}>
        <span>
          Staff: <strong>{admins.length}</strong>
        </span>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>Added</th>
              <th>Password</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {admins.map((a) => (
              <tr key={a.id}>
                <td>
                  <strong>{a.name || '—'}</strong>
                  {a.isPrimary && <span className="status-pill status-active" style={{ marginLeft: 8 }}>Primary</span>}
                </td>
                <td>{a.phone}</td>
                <td className="muted">{new Date(a.createdAt).toLocaleString()}</td>
                <td>{a.hasPassword ? 'Set' : 'Not set yet'}</td>
                <td className="admin-actions">
                  {resetId === a.id ? (
                    <form
                      className="admin-inline-reset"
                      onSubmit={(e) => {
                        e.preventDefault();
                        reset(a.id);
                      }}
                    >
                      <input
                        className="form-input"
                        type="password"
                        placeholder="New password"
                        value={resetPassword}
                        onChange={(e) => setResetPassword(e.target.value)}
                        minLength={8}
                        required
                        autoFocus
                      />
                      <button className="btn btn-primary" type="submit" disabled={busyId === a.id}>
                        Save
                      </button>
                      <button
                        className="btn btn-ghost"
                        type="button"
                        onClick={() => {
                          setResetId(null);
                          setResetPassword('');
                        }}
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        className="btn btn-ghost"
                        disabled={busyId === a.id}
                        onClick={() => {
                          setResetId(a.id);
                          setResetPassword('');
                        }}
                      >
                        Reset password
                      </button>
                      {!a.isPrimary && (
                        <button
                          className="btn btn-ghost"
                          style={{ color: 'var(--pass)' }}
                          disabled={busyId === a.id}
                          onClick={() => remove(a)}
                        >
                          Delete
                        </button>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
            {admins.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  No staff admins yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

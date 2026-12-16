import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { DeletedAccountRow } from '../../types';

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
}

export default function AdminDeletedUsers() {
  const [rows, setRows] = useState<DeletedAccountRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .adminDeletedUsers()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load deleted users'));
  }, []);

  return (
    <div>
      <h1>Deleted users</h1>
      <p className="admin-sub">
        Accounts removed by parents or by an admin, with the reason recorded at delete time.
      </p>
      {error && <div className="error-banner">{error}</div>}

      <div className="admin-inline-stats" style={{ marginBottom: 16, borderTop: 'none', paddingTop: 0 }}>
        <span>
          Deleted: <strong>{rows.length}</strong>
        </span>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Parent / Pet</th>
              <th>Phone</th>
              <th>Reason</th>
              <th>Note</th>
              <th>Deleted</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  No deleted accounts yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.parentName || '—'}</strong>
                    <div className="muted">{row.petName || 'No pet'}</div>
                  </td>
                  <td>{row.phone || '—'}</td>
                  <td>{row.reason}</td>
                  <td>{row.details || '—'}</td>
                  <td>{formatWhen(row.deletedAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

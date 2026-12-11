import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { ReportRow } from '../../types';

export default function AdminReports() {
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setReports(await api.adminReports());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load reports');
    }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 12000);
    return () => window.clearInterval(timer);
  }, []);

  const resolve = async (id: string, status: 'resolved' | 'dismissed') => {
    await api.adminResolveReport(id, status);
    await load();
  };

  const open = reports.filter((r) => r.status === 'open').length;
  const resolved = reports.filter((r) => r.status === 'resolved').length;
  const dismissed = reports.filter((r) => r.status === 'dismissed').length;

  return (
    <div>
      <h1>Reports</h1>
      <p className="admin-sub">Moderation queue — resolve or dismiss. Open items are the park’s safety debt.</p>
      {error && <div className="error-banner">{error}</div>}

      <div className="admin-inline-stats" style={{ marginBottom: 16, borderTop: 'none', paddingTop: 0 }}>
        <span>
          Open: <strong>{open}</strong>
        </span>
        <span>
          Resolved: <strong>{resolved}</strong>
        </span>
        <span>
          Dismissed: <strong>{dismissed}</strong>
        </span>
      </div>

      {reports.length === 0 ? (
        <p className="muted">No reports yet. Nice and quiet.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Reason</th>
                <th>Reporter → Reported</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                  <td>
                    <strong>{r.reason}</strong>
                    {r.details && <div className="muted">{r.details}</div>}
                  </td>
                  <td className="muted">
                    {r.reporterId.slice(0, 8)}… → {r.reportedId.slice(0, 8)}…
                  </td>
                  <td>
                    <span className={`status-pill status-${r.status}`}>{r.status}</span>
                  </td>
                  <td className="admin-actions">
                    {r.status === 'open' && (
                      <>
                        <button className="btn btn-ghost" onClick={() => resolve(r.id, 'resolved')}>
                          Resolve
                        </button>
                        <button className="btn btn-ghost" onClick={() => resolve(r.id, 'dismissed')}>
                          Dismiss
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

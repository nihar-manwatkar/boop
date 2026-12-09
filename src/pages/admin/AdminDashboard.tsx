import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { adminLogout, adminMatches, adminOverview, adminUsers } from '../../lib/api';
import { clearAdminToken, getAdminToken } from './adminSession';

type Tab = 'overview' | 'users' | 'matches';

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const token = getAdminToken();
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof adminOverview>> | null>(null);
  const [users, setUsers] = useState<Awaited<ReturnType<typeof adminUsers>>['users']>([]);
  const [matches, setMatches] = useState<Awaited<ReturnType<typeof adminMatches>>['matches']>([]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [overviewData, usersData, matchesData] = await Promise.all([
          adminOverview(token),
          adminUsers(token),
          adminMatches(token),
        ]);
        if (cancelled) return;
        setOverview(overviewData);
        setUsers(usersData.users);
        setMatches(matchesData.matches);
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Could not load dashboard';
        setError(message);
        if (message.toLowerCase().includes('auth')) {
          clearAdminToken();
          navigate('/admin/login');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, navigate]);

  const maxSignup = useMemo(
    () => Math.max(1, ...(overview?.signupsByDay.map((d) => d.count) || [1])),
    [overview],
  );

  if (!token) return <Navigate to="/admin/login" replace />;

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div>
          <p className="admin-kicker">BOOP Ops</p>
          <h1>Business dashboard</h1>
        </div>
        <div className="admin-topbar-actions">
          <Link to="/" className="admin-link-btn">
            Open consumer app
          </Link>
          <button
            className="admin-link-btn ghost"
            onClick={() => {
              const current = getAdminToken();
              if (current) void adminLogout(current);
              clearAdminToken();
              navigate('/admin/login');
            }}
          >
            Sign out
          </button>
        </div>
      </header>

      <nav className="admin-tabs">
        {(
          [
            ['overview', 'Overview'],
            ['users', 'Users'],
            ['matches', 'Matches'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {loading && <p className="admin-status">Loading live business data…</p>}
      {error && <p className="admin-error">{error}</p>}

      {!loading && overview && tab === 'overview' && (
        <section className="admin-section">
          <div className="admin-north-star">
            <div>
              <p className="admin-kicker">North-star metric</p>
              <h2>{overview.northStar.label}</h2>
              <p className="admin-subtitle">{overview.northStar.why}</p>
              <p className="admin-muted">{overview.northStar.detail}</p>
            </div>
            <div className="admin-north-star-value">
              <strong>
                {overview.northStar.value}
                {overview.northStar.unit}
              </strong>
              <span>Last 7 days</span>
            </div>
          </div>

          <div className="admin-metric-grid">
            <article>
              <span>Total users</span>
              <strong>{overview.metrics.totalUsers}</strong>
            </article>
            <article>
              <span>Active (7d)</span>
              <strong>{overview.metrics.activeUsers7d}</strong>
            </article>
            <article>
              <span>Signups (7d)</span>
              <strong>{overview.metrics.signups7d}</strong>
            </article>
            <article>
              <span>Matches (7d)</span>
              <strong>{overview.metrics.matches7d}</strong>
            </article>
            <article>
              <span>All-time match rate</span>
              <strong>{overview.metrics.matchRate}%</strong>
            </article>
            <article>
              <span>Messages sent</span>
              <strong>{overview.metrics.messagesSent}</strong>
            </article>
          </div>

          <div className="admin-panels">
            <div className="admin-panel">
              <h2>Signups · last 14 days</h2>
              <div className="admin-bars">
                {overview.signupsByDay.map((row) => (
                  <div key={row.day} className="admin-bar-row">
                    <span>{row.day.slice(5)}</span>
                    <div className="admin-bar-track">
                      <div style={{ width: `${(row.count / maxSignup) * 100}%` }} />
                    </div>
                    <strong>{row.count}</strong>
                  </div>
                ))}
                {overview.signupsByDay.length === 0 && <p className="admin-muted">No signups yet.</p>}
              </div>
            </div>

            <div className="admin-panel">
              <h2>Top neighborhoods</h2>
              <ul className="admin-list">
                {overview.topNeighborhoods.map((row) => (
                  <li key={row.neighborhood}>
                    <span>{row.neighborhood}</span>
                    <strong>{row.count}</strong>
                  </li>
                ))}
              </ul>
            </div>

            <div className="admin-panel">
              <h2>Recent activity</h2>
              <ul className="admin-list compact">
                {overview.recentEvents.map((event) => (
                  <li key={event.id}>
                    <span>{event.name.replaceAll('_', ' ')}</span>
                    <em>{formatDate(event.created_at)}</em>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {!loading && tab === 'users' && (
        <section className="admin-section">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Owner</th>
                  <th>Dog</th>
                  <th>Neighborhood</th>
                  <th>Matches</th>
                  <th>Swipes</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="admin-primary">{user.owner.name || user.email}</div>
                      <div className="admin-muted">{user.email}</div>
                    </td>
                    <td>{user.dog.name || '—'}</td>
                    <td>{user.owner.neighborhood || '—'}</td>
                    <td>{user.matchCount}</td>
                    <td>{user.swipeCount}</td>
                    <td>{user.createdAt ? formatDate(user.createdAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!loading && tab === 'matches' && (
        <section className="admin-section">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Match</th>
                  <th>User</th>
                  <th>Neighborhood</th>
                  <th>Messages</th>
                  <th>Matched at</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((match) => (
                  <tr key={match.id}>
                    <td>
                      <div className="admin-match-cell">
                        {match.dogPhoto ? <img src={match.dogPhoto} alt={match.dogName} /> : null}
                        <div>
                          <div className="admin-primary">{match.dogName}</div>
                          <div className="admin-muted">
                            {match.dogBreed || 'Dog'} · with {match.ownerName || 'owner'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="admin-primary">{match.userName}</div>
                      <div className="admin-muted">{match.userEmail}</div>
                    </td>
                    <td>{match.neighborhood || '—'}</td>
                    <td>{match.messageCount}</td>
                    <td>{formatDate(match.matchedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

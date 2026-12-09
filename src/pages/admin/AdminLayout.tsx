import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import BoopLogo from '../../components/BoopLogo';
import AdminLogin from './AdminLogin';
import type { AdminStats } from '../../types';

/** Gate: dedicated admin login, or dashboard if already an admin. */
export function AdminGate() {
  const { user, ready, isLoggedIn } = useApp();
  if (!ready) return <div className="admin-loading">Loading…</div>;
  if (!isLoggedIn || user.role !== 'admin') return <AdminLogin />;
  return <AdminLayout />;
}

export default function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useApp();

  const tabs = [
    { path: '/admin', label: 'Overview', exact: true },
    { path: '/admin/users', label: 'Users' },
    { path: '/admin/reports', label: 'Reports' },
  ];

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <BoopLogo size={22} color="#FFBA00" /> BOOP Admin
        </div>
        <nav>
          {tabs.map((t) => {
            const active = t.exact ? location.pathname === t.path : location.pathname.startsWith(t.path);
            return (
              <Link key={t.path} to={t.path} className={`admin-nav-link ${active ? 'active' : ''}`}>
                {t.label}
              </Link>
            );
          })}
        </nav>
        <button
          className="btn btn-ghost"
          style={{ marginTop: 'auto', color: '#a8c0b2' }}
          onClick={async () => {
            await logout();
            navigate('/admin');
          }}
        >
          Log out
        </button>
      </aside>
      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}

export function AdminOverview() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .adminStats()
      .then(setStats)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, []);

  if (error) return <div className="error-banner">{error}</div>;
  if (!stats) return <p>Loading metrics…</p>;

  const cards = [
    { label: 'Users', value: stats.users },
    { label: 'Active', value: stats.activeUsers },
    { label: 'Matches', value: stats.matches },
    { label: 'Messages', value: stats.messages },
    { label: 'Open reports', value: stats.openReports },
  ];

  return (
    <div>
      <h1>Overview</h1>
      <p className="admin-sub">Mumbai density pulse — keep the park friendly.</p>
      <div className="admin-stat-grid">
        {cards.map((c) => (
          <div key={c.label} className="admin-stat">
            <div className="admin-stat-value">{c.value}</div>
            <div className="admin-stat-label">{c.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

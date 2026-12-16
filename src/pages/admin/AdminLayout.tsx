import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import BoopLogo from '../../components/BoopLogo';
import AdminLogin from './AdminLogin';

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
    { path: '/admin', label: 'Health', exact: true },
    { path: '/admin/users', label: 'Users' },
    { path: '/admin/admins', label: 'Admins' },
    { path: '/admin/deleted', label: 'Deleted users' },
    { path: '/admin/reports', label: 'Reports' },
  ];

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <BoopLogo size={22} variant="mark" color="#BF3F17" /> BOOP Admin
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

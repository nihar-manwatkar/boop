import { useNavigate, useLocation } from 'react-router-dom';
import { Flame, MessageCircle, User } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { matches } = useApp();

  const unreadTotal = matches.length;

  const tabs = [
    { path: '/discover', icon: Flame, label: 'Discover' },
    { path: '/matches', icon: MessageCircle, label: 'Chats', badge: unreadTotal > 0 ? unreadTotal : undefined },
    { path: '/profile', icon: User, label: 'Profile' },
  ];

  return (
    <div className="bottom-nav-wrap">
      <nav className="bottom-nav">
        {tabs.map(({ path, icon: Icon, label, badge }) => {
          const active = location.pathname === path || (path === '/matches' && location.pathname.startsWith('/chat'));
          return (
            <button
              key={path}
              className={`nav-item ${active ? 'active' : ''}`}
              onClick={() => navigate(path)}
              aria-label={label}
            >
              <span className="nav-icon">
                <Icon size={23} strokeWidth={active ? 2.25 : 1.75} />
              </span>
              {badge ? <span className="nav-badge">{badge}</span> : null}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

import { useNavigate, useLocation } from 'react-router-dom';
import { MessageCircle, User } from 'lucide-react';
import { useApp } from '../context/AppContext';

/** Minimal puppy face — matches Lucide stroke icons in the bottom nav. */
function PuppyFace({
  size = 24,
  strokeWidth = 2,
  className,
}: {
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* ears */}
      <path d="M7.5 9.5c-1.8-2.8.2-5.2 2.4-3.6" />
      <path d="M16.5 9.5c1.8-2.8-.2-5.2-2.4-3.6" />
      {/* face */}
      <circle cx="12" cy="13.2" r="6.2" />
      {/* eyes */}
      <circle cx="9.7" cy="12.4" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="14.3" cy="12.4" r="0.85" fill="currentColor" stroke="none" />
      {/* nose */}
      <path d="M12 14.1c-.55 0-1 .35-1 .8 0 .55.45.7 1 .7s1-.15 1-.7c0-.45-.45-.8-1-.8z" fill="currentColor" stroke="none" />
      {/* smile */}
      <path d="M10.2 16.4c.9.9 2.7.9 3.6 0" />
    </svg>
  );
}

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { matches } = useApp();

  const unreadTotal = matches.length;

  const tabs = [
    { path: '/discover', icon: PuppyFace, label: 'Discover' },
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

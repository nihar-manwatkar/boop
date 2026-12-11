import { useNavigate } from 'react-router-dom';
import { Bell, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';
import BottomNav from '../components/BottomNav';
import { PURPOSE_LABELS } from '../data/purposes';
import PhotoImg from '../components/PhotoImg';
import { trainingLabel } from '../data/training';

export default function Profile() {
  const navigate = useNavigate();
  const { user, logout, notifications, markNotificationsRead, track } = useApp();

  const dog = user.dog;
  const owner = user.owner;
  const unread = notifications.filter((n) => !n.readAt).length;
  const trained = trainingLabel(dog.trainingLevel);

  return (
    <div className="app-shell">
      <div className="page setup-page">
        <div className="profile-top-row">
          <h2 className="page-title" style={{ margin: 0 }}>My Profile</h2>
          <button
            className="filter-btn"
            onClick={async () => {
              await markNotificationsRead();
              navigate('/notifications');
            }}
            aria-label="Notifications"
          >
            <Bell size={18} />
            {unread > 0 && <span className="notif-dot">{unread}</span>}
          </button>
        </div>

        <div className="profile-card">
          {dog.photos?.[0] && <PhotoImg className="profile-hero" src={dog.photos[0]} alt={dog.name || 'Your pup'} />}
          <div className="dog-profile-name">
            <h2>{dog.name || 'Your pup'}</h2>
            {dog.age ? <span>{dog.age}</span> : null}
          </div>
          <p className="dog-profile-meta">
            {[dog.breed, trained, owner.neighborhood || 'Mumbai'].filter(Boolean).join(' · ')}
          </p>
          {dog.bio && <p className="dog-profile-bio">{dog.bio}</p>}
          {dog.purposes && dog.purposes.length > 0 && (
            <div className="dog-profile-pills">
              {dog.purposes.map((p) => (
                <span key={p} className="pill">
                  {PURPOSE_LABELS[p]}
                </span>
              ))}
            </div>
          )}
          <div className="dog-profile-parent">
            {owner.photos?.[0] ? (
              <PhotoImg src={owner.photos[0]} alt={owner.name || 'You'} />
            ) : (
              <span className="dog-profile-parent-fallback">{owner.name?.slice(0, 1) || 'Y'}</span>
            )}
            <div>
              <h3>{owner.name || 'You'}</h3>
              <p className="dog-profile-parent-place">{owner.neighborhood || 'Mumbai'}</p>
              {owner.bio && <p>{owner.bio}</p>}
            </div>
          </div>
        </div>

        <button className="btn btn-outline" style={{ width: '100%', marginBottom: 12 }} onClick={() => navigate('/setup/pet')}>
          Edit Profile
        </button>

        {user.role === 'admin' && (
          <button
            className="btn btn-secondary"
            style={{ width: '100%', marginBottom: 12 }}
            onClick={() => {
              void track('admin_tools_open', { source: 'profile' });
              navigate('/admin');
            }}
          >
            <Shield size={16} style={{ marginRight: 8 }} /> Moderation tools
          </button>
        )}

        <button
          className="btn btn-ghost"
          style={{ width: '100%', marginBottom: 40, color: 'var(--pass)' }}
          onClick={async () => {
            await logout();
            navigate('/login');
          }}
        >
          Log Out
        </button>
      </div>
      <BottomNav />
    </div>
  );
}

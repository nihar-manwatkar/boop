import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Notifications() {
  const navigate = useNavigate();
  const { notifications, markNotificationsRead } = useApp();

  return (
    <div className="app-shell">
      <div className="page matches-page">
        <div className="profile-top-row">
          <button className="back-btn" onClick={() => navigate(-1)}>
            <ArrowLeft size={22} />
          </button>
          <h2 className="page-title" style={{ margin: 0, flex: 1 }}>Notifications</h2>
          <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={() => markNotificationsRead()}>
            Mark read
          </button>
        </div>

        {notifications.length === 0 ? (
          <div className="empty-state">
            <div className="emoji">🔔</div>
            <h3>All quiet</h3>
            <p>Likes, matches, and messages will show up here.</p>
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`match-item ${n.readAt ? '' : 'unread-notif'}`}
              onClick={() => {
                const matchId = n.data?.matchId || n.data?.match_id;
                if (matchId) navigate(`/chat/${matchId}`);
              }}
            >
              <div className="match-item-info">
                <h4>{n.title}</h4>
                <p>{n.body}</p>
                <p style={{ fontSize: 11, marginTop: 4 }}>{new Date(n.createdAt).toLocaleString()}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import BottomNav from '../components/BottomNav';
import type { Match } from '../types';
import PhotoImg from '../components/PhotoImg';

interface ChatPreview {
  lastMessage: string;
  unread: number;
}

export default function Matches() {
  const navigate = useNavigate();
  const { matches, getMessages, track, refreshMatches } = useApp();

  useEffect(() => {
    void refreshMatches();
  }, [refreshMatches]);
  const [previews, setPreviews] = useState<Record<string, ChatPreview>>({});

  useEffect(() => {
    let cancelled = false;

    async function loadPreviews() {
      const next: Record<string, ChatPreview> = {};
      await Promise.all(
        matches.map(async (match) => {
          const msgs = await getMessages(match.id, match.isSeed);
          const last = msgs[msgs.length - 1];
          const unreadFromThem = msgs.filter((m) => m.sender === 'them').length;
          next[match.id] = {
            lastMessage: last?.text ?? 'Say hi and plan a sniff!',
            unread: last?.sender === 'them' ? Math.min(unreadFromThem, 9) : msgs.length === 0 ? 1 : 0,
          };
        })
      );
      if (!cancelled) setPreviews(next);
    }

    if (matches.length > 0) loadPreviews();
    else setPreviews({});

    return () => {
      cancelled = true;
    };
  }, [matches, getMessages]);

  const openChat = (match: Match) => {
    void track('chats_row_tap', { matchId: match.id });
    navigate(`/chat/${match.id}`);
  };

  return (
    <div className="app-shell">
      <header className="chats-hero">
        <h2 className="page-title">Chats</h2>
        {matches.length > 0 ? (
          <div className="chats-avatars" onScroll={() => void track('chats_avatar_scroll')}>
            {matches.map((match) => (
              <button
                key={`avatar-${match.id}`}
                className="chat-avatar-item"
                onClick={() => openChat(match)}
                aria-label={match.dog.name}
              >
                <div className="chat-avatar-frame">
                  <PhotoImg src={match.dog.photos[0]} alt="" />
                  <span className="chat-avatar-active" />
                </div>
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <div className="chats-sheet">
        {matches.length === 0 ? (
          <div className="empty-state">
            <div className="emoji">💬</div>
            <h3>No chats yet</h3>
            <p>Keep swiping to find play dates for your pup!</p>
          </div>
        ) : (
          matches.map((match) => {
            const preview = previews[match.id];
            return (
              <div key={match.id} className="match-item" onClick={() => openChat(match)}>
                <PhotoImg src={match.dog.photos[0]} alt="" />
                <div className="match-item-info">
                  <h4>{match.dog.name}</h4>
                  <p>{preview?.lastMessage ?? 'Loading…'}</p>
                </div>
                {preview && preview.unread > 0 ? (
                  <span className="chat-unread-badge">{preview.unread}</span>
                ) : null}
              </div>
            );
          })
        )}
      </div>
      <BottomNav />
    </div>
  );
}

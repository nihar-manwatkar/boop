import { useState, useRef, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Send, Flag } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatMessage } from '../types';
import SafetySheet, { safetySubjectId } from '../components/SafetySheet';
import PhotoImg from '../components/PhotoImg';

const QUICK_REPLIES = [
  'Saturday morning works!',
  'How about the park at 10am?',
  'Can we meet this weekend?',
  'What treats does your pup like?',
  "Let's exchange numbers!",
  'Juhu Beach this Sunday?',
];

const ICEBREAKERS = [
  'Where does your pup love to zoom?',
  'Park or beach for a first meetup?',
  'Any favorite treats we should bring?',
];

export default function Chat() {
  const { matchId } = useParams();
  const navigate = useNavigate();
  const { matches, getMessages, sendMessage, reportUser, blockUser, unmatch, refreshMatches } = useApp();
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [showSafety, setShowSafety] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const match = matches.find((m) => m.id === matchId);

  const load = useCallback(async () => {
    if (!match) {
      await refreshMatches();
      return;
    }
    try {
      const msgs = await getMessages(match.id, match.isSeed);
      setMessages(msgs);
    } catch (e) {
      setChatError(e instanceof Error ? e.message : 'Could not load messages.');
    }
  }, [match, getMessages, refreshMatches]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.matchId === matchId) load();
    };
    window.addEventListener('boop-demo-message', handler);
    const interval = setInterval(load, 4000);
    return () => {
      window.removeEventListener('boop-demo-message', handler);
      clearInterval(interval);
    };
  }, [matchId, load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!match) {
    return (
      <div className="app-shell">
        <div className="empty-state" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <p>Match not found</p>
          <button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => navigate('/matches')}>
            Back to Chats
          </button>
        </div>
      </div>
    );
  }

  const handleSend = async (msg?: string) => {
    const toSend = (msg || text).trim();
    if (!toSend) return;
    setChatError(null);
    setText('');
    try {
      await sendMessage(match.id, toSend.slice(0, 1000), match.isSeed);
      await load();
    } catch (e) {
      setText(toSend);
      setChatError(e instanceof Error ? e.message : 'Message could not be sent. Try again.');
    }
  };

  const subjectId = safetySubjectId(match.dog, match.otherUserId);

  const handleReport = async (reason: string) => {
    await reportUser(subjectId, reason, undefined, match.id);
  };

  const handleBlock = async () => {
    await blockUser(subjectId);
    await unmatch(match.id, match.isSeed);
    await refreshMatches();
    navigate('/matches');
  };

  const handleUnmatch = async () => {
    await unmatch(match.id, match.isSeed);
    navigate('/matches');
  };

  return (
    <div className="app-shell">
      <div className="chat-page">
        <div className="chat-header">
          <button className="back-btn" onClick={() => navigate('/matches')}>
            <ArrowLeft size={22} />
          </button>
          <PhotoImg src={match.dog.photos[0]} alt={match.dog.name} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, color: 'var(--text)' }}>{match.dog.name}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {match.dog.owner.name} · {match.dog.owner.neighborhood}
            </div>
          </div>
          <button className="back-btn" onClick={() => setShowSafety(true)} aria-label="Safety">
            <Flag size={18} />
          </button>
        </div>

        <div className="chat-messages">
          <div style={{ textAlign: 'center', padding: '12px 0', fontSize: 12, color: 'var(--text-muted)' }}>
            You matched with {match.dog.name}! Try an icebreaker:
          </div>
          {messages.length === 0 && (
            <div className="chip-row" style={{ justifyContent: 'center', marginBottom: 12 }}>
              {ICEBREAKERS.map((q) => (
                <button key={q} className="quick-reply" onClick={() => handleSend(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
          {chatError && <div className="error-banner">{chatError}</div>}
          {messages.map((msg) => (
            <div key={msg.id} className={`chat-bubble ${msg.sender}`}>
              {msg.text}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <div className="chat-quick-replies">
          {QUICK_REPLIES.map((q) => (
            <button key={q} className="quick-reply" onClick={() => handleSend(q)}>
              {q}
            </button>
          ))}
        </div>

        <div className="chat-input-bar">
          <input
            placeholder="Plan your meetup..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          />
          <button className="btn btn-primary" style={{ padding: '12px 16px', borderRadius: '50%' }} onClick={() => handleSend()}>
            <Send size={18} />
          </button>
        </div>
      </div>

      {showSafety && (
        <SafetySheet
          name={match.dog.owner.name || match.dog.name}
          showUnmatch
          onClose={() => setShowSafety(false)}
          onReport={handleReport}
          onBlock={handleBlock}
          onUnmatch={handleUnmatch}
        />
      )}
    </div>
  );
}

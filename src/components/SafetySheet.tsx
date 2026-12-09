import { useState } from 'react';
import { Ban, Flag, UserX } from 'lucide-react';
import type { DogProfile } from '../types';

export const REPORT_REASONS = [
  'Harassment',
  'Fake profile',
  'Inappropriate photos',
  'Spam',
  'Something else',
] as const;

export function safetySubjectId(dog: Pick<DogProfile, 'id' | 'ownerId'>, otherUserId?: string) {
  return otherUserId || dog.ownerId || `seed_${dog.id}`;
}

interface SafetySheetProps {
  name: string;
  showUnmatch?: boolean;
  onClose: () => void;
  onReport: (reason: string) => Promise<void>;
  onBlock: () => Promise<void>;
  onUnmatch?: () => Promise<void>;
}

export default function SafetySheet({
  name,
  showUnmatch = false,
  onClose,
  onReport,
  onBlock,
  onUnmatch,
}: SafetySheetProps) {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [mode, setMode] = useState<'choose' | 'block' | 'done'>('choose');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const report = async () => {
    setBusy(true);
    setError(null);
    try {
      await onReport(reason);
      setNote('Reported. We review every report.');
      setMode('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the report');
    } finally {
      setBusy(false);
    }
  };

  const block = async () => {
    setBusy(true);
    setError(null);
    try {
      await onBlock();
      setNote(`Blocked. You won't see ${name} again.`);
      setMode('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not block them');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="safety-sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Safety">
        {mode === 'block' ? (
          <>
            <h3>Block {name}?</h3>
            <p className="safety-copy">They leave your feed, and they can't match or message you.</p>
            {error && <div className="error-banner">{error}</div>}
            <button className="btn btn-primary" style={{ width: '100%', marginBottom: 8 }} onClick={block} disabled={busy}>
              <Ban size={16} /> {busy ? 'Blocking…' : 'Block them'}
            </button>
            <button className="btn btn-ghost" style={{ width: '100%' }} onClick={() => setMode('choose')} disabled={busy}>
              Never mind
            </button>
          </>
        ) : mode === 'done' ? (
          <>
            <h3>Done</h3>
            <p className="safety-copy">{note}</p>
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={onClose}>
              Close
            </button>
          </>
        ) : (
          <>
            <h3>Something off?</h3>
            <p className="safety-copy">Report {name} for bad behaviour, or block them. You can do this before or after a match.</p>
            <div className="chip-row" style={{ marginBottom: 16 }}>
              {REPORT_REASONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`chip ${reason === item ? 'active' : ''}`}
                  onClick={() => setReason(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            {error && <div className="error-banner">{error}</div>}
            <button className="btn btn-outline" style={{ width: '100%', marginBottom: 8 }} onClick={report} disabled={busy}>
              <Flag size={16} /> {busy ? 'Sending…' : 'Submit report'}
            </button>
            <button className="btn btn-outline safety-block" style={{ width: '100%', marginBottom: 8 }} onClick={() => setMode('block')} disabled={busy}>
              <Ban size={16} /> Block
            </button>
            {showUnmatch && onUnmatch && (
              <button className="btn btn-ghost" style={{ width: '100%' }} onClick={() => void onUnmatch()} disabled={busy}>
                <UserX size={16} /> Unmatch
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

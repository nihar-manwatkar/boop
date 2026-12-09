import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { PURPOSES } from '../data/purposes';
import type { MeetPurpose } from '../types';

export default function SetupPrefs() {
  const navigate = useNavigate();
  const { savePrefs, filters, user, error, clearError } = useApp();
  const [maxDistanceKm, setMaxDistanceKm] = useState(filters.maxDistanceKm || 10);
  const [minPetAge, setMinPetAge] = useState(filters.minPetAge ?? 0);
  const [maxPetAge, setMaxPetAge] = useState(filters.maxPetAge ?? 15);
  const [purposes, setPurposes] = useState<MeetPurpose[]>(filters.purposes ?? []);
  const [notificationsEnabled, setNotificationsEnabled] = useState(user.notificationsEnabled ?? true);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLoading(true);
    try {
      await savePrefs({
        maxDistanceKm,
        purposes,
        minPetAge,
        maxPetAge,
        notificationsEnabled,
      });
      navigate('/discover');
    } catch {
      /* context error */
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell">
    <div className="page setup-page">
      <div className="setup-progress">
        <div className="setup-progress-bar" style={{ width: '100%' }} />
        <span>Step 3 of 3 · Discover prefs</span>
      </div>

      <div className="setup-header">
        <h2>Who should we show you?</h2>
        <p>Tune distance, age, and intent — you can change this anytime.</p>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <motion.form
        className="setup-section"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleSubmit}
      >
        <div className="form-group">
          <label className="form-label">Distance · {maxDistanceKm} km</label>
          <input
            type="range"
            min={1}
            max={25}
            value={maxDistanceKm}
            onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
            style={{ width: '100%' }}
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Min pet age</label>
            <input
              className="form-input"
              type="number"
              min={0}
              max={20}
              value={minPetAge}
              onChange={(e) => setMinPetAge(Number(e.target.value))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Max pet age</label>
            <input
              className="form-input"
              type="number"
              min={0}
              max={20}
              value={maxPetAge}
              onChange={(e) => setMaxPetAge(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Intent</label>
          <div className="chip-row">
            {PURPOSES.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip ${purposes.includes(p.id) ? 'active' : ''}`}
                onClick={() =>
                  setPurposes((prev) =>
                    prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                  )
                }
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <label className="toggle-row">
          <input
            type="checkbox"
            checked={notificationsEnabled}
            onChange={(e) => setNotificationsEnabled(e.target.checked)}
          />
          <span>Notify me about likes, matches & messages</span>
        </label>

        <button type="button" className="btn btn-ghost" style={{ width: '100%' }} onClick={() => navigate('/setup/parent')}>
          Back
        </button>
        <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
          {loading ? 'Starting…' : 'Start discovering'}
        </button>
      </motion.form>
    </div>
    </div>
  );
}

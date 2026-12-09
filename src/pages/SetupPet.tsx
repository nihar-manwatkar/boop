import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { PURPOSES } from '../data/purposes';
import PhotoUpload from '../components/PhotoUpload';
import type { MeetPurpose, TrainingLevel } from '../types';
import { TRAINING_LEVELS } from '../data/training';

const TRAITS = ['Friendly', 'Playful', 'Calm', 'Energetic', 'Good with kids', 'Shy', 'Fetch lover', 'Cuddler'];

export default function SetupPet() {
  const navigate = useNavigate();
  const { savePet, user, error, clearError } = useApp();
  const [photos, setPhotos] = useState<string[]>(user.dog.photos ?? []);
  const [name, setName] = useState(user.dog.name ?? '');
  const [breed, setBreed] = useState(user.dog.breed ?? '');
  const [age, setAge] = useState(String(user.dog.age ?? ''));
  const [size, setSize] = useState<NonNullable<typeof user.dog.size>>(user.dog.size ?? 'medium');
  const [energy, setEnergy] = useState<NonNullable<typeof user.dog.energy>>(user.dog.energy ?? 'moderate');
  const [trainingLevel, setTrainingLevel] = useState<TrainingLevel | ''>(user.dog.trainingLevel ?? '');
  const [bio, setBio] = useState(user.dog.bio ?? '');
  const [traits, setTraits] = useState<string[]>(user.dog.traits ?? []);
  const [purposes, setPurposes] = useState<MeetPurpose[]>(user.dog.purposes ?? []);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const toggle = <T,>(list: T[], item: T, setter: (v: T[]) => void) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);
    if (!name.trim()) return setLocalError('Dog name is required');
    if (photos.length < 1) return setLocalError('Add at least 1 photo of your pup');
    if (!trainingLevel) return setLocalError('Choose a training level');
    setLoading(true);
    try {
      await savePet({
        name: name.trim(),
        breed: breed.trim() || 'Mixed Breed',
        age: Number(age) || 1,
        size,
        energy,
        trainingLevel,
        bio,
        traits,
        purposes,
        photos: photos.slice(0, 4),
      });
      navigate('/setup/parent');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not save pet profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell">
    <div className="page setup-page">
      <div className="setup-progress">
        <div className="setup-progress-bar" style={{ width: '33%' }} />
        <span>Step 1 of 3 · Pet profile</span>
      </div>

      <div className="setup-header">
        <h2>Your pup's profile</h2>
        <p>This is what other pet parents see first — make it paw-some.</p>
      </div>

      {(localError || error) && <div className="error-banner">{localError || error}</div>}

      <motion.form
        className="setup-section dog-section"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleSubmit}
      >
        <PhotoUpload photos={photos} max={4} onChange={setPhotos} label="Photos (up to 4)" />

        <div className="form-group">
          <label className="form-label">Dog's name</label>
          <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bruno" required />
        </div>
        <div className="form-group">
          <label className="form-label">Breed</label>
          <input className="form-input" value={breed} onChange={(e) => setBreed(e.target.value)} placeholder="e.g. Labrador" />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Age (years)</label>
            <input className="form-input" type="number" min={0} max={30} value={age} onChange={(e) => setAge(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Size</label>
            <select className="form-input" value={size} onChange={(e) => setSize(e.target.value as typeof size)}>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Energy</label>
          <select className="form-input" value={energy} onChange={(e) => setEnergy(e.target.value as typeof energy)}>
            <option value="chill">Chill</option>
            <option value="moderate">Moderate</option>
            <option value="high">High / Zoomies</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">Training level</label>
          <p className="field-hint" style={{ marginTop: 0, marginBottom: 8 }}>
            So other parents know what to expect at the park.
          </p>
          <div className="chip-row">
            {TRAINING_LEVELS.map((level) => (
              <button
                key={level.id}
                type="button"
                className={`chip ${trainingLevel === level.id ? 'active' : ''}`}
                onClick={() => setTrainingLevel(level.id)}
              >
                {level.label}
              </button>
            ))}
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Bio / prompt</label>
          <textarea
            className="form-input"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Loves tennis balls, hates baths…"
          />
        </div>

        <div className="form-group">
          <label className="form-label">Traits</label>
          <div className="chip-row">
            {TRAITS.map((t) => (
              <button
                key={t}
                type="button"
                className={`chip ${traits.includes(t) ? 'active' : ''}`}
                onClick={() => toggle(traits, t, setTraits)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Looking for</label>
          <div className="chip-row">
            {PURPOSES.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip ${purposes.includes(p.id) ? 'active' : ''}`}
                onClick={() => toggle(purposes, p.id, setPurposes)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 12 }} disabled={loading}>
          {loading ? 'Saving…' : 'Continue'}
        </button>
      </motion.form>
    </div>
    </div>
  );
}

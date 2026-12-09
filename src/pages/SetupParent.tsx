import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import PhotoUpload from '../components/PhotoUpload';
import NeighborhoodPicker from '../components/NeighborhoodPicker';
import { hasGoogleMapsKey } from '../lib/places';
import type { NeighborhoodValue } from '../components/NeighborhoodPicker';

const INTERESTS = [
  'Morning walks',
  'Cafés',
  'Hiking',
  'Training',
  'Photography',
  'Rescue / NGOs',
  'Beach days',
  'Park hangs',
];

export default function SetupParent() {
  const navigate = useNavigate();
  const { saveParent, user, error, clearError } = useApp();
  const [photos, setPhotos] = useState<string[]>(user.owner.photos ?? []);
  const [name, setName] = useState(user.owner.name ?? '');
  const [age, setAge] = useState(String(user.owner.age ?? ''));
  const [gender, setGender] = useState(user.owner.gender ?? '');
  const [bio, setBio] = useState(user.owner.bio ?? '');
  const [neighborhood, setNeighborhood] = useState(user.owner.neighborhood ?? '');
  const [coords, setCoords] = useState<{ latitude?: number; longitude?: number }>({});
  const [placePicked, setPlacePicked] = useState(Boolean(user.owner.neighborhood));
  const [interests, setInterests] = useState<string[]>(user.owner.interests ?? []);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const onPlaceChange = useCallback((place: NeighborhoodValue) => {
    setNeighborhood(place.label);
    if ('latitude' in place && typeof place.latitude === 'number') {
      setCoords({ latitude: place.latitude, longitude: place.longitude });
      setPlacePicked(true);
    } else if ('fromSuggestion' in place && place.fromSuggestion) {
      setCoords({});
      setPlacePicked(true);
    } else {
      setCoords({});
      setPlacePicked(false);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);
    if (!name.trim()) return setLocalError('Your name is required');
    if (Number(age) < 18) return setLocalError('You must be 18+');
    if (!neighborhood.trim()) return setLocalError('Pick your neighborhood');
    if (hasGoogleMapsKey() && !placePicked) {
      return setLocalError('Select a neighborhood from the Google Maps suggestions so we pin you accurately.');
    }
    setLoading(true);
    try {
      await saveParent({
        name: name.trim(),
        age: Number(age) || 25,
        gender: gender || undefined,
        interests,
        bio,
        photo: photos[0],
        neighborhood: neighborhood.trim(),
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      navigate('/setup/prefs');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell">
      <div className="page setup-page">
        <div className="setup-progress">
          <div className="setup-progress-bar" style={{ width: '66%' }} />
          <span>Step 2 of 3 · Parent profile</span>
        </div>

        <div className="setup-header">
          <h2>About you</h2>
          <p>A quick peek so other parents know who they&apos;ll meet at the park.</p>
        </div>

        {(localError || error) && <div className="error-banner">{localError || error}</div>}

        <motion.form
          className="setup-section"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleSubmit}
        >
          <PhotoUpload photos={photos} max={1} onChange={setPhotos} label="Your photo (1)" />

          <div className="form-group">
            <label className="form-label">Your name</label>
            <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Age</label>
              <input
                className="form-input"
                type="number"
                min={18}
                max={100}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Gender</label>
              <select className="form-input" value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">Prefer not to say</option>
                <option value="woman">Woman</option>
                <option value="man">Man</option>
                <option value="nonbinary">Non-binary</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <NeighborhoodPicker value={neighborhood} onChange={onPlaceChange} required />

          <div className="form-group">
            <label className="form-label">Short bio</label>
            <textarea
              className="form-input"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Weekend walker, coffee addict…"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Interests</label>
            <div className="chip-row">
              {INTERESTS.map((i) => (
                <button
                  key={i}
                  type="button"
                  className={`chip ${interests.includes(i) ? 'active' : ''}`}
                  onClick={() =>
                    setInterests((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]))
                  }
                >
                  {i}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="btn btn-ghost" style={{ width: '100%' }} onClick={() => navigate('/setup/pet')}>
            Back
          </button>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
            {loading ? 'Saving…' : 'Continue'}
          </button>
        </motion.form>
      </div>
    </div>
  );
}

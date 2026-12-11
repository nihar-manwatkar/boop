import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bookmark, Heart, MapPin, Star, X } from 'lucide-react';
import type { DogProfile, SwipeAction } from '../types';
import { PURPOSE_LABELS } from '../data/purposes';
import { trainingLabel } from '../data/training';
import { useApp } from '../context/AppContext';
import SafetySheet, { safetySubjectId } from './SafetySheet';
import PhotoImg from './PhotoImg';

interface DogProfileSheetProps {
  dog: DogProfile;
  busy: boolean;
  onClose: () => void;
  onAction: (action: SwipeAction) => void;
}

const ENERGY_LABELS: Record<DogProfile['energy'], string> = {
  chill: 'Chill',
  moderate: 'Moderate',
  high: 'High Energy',
};

const SIZE_LABELS: Record<DogProfile['size'], string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
};

function formatKm(km: number) {
  return Number.isFinite(km) ? km.toFixed(1) : '—';
}

export default function DogProfileSheet({ dog, busy, onClose, onAction }: DogProfileSheetProps) {
  const { reportUser, blockUser, refreshFeed, refreshMatches, track } = useApp();
  const photos = dog.photos.length > 0 ? dog.photos : [];
  const [photoIndex, setPhotoIndex] = useState(0);
  const [showSafety, setShowSafety] = useState(false);
  const ownerPhoto = dog.owner.photos?.[0];
  const trained = trainingLabel(dog.trainingLevel);
  const subjectId = safetySubjectId(dog);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const nextPhoto = () => {
    if (photos.length < 2) return;
    setPhotoIndex((i) => (i + 1) % photos.length);
  };

  return (
    <motion.div
      className="dog-profile"
      role="dialog"
      aria-modal="true"
      aria-label={`${dog.name}'s profile`}
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      transition={{ type: 'spring', damping: 26, stiffness: 280 }}
    >
      <button className="match-close" onClick={onClose} aria-label="Close profile">
        <X size={20} />
      </button>

      <div className="dog-profile-scroll">
        <button
          type="button"
          className="dog-profile-photo"
          onClick={nextPhoto}
          aria-label={photos.length > 1 ? 'Next photo' : `${dog.name}'s photo`}
        >
          {photos[photoIndex] && <PhotoImg src={photos[photoIndex]} alt={dog.name} />}
          {photos.length > 1 && (
            <span className="dog-profile-dots">
              {photos.map((_, i) => (
                <span key={i} className={`dog-profile-dot ${i === photoIndex ? 'on' : ''}`} />
              ))}
            </span>
          )}
        </button>

        <div className="dog-profile-name">
          <h2>{dog.name}</h2>
          <span>{dog.age}</span>
        </div>

        <p className="dog-profile-meta">
          <MapPin size={14} />
          {dog.owner.neighborhood} · {formatKm(dog.distanceKm)} km
        </p>

        {dog.bio && <p className="dog-profile-bio">{dog.bio}</p>}

        <div className="dog-profile-pills">
          {[dog.breed, ENERGY_LABELS[dog.energy], SIZE_LABELS[dog.size]].map((label) => (
            <span key={label} className="pill">
              {label}
            </span>
          ))}
        </div>

        {dog.purposes.length > 0 && (
          <>
            <p className="dog-profile-label">Here for</p>
            <div className="dog-profile-pills">
              {dog.purposes.map((purpose) => (
                <span key={purpose} className="pill">
                  {PURPOSE_LABELS[purpose]}
                </span>
              ))}
            </div>
          </>
        )}

        <div className="dog-profile-parent">
          {ownerPhoto ? (
            <PhotoImg src={ownerPhoto} alt={dog.owner.name} />
          ) : (
            <span className="dog-profile-parent-fallback" aria-hidden>
              {dog.owner.name?.slice(0, 1) || 'P'}
            </span>
          )}
          <div>
            <h3>{dog.owner.name || 'Pet parent'}</h3>
            <p className="dog-profile-parent-place">{dog.owner.neighborhood}</p>
            {dog.owner.bio && <p>{dog.owner.bio}</p>}
          </div>
        </div>

        {trained && (
          <>
            <p className="dog-profile-label">Training</p>
            <div className="dog-profile-pills">
              <span className="pill">{trained}</span>
            </div>
          </>
        )}

        <div className="dog-profile-safety">
          <button type="button" onClick={() => setShowSafety(true)}>
            Report or block
          </button>
        </div>
      </div>

      <div className="action-bar dog-profile-actions">
        <button className="btn-icon btn-pass" onClick={() => onAction('pass')} aria-label="Pass" disabled={busy}>
          <X size={28} />
        </button>
        <button className="btn-icon btn-save" onClick={() => onAction('save')} aria-label="Save" disabled={busy}>
          <Bookmark size={22} />
        </button>
        <button className="btn-icon btn-super" onClick={() => onAction('superlike')} aria-label="Super like" disabled={busy}>
          <Star size={24} />
        </button>
        <button className="btn-icon btn-like" onClick={() => onAction('like')} aria-label="Like" disabled={busy}>
          <Heart size={28} fill="currentColor" />
        </button>
      </div>

      {showSafety && (
        <SafetySheet
          name={dog.owner.name || dog.name}
          onClose={() => setShowSafety(false)}
          onReport={async (reason) => {
            await reportUser(subjectId, reason);
            void track('dog_profile_report', { dogId: dog.id, reason });
          }}
          onBlock={async () => {
            await blockUser(subjectId);
            void track('dog_profile_block', { dogId: dog.id, blockedId: subjectId });
            await Promise.all([refreshFeed(), refreshMatches()]);
            onClose();
          }}
        />
      )}
    </motion.div>
  );
}

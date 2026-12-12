import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Search, X, Heart, Star, Bookmark } from 'lucide-react';
import { useApp } from '../context/AppContext';
import SwipeCard from '../components/SwipeCard';
import DogProfileSheet from '../components/DogProfileSheet';
import MatchModal from '../components/MatchModal';
import FilterModal from '../components/FilterModal';
import BottomNav from '../components/BottomNav';
import BoopLogo from '../components/BoopLogo';
import PhotoImg from '../components/PhotoImg';
import type { DogProfile, SwipeAction } from '../types';

export default function Discover() {
  const navigate = useNavigate();
  const { filters, setFilters, feed, feedLoading, swipeDog, refreshFeed, user, track } = useApp();
  const [showFilters, setShowFilters] = useState(false);
  const [matchedDog, setMatchedDog] = useState<DogProfile | null>(null);
  const [matchedId, setMatchedId] = useState<string | null>(null);
  const [profileDog, setProfileDog] = useState<DogProfile | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user.setupComplete) refreshFeed();
  }, [user.setupComplete, refreshFeed]);

  const availableDogs = feed;
  const visibleCards = availableDogs.slice(0, 3);
  const profilePhoto = user.dog.photos?.[0];

  const handleAction = useCallback(
    async (action: SwipeAction) => {
      const dog = availableDogs[0];
      if (!dog || busy) return;
      setBusy(true);
      try {
        const result = await swipeDog(dog, action);
        if (result.isMatch) {
          setMatchedDog(dog);
          setMatchedId(result.match?.id ?? null);
        }
      } finally {
        setBusy(false);
      }
    },
    [availableDogs, swipeDog, busy]
  );

  const handleSwipe = useCallback(
    (direction: 'left' | 'right') => {
      handleAction(direction === 'right' ? 'like' : 'pass');
    },
    [handleAction]
  );

  const openProfile = useCallback(
    (dog: DogProfile) => {
      if (busy) return;
      void track('dog_profile_open', { dogId: dog.id });
      setProfileDog(dog);
    },
    [busy, track]
  );

  const closeProfile = useCallback(() => {
    if (!profileDog) return;
    void track('dog_profile_close', { dogId: profileDog.id });
    setProfileDog(null);
  }, [profileDog, track]);

  const handleProfileAction = useCallback(
    (action: SwipeAction) => {
      const dog = profileDog;
      if (!dog || busy) return;
      void track('dog_profile_action', { dogId: dog.id, action });
      setProfileDog(null);
      void handleAction(action);
    },
    [profileDog, busy, track, handleAction]
  );

  return (
    <div className="app-shell">
      <div className="page-full">
        <div className="discover-header">
          <BoopLogo size={34} className="discover-brand-logo" />
          <div className="discover-header-actions">
            <button
              className="header-icon-btn"
              onClick={() => {
                void track('discover_search_tap');
                setShowFilters(true);
              }}
              aria-label="Search and filters"
            >
              <Search size={20} />
            </button>
            <button
              className="header-profile-btn"
              onClick={() => {
                void track('discover_profile_tap');
                navigate('/profile');
              }}
              aria-label="My profile"
            >
              {profilePhoto ? (
                <PhotoImg src={profilePhoto} alt={user.dog.name || 'My dog'} />
              ) : (
                <span
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--pill-bg)',
                    fontSize: 18,
                  }}
                >
                  🐕
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="card-stack">
          {feedLoading && availableDogs.length === 0 ? (
            <div
              className="empty-state"
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <h3>Finding pups nearby…</h3>
            </div>
          ) : visibleCards.length === 0 ? (
            <div
              className="empty-state"
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div className="emoji">🐕</div>
              <h3>No more pups nearby</h3>
              <p>Try expanding your distance or changing your filters</p>
              <button
                className="btn btn-secondary"
                style={{ marginTop: 16 }}
                onClick={() => setShowFilters(true)}
              >
                Adjust Filters
              </button>
            </div>
          ) : (
            <AnimatePresence>
              {visibleCards
                .slice()
                .reverse()
                .map((dog, i) => {
                  const index = visibleCards.length - 1 - i;
                  return (
                    <SwipeCard
                      key={dog.id}
                      dog={dog}
                      index={index}
                      isTop={index === 0}
                      onSwipe={handleSwipe}
                      onOpen={index === 0 ? () => openProfile(dog) : undefined}
                    />
                  );
                })}
            </AnimatePresence>
          )}
        </div>

        <div className="action-bar">
          <button className="btn-icon btn-pass" onClick={() => handleAction('pass')} aria-label="Pass" disabled={busy}>
            <X size={28} />
          </button>
          <button className="btn-icon btn-save" onClick={() => handleAction('save')} aria-label="Save" disabled={busy}>
            <Bookmark size={22} />
          </button>
          <button className="btn-icon btn-super" onClick={() => handleAction('superlike')} aria-label="Super like" disabled={busy}>
            <Star size={24} />
          </button>
          <button className="btn-icon btn-like" onClick={() => handleAction('like')} aria-label="Like" disabled={busy}>
            <Heart size={28} fill="currentColor" />
          </button>
        </div>
      </div>

      <BottomNav />

      {showFilters && (
        <FilterModal
          filters={filters}
          onApply={(f) => {
            setFilters(f);
            setShowFilters(false);
          }}
          onClose={() => setShowFilters(false)}
        />
      )}

      <AnimatePresence>
        {profileDog && (
          <DogProfileSheet
            key={profileDog.id}
            dog={profileDog}
            busy={busy}
            onClose={closeProfile}
            onAction={handleProfileAction}
          />
        )}
        {matchedDog && (
          <MatchModal
            dog={matchedDog}
            onChat={() => {
              navigate(matchedId ? `/chat/${matchedId}` : `/chat/${matchedDog.id}`);
              setMatchedDog(null);
            }}
            onKeepSwiping={() => setMatchedDog(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

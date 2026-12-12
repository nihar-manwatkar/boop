import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import SplashWordmark from '../components/SplashWordmark';

const INTRO_MS = 2495;
const HOLD_AFTER_AUDIO_MS = 400;

/** Keep audio from restarting when React Strict Mode double-mounts in dev. */
let splashAudioStarted = false;

export default function Splash() {
  const navigate = useNavigate();
  const { ready, isLoggedIn, user, track } = useApp();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const navigated = useRef(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const stateRef = useRef({ isLoggedIn, user, track, navigate });
  stateRef.current = { isLoggedIn, user, track, navigate };

  const finish = () => {
    if (navigated.current) return;
    navigated.current = true;
    const { isLoggedIn: loggedIn, user: profile, track: trackEvent, navigate: goTo } = stateRef.current;
    void trackEvent('splash_continue');
    if (loggedIn) {
      if (!profile.setupComplete) {
        const step = profile.onboardingStep ?? 'pet';
        goTo(step === 'done' ? '/discover' : `/setup/${step}`);
      } else {
        goTo('/discover');
      }
    } else {
      goTo('/login');
    }
  };

  useEffect(() => {
    if (!ready) return;

    const audio = audioRef.current;
    if (!audio) return;

    if (!splashAudioStarted) {
      splashAudioStarted = true;
      audio.currentTime = 0;
      audio.volume = 1;
      void audio
        .play()
        .then(() => {
          void stateRef.current.track('splash_audio_played');
        })
        .catch(() => {
          splashAudioStarted = false;
          setAudioBlocked(true);
          void stateRef.current.track('splash_audio_blocked');
        });
    }

    const timer = window.setTimeout(finish, INTRO_MS + HOLD_AFTER_AUDIO_MS);

    return () => {
      window.clearTimeout(timer);
      // Do not pause/reset audio here — Strict Mode cleanup would cut the intro mid-play.
    };
  }, [ready]);

  const go = () => {
    const audio = audioRef.current;
    if (audioBlocked && audio) {
      void audio.play().then(() => {
        splashAudioStarted = true;
        setAudioBlocked(false);
        void track('splash_audio_played');
      });
      return;
    }
    finish();
  };

  return (
    <div className="splash-page" onClick={go} role="main" aria-label="boop">
      <audio ref={audioRef} src="/audio/boop-intro.mp3" preload="auto" playsInline />

      <div className="splash-mark">
        <SplashWordmark />
        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.85, duration: 0.4 }}
        >
          Play dates for pups in Mumbai
        </motion.p>
      </div>

      <motion.p
        className="splash-hint"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: audioBlocked ? 0.15 : 1.4, duration: 0.35 }}
      >
        {audioBlocked ? 'Tap to play sound' : 'Tap to continue'}
      </motion.p>
    </div>
  );
}

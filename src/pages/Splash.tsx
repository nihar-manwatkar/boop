import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import SplashWordmark from '../components/SplashWordmark';
import introUrl from '../assets/boop-intro.mp3';

const INTRO_MS = 2495;
const HOLD_AFTER_AUDIO_MS = 400;

/** Persists across React Strict Mode remounts so sound isn't killed mid-play. */
let sharedIntro: HTMLAudioElement | null = null;

function getSharedIntro() {
  if (!sharedIntro) {
    sharedIntro = new Audio(introUrl);
    sharedIntro.preload = 'auto';
    sharedIntro.volume = 1;
  }
  return sharedIntro;
}

export default function Splash() {
  const navigate = useNavigate();
  const { ready, isLoggedIn, user, track } = useApp();
  const navigated = useRef(false);
  const finishTimer = useRef<number | null>(null);
  const [needsTapForSound, setNeedsTapForSound] = useState(false);

  const stateRef = useRef({ isLoggedIn, user, track, navigate });
  stateRef.current = { isLoggedIn, user, track, navigate };

  const clearFinishTimer = () => {
    if (finishTimer.current != null) {
      window.clearTimeout(finishTimer.current);
      finishTimer.current = null;
    }
  };

  const finish = () => {
    if (navigated.current) return;
    navigated.current = true;
    clearFinishTimer();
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

  const scheduleFinish = () => {
    clearFinishTimer();
    finishTimer.current = window.setTimeout(finish, INTRO_MS + HOLD_AFTER_AUDIO_MS);
  };

  const playIntro = async () => {
    const audio = getSharedIntro();
    audio.volume = 1;
    audio.muted = false;
    try {
      if (audio.ended || audio.currentTime > 0.05) {
        audio.currentTime = 0;
      }
      await audio.play();
      setNeedsTapForSound(false);
      void stateRef.current.track('splash_audio_played');
      return true;
    } catch {
      setNeedsTapForSound(true);
      void stateRef.current.track('splash_audio_blocked');
      return false;
    }
  };

  useEffect(() => {
    if (!ready) return;

    void playIntro().then((started) => {
      if (started) scheduleFinish();
      // If blocked, wait for tap — don't auto-advance silently without sound.
    });

    return () => {
      clearFinishTimer();
    };
  }, [ready]);

  const go = () => {
    if (needsTapForSound) {
      void playIntro().then((started) => {
        if (started) scheduleFinish();
      });
      return;
    }
    finish();
  };

  return (
    <div className="splash-page" onClick={go} role="main" aria-label="boop">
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
        transition={{ delay: needsTapForSound ? 0.1 : 1.4, duration: 0.35 }}
      >
        {needsTapForSound ? 'Tap to play sound' : 'Tap to continue'}
      </motion.p>
    </div>
  );
}

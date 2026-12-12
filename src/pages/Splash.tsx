import { useEffect, useLayoutEffect, useRef } from 'react';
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
    sharedIntro.setAttribute('playsinline', 'true');
    sharedIntro.volume = 1;
    sharedIntro.muted = false;
  }
  return sharedIntro;
}

function playIntro(track?: (event: string) => void | Promise<void>) {
  const audio = getSharedIntro();
  audio.volume = 1;
  audio.muted = false;

  if (!audio.paused && !audio.ended) return;

  if (audio.ended || audio.currentTime > 0.05) {
    audio.currentTime = 0;
  }

  void audio
    .play()
    .then(() => {
      void track?.('splash_audio_played');
    })
    .catch(() => {
      void track?.('splash_audio_blocked');
    });
}

export default function Splash() {
  const navigate = useNavigate();
  const { ready, isLoggedIn, user, track } = useApp();
  const navigated = useRef(false);
  const finishTimer = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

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

  // Start audio as soon as splash mounts — no "tap to play sound" UI.
  useLayoutEffect(() => {
    playIntro((event) => stateRef.current.track(event));
    const el = audioElRef.current;
    if (el) {
      el.volume = 1;
      el.muted = false;
      void el.play().catch(() => {
        /* shared Audio is primary */
      });
    }
  }, []);

  useEffect(() => {
    if (!ready) return;

    playIntro((event) => stateRef.current.track(event));
    clearFinishTimer();
    finishTimer.current = window.setTimeout(finish, INTRO_MS + HOLD_AFTER_AUDIO_MS);

    return () => {
      clearFinishTimer();
    };
  }, [ready]);

  const go = () => {
    // A continue-tap can still unlock browsers that blocked autoplay, without a prompt.
    playIntro((event) => stateRef.current.track(event));
    finish();
  };

  return (
    <div className="splash-page" onClick={go} role="main" aria-label="boop">
      <audio
        ref={audioElRef}
        src={introUrl}
        preload="auto"
        autoPlay
        playsInline
        style={{ display: 'none' }}
      />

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
        transition={{ delay: 1.4, duration: 0.35 }}
      >
        Tap to continue
      </motion.p>
    </div>
  );
}

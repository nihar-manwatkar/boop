import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import SplashWordmark from '../components/SplashWordmark';

const INTRO_MS = 2495;
const HOLD_AFTER_AUDIO_MS = 450;
const MINT = '#C6EFEF';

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

    const audio = new Audio('/audio/boop-intro.mp3');
    audio.preload = 'auto';
    audioRef.current = audio;

    void audio
      .play()
      .then(() => {
        void stateRef.current.track('splash_audio_played');
      })
      .catch(() => {
        setAudioBlocked(true);
        void stateRef.current.track('splash_audio_blocked');
      });

    const timer = window.setTimeout(finish, INTRO_MS + HOLD_AFTER_AUDIO_MS);

    return () => {
      window.clearTimeout(timer);
      audio.pause();
      audioRef.current = null;
    };
  }, [ready]);

  const go = () => {
    const audio = audioRef.current;
    if (audioBlocked && audio) {
      void audio.play().then(() => {
        setAudioBlocked(false);
        void track('splash_audio_played');
      });
      return;
    }
    finish();
  };

  return (
    <motion.div
      className="splash-page"
      onClick={go}
      initial={{ backgroundColor: '#F3C969' }}
      animate={{
        backgroundColor: ['#F3C969', '#BF3F17', '#1F5673', '#BF3F17', MINT],
      }}
      transition={{
        duration: 2.2,
        times: [0, 0.18, 0.4, 0.62, 1],
        ease: 'easeInOut',
      }}
    >
      <div className="splash-color-bursts" aria-hidden>
        <motion.span
          className="splash-burst splash-burst-gold"
          initial={{ scale: 0, opacity: 0.9 }}
          animate={{ scale: [0, 1.4, 1.8], opacity: [0.85, 0.35, 0] }}
          transition={{ duration: 1.1, delay: 0.05, ease: 'easeOut' }}
        />
        <motion.span
          className="splash-burst splash-burst-navy"
          initial={{ scale: 0, opacity: 0.85 }}
          animate={{ scale: [0, 1.2, 1.7], opacity: [0.8, 0.3, 0] }}
          transition={{ duration: 1.15, delay: 0.28, ease: 'easeOut' }}
        />
        <motion.span
          className="splash-burst splash-burst-orange"
          initial={{ scale: 0, opacity: 0.9 }}
          animate={{ scale: [0, 1.35, 1.9], opacity: [0.9, 0.4, 0] }}
          transition={{ duration: 1.2, delay: 0.55, ease: 'easeOut' }}
        />
        <motion.span
          className="splash-burst splash-burst-mint"
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: [0.4, 1.6, 2.4], opacity: [0, 0.55, 0.15] }}
          transition={{ duration: 1.4, delay: 1.15, ease: 'easeOut' }}
        />
      </div>

      <motion.div
        className="splash-mark"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
      >
        <SplashWordmark />
        <h1>boop</h1>
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.35, duration: 0.45 }}
        >
          Play dates for pups in Mumbai
        </motion.p>
      </motion.div>

      <motion.p
        className="splash-hint"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: audioBlocked ? 0.2 : 1.6, duration: 0.4 }}
      >
        {audioBlocked ? 'Tap to play sound' : 'Tap to continue'}
      </motion.p>
    </motion.div>
  );
}

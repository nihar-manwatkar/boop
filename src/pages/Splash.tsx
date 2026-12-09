import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import BoopLogo from '../components/BoopLogo';

export default function Splash() {
  const navigate = useNavigate();
  const { ready, isLoggedIn, user, track } = useApp();

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      void track('splash_continue');
      if (isLoggedIn) {
        if (!user.setupComplete) {
          const step = user.onboardingStep ?? 'pet';
          navigate(step === 'done' ? '/discover' : `/setup/${step}`);
        } else {
          navigate('/discover');
        }
      } else {
        navigate('/login');
      }
    }, 2400);
    return () => clearTimeout(timer);
  }, [navigate, ready, isLoggedIn, user, track]);

  const go = () => {
    void track('splash_continue');
    if (isLoggedIn && user.setupComplete) navigate('/discover');
    else if (isLoggedIn) navigate(`/setup/${user.onboardingStep === 'done' ? 'pet' : user.onboardingStep ?? 'pet'}`);
    else navigate('/login');
  };

  return (
    <div className="splash-page" onClick={go}>
      <motion.div
        className="splash-mark"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
      >
        <BoopLogo size={72} color="var(--teal)" className="splash-logo" />
        <h1>Boop</h1>
        <p>Play dates for pups in Mumbai</p>
      </motion.div>

      <motion.p
        className="splash-hint"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.1, duration: 0.5 }}
      >
        Tap to continue
      </motion.p>
    </div>
  );
}

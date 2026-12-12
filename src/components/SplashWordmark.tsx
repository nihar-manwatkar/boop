import { motion } from 'framer-motion';
import logoUrl from '../assets/boop-logo-clean.png';

interface SplashWordmarkProps {
  className?: string;
}

/** Single brand wordmark — scales in with a soft settle bounce. */
export default function SplashWordmark({ className }: SplashWordmarkProps) {
  return (
    <motion.img
      src={logoUrl}
      alt="boop"
      draggable={false}
      className={`splash-bounce-logo ${className ?? ''}`}
      initial={{ scale: 0.2, opacity: 0 }}
      animate={{ scale: [0.2, 1.18, 0.94, 1.04, 1], opacity: 1 }}
      transition={{
        duration: 0.95,
        ease: [0.22, 1.2, 0.36, 1],
        times: [0, 0.45, 0.7, 0.88, 1],
      }}
    />
  );
}

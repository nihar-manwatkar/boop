import { motion } from 'framer-motion';
import logoUrl from '../assets/boop-logo-clean.png';

interface SplashWordmarkProps {
  className?: string;
}

/** Avoid React Strict Mode remount restarting the intro and flashing the logo. */
let splashLogoIntroPlayed = false;

/** Single brand wordmark — scales in once with a soft settle bounce. */
export default function SplashWordmark({ className }: SplashWordmarkProps) {
  const alreadyPlayed = splashLogoIntroPlayed;
  splashLogoIntroPlayed = true;

  const classNames = `splash-bounce-logo ${className ?? ''}`;

  if (alreadyPlayed) {
    return (
      <img
        src={logoUrl}
        alt=""
        draggable={false}
        className={classNames}
      />
    );
  }

  return (
    <motion.img
      src={logoUrl}
      alt=""
      draggable={false}
      className={classNames}
      initial={{ scale: 0.2 }}
      animate={{ scale: [0.2, 1.18, 0.94, 1.04, 1] }}
      transition={{
        duration: 0.95,
        ease: [0.22, 1.2, 0.36, 1],
        times: [0, 0.45, 0.7, 0.88, 1],
      }}
    />
  );
}

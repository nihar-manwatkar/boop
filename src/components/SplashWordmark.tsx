import { motion } from 'framer-motion';

/**
 * Chunky brand letters with eye counters.
 * Complete glyphs (fill-rule evenodd) so nothing clips mid-bounce.
 * Delays match Boop_intro.wav peaks: 0.08 / 0.30 / 0.58 / 1.22s.
 */
const LETTERS = [
  {
    id: 'b',
    delay: 0.08,
    splash: '#F3C969',
    d: 'M6 2 H34 C58 2 74 20 74 42 C74 64 58 78 34 78 H20 V78 H6 Z M48 28 A14 14 0 1 0 48.01 28 Z',
  },
  {
    id: 'o1',
    delay: 0.3,
    splash: '#1F5673',
    d: 'M108 8 A30 30 0 1 1 108.01 8 Z M108 27 A11 11 0 1 0 108.01 27 Z',
  },
  {
    id: 'o2',
    delay: 0.58,
    splash: '#F3C969',
    d: 'M158 8 A30 30 0 1 1 158.01 8 Z M158 27 A11 11 0 1 0 158.01 27 Z',
  },
  {
    id: 'p',
    delay: 1.22,
    splash: '#1F5673',
    d: 'M192 2 H220 C244 2 260 20 260 42 C260 64 244 78 220 78 H206 V78 H192 Z M234 28 A14 14 0 1 0 234.01 28 Z',
  },
] as const;

const BRAND_ORANGE = '#BF3F17';

interface SplashWordmarkProps {
  className?: string;
}

/** Joyful audio-synced wordmark: splash colors, then settle to brand orange. */
export default function SplashWordmark({ className }: SplashWordmarkProps) {
  return (
    <svg
      className={`splash-bounce-logo ${className ?? ''}`}
      viewBox="0 0 268 82"
      role="img"
      aria-label="boop"
      overflow="visible"
    >
      {LETTERS.map((letter) => (
        <motion.g
          key={letter.id}
          initial={{ y: 40, scale: 0.15, opacity: 0, rotate: -20 }}
          animate={{
            y: [40, -28, 10, -14, 0],
            scale: [0.15, 1.26, 0.9, 1.1, 1],
            rotate: [-20, 12, -7, 4, 0],
            opacity: 1,
          }}
          transition={{
            duration: 0.9,
            delay: letter.delay,
            ease: [0.2, 1.4, 0.32, 1],
          }}
          style={{ transformOrigin: 'center', transformBox: 'fill-box' }}
        >
          <motion.path
            d={letter.d}
            fillRule="evenodd"
            initial={{ fill: letter.splash }}
            animate={{ fill: BRAND_ORANGE }}
            transition={{ duration: 0.55, delay: letter.delay + 0.4, ease: 'easeOut' }}
          />
        </motion.g>
      ))}
    </svg>
  );
}

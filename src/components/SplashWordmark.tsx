import { motion } from 'framer-motion';

/**
 * Brand letter paths (potrace from the provided logo art).
 * Coordinates are ×10 with a flipped Y; parent group maps them into viewBox.
 * Bounce delays match Boop_intro.wav peaks: 0.08 / 0.30 / 0.58 / 1.22s.
 */
const LETTERS = [
  {
    id: 'b',
    delay: 0.08,
    splash: '#F3C969',
    d: 'M100 793 c-47 -2 -88 -7 -93 -12 -10 -10 12 -654 23 -661 17 -10 415 7 458 20 51 16 130 82 138 116 4 15 1 31 -8 42 -42 48 -60 164 -39 240 10 32 8 34 -36 62 -51 33 -122 50 -170 43 -33 -5 -33 -5 -33 38 0 24 -3 61 -6 82 l-7 37 -71 -2 c-39 -1 -109 -4 -156 -5z m263 -384 c30 -42 -8 -88 -54 -66 -27 14 -37 51 -19 73 18 21 57 17 73 -7z',
  },
  {
    id: 'o1',
    delay: 0.3,
    splash: '#1F5673',
    d: 'M813 711 c-139 -48 -213 -152 -200 -278 11 -102 87 -189 203 -233 112 -41 229 -35 327 18 40 21 47 29 42 46 -26 81 -10 193 36 257 10 15 19 34 19 42 0 24 -97 107 -158 135 -76 34 -193 40 -269 13z m177 -231 c25 -47 -22 -94 -66 -65 -26 17 -30 35 -14 66 15 26 66 26 80 -1z',
  },
  {
    id: 'o2',
    delay: 0.58,
    splash: '#F3C969',
    d: 'M1493 650 c-166 -35 -279 -156 -277 -295 3 -218 288 -330 509 -200 88 51 155 159 155 251 0 92 -64 185 -158 226 -50 23 -166 32 -229 18z m85 -242 c7 -7 12 -21 12 -33 0 -29 -19 -45 -52 -45 -17 0 -31 7 -38 21 -24 43 43 92 78 57z',
  },
  {
    id: 'p',
    delay: 1.22,
    splash: '#1F5673',
    d: 'M1950 661 c-100 -6 -105 -7 -108 -29 -2 -13 3 -31 11 -40 43 -49 62 -107 62 -188 0 -72 -4 -88 -32 -144 -28 -53 -33 -74 -33 -130 0 -37 3 -82 6 -99 6 -30 8 -31 58 -31 28 0 102 3 164 7 l114 6 -4 66 -3 66 63 7 c169 19 262 143 232 309 -14 83 -50 136 -117 176 -46 27 -54 28 -178 29 -71 1 -177 -2 -235 -5z m263 -222 c27 -38 -8 -88 -50 -72 -23 8 -33 23 -33 49 0 44 57 61 83 23z',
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
      viewBox="0 0 249 80"
      role="img"
      aria-label="boop"
      overflow="visible"
    >
      <g transform="translate(0 80) scale(0.1 -0.1)">
        {LETTERS.map((letter) => (
          <motion.g
            key={letter.id}
            initial={{ y: 140, scale: 0.25, opacity: 0 }}
            animate={{
              y: [140, -56, 16, -24, 0],
              scale: [0.25, 1.2, 0.94, 1.06, 1],
              opacity: 1,
            }}
            transition={{
              duration: 0.88,
              delay: letter.delay,
              ease: [0.2, 1.35, 0.32, 1],
            }}
          >
            <motion.path
              d={letter.d}
              initial={{ fill: letter.splash }}
              animate={{ fill: BRAND_ORANGE }}
              transition={{ duration: 0.5, delay: letter.delay + 0.35, ease: 'easeOut' }}
            />
          </motion.g>
        ))}
      </g>
    </svg>
  );
}

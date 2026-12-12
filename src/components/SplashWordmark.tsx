import { motion } from 'framer-motion';
import letterB from '../assets/logo-letters/b0.png';
import letterO1 from '../assets/logo-letters/o1.png';
import letterO2 from '../assets/logo-letters/o2.png';
import letterP from '../assets/logo-letters/p3.png';

const LETTERS = [
  { src: letterB, alt: 'b' },
  { src: letterO1, alt: 'o' },
  { src: letterO2, alt: 'o' },
  { src: letterP, alt: 'p' },
] as const;

interface SplashWordmarkProps {
  className?: string;
}

/** Brand wordmark with a soft staggered bounce on each letter. */
export default function SplashWordmark({ className }: SplashWordmarkProps) {
  return (
    <div className={`splash-bounce-logo ${className ?? ''}`} aria-label="boop">
      {LETTERS.map((letter, index) => (
        <motion.img
          key={`${letter.alt}-${index}`}
          src={letter.src}
          alt=""
          aria-hidden
          className="splash-bounce-letter"
          draggable={false}
          initial={{ y: 0 }}
          animate={{ y: [0, -14, 0] }}
          transition={{
            duration: 0.7,
            ease: 'easeInOut',
            repeat: Infinity,
            repeatDelay: 0.35,
            delay: index * 0.12,
          }}
        />
      ))}
    </div>
  );
}

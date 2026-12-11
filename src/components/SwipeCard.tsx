import { useRef } from 'react';
import { motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { MapPin } from 'lucide-react';
import type { DogProfile } from '../types';
import PhotoImg from './PhotoImg';

interface SwipeCardProps {
  dog: DogProfile;
  onSwipe: (direction: 'left' | 'right') => void;
  onOpen?: () => void;
  isTop: boolean;
  index: number;
}

const SWIPE_THRESHOLD = 100;

const ENERGY_LABELS: Record<DogProfile['energy'], string> = {
  chill: 'Chill',
  moderate: 'Moderate',
  high: 'High Energy',
};

const SIZE_LABELS: Record<DogProfile['size'], string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
};

export default function SwipeCard({ dog, onSwipe, onOpen, isTop, index }: SwipeCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-18, 18]);
  const likeOpacity = useTransform(x, [0, 80], [0, 1]);
  const nopeOpacity = useTransform(x, [-80, 0], [1, 0]);
  const dragged = useRef(false);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    dragged.current = Math.abs(info.offset.x) > 8 || Math.abs(info.offset.y) > 8;
    if (info.offset.x > SWIPE_THRESHOLD) {
      onSwipe('right');
    } else if (info.offset.x < -SWIPE_THRESHOLD) {
      onSwipe('left');
    }
    requestAnimationFrame(() => {
      dragged.current = false;
    });
  };

  const handleTap = () => {
    if (!isTop || dragged.current) return;
    onOpen?.();
  };

  const traitPills = [dog.breed, ENERGY_LABELS[dog.energy], SIZE_LABELS[dog.size]];

  return (
    <motion.div
      className="swipe-card"
      style={{
        x: isTop ? x : 0,
        rotate: isTop ? rotate : 0,
        scale: 1 - index * 0.04,
        top: index * 8,
        zIndex: 10 - index,
      }}
      drag={isTop ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      dragListener={isTop}
      onDragEnd={isTop ? handleDragEnd : undefined}
      onTap={isTop ? handleTap : undefined}
      role={isTop ? 'button' : undefined}
      tabIndex={isTop ? 0 : undefined}
      aria-label={isTop ? `Open ${dog.name}'s profile` : undefined}
      onKeyDown={
        isTop
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onOpen?.();
              }
            }
          : undefined
      }
      initial={{ scale: 0.95, opacity: 0 }}
      animate={{ scale: 1 - index * 0.04, opacity: 1 }}
      exit={{ x: 300, opacity: 0, transition: { duration: 0.3 } }}
      whileDrag={{ cursor: 'grabbing' }}
    >
      <PhotoImg src={dog.photos[0]} alt={dog.name} draggable={false} />

      {isTop && (
        <>
          <motion.div className="swipe-stamp like" style={{ opacity: likeOpacity }}>
            WOOF!
          </motion.div>
          <motion.div className="swipe-stamp nope" style={{ opacity: nopeOpacity }}>
            PASS
          </motion.div>
        </>
      )}

      <div className="swipe-card-overlay">
        <div className="swipe-card-info">
          <div className="swipe-card-location glass-pill">
            <MapPin size={13} />
            {dog.owner.neighborhood} · {Number.isFinite(dog.distanceKm) ? dog.distanceKm.toFixed(1) : '—'} km
          </div>
          <div className="swipe-name-row">
            <h3>{dog.name}</h3>
            <span className="swipe-card-age">{dog.age}</span>
          </div>
          {dog.bio && <p className="swipe-card-bio">{dog.bio}</p>}
          <div className="swipe-card-tags">
            {traitPills.map((label) => (
              <span key={label} className="tag">
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

import { motion } from 'framer-motion';
import { Heart, MessageCircle, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DogProfile } from '../types';
import { useResolvedPhoto } from './PhotoImg';

interface MatchModalProps {
  dog: DogProfile;
  onChat: () => void;
  onKeepSwiping: () => void;
}

export default function MatchModal({ dog, onChat, onKeepSwiping }: MatchModalProps) {
  const { user, track } = useApp();
  const myDogPhoto = useResolvedPhoto(user.dog.photos?.[0] || dog.photos[0]);
  const theirDogPhoto = useResolvedPhoto(dog.photos[0]);

  return (
    <motion.div
      className="match-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <button
        className="match-close"
        onClick={() => {
          void track('match_modal_keep_swiping');
          onKeepSwiping();
        }}
        aria-label="Keep swiping"
      >
        <X size={20} />
      </button>

      <motion.div
        className="match-content"
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', damping: 18 }}
      >
        <div className="match-photos">
          <motion.img
            className="match-photo match-photo-left"
            src={myDogPhoto}
            alt={user.dog.name || 'Your pup'}
            initial={{ x: -48, opacity: 0, rotate: -18 }}
            animate={{ x: 0, opacity: 1, rotate: -14 }}
            transition={{ delay: 0.12, type: 'spring', damping: 16 }}
          />
          <motion.img
            className="match-photo match-photo-right"
            src={theirDogPhoto}
            alt={dog.name}
            initial={{ x: 48, opacity: 0, rotate: 18 }}
            animate={{ x: 0, opacity: 1, rotate: 12 }}
            transition={{ delay: 0.12, type: 'spring', damping: 16 }}
          />
          <div className="match-heart-slot">
            <motion.div
              className="match-heart"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.28, type: 'spring', damping: 12 }}
            >
              <Heart size={28} fill="currentColor" />
            </motion.div>
          </div>
        </div>

        <h2>It's a Boop!</h2>
        <p>You and {dog.name} have 36 hours to initiate a sniff.</p>

        <button
          className="match-chat-btn"
          onClick={() => {
            void track('match_modal_chat_tap', { dogId: dog.id });
            onChat();
          }}
          aria-label="Start chat"
        >
          <MessageCircle size={30} />
        </button>
      </motion.div>
    </motion.div>
  );
}

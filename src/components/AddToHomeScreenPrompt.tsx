import { AnimatePresence, motion } from 'framer-motion';
import { useAddToHomeScreen } from '../hooks/useAddToHomeScreen';

export default function AddToHomeScreenPrompt() {
  const { visible, manualGuide, onYes, onRemindLater, onNo, onGuideDone } = useAddToHomeScreen();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="a2hs-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="a2hs-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="a2hs-sheet"
            initial={{ y: 40, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', damping: 18, stiffness: 280 }}
          >
            {!manualGuide ? (
              <>
                <div className="a2hs-icon-wrap" aria-hidden>
                  <img src="/icons/icon-512.png" alt="" className="a2hs-icon" width={72} height={72} />
                </div>
                <h2 id="a2hs-title">Add BOOP to your Home Screen?</h2>
                <p className="a2hs-copy">
                  Open BOOP in one tap — like an app on your phone.
                </p>
                <div className="a2hs-actions">
                  <button type="button" className="btn btn-primary a2hs-btn" onClick={onYes}>
                    Yes
                  </button>
                  <button type="button" className="btn btn-ghost a2hs-btn" onClick={onRemindLater}>
                    Remind me later
                  </button>
                  <button type="button" className="a2hs-dismiss" onClick={onNo}>
                    No
                  </button>
                </div>
              </>
            ) : manualGuide === 'ios' ? (
              <>
                <div className="a2hs-icon-wrap" aria-hidden>
                  <img src="/icons/icon-512.png" alt="" className="a2hs-icon" width={72} height={72} />
                </div>
                <h2 id="a2hs-title">Add BOOP from Share</h2>
                <p className="a2hs-copy">
                  On iPhone and iPad, tap <strong>Share</strong>, then{' '}
                  <strong>Add to Home Screen</strong>. Place the icon wherever you like.
                </p>
                <ol className="a2hs-steps">
                  <li>Tap Share in Safari</li>
                  <li>Scroll and tap Add to Home Screen</li>
                  <li>Tap Add — done</li>
                </ol>
                <div className="a2hs-actions">
                  <button type="button" className="btn btn-primary a2hs-btn" onClick={onGuideDone}>
                    Got it
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="a2hs-icon-wrap" aria-hidden>
                  <img src="/icons/icon-512.png" alt="" className="a2hs-icon" width={72} height={72} />
                </div>
                <h2 id="a2hs-title">Add BOOP from your browser</h2>
                <p className="a2hs-copy">
                  Open your browser menu, then choose <strong>Add to Home screen</strong> or{' '}
                  <strong>Install app</strong>. Place the icon wherever you like.
                </p>
                <div className="a2hs-actions">
                  <button type="button" className="btn btn-primary a2hs-btn" onClick={onGuideDone}>
                    Got it
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

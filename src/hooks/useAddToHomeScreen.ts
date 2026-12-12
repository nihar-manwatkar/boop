import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  type BeforeInstallPromptEvent,
  REMIND_MS,
  isIosDevice,
  saveA2hsState,
  shouldShowA2hsPrompt,
  trackA2hs,
} from '../lib/a2hs';

const SHOW_DELAY_MS = 1200;

export function useAddToHomeScreen() {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [manualGuide, setManualGuide] = useState<'ios' | 'android' | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBip);

    const onInstalled = () => {
      saveA2hsState({ choice: 'installed' });
      setVisible(false);
      setManualGuide(null);
      setDeferredPrompt(null);
      trackA2hs('A2HS_Install_Accepted', { source: 'appinstalled' });
    };
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    // Let the splash brand moment finish before asking
    if (location.pathname === '/') return;
    if (visible || manualGuide) return;
    if (!shouldShowA2hsPrompt()) return;

    const timer = window.setTimeout(() => {
      if (location.pathname === '/') return;
      if (!shouldShowA2hsPrompt()) return;
      setVisible(true);
      trackA2hs('A2HS_Prompt_Shown');
    }, SHOW_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [location.pathname, visible, manualGuide]);

  const dismiss = () => {
    setVisible(false);
    setManualGuide(null);
  };

  const onYes = async () => {
    trackA2hs('A2HS_Yes');

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        trackA2hs(outcome === 'accepted' ? 'A2HS_Install_Accepted' : 'A2HS_Install_Dismissed');
        if (outcome === 'accepted') {
          saveA2hsState({ choice: 'installed' });
        } else {
          // They backed out of the OS sheet — remind later rather than never
          saveA2hsState({ choice: 'later', remindAt: Date.now() + REMIND_MS });
        }
        setDeferredPrompt(null);
        dismiss();
        return;
      } catch {
        // Fall through to manual guidance
      }
    }

    setManualGuide(isIosDevice() ? 'ios' : 'android');
  };

  const onRemindLater = () => {
    trackA2hs('A2HS_Remind_Later');
    saveA2hsState({ choice: 'later', remindAt: Date.now() + REMIND_MS });
    dismiss();
  };

  const onNo = () => {
    trackA2hs('A2HS_No');
    saveA2hsState({ choice: 'never' });
    dismiss();
  };

  const onGuideDone = () => {
    // After manual steps, remind later so we don't nag on the next page
    saveA2hsState({ choice: 'later', remindAt: Date.now() + REMIND_MS });
    dismiss();
  };

  return {
    visible,
    manualGuide,
    onYes,
    onRemindLater,
    onNo,
    onGuideDone,
  };
}

import { useEffect } from 'react';

export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !window.isSecureContext || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    let acquiring = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || acquiring || (lock && !lock.released)) return;
      acquiring = true;
      try {
        const acquired = await navigator.wakeLock.request('screen');
        if (active) lock = acquired;
        else await acquired.release();
      } catch {
        lock = null;
      } finally {
        acquiring = false;
      }
    };
    void acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release();
    };
  }, [enabled]);
}

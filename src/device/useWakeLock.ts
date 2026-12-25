import { useEffect, useState } from 'react';

/** Keeps the screen on while `wanted`. Returns true if the browser refused. */
export function useWakeLock(wanted: boolean): boolean {
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    if (!wanted) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;

    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        if (!('wakeLock' in navigator)) throw new Error('Not supported');
        const granted = await navigator.wakeLock.request('screen');
        if (stopped) {
          void granted.release();
          return;
        }
        lock = granted;
        setRefused(false);
        granted.addEventListener('release', () => {
          // Hiding the page also releases the lock, and returning asks again.
          if (!stopped && document.visibilityState === 'visible') setRefused(true);
        });
      } catch {
        if (!stopped) setRefused(true);
      }
    };

    const onVisible = () => void request();
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [wanted]);

  return wanted && refused;
}

import { useCallback, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

interface SavedPosition {
  scrollY: number;
  anchorId?: string;
  savedAt: number;
}

const PREFIX = 'dn_scroll_pos:';

export function useScrollRestoration(ready: boolean) {
  const location = useLocation();
  const storageKey = `${PREFIX}${location.pathname}${location.search}`;
  const restoredKeyRef = useRef<string | null>(null);
  const throttleRef = useRef<number>(0);

  const savePosition = useCallback(
    (anchorId?: string) => {
      try {
        const existingRaw = sessionStorage.getItem(storageKey);
        const existing = existingRaw ? (JSON.parse(existingRaw) as SavedPosition) : null;
        const payload: SavedPosition = {
          scrollY: window.scrollY,
          anchorId: anchorId ?? existing?.anchorId,
          savedAt: Date.now(),
        };
        sessionStorage.setItem(storageKey, JSON.stringify(payload));
      } catch {
        // Ignore storage errors
      }
    },
    [storageKey]
  );

  // Throttled scroll listener + beforeunload/pagehide persistence
  useEffect(() => {
    const onScroll = () => {
      const now = Date.now();
      if (now - throttleRef.current < 150) return;
      throttleRef.current = now;
      savePosition();
    };

    const onBeforeUnload = () => {
      savePosition();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', onBeforeUnload);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', onBeforeUnload);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [savePosition]);

  // Restore once data has finished loading for the current route key
  useEffect(() => {
    if (!ready) return;
    if (restoredKeyRef.current === storageKey) return;
    restoredKeyRef.current = storageKey;

    try {
      const raw = sessionStorage.getItem(storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as SavedPosition;
      if (!saved || typeof saved.scrollY !== 'number') return;

      const runRestore = () => {
        if (saved.scrollY > 0) {
          window.scrollTo({ top: saved.scrollY, behavior: 'auto' });
          return;
        }
        if (saved.anchorId) {
          const el = document.querySelector<HTMLElement>(
            `[data-video-anchor="${CSS.escape(saved.anchorId)}"]`
          );
          if (el) {
            el.scrollIntoView({ behavior: 'auto', block: 'center' });
          }
        }
      };

      requestAnimationFrame(() => {
        runRestore();
        window.setTimeout(runRestore, 80);
      });
    } catch {
      // Ignore storage errors
    }
  }, [ready, storageKey]);

  return { savePosition };
}

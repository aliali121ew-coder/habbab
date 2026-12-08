import { useEffect, useRef } from 'react';

const mountedByLevel = new Map<number, number>();

/**
 * Depth-aware history handler for multi-level Worship navigation
 * (Worship Hub -> Section -> Category -> Reader).
 * Ensures the phone's Back button/gesture steps back one level at a time
 * instead of jumping straight back to the Home screen.
 */
export function useWorshipBack(level: number, onBack: () => void) {
  const backRef = useRef(onBack);
  backRef.current = onBack;

  useEffect(() => {
    mountedByLevel.set(level, (mountedByLevel.get(level) ?? 0) + 1);

    const prevState = (window.history.state && typeof window.history.state === 'object')
      ? window.history.state
      : {};
    if (Number(prevState.wspLevel ?? 0) < level) {
      window.history.pushState({ ...prevState, wspLevel: level }, '');
    }

    let leftByBack = false;
    const onPop = () => {
      const currentLevel = Number(window.history.state?.wspLevel ?? 0);
      if (currentLevel < level) {
        leftByBack = true;
        backRef.current();
      }
    };
    window.addEventListener('popstate', onPop);

    return () => {
      window.removeEventListener('popstate', onPop);
      const nextCount = Math.max(0, (mountedByLevel.get(level) ?? 1) - 1);
      mountedByLevel.set(level, nextCount);
      if (!leftByBack) {
        window.setTimeout(() => {
          if ((mountedByLevel.get(level) ?? 0) === 0 && Number(window.history.state?.wspLevel ?? 0) === level) {
            window.history.back();
          }
        }, 0);
      }
    };
  }, [level]);
}

export function WorshipBack({ level, onBack }: { level: number; onBack: () => void }) {
  useWorshipBack(level, onBack);
  return null;
}

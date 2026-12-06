import { useEffect, useRef } from 'react';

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
    const prevState = (window.history.state && typeof window.history.state === 'object')
      ? window.history.state
      : {};
    window.history.pushState({ ...prevState, wspLevel: level }, '');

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
      if (!leftByBack && Number(window.history.state?.wspLevel ?? 0) === level) {
        window.history.back();
      }
    };
  }, [level]);
}

export function WorshipBack({ level, onBack }: { level: number; onBack: () => void }) {
  useWorshipBack(level, onBack);
  return null;
}

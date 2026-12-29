import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { sender, SenderError, type SenderState } from './sender';

// How often the page asks the program where it stands; a linking code changes this often.
const EVERY_MS = 3000;

/** undefined: first answer not in yet; a string: why there is none. */
export function useSenderState() {
  const [state, setState] = useState<SenderState | string | undefined>(undefined);
  const load = useCallback(async () => {
    try { setState(await sender('/status')); } catch (failure) { setState(failure instanceof SenderError ? failure.message : ''); }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), EVERY_MS);
    return () => window.clearInterval(timer);
  }, [load]);
  return { state, setState, load };
}

interface Control {
  state: SenderState;
  /** A change; shows what went wrong at the top of the page and answers whether it was made. */
  act: (path: string, body?: object) => Promise<boolean>;
}
export const ControlContext = createContext<Control | null>(null);
export const useControl = () => useContext(ControlContext)!;

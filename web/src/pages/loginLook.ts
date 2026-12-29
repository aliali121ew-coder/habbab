import { useEffect, useState } from 'react';
import { api } from '../api';

export interface LoginPage { name: string | null; address: string | null; logo: string | null }
/** What the sign-in page shows until the manager sets something else (هوية المؤسسة ← صفحة الدخول). */
export const LOGIN_NAME = 'مؤسسة أحباب الحسين\nالثقافية الخيرية';
export const LOGIN_ADDRESS = 'بابل - قضاء الهاشمية - حي الزهراء';
export const LOGIN_LOGO = '/logo.webp';

const KEY = 'login-page';
const read = (): LoginPage | null => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as LoginPage | null; } catch { return null; }
};

/** The page's logo, name and address: the last ones this device saw, then the server's. On a device's first visit
 *  `known` stays false for a moment, so the old name is never shown before the new one. */
export function useLoginPage() {
  const [page, setPage] = useState(read);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), 1500);
    api<LoginPage>('/login-look').then((next) => {
      setPage(next);
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
    }).catch(() => setWaited(true)); // offline: what came with the app
    return () => window.clearTimeout(timer);
  }, []);
  return { known: page !== null || waited, name: page?.name ?? LOGIN_NAME, address: page?.address ?? LOGIN_ADDRESS, logo: page?.logo ?? LOGIN_LOGO };
}

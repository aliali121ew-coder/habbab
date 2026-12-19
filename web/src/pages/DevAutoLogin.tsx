import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../api';

// On this computer (localhost) the app opens without the login page while that page is being
// redesigned: it signs straight in as the local admin (POST /auth/dev-login, which the server
// refuses anywhere but a local development worker). If that fails, the usual page shows instead.
export const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

// After pressing «تسجيل الخروج» the login page shows, instead of signing straight back in, until
// someone signs in again (or the tab is closed).
const SIGNED_OUT = 'signed-out';
export function markSignedOut(out: boolean) {
  try { if (out) sessionStorage.setItem(SIGNED_OUT, '1'); else sessionStorage.removeItem(SIGNED_OUT); } catch { /* storage blocked */ }
}
function signedOut() {
  try { return sessionStorage.getItem(SIGNED_OUT) === '1'; } catch { return false; }
}

export function DevAutoLogin({ onDone, fallback }: { onDone: () => void; fallback: ReactNode }) {
  const [failed, setFailed] = useState(signedOut);
  useEffect(() => {
    if (signedOut()) return;
    api('/auth/dev-login', { method: 'POST', body: {} }).then(onDone).catch(() => setFailed(true));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (failed) return <>{fallback}</>;
  return <div className="boot" aria-busy="true"><span className="boot-star" /></div>;
}

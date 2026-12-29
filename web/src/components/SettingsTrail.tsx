import { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, Settings } from 'lucide-react';

// The way back to «الإعدادات» on an app page opened from one of its cards (system, activity, reports,
// ads…). The card leaves its target and title here; the trail shows while the user stays on that page.
const KEY = 'ahbab:from-settings';
const PARENT = { settings: { hash: '#/soon/settings', label: 'الإعدادات' }, server: { hash: '#/server', label: 'السيرفر' } };
interface Trail { hash: string; title: string; from?: keyof typeof PARENT }

export function openFromSettings(hash: string, title: string, from: keyof typeof PARENT = 'settings') {
  sessionStorage.setItem(KEY, JSON.stringify({ hash, title, from }));
  location.hash = hash;
}

const read = (): Trail | null => {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Trail | null; } catch { return null; }
};

export function SettingsTrail() {
  const [trail, setTrail] = useState<Trail | null>(null);
  useEffect(() => {
    const check = () => {
      const t = read();
      if (t && location.hash.startsWith(t.hash)) setTrail(t);
      else { if (t && !location.hash.startsWith('#/soon/settings')) sessionStorage.removeItem(KEY); setTrail(null); }
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []);
  if (!trail) return null;
  const parent = PARENT[trail.from ?? 'settings'];
  const back = () => { sessionStorage.removeItem(KEY); location.hash = parent.hash; };
  return (
    <nav className="set-trail" aria-label="المسار">
      <button type="button" className="set-trail-back" aria-label={`رجوع إلى ${parent.label}`} onClick={back}><ArrowRight size={18} aria-hidden /></button>
      <button type="button" className="set-trail-root" onClick={back}><Settings size={15} aria-hidden />{parent.label}</button>
      <ChevronLeft size={14} aria-hidden className="set-trail-sep" />
      <span>{trail.title}</span>
    </nav>
  );
}

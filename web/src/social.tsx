import type { ReactNode } from 'react';
import { whatsappDigits } from './pages/automation/sender';

export type NetworkId = 'facebook' | 'instagram' | 'telegram' | 'whatsapp' | 'tiktok' | 'youtube';

// The foundation's accounts, shown on the login page (before anyone signs in; signed-in pages
// read the links saved for the foundation). Put each account's address in
// `url`; an empty one still shows its icon (for the look) but is not a link.
export const SOCIAL: { id: NetworkId; name: string; url: string; icon: ReactNode }[] = [
  { id: 'facebook', name: 'فيسبوك', url: 'https://www.facebook.com/share/1AP3D6BtSR/', icon: <path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.4a22 22 0 0 0-2.5-.1c-2.5 0-4.1 1.5-4.1 4.2v2.3H7.4V14h2.8v8h3.3Z" /> },
  { id: 'instagram', name: 'إنستغرام', url: '', icon: <><rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.4" cy="6.6" r="1.3" /></> },
  { id: 'telegram', name: 'تيليغرام', url: 'https://t.me/+9647808337805', icon: <path d="M21.4 3.7 2.9 10.9c-1.3.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.5c.2.6.4.8.9.8s.7-.2 1-.5l2.3-2.2 4.8 3.6c.9.5 1.5.2 1.7-.8l3.2-15.2c.3-1.3-.5-1.9-1.5-1.4ZM17.6 7.5l-7.7 7-.3 3.1-1.4-4.5 9-5.7c.4-.2.7 0 .4.1Z" /> },
  { id: 'whatsapp', name: 'واتساب', url: 'https://wa.me/9647808337805', icon: <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3Z" /> },
  { id: 'tiktok', name: 'تيك توك', url: '', icon: <path transform="translate(1.9 1.9) scale(.84)" d="M12.53.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07Z" /> },
];

const EXTRA: Record<NetworkId, { color: string; example: string; base: string; hosts: string[] }> = {
  facebook: { color: '#1877f2', example: 'facebook.com/ahbab', base: 'https://www.facebook.com/', hosts: ['facebook.com', 'fb.com', 'fb.me'] },
  instagram: { color: '#d62e76', example: 'instagram.com/ahbab', base: 'https://www.instagram.com/', hosts: ['instagram.com'] },
  telegram: { color: '#2399d5', example: 't.me/ahbab', base: 'https://t.me/', hosts: ['t.me', 'telegram.me'] },
  whatsapp: { color: '#22b455', example: '07XXXXXXXXX', base: 'https://wa.me/', hosts: ['wa.me', 'whatsapp.com'] },
  tiktok: { color: '#111418', example: 'tiktok.com/@ahbab', base: 'https://www.tiktok.com/@', hosts: ['tiktok.com'] },
  youtube: { color: '#f03030', example: 'youtube.com/@ahbab', base: 'https://www.youtube.com/@', hosts: ['youtube.com', 'youtu.be'] },
};
/** Every network an account can be linked for. */
export const NETWORKS = [
  ...SOCIAL.map(({ id, name, icon }) => ({ id, name, icon })),
  { id: 'youtube' as const, name: 'يوتيوب', icon: <path fillRule="evenodd" d="M5.6 5h12.8A3.6 3.6 0 0 1 22 8.6v6.8a3.6 3.6 0 0 1-3.6 3.6H5.6A3.6 3.6 0 0 1 2 15.4V8.6A3.6 3.6 0 0 1 5.6 5Zm4.3 3.6v6.8l5.8-3.4-5.8-3.4Z" /> },
].map((n) => ({ ...n, ...EXTRA[n.id] }));

export function NetworkIcon({ id }: { id: NetworkId }) {
  const network = NETWORKS.find((n) => n.id === id)!;
  return <span className="net-icon" style={{ background: network.color }} aria-hidden><svg viewBox="0 0 24 24" fill="currentColor">{network.icon}</svg></span>;
}

/** What was typed (an address, a name or a phone) as the account's address; '' when it is not one. */
export function networkUrl(id: NetworkId, typed: string): string {
  const { base, hosts } = EXTRA[id];
  if (id === 'whatsapp' && /^[+\d\s-]+$/.test(typed)) { const digits = whatsappDigits(typed); return digits && base + digits; }
  if (!/[/:]/.test(typed) && !hosts.some((h) => typed.toLowerCase().endsWith(h))) return id !== 'whatsapp' && /^@?[\w.-]{2,60}$/.test(typed) ? base + typed.replace(/^@/, '') : '';
  try {
    const url = new URL(/^https?:\/\//i.test(typed) ? typed.replace(/^http:/i, 'https:') : `https://${typed}`);
    return hosts.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`)) && url.pathname.length > 1 ? url.href : '';
  } catch { return ''; }
}

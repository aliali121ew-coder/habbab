import { useEffect, useState } from 'react';
import { fetchAds, type Ad } from './adsStore';
import './adpick.css';

/** «ضمن إعلان» on an aid form: the open announcements that have a number. Nothing shows when there are none. */
export function AdPick({ value, onChange }: { value: number | undefined; onChange: (id: number | undefined) => void }) {
  const [ads, setAds] = useState<Ad[]>([]);
  useEffect(() => {
    let alive = true;
    // Without the list the aid is still recorded, only outside any announcement.
    fetchAds().then((list) => {
      if (!alive) return;
      const open = list.filter((a) => a.quota && !a.doneAt);
      setAds(open);
      // An announcement chosen beforehand that has since closed is dropped, not sent unseen.
      if (value && !open.some((a) => Number(a.id) === value)) onChange(undefined);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!ads.length) return null;
  const picked = ads.find((a) => Number(a.id) === value);
  return (
    <label className="ad-pick">
      <span>ضمن إعلان (اختياري)</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}>
        <option value="">— بدون —</option>
        {ads.map((a) => <option key={a.id} value={a.id}>{a.title} — بقي {a.quota! - a.given!}</option>)}
      </select>
      {picked && <small>بعد الحفظ يصير المتبقي {picked.quota! - picked.given! - 1}، ولا يُحسب من استلم سابقاً مرتين.</small>}
    </label>
  );
}

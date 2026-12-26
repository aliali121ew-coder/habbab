import { useEffect, useState } from 'react';
import { HandCoins, X } from 'lucide-react';
import { AID_SAVED, setDispense, useDispense } from '../dispense';
import { fetchAds, type Ad } from '../pages/ads/adsStore';
import '../pages/ads/adpick.css';

/** The line above the families and patients pages while handing out from an announcement. */
export function DispenseBar({ kind }: { kind: 'families' | 'patients' }) {
  const active = useDispense();
  const [ad, setAd] = useState<Ad>();
  useEffect(() => {
    if (!active) return undefined;
    const load = () => { fetchAds().then((list) => setAd(list.find((a) => Number(a.id) === active.id))).catch(() => {}); };
    load();
    window.addEventListener(AID_SAVED, load);
    return () => window.removeEventListener(AID_SAVED, load);
  }, [active?.id]);
  if (!active) return null;
  const left = ad?.quota ? Math.max(0, ad.quota - (ad.given ?? 0)) : null;
  const done = !!ad?.doneAt || left === 0;
  return (
    <div className={`dsp${done ? ' done' : ''}`} dir="rtl" role="status">
      <HandCoins size={20} aria-hidden />
      <p>
        <b>صرف مساعدة: {active.title}{left !== null && ` — ${done ? 'نفدت الحصة' : `بقي ${left} من ${ad!.quota}`}`}</b>
        {!done && <span>{kind === 'families' ? 'افتح العائلة وسجّل الصرف. غير المسجّلة أضفها أولاً من «إضافة عائلة».' : 'سجّل المساعدة عند المريض. غير المسجّل أضفه أولاً من «إضافة مريض».'}</span>}
      </p>
      <button type="button" onClick={() => { setDispense(null); window.location.hash = '#/ads'; }}><X size={16} aria-hidden />إنهاء</button>
    </div>
  );
}

import type { Ad } from './adsStore';

/** What is left of an announcement's number, as a line and a bar. */
export function QuotaBar({ ad }: { ad: Ad }) {
  if (!ad.quota) return null;
  const given = Math.min(ad.given ?? 0, ad.quota);
  return (
    <div className="ads-quota">
      <p><b>{ad.quota - given}</b> متبقٍ من {ad.quota}<span>وُزّع {given}</span></p>
      <i aria-hidden><i style={{ width: `${(given / ad.quota) * 100}%` }} /></i>
    </div>
  );
}

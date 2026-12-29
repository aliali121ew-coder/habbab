import { phonesLine, useBranding, type Branding } from '../../branding';
import { numDate } from '../../format';

/** A small printed sheet with the foundation's letterhead, showing what is being typed before it is saved. */
export function Paper({ part = 'all', with: typed = {} }: { part?: 'all' | 'head' | 'foot'; with?: Partial<Branding> }) {
  const b = { ...useBranding(), ...typed };
  const sign = (title: string, name: string | null, image: string | null) => (
    <div><small>{title}</small><b>{name}</b>{image ? <img src={image} alt="" /> : <i />}</div>
  );
  return (
    <figure className={`id-paper ${part}`} aria-label="معاينة الورقة المطبوعة">
      {part !== 'foot' && (
        <header>
          {b.logo && <img src={b.logo} alt="" />}
          <div><b>{b.name}</b><span>{b.address}</span><bdi dir="ltr">{phonesLine(b.phones)}</bdi></div>
        </header>
      )}
      {part === 'all' && <div className="id-lines" aria-hidden><i /><i /><i /><i /><i /></div>}
      {part !== 'head' && (
        <footer>
          {sign('المحاسب', b.accountant_name, b.signature)}
          <div><small>الختم</small><span className="id-seal">{b.stamp ? <img src={b.stamp} alt="" /> : <i />}</span><bdi dir="ltr">{numDate(new Date())}</bdi><span>{b.stamp_place}</span></div>
          {sign('مدير المؤسسة', b.manager_name, b.signature2)}
        </footer>
      )}
    </figure>
  );
}

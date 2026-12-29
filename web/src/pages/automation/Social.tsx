import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink } from 'lucide-react';
import { api, ApiError } from '../../api';
import { useBranding } from '../../branding';
import { NetworkIcon, NETWORKS, networkUrl, type NetworkId } from '../../social';

type Links = Partial<Record<NetworkId, string>>;

// ربط التواصل الاجتماعي: the foundation's own accounts, shown to its people on «من نحن».
export function Social() {
  const brand = useBranding();
  const [form, setForm] = useState<Links>(brand.social ?? {});
  const [bad, setBad] = useState<NetworkId | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setForm(brand.social ?? {}), [brand.social]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const social: Links = {};
    for (const n of NETWORKS) {
      const typed = (form[n.id] ?? '').trim();
      if (!typed) continue;
      const url = networkUrl(n.id, typed);
      if (!url) { setBad(n.id); setSaid({ ok: false, text: `رابط ${n.name} غير صحيح` }); return; }
      social[n.id] = url;
    }
    setBad(null);
    setBusy(true);
    try {
      await api('/branding/social', { method: 'PUT', body: social });
      await brand.reload();
      setSaid({ ok: true, text: 'حُفظت الحسابات' });
    } catch (failure) {
      setSaid({ ok: false, text: failure instanceof ApiError ? failure.message : 'تعذّر الحفظ' });
    } finally { setBusy(false); }
  };

  return (
    <form className="am-nets" onSubmit={save}>
      {NETWORKS.map((n) => {
        const linked = brand.social?.[n.id];
        return (
          <section key={n.id} className={`am-card am-net${linked ? ' linked' : ''}`}>
            <header>
              <NetworkIcon id={n.id} />
              <div><h3>{n.name}</h3><span className="am-net-state"><i aria-hidden />{linked ? 'مرتبط' : 'غير مرتبط'}</span></div>
              {linked && <a className="am-net-open" href={linked} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden /> فتح</a>}
            </header>
            <input dir="ltr" maxLength={300} value={form[n.id] ?? ''} placeholder={n.example} aria-label={`حساب ${n.name}`} aria-invalid={bad === n.id}
              onChange={(e) => { setForm({ ...form, [n.id]: e.target.value }); setSaid(null); }} />
          </section>
        );
      })}
      <div className="am-save">
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ الحسابات'}</button>
        {said && <span role="status" className={said.ok ? '' : 'bad'}>{said.text}</span>}
        <p>الصق رابط الحساب أو اكتب اسمه، وامسح الخانة لإلغاء ربطه. تظهر الحسابات في صفحة «من نحن».</p>
      </div>
    </form>
  );
}

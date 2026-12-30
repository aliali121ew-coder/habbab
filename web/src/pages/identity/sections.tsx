import { useEffect, useState } from 'react';
import { ExternalLink, Trophy } from 'lucide-react';
import { api, type Me } from '../../api';
import { useBranding } from '../../branding';
import emblemUrl from '../../assets/about/emblem.webp';
import { OWNER_FOUNDATION, VISION, VISION_OWN, WORK_IDS, WORKS, type Work, type WorkId } from '../about/defaults';
import { LOGIN_ADDRESS, LOGIN_LOGO, LOGIN_NAME } from '../loginLook';
import { ImageCard } from './ImageCard';
import { Paper } from './Paper';
import { cleanPhones, Field, PartForm, Phones } from './fields';

const patch = (body: object) => api('/branding', { method: 'PATCH', body });
const BACK_OWN = 'ترجع مكانها الصورة الأصلية للمؤسسة.';
const EMPTY = 'يبقى مكانها فارغاً في الأوراق المطبوعة.';
const isOwn = (me: Me) => me.foundation_id === OWNER_FOUNDATION;
export const aboutEmblem = (me: Me, brand: { emblem?: string | null; logo: string | null }) => brand.emblem ?? (isOwn(me) ? emblemUrl : brand.logo);

export function Logos({ me }: { me: Me }) {
  const brand = useBranding();
  const emblem = aboutEmblem(me, brand);
  return (
    <div className="id-three">
      <ImageCard kind="logo" title="الشعار الرئيسي" hint="للتطبيق وكل ما يُطبع" url={brand.logo} uses={['أعلى التطبيق', 'القائمة الجانبية', 'كل الأوراق', 'الجوائز']} afterRemove={isOwn(me) ? BACK_OWN : EMPTY} />
      <ImageCard kind="emblem" title="شعار «من نحن»" hint="الصورة الكبيرة في صفحة التعريف" url={emblem} uses={['صفحة من نحن']} afterRemove={isOwn(me) ? BACK_OWN : 'يظهر الشعار الرئيسي مكانها.'} />
      <section className="am-card id-see">
        <h3>هكذا يظهر</h3>
        <div className="id-bar"><span>{brand.logo && <img src={brand.logo} alt="" />}</span><b>{brand.name}</b><i /><i /><i /></div>
        <div className="id-banner"><b>{brand.name}</b>{emblem && <img src={emblem} alt="" />}</div>
        <Paper part="head" />
      </section>
    </div>
  );
}

export function Stamp({ me }: { me: Me }) {
  const brand = useBranding();
  const [place, setPlace] = useState(brand.stamp_place ?? '');
  useEffect(() => setPlace(brand.stamp_place ?? ''), [brand.stamp_place]);
  return (
    <div className="id-two">
      <ImageCard ink kind="stamp" title="صورة الختم" hint="صوّر الختم على ورقة بيضاء، وتُزال الخلفية هنا" url={brand.stamp} uses={['الكشوف', 'السجلات', 'التقارير', 'وصل المساعدة']} afterRemove={isOwn(me) ? BACK_OWN : EMPTY} />
      <div className="id-stack">
        <PartForm save={() => patch({ stamp_place: place.trim() || null })}>
          <h3>المكان تحت الختم</h3>
          <Field label="المحافظة والقضاء" value={place} onChange={setPlace} max={60} placeholder="المحافظة - القضاء" />
        </PartForm>
        <section className="am-card id-see grow"><h3>هكذا يُطبع</h3><Paper part="foot" with={{ stamp_place: place }} /></section>
      </div>
    </div>
  );
}

export function Signatures({ me }: { me: Me }) {
  const brand = useBranding();
  const [accountant, setAccountant] = useState(brand.accountant_name ?? '');
  const [manager, setManager] = useState(brand.manager_name ?? '');
  useEffect(() => { setAccountant(brand.accountant_name ?? ''); setManager(brand.manager_name ?? ''); }, [brand.accountant_name, brand.manager_name]);
  const after = isOwn(me) ? BACK_OWN : EMPTY;
  return (
    <div className="id-three">
      <ImageCard ink kind="signature" title="توقيع المحاسب" hint="وقّع على ورقة بيضاء وصوّرها" url={brand.signature} uses={['كل الأوراق المعتمدة']} afterRemove={after}>
        <PartForm className="id-inline" button="حفظ الاسم" save={() => patch({ accountant_name: accountant.trim() || null })}><Field label="الاسم فوق التوقيع" value={accountant} onChange={setAccountant} max={80} /></PartForm>
      </ImageCard>
      <ImageCard ink kind="signature2" title="توقيع المدير" hint="وقّع على ورقة بيضاء وصوّرها" url={brand.signature2} uses={['كل الأوراق المعتمدة']} afterRemove={after}>
        <PartForm className="id-inline" button="حفظ الاسم" save={() => patch({ manager_name: manager.trim() || null })}><Field label="الاسم فوق التوقيع" value={manager} onChange={setManager} max={80} /></PartForm>
      </ImageCard>
      <section className="am-card id-see"><h3>هكذا تُطبع</h3><Paper with={{ accountant_name: accountant, manager_name: manager }} /></section>
    </div>
  );
}

/** The images a sheet or a file also takes, each a way to its own section. */
export function Rest({ contact = false }: { contact?: boolean }) {
  const { logo, stamp, signature, signature2 } = useBranding();
  return (
    <section className="am-card id-rest">
      <h3>وتأخذ أيضاً</h3>
      <div>
        {([['logos', 'الشعار', [logo]], ['stamp', 'الختم', [stamp]], ['signatures', 'التواقيع', [signature, signature2]]] as const).map(([id, name, images]) => (
          <a key={id} href={`#/identity/${id}`}><span className={id}>{images.map((src, at) => src && <img key={at} src={src} alt="" />)}</span><b>{name}</b></a>
        ))}
      </div>
      {contact && <a className="btn" href="#/identity/print">الأرقام والعنوان</a>}
    </section>
  );
}

export function Print({ me }: { me: Me }) {
  const brand = useBranding();
  const [address, setAddress] = useState(brand.address ?? '');
  const [phones, setPhones] = useState(brand.phones);
  useEffect(() => { setAddress(brand.address ?? ''); setPhones(brand.phones); }, [brand.address, brand.phones]);
  return (
    <div className="id-two">
      <div className="id-stack"><PartForm save={() => patch({ address: address.trim() || null, phones: cleanPhones(phones) })}>
        <h3>رأس الورقة</h3>
        <div className="id-name"><b>{brand.name}</b><small>{me.is_system ? 'الاسم الرسمي ثابت في سجل المؤسسات' : 'الاسم الرسمي يغيّره مدير النظام'}</small></div>
        <Field label="العنوان الكامل" value={address} onChange={setAddress} max={160} placeholder="المحافظة - القضاء - الحي" />
        <Phones value={phones} onChange={setPhones} />
      </PartForm><Rest /></div>
      <section className="am-card id-see"><h3>هكذا تُطبع</h3><Paper with={{ address, phones: cleanPhones(phones) }} /></section>
    </div>
  );
}

export function Files() {
  const brand = useBranding();
  const [line, setLine] = useState(brand.share_line ?? '');
  useEffect(() => setLine(brand.share_line ?? ''), [brand.share_line]);
  return (
    <div className="id-two">
      <div className="id-stack"><PartForm save={() => patch({ share_line: line.trim() || null })}>
        <h3>السطر أسفل الصور المُرسلة</h3>
        <Field label="عنوان أو هاتف أو عبارة قصيرة" value={line} onChange={setLine} max={90} placeholder={brand.address ?? 'المحافظة - القضاء'} />
        <p>يُكتب أسفل صور المسابقات والإعلانات عند مشاركتها. إذا تركته فارغاً يُكتب عنوان الطباعة.</p>
        <p>أما كشوف وسجلات PDF فترسل كما تُطبع، بصورها أدناه.</p>
      </PartForm><Rest /></div>
      <section className="am-card id-see"><h3>هكذا تصل الصورة</h3>
        <figure className="id-pic" aria-label="معاينة صورة المشاركة"><div aria-hidden><Trophy size={62} strokeWidth={1.4} /></div><b>عنوان المسابقة</b><strong>{brand.name}</strong><span>{line.trim() || brand.address}</span></figure>
      </section>
    </div>
  );
}

/** The sign-in page in small: the green side with what can be changed, and the form that stays as it is. */
export function LoginMini({ name, address }: { name?: string; address?: string }) {
  const brand = useBranding();
  return (
    <figure className="id-login" aria-label="معاينة صفحة الدخول">
      <div className="id-login-side">
        <img src={brand.login ?? LOGIN_LOGO} alt="" />
        <b>{name ?? brand.login_name ?? LOGIN_NAME}</b>
        <strong>عطاء الحسين</strong>
        <span>{address ?? brand.login_address ?? LOGIN_ADDRESS}</span>
      </div>
      <div className="id-login-form" aria-hidden><b>تسجيل الدخول</b><i /><i /><i /></div>
    </figure>
  );
}

export function LoginPart() {
  const brand = useBranding();
  const [first, second = ''] = (brand.login_name ?? LOGIN_NAME).split('\n');
  const [d, setD] = useState({ first, second, address: brand.login_address ?? LOGIN_ADDRESS });
  useEffect(() => setD({ first, second, address: brand.login_address ?? LOGIN_ADDRESS }), [first, second, brand.login_address]);
  const set = (next: Partial<typeof d>) => setD({ ...d, ...next });
  // An empty name or address goes back to the first one, and the preview says so.
  const name = d.first.trim() ? [d.first, d.second].map((x) => x.trim()).filter(Boolean).join('\n') : LOGIN_NAME;
  const address = d.address.trim() || LOGIN_ADDRESS;
  const save = async () => {
    await patch({ login_name: name === LOGIN_NAME ? null : name, login_address: address === LOGIN_ADDRESS ? null : address });
    const [one, two = ''] = name.split('\n');
    setD({ first: one, second: two, address });
  };
  return (
    <div className="id-two">
      <ImageCard kind="login" title="شعار صفحة الدخول" hint="يراه الجميع قبل تسجيل الدخول" url={brand.login ?? LOGIN_LOGO} uses={['صفحة الدخول على الكمبيوتر', 'صفحة الدخول على الهاتف']} afterRemove={BACK_OWN} />
      <div className="id-stack">
        <PartForm save={save}>
          <h3>الاسم والعنوان</h3>
          <div className="id-pair">
            <Field label="الاسم، السطر الأول" value={d.first} onChange={(x) => set({ first: x })} max={26} />
            <Field label="السطر الثاني (اختياري)" value={d.second} onChange={(x) => set({ second: x })} max={26} />
          </div>
          <Field label="العنوان" value={d.address} onChange={(x) => set({ address: x })} max={60} />
          <p>يظهر الاسم والعنوان على الكمبيوتر والآيباد، وعلى الهاتف يظهر الشعار وحده.</p>
        </PartForm>
        <section className="am-card id-see grow"><h3>هكذا تظهر</h3><LoginMini name={name} address={address} /></section>
      </div>
    </div>
  );
}

const workOf = (saved: Partial<Record<WorkId, Work>> | undefined) => Object.fromEntries(WORK_IDS.map((id) => [id, saved?.[id] ?? WORKS[id]])) as Record<WorkId, Work>;
export function About({ me }: { me: Me }) {
  const brand = useBranding();
  const own = isOwn(me);
  const first = own ? VISION_OWN : VISION;
  const saved = brand.about;
  const read = () => ({ vision: saved?.vision ?? first, address: saved?.address ?? '', phones: saved?.phones ?? [], map: saved?.map ?? '', works: workOf(saved?.works) });
  const [d, setD] = useState(read);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setD(read()), [saved]);
  const set = (next: Partial<typeof d>) => setD({ ...d, ...next });
  const save = () => {
    const vision = d.vision.trim();
    const phones = cleanPhones(d.phones);
    const same = JSON.stringify(d.works) === JSON.stringify(workOf(undefined));
    return api('/branding/about', { method: 'PUT', body: {
      ...(vision && vision !== first ? { vision } : {}), ...(d.address.trim() ? { address: d.address.trim() } : {}), ...(phones.length ? { phones } : {}),
      ...(d.map.trim() ? { map: d.map.trim() } : {}), ...(same ? {} : { works: d.works }),
    } });
  };
  return (
    <PartForm className="id-about" button="حفظ صفحة من نحن" save={save}>
      <section className="am-card">
        <header><h3>رؤيتنا ورسالتنا</h3><a className="btn" href="#/about"><ExternalLink size={16} aria-hidden /> فتح الصفحة</a></header>
        <Field label="النص" value={d.vision} onChange={(vision) => set({ vision })} max={600} rows={5} />
      </section>
      <section className="am-card">
        <h3>تواصل معنا</h3>
        <div className="id-pair">
        <Field label="المقر الرئيسي" value={d.address} onChange={(address) => set({ address })} max={160} placeholder={brand.address ?? 'المحافظة - القضاء - الحي'} />
        <Field label="رابط الموقع على خرائط Google" value={d.map} onChange={(map) => set({ map })} max={500} ltr placeholder="https://maps.app.goo.gl/…" />
        </div>
        <Phones value={d.phones} onChange={(phones) => set({ phones })} placeholder={brand.phones[0]} />
        <p>ما تتركه فارغاً يُؤخذ من بيانات الطباعة.</p>
      </section>
      <section className="am-card id-works">
        <h3>مجالات عملنا</h3>
        <div>
          {WORK_IDS.map((id) => {
            const w = d.works[id];
            const change = (next: Partial<Work>) => set({ works: { ...d.works, [id]: { ...w, ...next } } });
            return (
              <fieldset key={id} className={id}>
                <legend>{WORKS[id].title}</legend>
                <Field label="العنوان" value={w.title} onChange={(title) => change({ title })} max={40} />
                <Field label="الوسم" value={w.badge} onChange={(badge) => change({ badge })} max={24} />
                <Field label="الوصف" value={w.text} onChange={(text) => change({ text })} max={90} />
              </fieldset>
            );
          })}
        </div>
      </section>
    </PartForm>
  );
}

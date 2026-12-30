import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, Layers, MapPin, Phone, Trophy } from 'lucide-react';
import type { Me } from '../../api';
import { phonesLine, useBranding, type Branding } from '../../branding';
import { NetworkIcon, NETWORKS } from '../../social';
import { Social } from '../automation/Social';
import { OWNER_FOUNDATION, VISION, VISION_OWN } from '../about/defaults';
import { NoticeMini, NoticePage } from './Notice';
import { pagesFor, PagesMap } from './PagesMap';
import { Paper } from './Paper';
import { About, aboutEmblem, Files, LoginMini, LoginPart, Logos, Print, Signatures, Stamp } from './sections';
import '../automation/automation.css';
import './identity.css';

const SECTIONS: { id: string; title: string; hint: string; page: (me: Me) => ReactNode }[] = [
  { id: 'logos', title: 'الشعارات', hint: 'للتطبيق والأوراق ومن نحن', page: (me) => <Logos me={me} /> },
  { id: 'stamp', title: 'الختم', hint: 'صورته ومكانه', page: (me) => <Stamp me={me} /> },
  { id: 'signatures', title: 'التواقيع', hint: 'المحاسب والمدير', page: (me) => <Signatures me={me} /> },
  { id: 'print', title: 'بيانات الطباعة', hint: 'العنوان والهواتف', page: (me) => <Print me={me} /> },
  { id: 'files', title: 'الصور والملفات', hint: 'السطر أسفل الصور المُرسلة', page: () => <Files /> },
  { id: 'notice', title: 'التبليغ', hint: 'نص تبليغ المتأخرين وشكله', page: () => <NoticePage /> },
  { id: 'login', title: 'صفحة الدخول', hint: 'شعارها واسمها وعنوانها', page: () => <LoginPart /> },
  { id: 'about', title: 'من نحن', hint: 'الرؤية والتواصل ومجالات العمل', page: (me) => <About me={me} /> },
  { id: 'social', title: 'التواصل الاجتماعي', hint: 'حسابات المؤسسة وروابطها', page: () => <Social /> },
  { id: 'pages', title: 'خريطة الصفحات', hint: 'ما يتغيّر وما الثابت', page: (me) => <PagesMap own={me.foundation_id === OWNER_FOUNDATION} /> },
];
// The sign-in page is one for the whole app, and foundation 1's to change; the notice is its own too.
const sectionsOf = (me: Me) => SECTIONS.filter((s) => !['login', 'notice'].includes(s.id) || me.foundation_id === OWNER_FOUNDATION);
const fromHash = (me: Me) => sectionsOf(me).find((s) => location.hash === `#/identity/${s.id}`) ?? null;

/** What a complete identity has, and the section that fills each. */
const needs = (b: Branding): [string, string, boolean][] => [
  ['الشعار', 'logos', !!b.logo], ['الختم', 'stamp', !!b.stamp], ['مكان الختم', 'stamp', !!b.stamp_place],
  ['توقيع المحاسب', 'signatures', !!b.signature], ['اسم المحاسب', 'signatures', !!b.accountant_name],
  ['توقيع المدير', 'signatures', !!b.signature2], ['اسم المدير', 'signatures', !!b.manager_name],
  ['العنوان', 'print', !!b.address], ['الهواتف', 'print', b.phones.length > 0], ['حسابات التواصل', 'social', Object.keys(b.social ?? {}).length > 0],
];

// بيانات المؤسسة والهوية: each part on its own page; the cards show the parts themselves, as they are now.
export function IdentityPage({ me }: { me: Me }) {
  const [section, setSection] = useState(() => fromHash(me));
  useEffect(() => {
    const read = () => { setSection(fromHash(me)); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [me]);
  if (!section) return <Overview me={me} />;
  return (
    <div className="am id">
      <header className="am-title">
        <a className="am-back" href="#/identity" aria-label="رجوع إلى هوية المؤسسة"><ArrowRight size={20} aria-hidden /></a>
        <div><nav aria-label="المسار"><a href="#/identity">هوية المؤسسة</a><ChevronLeft size={13} aria-hidden /><span>{section.title}</span></nav><h1>{section.title}</h1></div>
      </header>
      {section.page(me)}
    </div>
  );
}

function Overview({ me }: { me: Me }) {
  const brand = useBranding();
  const list = needs(brand);
  const missing = list.filter(([, , done]) => !done);
  const emblem = aboutEmblem(me, brand);
  const pages = pagesFor(me.foundation_id === OWNER_FOUNDATION);
  const fixed = pages.filter((p) => p.kind === 'fixed').length;
  const image = (url: string | null) => (url ? <img src={url} alt="" /> : <small>لا توجد صورة</small>);
  const shows: Record<string, ReactNode> = {
    logos: <>{image(brand.logo)}{emblem !== brand.logo && image(emblem)}</>,
    stamp: image(brand.stamp),
    signatures: <>{image(brand.signature)}{image(brand.signature2)}</>,
    print: <Paper />,
    files: <figure className="id-pic"><div><Trophy size={30} strokeWidth={1.5} /></div><strong>{brand.name}</strong><span>{brand.share_line ?? brand.address}</span></figure>,
    notice: <NoticeMini />,
    login: <LoginMini />,
    about: <p>{brand.about?.vision ?? (me.foundation_id === OWNER_FOUNDATION ? VISION_OWN : VISION)}</p>,
    social: NETWORKS.map((n) => <span key={n.id} className={brand.social?.[n.id] ? '' : 'none'}><NetworkIcon id={n.id} /></span>),
    pages: <><div><b>{pages.length - fixed}</b><small>تتغيّر من هنا</small></div><div><b>{fixed}</b><small>ثابتة</small></div></>,
  };
  return (
    <div className="am am-hub id">
      <section className="id-hero">
        <a className="am-hero-back" href="#/soon/settings" aria-label="رجوع إلى الإعدادات" title="الإعدادات"><ArrowRight size={20} aria-hidden /></a>
        <span className="id-medal">{brand.logo ? <img src={brand.logo} alt="" /> : <b aria-hidden>{brand.name.slice(0, 1)}</b>}</span>
        <div className="id-hero-text">
          <small>هوية المؤسسة</small>
          <h1>{brand.name}</h1>
          <p>{brand.address && <span><MapPin size={15} aria-hidden />{brand.address}</span>}{brand.phones.length > 0 && <span><Phone size={15} aria-hidden /><bdi dir="ltr">{phonesLine(brand.phones)}</bdi></span>}</p>
        </div>
        <div className="id-done">
          <b>{missing.length ? `اكتمل ${list.length - missing.length} من ${list.length}` : 'الهوية مكتملة'}</b>
          <div aria-hidden>{list.map(([name, , done]) => <i key={name} className={done ? 'on' : ''} />)}</div>
          {missing.length > 0 && <p>ينقص: {missing.slice(0, 3).map(([name, id]) => <a key={name} href={`#/identity/${id}`}>{name}</a>)}</p>}
        </div>
      </section>
      <div className={`id-grid${sectionsOf(me).length > 8 ? ' ten' : ''}`}>
        {sectionsOf(me).map((s) => (
          <a key={s.id} className={`id-card ${s.id === 'login' ? 'signin' : s.id}`} href={`#/identity/${s.id}`}>
            <div className="id-show" aria-hidden>{shows[s.id]}</div>
            <div className="id-foot">{s.id === 'pages' && <Layers size={19} aria-hidden />}<div><h2>{s.title}</h2><p>{s.hint}</p></div><ChevronLeft size={19} aria-hidden /></div>
          </a>
        ))}
      </div>
    </div>
  );
}

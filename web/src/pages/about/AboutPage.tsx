import { ArrowLeft, FileText, MapPin, Phone, ShieldCheck } from 'lucide-react';
import type { Feature, Me } from '../../api';
import { useBranding } from '../../branding';
import { hasFeature } from '../../features';
import { SOCIAL } from '../../social';
import emblemUrl from '../../assets/about/emblem.webp';
import techUrl from '../../assets/about/tech.webp';
import careUrl from '../../assets/about/care.webp';
import worshipUrl from '../../assets/about/worship.webp';
import boxUrl from '../../assets/about/box.webp';
import './about.css';

// The emblem, the accounts and the wording belong to foundation 1; another foundation shows its
// own logo, address and phones, and a plain sentence.
const OWNER_FOUNDATION = 1;

const WORK: { feature: Feature; tone: string; art: string; badge: string; title: string; text: string }[] = [
  { feature: 'subscribers', tone: 'green', art: techUrl, badge: 'تقني متكامل', title: 'العمل الخيري والتقني', text: 'تنظيم التحصيلات والمساعدات' },
  { feature: 'families', tone: 'gold', art: careUrl, badge: 'رعاية شاملة', title: 'رعاية المتعففين', text: 'سلال غذائية ودعم وعلاج وكفالة أيتام' },
  { feature: 'worship', tone: 'blue', art: worshipUrl, badge: 'خدمات روحية', title: 'العبادة والثقافة', text: 'مواقيت الصلاة والأدعية والزيارات' },
  { feature: 'expenses', tone: 'mint', art: boxUrl, badge: 'أمانة وشفافية', title: 'صناديق الصدقات', text: 'توزيع دوري وإحصاء دقيق' },
];

// The headquarters of foundation 1 on Google Maps: «حسينية أحباب الحسين (ع)», pinned. The address of the frame is
// allowed in web/public/_headers (frame-src).
const HQ_MAP = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d900!2d44.659629!3d32.3684817!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x1558ed2ffed647cd%3A0x78b727211849cab2!2z2K3Ys9mK2YbZitipINij2K3YqNin2Kgg2KfZhNit2LPZitmGICjYuSk!5e1!3m2!1sar!2siq!4v1798116745501!5m2!1sar!2siq';
const HQ_PLACE = 'https://www.google.com/maps?cid=8698464228384295602';

const digits = (phone: string) => phone.replace(/\D/g, '');
const goBack = () => { if (window.history.length > 1) window.history.back(); else window.location.hash = '#/'; };

// Lace corner of the green banner.
function Lace({ side }: { side: 'start' | 'end' }) {
  return (
    <svg className={`ab-lace ${side}`} viewBox="0 0 100 100" fill="none" stroke="currentColor" aria-hidden>
      <path strokeWidth="1.6" d="M0 92c10 0 14-6 14-14 10 2 18-4 18-14 10 2 18-5 18-15 10 1 17-7 16-17 9 0 15-6 15-15 7 0 11-7 11-17" />
      <path strokeWidth=".8" d="M0 80c6 0 8-4 8-10 9 1 16-5 16-13 9 1 16-6 16-14 9 0 15-7 14-15 8 0 13-5 13-13 6 0 9-6 9-15M0 60c14 0 24-10 24-24S38 12 60 0M0 40c10 0 16-6 16-16S26 8 40 0M0 20C10 20 20 10 20 0" />
      <circle cx="16" cy="16" r="9" strokeWidth=".8" /><circle cx="16" cy="16" r="4" strokeWidth=".8" /><circle cx="42" cy="28" r="5" strokeWidth=".8" /><circle cx="26" cy="46" r="5" strokeWidth=".8" />
    </svg>
  );
}

const Flourish = () => (
  <svg className="ab-flourish" viewBox="0 0 90 20" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
    <path d="M0 10h58" /><path d="M58 10c4-7 11-7 13 0-2 7-9 7-13 0Zm13 0c2-5 8-6 11-3-1 2-3 3-5 3 2 0 4 1 5 3-3 3-9 2-11-3Z" /><path d="M64 4c1-3 4-4 6-2M64 16c1 3 4 4 6 2" />
  </svg>
);

/** «عن المؤسسة» (menu: من نحن), after the manager's own picture; contact details come from the settings. */
export function AboutPage({ me }: { me: Me }) {
  const brand = useBranding();
  const own = me.foundation_id === OWNER_FOUNDATION;
  const logo = own ? emblemUrl : brand.logo;
  const work = WORK.filter((item) => hasFeature(me, item.feature));
  const accounts = own ? SOCIAL.filter((account) => account.url) : [];
  const mark = logo ? <img src={logo} alt="" /> : <span aria-hidden>{brand.name.slice(0, 1)}</span>;
  const liveMap = own && navigator.onLine; // offline: the drawn map stands in
  const nothing = !brand.address && brand.phones.length === 0;

  return (
    <div dir="rtl" className="ab-root">
      <header className="ab-top">
        <span className="ab-top-logo">{mark}</span>
        <h1>عن المؤسسة</h1>
        <button type="button" className="ab-back" aria-label="رجوع" onClick={goBack}><ArrowLeft size={20} aria-hidden /></button>
      </header>

      <section className="ab-banner">
        <Lace side="start" /><Lace side="end" />
        <div className="ab-banner-t">
          <h2>{brand.name}</h2>
          <p className="ab-app"><span>تطبيق عطاء الحسين</span></p>
        </div>
        <span className="ab-emblem">{mark}</span>
      </section>

      <section className="ab-vision">
        <h2><Flourish />رؤيتنا ورسالتنا<Flourish /></h2>
        <p>{own
          ? 'نسعى لتقديم يد العون والرعاية الشاملة للعوائل المتعففة، ورعاية المرضى، وكفالة الأيتام، وتنظيم العمل الخيري بأساليب تقنية حديثة وموثوقة.'
          : 'نسعى لتقديم يد العون للمحتاجين، وتنظيم العمل الخيري بأساليب تقنية حديثة وموثوقة.'}</p>
      </section>

      {own && work.length > 0 && (
        <section aria-labelledby="ab-work">
          <div className="ab-h"><h2 id="ab-work">أبرز مجالات عملنا</h2><i aria-hidden /></div>
          <p className="ab-sub">ركائز الخدمة والعطاء بالمؤسسة</p>
          <ul className="ab-work">
            {work.map((item, index) => (
              <li key={item.feature} className={item.tone}>
                <span className="ab-badge"><bdi>{String(index + 1).padStart(2, '0')}</bdi> • {item.badge}</span>
                <div><h3>{item.title}</h3><img src={item.art} alt="" /></div>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="ab-contact">
        <div className="ab-h"><h2 id="ab-contact">تواصل معنا</h2><i aria-hidden /></div>
        <p className="ab-sub">نحن في خدمتكم دائماً <b className="ab-dot" aria-hidden /></p>
        <div className="ab-contact">
          {brand.address && (
            <div className={liveMap ? 'ab-place live' : 'ab-place'}>
              <div>
                <b>المقر الرئيسي: {brand.address}</b>
                <a href={own ? HQ_PLACE : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${brand.address} العراق`)}`} target="_blank" rel="noopener noreferrer">عرض الموقع على الخريطة <ArrowLeft size={14} aria-hidden /></a>
              </div>
              {liveMap ? (
                <iframe className="ab-frame" src={HQ_MAP} title="خريطة المقر الرئيسي" loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
              ) : <span className="ab-map" aria-hidden>
                <svg viewBox="0 0 180 72" preserveAspectRatio="xMidYMid slice">
                  <path className="g" d="M0 46h34l12 26H0ZM112 0h44l-10 26-30-4ZM128 50l34 4-6 18h-34Z" />
                  <path className="r" d="M-4 34 70 20l116 22M44-4l30 82M100-4 88 78M-4 60l70-10 60 14 60-8M150-4l-20 82M20-4l-8 82" />
                  <path className="y" d="M104-4c6 30 28 44 80 60" />
                </svg>
                <MapPin size={28} />
              </span>}
            </div>
          )}
          {brand.phones.map((phone, index) => (
            <a key={phone} className="ab-phone" href={`tel:${digits(phone)}`}>
              <Phone size={17} aria-hidden /><small>{index === 0 ? 'هاتف المؤسسة' : 'اتصل الآن'}</small><bdi dir="ltr">{phone}</bdi>
            </a>
          ))}
          {nothing && me.role === 'admin' && <p className="ab-empty">لم يُضف العنوان والهواتف بعد. أضفها من <a href="#/soon/settings">الإعدادات</a> ← بيانات المؤسسة والهوية.</p>}
          {accounts.length > 0 && (
            <div className="ab-social">
              <div>
                {accounts.map((account) => (
                  <a key={account.name} data-net={account.name} href={account.url} target="_blank" rel="noopener noreferrer" aria-label={account.name} title={account.name}>
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{account.icon}</svg>
                  </a>
                ))}
              </div>
              <small>تابعنا عبر منصاتنا الرسمية</small>
            </div>
          )}
        </div>
      </section>

      <nav className="ab-legal" aria-label="الشروط والخصوصية">
        <a href="/privacy.html" target="_blank" rel="noopener"><ShieldCheck size={16} aria-hidden />سياسة الخصوصية</a>
        <a href="/terms.html" target="_blank" rel="noopener"><FileText size={16} aria-hidden />الشروط</a>
      </nav>
    </div>
  );
}

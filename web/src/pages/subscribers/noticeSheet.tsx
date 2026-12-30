import type { CSSProperties, ReactNode } from 'react';
import { MapPin, Phone } from 'lucide-react';
import FIRST_BACKGROUND from '../../assets/late-notice.webp';
import { useBranding } from '../../branding';
import './lateNotice.css';

export { FIRST_BACKGROUND };

/** What can be left out of the sheet. */
export const NOTICE_PARTS = {
  logo: 'الشعار', sun: 'شعاع الشمس', frame: 'إطار الاسم', line: 'الخط المزخرف', stamp: 'الختم', signature: 'توقيع المدير', phones: 'الأرقام', address: 'العنوان',
} as const;
export type NoticePart = keyof typeof NOTICE_PARTS;

export interface Notice {
  label: string;
  /** Empty: the foundation's own name. */
  title: string;
  /** A line is a paragraph; {…} is filled for each subscriber, and *…* is written in gold. */
  body: string;
  sign: string;
  ink: string;
  mark: string;
  head: string;
  hide: NoticePart[];
}

/** The words filled in for each subscriber. */
export type NoticeValues = Record<'الاسم' | 'الاشتراك' | 'المدة' | 'المبلغ' | 'المندوب', string>;

export const FIRST_NOTICE: Notice = {
  label: 'تبليغ صادر من',
  title: '',
  body: [
    'إلى الأخ الفاضل / {الاسم} المحترم',
    'السلام عليكم ورحمة الله وبركاته ...',
    'نود تذكيركم بأن اشتراككم الشهري (البالغ {الاشتراك}) قد مضى على انقطاعه {المدة} ومجموع المبلغ في ذمتكم {المبلغ}. وبحسب شروط المؤسسة المعتمدة، نود إعلامكم بكل ود وشفافية بأن المؤسسة تُخلي مسؤوليتها الشرعية والإدارية عن أداء التزامات (صلاة السنتين وصوم السنتين) في حال حدوث أي طارئ لا سمح الله، وذلك لحين تسديد المبالغ المتأخرة وإعادة تفعيل الاشتراك.',
    'نرجو منكم مراجعة الإدارة أو التواصل معنا خلال *(7 أيام)* لتسوية الاشتراك والاستمرار مع المؤسسة.',
    'علماً أنه تم تبليغ المندوب المسؤول عليكم ({المندوب}) — بأن ذلك يُعد إشعاراً لكم لتكونوا على اطلاع بأن المؤسسة ستُخلي مسؤوليتها عن التزاماتها تجاه أحد مشتركيها.',
    'نسأل الله أن يحفظكم ويمدّ في أعماركم بالخير والطاعة.',
  ].join('\n'),
  sign: 'إدارة مؤسسة أحباب الحسين',
  ink: '#f6f1e3',
  mark: '#f3d98f',
  head: '#efd592',
  hide: [],
};

// The sun behind the logo: long and short rays by turns, fading out before they reach the frame.
const RAYS = Array.from({ length: 32 }, (_, at) => at * 11.25);
function Sun() {
  return (
    <svg className="ln-sun" viewBox="-200 -200 400 400" aria-hidden>
      <radialGradient id="ln-glow" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="200">
        <stop offset=".42" stopColor="#ffe9a8" stopOpacity=".5" />
        <stop offset=".62" stopColor="#f0cf7c" stopOpacity=".24" />
        <stop offset="1" stopColor="#efd592" stopOpacity="0" />
      </radialGradient>
      <circle r="200" fill="url(#ln-glow)" opacity=".3" />
      {RAYS.map((turn, at) => <path key={turn} d={at % 2 ? 'M-4 -86 0 -146 4 -86Z' : 'M-6 -86 0 -198 6 -86Z'} transform={`rotate(${turn})`} fill="url(#ln-glow)" />)}
    </svg>
  );
}

// One side of the frame round the name: a pointed end in two lines, with a small star at its tip.
function Side({ flip = false }: { flip?: boolean }) {
  return (
    <svg className="ln-side" viewBox="0 0 96 76" fill="none" stroke="#dcbd70" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <g transform={flip ? 'translate(96 0) scale(-1 1)' : undefined}>
        <path d="M92 5H58C52 5 50 10 46 15 40 23 33 30 22 38 33 46 40 53 46 61 50 66 52 71 58 71H92" strokeWidth="2.6" />
        <path d="M92 13H63C57 13 55 18 51 23 46 29 42 33 35 38 42 43 46 47 51 53 55 58 57 63 63 63H92" strokeWidth="1.3" />
        <path d="M10 29 12.600 35.400 19 38 12.600 40.600 10 47 7.400 40.600 1 38 7.400 35.400Z" fill="#efd592" stroke="none" />
      </g>
    </svg>
  );
}

// The ornamented line under the name: tapering lines, scrolls, and an eight-pointed star between them.
function Divider() {
  const half = (
    <>
      <path d="M296 22H70L10 20.500 70 19H296Z" fill="#dcbd70" stroke="none" />
      <path d="M296 20C306 8 324 8 326 18 327 25 317 27 316 20M296 20C306 32 324 32 326 22M250 20C256 10 268 10 270 16M250 20C256 30 268 30 270 24" />
      <path d="M232 14 238 20 232 26 226 20Z" fill="#efd592" stroke="none" />
    </>
  );
  return (
    <svg className="ln-divider" viewBox="0 0 700 40" fill="none" stroke="#dcbd70" strokeWidth="2" strokeLinecap="round" aria-hidden>
      {half}
      <g transform="translate(700 0) scale(-1 1)">{half}</g>
      <g transform="translate(350 20)" fill="#efd592" stroke="none"><rect x="-9" y="-9" width="18" height="18" /><rect x="-9" y="-9" width="18" height="18" transform="rotate(45)" /><circle r="4.500" fill="#0c4a37" /></g>
    </svg>
  );
}

function written(line: string, values: Partial<NoticeValues>): ReactNode[] {
  return line.split(/(\{[^{}]+\}|\*[^*]+\*)/).map((bit, at) => {
    const word = bit.startsWith('{') ? values[bit.slice(1, -1) as keyof NoticeValues] : undefined;
    if (word) return <b key={at}>{word}</b>;
    return bit.length > 2 && bit.startsWith('*') && bit.endsWith('*') ? <b key={at}>{bit.slice(1, -1)}</b> : bit;
  });
}

// The foundation's notice to a late subscriber: its first wording and background came from the foundation, and
// «هوية المؤسسة ← التبليغ» changes them. A paragraph about the delegate is left out where there is none.
export function NoticeSheet({ notice, values, background }: { notice: Notice; values: Partial<NoticeValues>; background?: string | null }) {
  const { name, logo, stamp, signature2, address, phones } = useBranding();
  const has = (part: NoticePart) => !notice.hide.includes(part);
  const lines = notice.body.split('\n').map((x) => x.trim()).filter((x) => x && (values.المندوب || !x.includes('{المندوب}')));
  const seal = has('stamp') ? stamp : null;
  const hand = has('signature') ? signature2 : null;
  const calls = has('phones') ? phones : [];
  const place = has('address') ? address : null;
  return (
    <article className="late-notice" dir="rtl" style={{ '--ln-ink': notice.ink, '--ln-mark': notice.mark, '--ln-head': notice.head } as CSSProperties}>
      <img className="ln-back" src={background ?? FIRST_BACKGROUND} alt="" />
      <div className="ln-card">
        {logo && has('logo') && <div className="ln-emblem">{has('sun') && <Sun />}<img className="ln-logo" src={logo} alt="" /></div>}
        <h1>{notice.label && <small>{notice.label}</small>}<span>{has('frame') && <Side flip />}{notice.title || name}{has('frame') && <Side />}</span></h1>
        {has('line') && <Divider />}
        <div className="ln-text">{lines.map((line, at) => <p key={at} className={at === 0 && line.includes('{الاسم}') ? 'ln-to' : undefined}>{written(line, values)}</p>)}</div>
        <footer>
          {(seal || hand) && <div>{seal && <img className="ln-stamp" src={seal} alt="" />}{hand && <img className="ln-sign" src={hand} alt="" />}</div>}
          {notice.sign && <strong>{notice.sign}</strong>}
        </footer>
        {(place || calls.length > 0) && (
          <div className="ln-contact">
            {calls.length > 0 && <p><Phone aria-hidden />{calls.map((phone) => <bdi key={phone} dir="ltr">{phone}</bdi>)}</p>}
            {place && <p><MapPin aria-hidden />{place}</p>}
          </div>
        )}
      </div>
    </article>
  );
}

const LARGEST = 26;
const SMALLEST = 15;
/** Longer words are written smaller, so they stay inside the card. False: too long even so. */
export function fitNotice(sheet: HTMLElement): boolean {
  const card = sheet.querySelector<HTMLElement>('.ln-card');
  const text = sheet.querySelector<HTMLElement>('.ln-text');
  if (!card || !text) return true;
  let size = LARGEST;
  text.style.fontSize = '';
  while (card.scrollHeight > card.clientHeight && size > SMALLEST) text.style.fontSize = `${size -= 1}px`;
  return card.scrollHeight <= card.clientHeight;
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { api } from '../../api';
import { useBranding } from '../../branding';
import { Switch } from '../automation/parts';
import { FIRST_BACKGROUND, FIRST_NOTICE, fitNotice, NOTICE_PARTS, NoticeSheet, type Notice, type NoticePart, type NoticeValues } from '../subscribers/noticeSheet';
import { Field, PartForm } from './fields';
import { ImageCard } from './ImageCard';
import { Rest } from './sections';

const SAMPLE: NoticeValues = { الاسم: 'اسم المشترك', الاشتراك: '5,000 دينار', المدة: 'أربعة أشهر متتالية', المبلغ: '20 ألف دينار', المندوب: 'اسم المندوب' };
const WORDS: Record<keyof NoticeValues, string> = { الاسم: 'اسم المشترك', الاشتراك: 'الاشتراك الشهري', المدة: 'مدة الانقطاع', المبلغ: 'المبلغ في الذمة', المندوب: 'اسم المندوب' };
const COLOURS = { ink: 'النص', mark: 'الكلمات المهمة', head: 'اسم المؤسسة' } as const;
const SHEET_CARD = 1127;

/** The very sheet that is sent, in small: its card, with a little of the background round it. */
export function NoticeMini({ notice, onFit }: { notice?: Notice; onFit?: (fits: boolean) => void }) {
  const brand = useBranding();
  const box = useRef<HTMLDivElement>(null);
  const look = notice ?? { ...FIRST_NOTICE, ...brand.notice };
  useLayoutEffect(() => {
    const el = box.current!;
    const scale = () => el.style.setProperty('--by', String(el.clientWidth / SHEET_CARD));
    scale();
    const watch = new ResizeObserver(scale);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const key = JSON.stringify([look, brand.phones, brand.address, brand.logo]);
  useEffect(() => {
    let live = true;
    const fit = () => { if (live && box.current) onFit?.(fitNotice(box.current)); else if (box.current) fitNotice(box.current); };
    fit();
    // Measured again in the letters it is written with, once they have come.
    void document.fonts.ready.then(() => { if (live) fit(); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <div ref={box} className="id-notice-mini"><NoticeSheet notice={look} values={SAMPLE} background={brand.notice_bg} /></div>;
}

export function NoticePage() {
  const brand = useBranding();
  const [d, setD] = useState<Notice>({ ...FIRST_NOTICE, ...brand.notice });
  const [fits, setFits] = useState(true);
  const text = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setD({ ...FIRST_NOTICE, ...brand.notice }), [brand.notice]);
  const set = (next: Partial<Notice>) => setD((now) => ({ ...now, ...next }));
  const toggle = (part: NoticePart, on: boolean) => set({ hide: on ? d.hide.filter((x) => x !== part) : [...d.hide, part] });

  // Put where the cursor stands; what is selected is wrapped for gold.
  const put = (before: string, after = '') => {
    const el = text.current;
    if (!el) return;
    const { selectionStart: from, selectionEnd: to } = el;
    const chosen = after ? d.body.slice(from, to) || 'كلمة' : '';
    const body = d.body.slice(0, from) + before + chosen + after + d.body.slice(to);
    if (body.length > el.maxLength) return;
    set({ body });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(from + before.length, from + before.length + chosen.length); });
  };

  // Only what differs from the first wording is kept.
  const save = () => {
    if (!fits) return Promise.reject(new Error('النص أطول من الورقة، اختصره قليلاً'));
    const clean: Notice = { ...d, label: d.label.trim(), title: d.title.trim(), body: d.body.trim() || FIRST_NOTICE.body, sign: d.sign.trim() };
    const changed = Object.fromEntries(Object.entries(clean).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(FIRST_NOTICE[key as keyof Notice])));
    return api('/branding/notice', { method: 'PUT', body: changed });
  };

  return (
    <PartForm className="id-notice" save={save} button="حفظ التبليغ">
      <section className="am-card id-notice-words">
        <h3>نص التبليغ</h3>
        <div className="id-pair">
          <Field label="السطر الصغير فوق الاسم" value={d.label} onChange={(label) => set({ label })} max={40} />
          <Field label="اسم المؤسسة" value={d.title} onChange={(title) => set({ title })} max={45} placeholder={brand.name} />
        </div>
        <label className="grow"><span>الكلام</span><textarea ref={text} className="id-notice-text" maxLength={1600} value={d.body} onChange={(e) => set({ body: e.target.value })} /></label>
        <div className="id-words">
          <span>أضف في مكان المؤشر:</span>
          {(Object.keys(WORDS) as (keyof NoticeValues)[]).map((word) => <button data-edit key={word} type="button" onClick={() => put(`{${word}}`)}>{WORDS[word]}</button>)}
          <button data-edit type="button" className="gold" onClick={() => put('*', '*')}>تلوين الكلمة</button>
        </div>
        <p>كل سطر فقرة. ما بين القوسين {'{ }'} يُملأ وحده لكل مشترك، وما بين نجمتين يُكتب باللون المميز.</p>
        <Field label="السطر تحت التوقيع" value={d.sign} onChange={(sign) => set({ sign })} max={60} />
        <button data-edit type="button" className="btn id-first" onClick={() => setD(FIRST_NOTICE)}><RotateCcw size={16} aria-hidden /> الرجوع إلى النص الأصلي</button>
      </section>
      <div className="id-stack">
        <section className="am-card id-see">
          <h3>هكذا يصل</h3>
          <NoticeMini notice={d} onFit={setFits} />
          {!fits && <p role="alert" className="id-bad">النص أطول من الورقة، اختصره قليلاً.</p>}
        </section>
        <Rest contact />
      </div>
      <div className="id-stack">
        <section className="am-card id-notice-look">
          <h3>ما يظهر في الورقة</h3>
          <div className="id-shows">
            {(Object.keys(NOTICE_PARTS) as NoticePart[]).map((part) => <div key={part}><span>{NOTICE_PARTS[part]}</span><Switch on={!d.hide.includes(part)} label={NOTICE_PARTS[part]} onChange={(on) => toggle(part, on)} /></div>)}
          </div>
          <h3>الألوان</h3>
          <div className="id-colours">
            {(Object.keys(COLOURS) as (keyof typeof COLOURS)[]).map((key) => <label key={key}><input type="color" value={d[key]} onChange={(e) => set({ [key]: e.target.value })} /><span>{COLOURS[key]}</span></label>)}
          </div>
        </section>
        <ImageCard kind="notice_bg" title="خلفية التبليغ" hint="بقياس 2000 × 1702، والكارت في وسطها" url={brand.notice_bg ?? FIRST_BACKGROUND} uses={['تبليغ المتأخرين']} afterRemove="ترجع الخلفية الأصلية." />
      </div>
    </PartForm>
  );
}

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { dateText, catLabel, picture, type Ad } from './adsStore';
import { AdPic } from './AdPic';
import { numDate } from '../../format';

const AUTO_MS = 4500;
const STEP_PX = 115; // about how far apart the stacked cards sit
const PHONE_GAP = 14; // on phones the cards stand apart instead of overlapping
const PHONE_SHRINK = 0.12;
const SHRINK = 0.07; // each card further back is this much smaller
const mod = (a: number, m: number) => ((a % m) + m) % m;

/** «أعمال المؤسسة»: the foundation's distributions and charity work as stacked cards, the middle
 *  one large in front and the others smaller behind it on each side (from the travel-cards picture).
 *  They turn on their own, and a card behind comes to the front when the mouse passes over it.
 *  The wider the screen, the more cards stand on each side (the works repeat round when there are
 *  fewer), always overlapping and always reaching the section's two edges. */
export function WorksCarousel({ works, months, month, onMonth, onOpen, paused }: {
  works: Ad[]; months: string[]; month: string; onMonth: (m: string) => void; onOpen: (ad: Ad) => void; paused: boolean;
}) {
  const [center, setCenter] = useState(0);
  const hoverTimer = useRef<number | undefined>(undefined);
  const settleAt = useRef(0);
  const touchX = useRef<number | null>(null);
  const n = works.length;
  // `center` counts on without wrapping, so every card keeps its key as it slides along.
  const at = n ? mod(center, n) : 0;

  const stage = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = stage.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [n]);
  const phone = window.matchMedia('(max-width: 767px)').matches;
  const cardW = phone ? 236 : 260;
  const shrink = phone ? PHONE_SHRINK : SHRINK;
  const apart = cardW * (1 - shrink / 2) + PHONE_GAP;
  // One more than fits on a phone, so the next card slides in from outside the screen.
  const side = n < 2 || !width ? 0 : phone ? Math.ceil(width / 2 / apart) + 1 : Math.max(1, Math.min(6, Math.round((width / 2 - cardW / 2) / STEP_PX)));
  const step = !side ? 0 : phone ? apart : (width / 2 - (cardW * (1 - SHRINK * side)) / 2 - 2) / side;

  useEffect(() => {
    if (paused || n < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const t = window.setTimeout(() => setCenter((c) => c + 1), AUTO_MS);
    return () => window.clearTimeout(t);
  }, [paused, n, center]);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  // A two-finger sideways swipe on a touchpad (sideways wheel) turns the cards one at a time, the
  // same way it scrolls «قد يهمّك». Vertical scrolling is left to the page.
  const wheelSum = useRef(0);
  const wheelLock = useRef(0);
  useEffect(() => {
    const el = stage.current;
    if (!el || n < 2) return undefined;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault(); // keeps the browser from going back a page on a sideways swipe
      if (Date.now() < wheelLock.current) return;
      wheelSum.current += e.deltaX;
      if (Math.abs(wheelSum.current) < 40) return;
      // Right to left, as in «قد يهمّك»: fingers moving left (positive deltaX) bring the previous card.
      const d = wheelSum.current > 0 ? -1 : 1;
      setCenter((c) => c + d);
      wheelSum.current = 0;
      wheelLock.current = Date.now() + 450;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [n]);

  const go = (d: number) => setCenter((c) => c + d);
  const slots: number[] = [];
  for (let o = -side; o <= side; o += 1) slots.push(center + o);


  return (
    <section className="ads-works-sec" aria-label="أعمال المؤسسة" aria-roledescription="شرائح">
      <div className="ads-band">
        <h3>أعمال المؤسسة</h3>
        {n > 1 && (
          <div className="ads-strip-nav">
            <button type="button" onClick={() => go(-1)} aria-label="العمل السابق"><ChevronRight size={17} /></button>
            <button type="button" onClick={() => go(1)} aria-label="العمل التالي"><ChevronLeft size={17} /></button>
          </div>
        )}
      </div>
      {months.length > 1 && (
        <div className="ads-months" role="group" aria-label="الشهر">
          {months.map((m) => <button key={m} type="button" className={m === month ? 'on' : ''} aria-pressed={m === month} onClick={() => onMonth(m)}>{dateText(m)}</button>)}
        </div>
      )}
      {!n && <p className="ads-works-none">لا توجد أعمال منجزة في شهر {dateText(month)}</p>}
      {n > 0 && <div className="ads-works" ref={stage} style={{ '--step': `${step}px`, '--shrink': shrink } as CSSProperties}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          // Right to left: a swipe to the right brings the next card.
          if (Math.abs(dx) > 40) go(dx > 0 ? 1 : -1);
        }}>
        {slots.map((v) => {
          const w = works[mod(v, n)];
          const o = v - center;
          const d = Math.abs(o);
          const front = o === 0;
          return (
            <article key={v} className={`ads-work${front ? ' front' : ''}`} data-d={d}
              style={{ '--o': o, '--d': d, zIndex: 10 - d } as CSSProperties}
              aria-hidden={!front}
              onClick={front ? undefined : () => setCenter(v)}
              // With a mouse, passing over a card behind brings it to the front (a short wait,
              // so sweeping across the row doesn't flick through every card).
              // Only a real mouse movement counts (not a card sliding under a still pointer), and
              // not while the cards are still moving, so one pass moves one card into place.
              onPointerMove={front ? undefined : (e) => {
                if (e.pointerType !== 'mouse' || Date.now() < settleAt.current || hoverTimer.current) return;
                hoverTimer.current = window.setTimeout(() => {
                  hoverTimer.current = undefined;
                  settleAt.current = Date.now() + 600;
                  setCenter(v);
                }, 120);
              }}
              onPointerLeave={() => { window.clearTimeout(hoverTimer.current); hoverTimer.current = undefined; }}>
              <div className="ads-work-pic" style={picture(w.image)}><AdPic src={w.image} /><span className="ads-tag">{w.tag || catLabel(w)}</span></div>
              <div className="ads-work-body">
                <h4>{w.title}</h4>
                {w.place && <p className="ads-work-place"><MapPin size={13} aria-hidden />{w.place}</p>}
                {w.body && (
                  <>
                    <b className="ads-work-lbl">الوصف</b>
                    <p className="ads-work-txt">{w.body}</p>
                  </>
                )}
                <dl className="ads-work-nums">
                  <div><dt>المستفيدون</dt><dd>{w.people || '—'}</dd></div>
                  <div><dt>تاريخ الإنجاز</dt><dd>{dateText(numDate(new Date(w.doneAt!)))}</dd></div>
                </dl>
                <div className="ads-work-foot">
                  <div>
                    <small>{w.cost ? 'الكلفة الإجمالية' : 'التاريخ'}</small>
                    <strong>{w.cost || dateText(w.date) || '—'}</strong>
                  </div>
                  <button type="button" className="ads-work-go" tabIndex={front ? 0 : -1}
                    onClick={(e) => { e.stopPropagation(); onOpen(w); }} aria-label={`تفاصيل ${w.title}`}>
                    <ArrowLeft size={18} />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>}
    </section>
  );
}

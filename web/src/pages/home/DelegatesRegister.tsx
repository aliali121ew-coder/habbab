import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, HeartCrack, History, MoreHorizontal, UserRound, UsersRound, X } from 'lucide-react';
import { api } from '../../api';
import { formatNumber, initialOf } from '../../format';
import { DateRangePicker, type Range } from './DateRangePicker';

// «سجل المندوبين» across the bottom of the computer home: a log of payments only. A row appears
// when a delegate collects — one row per delegate per day, newest first — with the photo, the day's
// amount and date, the delegate's living and deceased subscribers and the payment before it.

interface LogRow {
  delegate_id: number;
  full_name: string;
  avatar_url: string | null;
  tx_date: string;
  amount: number;
  count: number;
  alive: number;
  deceased: number;
  previous: string | null;
}

// Dates read 2026-1-1: year, month, day, without leading zeros.
const shortDate = (iso: string) => iso.slice(0, 10).split('-').map(Number).join('-');

function sinceLabel(iso: string) {
  const then = new Date(`${iso.slice(0, 10)}T00:00:00`);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const days = Math.round((now.getTime() - then.getTime()) / 86_400_000);
  if (days <= 0) return 'اليوم';
  if (days === 1) return 'أمس';
  if (days < 30) return `قبل ${days} يوم`;
  const months = Math.round(days / 30);
  return months <= 1 ? 'قبل شهر' : `قبل ${months} أشهر`;
}

// Share of the delegate's living subscribers covered by this payment, and its colour band.
const rateOf = (row: LogRow) => (row.alive > 0 ? Math.min(100, Math.round((row.count / row.alive) * 100)) : 0);
const bandOf = (rate: number) => (rate >= 80 ? 'high' : rate >= 50 ? 'mid' : 'low');

// The photo, or the first letter when there is none or it fails to load.
function Avatar({ url, name }: { url: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <span className="hd-reg-initial" aria-hidden>{initialOf(name)}</span>;
  return <img src={url} alt="" loading="lazy" width={34} height={34} onError={() => setFailed(true)} />;
}

// On a phone the register is a list of names, each with «عرض»; the row's figures open in a small
// window in the middle of the screen, with a button to the delegate's own page.
const PHONE = '(max-width: 767.98px)';
function usePhone() {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}

function RowDialog({ row, unit, onClose }: { row: LogRow; unit: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const rate = rateOf(row);
  return (
    <dialog ref={ref} className="hd-reg-dlg" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-labelledby="hd-reg-dlg-name">
      <header>
        <button type="button" className="x" onClick={onClose} aria-label="إغلاق"><X size={18} aria-hidden /></button>
        <span className="hd-reg-dlg-face"><Avatar url={row.avatar_url} name={row.full_name} /></span>
        <h3 id="hd-reg-dlg-name">{row.full_name}</h3>
        <small><bdi dir="ltr">{shortDate(row.tx_date)}</bdi> · {sinceLabel(row.tx_date)}</small>
      </header>
      <div className="hd-reg-dlg-amount">
        <small>مبلغ التسديد</small>
        <b><bdi dir="ltr">{formatNumber(row.amount)}</bdi> <small>{unit}</small></b>
      </div>
      <div className="hd-reg-dlg-rate" data-band={bandOf(rate)}>
        <span><small>نسبة التسديد</small><b>{rate}%</b></span>
        <span className="hd-reg-rate-bar"><span style={{ width: `${rate}%` }} /></span>
        <small>سدّد {formatNumber(row.count)} من {formatNumber(row.alive)} مشترك</small>
      </div>
      <dl className="hd-reg-dlg-facts">
        <div><dt><UserRound size={14} aria-hidden />الأحياء</dt><dd>{formatNumber(row.alive)}</dd></div>
        <div><dt><HeartCrack size={14} aria-hidden />الأموات</dt><dd>{formatNumber(row.deceased)}</dd></div>
        <div><dt><History size={14} aria-hidden />التسديد السابق</dt><dd>{row.previous ? <bdi dir="ltr">{shortDate(row.previous)}</bdi> : 'أول تسديد'}</dd></div>
        <div><dt><CalendarDays size={14} aria-hidden />تاريخ التسديد</dt><dd><bdi dir="ltr">{shortDate(row.tx_date)}</bdi></dd></div>
      </dl>
      <a className="hd-reg-dlg-go" href={`#/delegates/${row.delegate_id}`}>فتح صفحة المندوب<ChevronLeft size={16} aria-hidden /></a>
    </dialog>
  );
}

// The register's rates come alive when the user scrolls down to the table: the bars grow and the
// percentages count up from 0, once. Before then they wait (a class on the box holds the bars).
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (!('IntersectionObserver' in window)) { setSeen(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); }
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  });
  return [ref, seen] as const;
}

function CountUp({ to, run, delay = 0 }: { to: number; run: boolean; delay?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(to); return; }
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 900));
      setN(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, to, delay]);
  return <>{n}</>;
}

export function DelegatesRegister({ unit }: { unit: string }) {
  const [boxRef, seen] = useSeen<HTMLDivElement>();
  const phone = usePhone();
  const [open, setOpen] = useState<LogRow | null>(null);
  const [range, setRange] = useState<Range | null>(null);
  const [data, setData] = useState<{ items: LogRow[]; more: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setFailed(false);
    setData(null);
    const query = range ? `?from=${range.from}&to=${range.to}` : '';
    api<{ items: LogRow[]; more: boolean }>(`/collections/payments-log${query}`)
      .then((d) => { if (live) setData(d); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [range, attempt]);

  return (
    <section className="hd-card hd-reg" aria-labelledby="hd-reg-title" aria-busy={data === null}>
      <div className="hd-reg-head">
        <span className="hd-reg-icon" aria-hidden><UsersRound size={20} /></span>
        <div>
          <h2 id="hd-reg-title" className="hd-h2">سجل المندوبين</h2>
          <small className="hd-reg-sub">{range ? 'التسديدات في التاريخ المختار، والأحدث أولاً' : 'آخر التسديدات، والأحدث أولاً — اختر تاريخاً لعرض غيرها'}</small>
        </div>
        <DateRangePicker value={range} onChange={setRange} />
        {data && data.items.length > 0 && (
          <span className="hd-reg-stats">
            <span><small>تسديدات</small><b>{formatNumber(data.items.length)}</b></span>
            <span><small>المبلغ</small><b><bdi dir="ltr">{formatNumber(data.items.reduce((s, r) => s + r.amount, 0))}</bdi> <small>{unit}</small></b></span>
          </span>
        )}
      </div>

      {failed ? (
        <p className="hd-empty">تعذّر تحميل السجل. <button type="button" className="hd-reg-retry" onClick={() => setAttempt((n) => n + 1)}>إعادة المحاولة</button></p>
      ) : data === null ? (
        <div className="hd-skeleton" aria-hidden />
      ) : data.items.length === 0 ? (
        <div className="hd-moves-empty">
          <b>{range ? 'لا تسديدات في هذا التاريخ' : 'لا تسديدات مسجّلة بعد'}</b>
          <small>كل تسديد يسجّله مندوب يظهر هنا بمبلغه وتاريخه.</small>
        </div>
      ) : (
        phone ? (
          <ul className="hd-reg-list">
            {data.items.map((row) => (
              <li key={`${row.delegate_id}-${row.tx_date}`}>
                <span className="hd-reg-who">
                  <Avatar url={row.avatar_url} name={row.full_name} />
                  <b>{row.full_name}</b>
                </span>
                <button type="button" onClick={() => setOpen(row)} aria-label={`عرض تسديد ${row.full_name}`}>عرض</button>
              </li>
            ))}
          </ul>
        ) : <>
          <div className={`hd-reg-box${seen ? ' is-seen' : ''}`} ref={boxRef}>
            <table className="hd-reg-table">
              <thead>
                <tr>
                  <th scope="col">المندوب</th>
                  <th scope="col">مبلغ التسديد</th>
                  <th scope="col">نسبة التسديد</th>
                  <th scope="col">تاريخ التسديد</th>
                  <th scope="col">المشتركون الأحياء</th>
                  <th scope="col">المشتركون الأموات</th>
                  <th scope="col">التسديد السابق</th>
                  <th scope="col"><span className="sr-only">فتح</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((row, i) => (
                  <tr key={`${row.delegate_id}-${row.tx_date}`} style={{ ['--i' as string]: i }}>
                    <td>
                      <span className="hd-reg-who">
                        <Avatar url={row.avatar_url} name={row.full_name} />
                        <b>{row.full_name}</b>
                      </span>
                    </td>
                    <td>
                      <span className="hd-reg-amount"><bdi dir="ltr">{formatNumber(row.amount)}</bdi> <small>{unit}</small></span>
                    </td>
                    <td>
                      <span className="hd-reg-rate" data-band={bandOf(rateOf(row))}>
                        <span className="hd-reg-rate-bar"><span style={{ width: `${rateOf(row)}%` }} /></span>
                        <b><CountUp to={rateOf(row)} run={seen} delay={i * 45 + 150} />%</b>
                      </span>
                      <small className="hd-reg-muted-sm">{formatNumber(row.count)} من {formatNumber(row.alive)}</small>
                    </td>
                    <td>
                      <span className="hd-reg-date"><bdi dir="ltr">{shortDate(row.tx_date)}</bdi></span>
                      <small className="hd-reg-muted-sm">{sinceLabel(row.tx_date)}</small>
                    </td>
                    <td><span className="hd-reg-count is-alive"><span aria-hidden />{formatNumber(row.alive)}</span></td>
                    <td><span className="hd-reg-count is-dead"><span aria-hidden />{formatNumber(row.deceased)}</span></td>
                    <td className="hd-reg-muted">{row.previous ? <bdi dir="ltr">{shortDate(row.previous)}</bdi> : <span className="hd-reg-pill is-ok">أول تسديد</span>}</td>
                    <td className="hd-reg-go">
                      <a href={`#/delegates/${row.delegate_id}`} aria-label={`فتح سجل ${row.full_name}`} title="فتح السجل"><MoreHorizontal size={18} aria-hidden /></a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </>
      )}
      {open && <RowDialog row={open} unit={unit} onClose={() => setOpen(null)} />}
    </section>
  );
}

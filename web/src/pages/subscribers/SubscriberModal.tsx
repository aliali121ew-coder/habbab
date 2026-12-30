import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarCheck, Check, CircleAlert, Clock, CreditCard, Printer, ShieldCheck, X, CalendarDays, HandHeart, IdCard, ScanLine } from 'lucide-react';
import { api, type DelegateSummary, type GridRow, type Me, type SubscriberDetail } from '../../api';
import { MONTH_NAMES, MONTH_STATE_LABELS, formatNumber, initialOf, isPaid, monthState, today } from '../../format';
import { PaymentDialog, type PaymentTarget } from './PaymentDialog';
import { PrintSheetModal } from './PrintSheetModal';
import { SubscriberInfo } from './SubscriberInfo';
import { CodeSquare } from '../../components/CodeSquare';
import { CodeDialog } from '../../components/CodeDialog';
import { numDate } from '../../format';
import { PictureDialog } from './PictureDialog';
import './AddSubscriberDialog.css';

const MONTHS = Array.from({ length: 12 }, (_, index) => index);

export function formatTier(fee: number, currency: string): { label: string; amount: string } {
  if (!fee || fee <= 0) return { label: 'إعفاء', amount: 'بدون رسم' };
  const amount = `${formatNumber(fee)} ${currency}`;
  if (fee >= 25000) return { label: 'فئة خاصة', amount };
  if (fee >= 10000) return { label: 'فئة أولى', amount };
  return { label: 'فئة أساسية', amount };
}

export function getUnpaidMonths(mask: number, currentMonth: number | null): number[] {
  const limit = currentMonth === null ? 11 : currentMonth;
  if (limit < 0) return [];
  const unpaid: number[] = [];
  for (let m = 0; m <= limit; m++) {
    if (!isPaid(mask, m)) unpaid.push(m + 1);
  }
  return unpaid;
}

export function formatUnpaidSummary(mask: number, currentMonth: number | null): {
  count: number;
  text: string;
  detail: string;
} {
  const unpaid = getUnpaidMonths(mask, currentMonth);
  if (unpaid.length === 0) {
    return { count: 0, text: 'مسدد', detail: 'جميع الأشهر المستحقة مسددة' };
  }
  const unit = unpaid.length >= 3 && unpaid.length <= 10 ? 'أشهر' : 'شهر';
  return {
    count: unpaid.length,
    text: `${formatNumber(unpaid.length)} ${unit}`,
    detail: `الأشهر غير المسددة: ${unpaid.map((m) => `${m} (${MONTH_NAMES[m - 1]})`).join('، ')}`,
  };
}

export function isOverdueFourMonths(mask: number, currentMonth: number | null): boolean {
  const limit = currentMonth === null ? 11 : currentMonth;
  if (limit < 3) return false;
  const unpaid = getUnpaidMonths(mask, limit);
  if (unpaid.length >= 4) return true;
  const last4Mask = ((1 << 4) - 1) << (limit - 3);
  return (mask & last4Mask) === 0;
}

export function formatDateSlash(dateStr: string | null | undefined): string {
  if (!dateStr) return 'لا يوجد تسديد';
  return dateStr.slice(0, 10).replace(/-/g, '/');
}

/** The sign of a month's state, so it is not told by colour alone. A month still ahead has none. */
function MonthMark({ state }: { state: string }) {
  if (state === 'paid') return <Check size={14} strokeWidth={3} aria-hidden />;
  if (state === 'overdue') return <X size={14} strokeWidth={3} aria-hidden />;
  return state === 'current' ? <Clock size={13} strokeWidth={2.6} aria-hidden /> : null;
}

const monthsText = (n: number) => (n === 1 ? 'شهر واحد' : n === 2 ? 'شهران' : `${n} ${n <= 10 ? 'أشهر' : 'شهراً'}`);

/** How long ago a day was, in words; nothing for a day still ahead. */
function daysAgo(day: string): string {
  const n = Math.round((Date.parse(today()) - Date.parse(day.slice(0, 10))) / 86_400_000);
  if (!(n >= 0)) return '';
  if (n < 3) return ['اليوم', 'أمس', 'قبل يومين'][n]!;
  if (n < 60) return `قبل ${n} ${n <= 10 ? 'أيام' : 'يوماً'}`;
  const months = Math.floor(n / 30);
  return `قبل ${months === 2 ? 'شهرين' : monthsText(months)}`;
}

interface Props {
  me: Me;
  year: number;
  row: GridRow;
  currentMonth: number | null;
  delegateName?: string | null;
  onClose: () => void;
  onPaymentChanged: (subscriberId: number, month: number, paid: boolean, txDate?: string) => void;
  // Applies an edit made here to the register row behind the modal.
  onRowChanged: (subscriberId: number, patch: Partial<GridRow>) => void;
  delegates: DelegateSummary[];
}

export function SubscriberModal({
  me,
  year,
  row,
  currentMonth,
  delegateName,
  onClose,
  onPaymentChanged,
  onRowChanged,
  delegates,
}: Props) {
  const [detail, setDetail] = useState<SubscriberDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [payTarget, setPayTarget] = useState<PaymentTarget | null>(null);
  const [showPrint, setShowPrint] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [showCard, setShowCard] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingDetail(true);
    api<SubscriberDetail>(`/collections/subscriber/${row.id}?year=${year}`)
      .then((data) => {
        if (active) setDetail(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => { active = false; };
  }, [row.id, year, row.paid_mask]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !payTarget && !showCard && !showCode) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, payTarget, showCard, showCode]);

  const tier = formatTier(row.monthly_fee, me.currency);
  const unpaid = getUnpaidMonths(row.paid_mask, currentMonth);
  const paidCount = MONTHS.filter((m) => isPaid(row.paid_mask, m)).length;
  const paidAmount = paidCount * (row.monthly_fee || 0);
  const dueAmount = unpaid.length * (row.monthly_fee || 0);
  const resolvedDelegate = detail?.delegate_name ?? delegateName ?? 'غير محدد';
  const latestPayment = detail?.payments?.[0]?.tx_date ?? row.last_paid_date ?? null;

  // «تسجيل دفعة» opens the earliest unpaid month; any other month is a tap on the strip above.
  const nextUnpaid = MONTHS.find((m) => !isPaid(row.paid_mask, m)) ?? -1;

  // Rendered on the page body: inside the glass register card (backdrop-filter) a fixed overlay
  // is placed against the card instead of the screen, so on a phone the sheet landed off-screen.
  return createPortal(
    // Only a tap on the dimmed backdrop itself closes the sheet: the payment and print dialogs are
    // rendered inside this overlay, and a tap in them (the amount field, the confirm button) must
    // not close everything — that hid every error, such as a payment that could not be saved.
    <div
      className="sub-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`تفاصيل المشترك ${row.full_name}`}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="sub-card" onClick={(event) => event.stopPropagation()}>
        <header className="sub-hero">
          <div className="sub-hero-row">
            {detail?.photo
              ? <img className="sub-photo" src={detail.photo} alt={`صورة ${row.full_name}`} />
              : <span className="sub-avatar" aria-hidden>{initialOf(row.full_name)}</span>}
            <div className="sub-identity">
              <h2>
                {row.full_name}
                <span className={`sub-status ${row.status === 'alive' ? 'alive' : 'deceased'}`}>{row.status === 'alive' ? 'حي' : 'متوفى'}</span>
              </h2>
              {detail && !detail.code && <p>رقم السجل <bdi>#{row.id}</bdi></p>}
            </div>
            <div className="sub-hero-actions">
              <button type="button" className="sub-hero-btn" onClick={() => setShowPrint(true)}>
                <Printer size={16} aria-hidden /> <span>طباعة</span>
              </button>
              <button type="button" className="sub-hero-btn icon" aria-label="إغلاق" onClick={onClose}>
                <X size={18} aria-hidden />
              </button>
            </div>
          </div>

        </header>

        <div className="sub-body">
              {detail?.code && (
                <section className="sub-papers" aria-label="التسلسل والمرفقات">
                  <button type="button" className="sub-pass" onClick={() => setShowCode(true)} aria-label="تكبير الباركود">
                    <CodeSquare value={detail.code} size={72} bare />
                    <span>
                      <small>رقم المشترك</small>
                      <bdi dir="ltr">{detail.code}</bdi>
                      <em><ScanLine size={13} aria-hidden /> اضغط للمسح</em>
                    </span>
                  </button>
                  <dl className="sub-chips">
                    <div>
                      <i aria-hidden><CalendarDays size={18} /></i>
                      <dt>تاريخ الاشتراك</dt>
                      <dd><bdi>{numDate(detail.join_date ?? detail.created_at.slice(0, 10))}</bdi></dd>
                    </div>
                    <div>
                      <i aria-hidden><HandHeart size={18} /></i>
                      <dt>نوع الاشتراك</dt>
                      <dd>{detail.status === 'deceased' ? 'أموات' : 'أحياء'}</dd>
                    </div>
                    <div className={detail.id_card ? 'has-card' : 'no-card'}>
                      <i aria-hidden><IdCard size={18} /></i>
                      <dt>البطاقة الشخصية</dt>
                      <dd>{detail.id_card ? <button type="button" onClick={() => setShowCard(true)}>عرض البطاقة</button> : 'غير مرفقة'}</dd>
                    </div>
                  </dl>
                </section>
              )}
              {showCard && detail?.id_card && <PictureDialog src={detail.id_card} title="البطاقة الشخصية" name={row.full_name} onClose={() => setShowCard(false)} />}
              {showCode && detail?.code && <CodeDialog value={detail.code} name={row.full_name} onClose={() => setShowCode(false)} />}
              <dl className="sub-figures">
                <div>
                  <dt>فئة الاشتراك</dt><span className="fig-mark" aria-hidden><CreditCard size={17} /></span>
                  <dd>{tier.label}</dd>
                  <small>{tier.amount}{row.monthly_fee > 0 && ' شهرياً'}</small>
                </div>
                <div>
                  <dt>آخر تسديد</dt><span className="fig-mark" aria-hidden><CalendarCheck size={17} /></span>
                  <dd>{latestPayment ? <bdi>{formatDateSlash(latestPayment)}</bdi> : 'لا يوجد'}</dd>
                  <small>{latestPayment ? daysAgo(latestPayment) : `لا تسديد في ${year}`}</small>
                </div>
                <div className="good">
                  <dt>المسدد في <bdi>{year}</bdi></dt>
                  <span className="fig-mark fig-ring" aria-hidden>
                    <svg viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" />{paidCount > 0 && <circle cx="17" cy="17" r="15" pathLength={12} strokeDasharray={`${paidCount} 12`} />}</svg>
                    <bdi>{paidCount}</bdi>
                  </span>
                  <dd><bdi>{formatNumber(paidAmount)}</bdi> <small>{me.currency}</small></dd>
                  <small><bdi>{paidCount}</bdi> من 12 شهراً</small>
                </div>
                <div className={unpaid.length > 0 ? 'bad' : 'good'}>
                  <dt>المتبقي</dt><span className="fig-mark" aria-hidden>{unpaid.length > 0 ? <CircleAlert size={17} /> : <ShieldCheck size={17} />}</span>
                  <dd>{unpaid.length > 0 ? <><bdi>{formatNumber(dueAmount)}</bdi> <small>{me.currency}</small></> : 'لا متأخرات'}</dd>
                  <small>{unpaid.length > 0 ? `${monthsText(unpaid.length)} بلا تسديد` : 'مسدد حتى تاريخه'}</small>
                </div>
              </dl>

              <section className="sub-months-strip" aria-label={`حالة الأشهر لسنة ${year}`}>
                <header>
                  <h3>أشهر <bdi>{year}</bdi></h3>
                </header>
                <ol className="sub-year">
                  {MONTHS.map((month) => {
                    const state = monthState(row.paid_mask, month, currentMonth);
                    return (
                      <li key={month}>
                        <button type="button" className={`sub-month ${state}`} aria-label={`شهر ${month + 1}: ${MONTH_STATE_LABELS[state]}`}
                          onClick={() => setPayTarget({ row, month, paid: state === 'paid' })}><bdi>{month + 1}</bdi><MonthMark state={state} /></button>
                      </li>
                    );
                  })}
                </ol>
              </section>

              <SubscriberInfo
                me={me}
                row={row}
                detail={detail}
                loading={loadingDetail}
                delegateName={resolvedDelegate}
                delegates={delegates}
                onSaved={(patch) => {
                  setDetail((current) => current && { ...current, ...patch });
                  const rowPatch: Partial<GridRow> = {};
                  if ('delegate_id' in patch) rowPatch.delegate_id = patch.delegate_id ?? null;
                  if ('phone' in patch) rowPatch.phone = patch.phone ?? null;
                  onRowChanged(row.id, rowPatch);
                }}
              />
        </div>

        <footer className="sub-foot">
          <button type="button" className="btn primary" disabled={nextUnpaid < 0} onClick={() => setPayTarget({ row, month: nextUnpaid, paid: false })}>
            <CalendarCheck size={17} aria-hidden /> {nextUnpaid < 0 ? 'كل أشهر السنة مسددة' : `تسجيل دفعة ${MONTH_NAMES[nextUnpaid]}`}
          </button>
        </footer>
      </div>

      {payTarget && (
        <PaymentDialog
          me={me}
          year={year}
          target={payTarget}
          onClose={() => setPayTarget(null)}
          onDone={(paid) => {
            onPaymentChanged(row.id, payTarget.month, paid);
            setPayTarget(null);
          }}
        />
      )}

      {showPrint && (
        <PrintSheetModal
          row={row}
          year={year}
          currentMonth={currentMonth}
          currency={me.currency}
          delegateName={resolvedDelegate}
          onClose={() => setShowPrint(false)}
        />
      )}
    </div>,
    document.body,
  );
}


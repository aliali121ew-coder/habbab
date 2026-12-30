import type { GridRow } from '../../api';
import { useBranding } from '../../branding';
import { formatNumber } from '../../format';
import { FIRST_NOTICE, fitNotice, NoticeSheet } from './noticeSheet';
import { getUnpaidMonths } from './SubscriberModal';
import { drawSheet, pngFile } from './statementPdf';

interface Options { row: GridRow; currentMonth: number | null; delegateName?: string | null }

const COUNT = ['', 'شهر واحد', 'شهران', 'ثلاثة أشهر', 'أربعة أشهر', 'خمسة أشهر', 'ستة أشهر', 'سبعة أشهر', 'ثمانية أشهر', 'تسعة أشهر', 'عشرة أشهر', 'أحد عشر شهراً', 'اثنا عشر شهراً'];

/** The notice speaks to the subscriber about the prayers and fasts promised to them: it is not for a
 *  late person's record, nor for someone exempt from the fee. */
export const noticeFits = (row: GridRow) => row.status === 'alive' && row.monthly_fee > 0;

/** «20 ألف دينار» for whole thousands, as the foundation says it; the figure itself otherwise. */
function inThousands(amount: number): string {
  const n = amount / 1000;
  if (!Number.isInteger(n) || n < 3) return `${formatNumber(amount)} دينار`;
  return `${formatNumber(n)} ${n <= 10 ? 'آلاف' : 'ألف'} دينار`;
}

function LateNotice({ row, currentMonth, delegateName }: Options) {
  const { notice, notice_bg } = useBranding();
  const months = getUnpaidMonths(row.paid_mask, currentMonth).length;
  return (
    <NoticeSheet notice={{ ...FIRST_NOTICE, ...notice }} background={notice_bg} values={{
      الاسم: row.full_name,
      الاشتراك: `${formatNumber(row.monthly_fee)} دينار`,
      المدة: `${COUNT[months]} ${months > 10 ? 'متتالياً' : 'متتالية'}`,
      المبلغ: inThousands(row.monthly_fee * months),
      المندوب: delegateName ?? '',
    }} />
  );
}

export async function buildLateNotice(options: Options): Promise<File> {
  const canvas = await drawSheet(<LateNotice {...options} />, '.late-notice', { pixelRatio: 1, backgroundColor: '#06291f' }, fitNotice);
  return pngFile(canvas, `تبليغ-${options.row.full_name}.png`);
}

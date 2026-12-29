import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { api, type GridRow, type SubscriberDetail } from '../../api';
import { BrandingSnapshot } from '../../branding';
import { StatementSheet } from './PrintSheetModal';

interface Options {
  row: GridRow;
  year: number;
  currentMonth: number | null;
  currency: string;
  delegateName?: string | null;
}

// The latest statement drawn on a canvas: the same sheet the print dialog shows, drawn off screen
// and captured by the browser itself (so Arabic letters stay joined).
async function drawStatement({ row, year, currentMonth, currency, delegateName }: Options): Promise<HTMLCanvasElement> {
  const [detail, { toCanvas }] = await Promise.all([
    api<SubscriberDetail>(`/collections/subscriber/${row.id}?year=${year}`),
    import('html-to-image'),
  ]);

  const host = document.createElement('div');
  host.className = 'pdf-host';
  host.setAttribute('aria-hidden', 'true');
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => {
      root.render(
        <BrandingSnapshot>
          <StatementSheet row={row} year={year} currentMonth={currentMonth} currency={currency} delegateName={delegateName} detail={detail} />
        </BrandingSnapshot>,
      );
    });
    await document.fonts.ready;
    await Promise.all([...host.querySelectorAll('img')].map((img) => img.decode().catch(() => undefined)));

    const sheet = host.querySelector<HTMLElement>('.official-sheet');
    if (!sheet) throw new Error('تعذّر تجهيز الكشف');
    return await toCanvas(sheet, { pixelRatio: 2, backgroundColor: '#ffffff' });
  } finally {
    root.unmount();
    host.remove();
  }
}

// The statement as an A4 PDF file.
export async function buildStatementPdf(options: Options): Promise<File> {
  const [canvas, { jsPDF }] = await Promise.all([drawStatement(options), import('jspdf')]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297);
  return new File([pdf.output('blob')], `كشف-${options.row.full_name}-${options.year}.pdf`, { type: 'application/pdf' });
}

// The same statement as a picture (PNG, the one kind every clipboard takes).
export async function buildStatementImage(options: Options): Promise<File> {
  const canvas = await drawStatement(options);
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('تعذّر إنشاء الصورة'))), 'image/png'));
  return new File([blob], `كشف-${options.row.full_name}-${options.year}.png`, { type: 'image/png' });
}

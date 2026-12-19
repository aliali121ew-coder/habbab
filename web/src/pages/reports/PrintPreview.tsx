import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, Printer, X } from 'lucide-react';
import { useBackToClose } from '../../components/useBackToClose';
import type { BuildCtx, PrintOptions, ReportData, ReportDef } from './model';
import { CoverSheet, ReportSheet } from './ReportSheet';
import { periodLabel, periodRange } from './sources';
import { downloadPdf } from '../../components/pdfDownload';
import '../../styles/pages/reports.css';

export interface PrintJob { def: ReportDef; opts: PrintOptions }

const LOG_KEY = 'ahbab:reports-printed';
export function logPrinted(titles: string[]) {
  try {
    const list = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as { t: string; at: string }[];
    const at = new Date().toISOString();
    localStorage.setItem(LOG_KEY, JSON.stringify([...titles.map((t) => ({ t, at })), ...list].slice(0, 200)));
  } catch { /* storage full: the count is only a nicety */ }
}
export function printedLog(): { t: string; at: string }[] {
  try { return JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]'); } catch { return []; }
}

interface Props {
  jobs: PrintJob[];
  ctx: Omit<BuildCtx, 'filters'>;
  cover?: string;
  onClose: () => void;
}

// The chosen reports drawn on paper, as they will print; a bundle gets a cover and contents first.
export function PrintPreview({ jobs, ctx, cover, onClose }: Props) {
  useBackToClose(onClose);
  const [built, setBuilt] = useState<(ReportData | Error)[] | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all(jobs.map((job) => job.def.build!({ ...ctx, filters: job.opts.filters }).catch((e: Error) => e))).then((r) => { if (live) setBuilt(r); });
    return () => { live = false; };
  }, [jobs, ctx]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    document.documentElement.classList.add('rp-printing');
    return () => { window.removeEventListener('keydown', onKey); document.documentElement.classList.remove('rp-printing'); };
  }, [onClose]);

  const period = periodLabel(ctx.period);
  const range = periodRange(ctx.period);
  const print = () => { logPrinted(jobs.map((j) => j.def.title)); window.print(); };

  // «تحميل PDF»: the sheets saved as a PDF file; the paper folds away and the download panel rises.
  const paper = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const download = async () => {
    const sheets = [...(paper.current?.querySelectorAll<HTMLElement>('.rs-sheet') ?? [])];
    if (!sheets.length || saving) return;
    setSaving(true);
    const ok = await downloadPdf({ name: `${cover ?? jobs[0].def.title} - ${period}`, sheets });
    setSaving(false);
    if (ok) { logPrinted(jobs.map((j) => j.def.title)); onClose(); }
  };

  return createPortal(
    <div className="print-modal-overlay rp-preview" role="dialog" aria-modal="true" aria-label="معاينة الطباعة">
      <div className="rp-doc">
      <header className="rp-preview-bar">
        <div>
          <strong>{cover ?? jobs[0]?.def.title}</strong>
          <span>{jobs.length > 1 ? `${jobs.length} تقارير · ` : ''}{period}</span>
        </div>
        <button type="button" className="btn primary" onClick={() => void download()} disabled={!built || saving}>
          <Download size={17} aria-hidden /> تحميل PDF
        </button>
        <button type="button" className="btn" onClick={print} disabled={!built}>
          <Printer size={17} aria-hidden /> طباعة
        </button>
        <button type="button" className="icon-btn" aria-label="إغلاق" onClick={onClose}><X size={20} aria-hidden /></button>
      </header>
      <div className="rp-preview-paper" ref={paper}>
        {!built ? (
          <p className="rp-preview-wait"><Loader2 className="spin" size={22} aria-hidden /> جارٍ تجهيز التقارير…</p>
        ) : (
          <>
            {cover && <CoverSheet title={cover} period={period} items={jobs.map((j) => j.def.title)} />}
            {built.map((data, i) => (data instanceof Error
              ? <p key={i} className="rp-preview-error" role="alert">تعذّر تجهيز «{jobs[i].def.title}»: {data.message}</p>
              : <ReportSheet key={i} data={data} opts={jobs[i].opts} title={jobs[i].def.title} period={period} range={range} />))}
          </>
        )}
      </div>
      </div>
    </div>,
    document.body,
  );
}

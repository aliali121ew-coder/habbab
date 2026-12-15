import { downloadPdf } from './pdfDownload';

// Saves a print-only sheet as a PDF once its pictures (logo, stamp) have loaded, instead of opening
// the print dialog. Fires «afterprint» when finished, so the callers that wait for it tidy up as
// before. Returns a cancel function.
export function printWhenReady(sheetSelector: string, _wait = 4000, name?: string): () => void {
  let cancelled = false;
  const start = window.setTimeout(async () => {
    if (cancelled) return;
    const first = document.querySelector<HTMLElement>(sheetSelector);
    const title = name ?? first?.querySelector('h1, h2, h3')?.textContent?.trim() ?? document.title;
    await downloadPdf({ name: title, sheets: sheetSelector, render: true });
    if (!cancelled) window.dispatchEvent(new Event('afterprint'));
  }, 50);
  return () => {
    cancelled = true;
    window.clearTimeout(start);
  };
}

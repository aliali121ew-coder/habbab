import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, Download, FolderOpen, X } from 'lucide-react';
import '../styles/pages/reports.css';

// «تحميل PDF» for the whole app: any printable sheet on screen (or a print-only sheet kept hidden)
// becomes a PDF file in the browser's downloads. While it is made, the print window folds away
// (html.pdf-busy) and a panel rises at the bottom left with the progress.

type Paper = [number, number];

function paperOf(sheet: HTMLElement): Paper {
  if (sheet.classList.contains('rs-a4l')) return [297, 210];
  if (sheet.classList.contains('rs-a5') || sheet.dataset.paper === 'A5') return [148, 210];
  if (sheet.classList.contains('rs-a4p') || sheet.dataset.paper === 'A4') return [210, 297];
  return sheet.offsetWidth > sheet.offsetHeight ? [297, 210] : [210, 297];
}

// Only the fonts the sheets use (not the Quran, Amiri… faces), read once and kept: embedding every
// font of the app in each page made a long register crawl.
const fontCache = new Map<string, Promise<string>>();
const toDataUrl = (url: string) => fetch(url).then((r) => r.blob()).then((b) => new Promise<string>((res) => {
  const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsDataURL(b);
}));
async function fontCssFor(sheets: HTMLElement[]): Promise<string> {
  const used = new Set<string>();
  const clean = (f: string) => f.split(',')[0].replace(/["']/g, '').trim();
  for (const sheet of sheets.slice(0, 3)) {
    for (const el of [sheet, ...sheet.querySelectorAll<HTMLElement>('*')]) used.add(clean(getComputedStyle(el).fontFamily));
  }
  const rules: CSSFontFaceRule[] = [];
  for (const sheet of [...document.styleSheets]) {
    let list: CSSRuleList;
    try { list = sheet.cssRules; } catch { continue; }
    for (const r of [...list]) if (r instanceof CSSFontFaceRule && used.has(clean(r.style.getPropertyValue('font-family')))) rules.push(r);
  }
  const parts = await Promise.all(rules.map((r) => {
    const css = r.cssText;
    const url = css.match(/url\(["']?([^"')]+\.woff2?)["']?\)/)?.[1];
    if (!url) return Promise.resolve('');
    const abs = new URL(url, r.parentStyleSheet?.href ?? location.href).href;
    if (!fontCache.has(abs)) fontCache.set(abs, toDataUrl(abs).catch(() => ''));
    return fontCache.get(abs)!.then((data) => (data ? `@font-face{font-family:${r.style.getPropertyValue('font-family')};font-style:${r.style.getPropertyValue('font-style') || 'normal'};font-weight:${r.style.getPropertyValue('font-weight') || '400'};${r.style.getPropertyValue('unicode-range') ? `unicode-range:${r.style.getPropertyValue('unicode-range')};` : ''}src:url(${data}) format("woff2");}` : ''));
  }));
  return parts.join('\n');
}

// ---------- a light DOM → picture copier ----------
// html-to-image writes all ~360 computed properties on every element, so one register page became a
// multi-megabyte SVG. Here an element keeps only what differs from the browser default or from its
// parent, which is a small fraction of that.
let sandbox: Document | null = null;
const defaults = new Map<string, Map<string, string>>();
function defaultStyle(el: Element): Map<string, string> {
  const key = `${el.namespaceURI}|${el.localName}`;
  let map = defaults.get(key);
  if (map) return map;
  if (!sandbox) {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;border:0;visibility:hidden';
    document.body.appendChild(frame);
    sandbox = frame.contentDocument!;
    sandbox.open(); sandbox.write('<!DOCTYPE html><html><body></body></html>'); sandbox.close();
  }
  const probe = sandbox.createElementNS(el.namespaceURI ?? 'http://www.w3.org/1999/xhtml', el.localName);
  const host = el.namespaceURI === 'http://www.w3.org/2000/svg' && el.localName !== 'svg'
    ? sandbox.body.appendChild(sandbox.createElementNS('http://www.w3.org/2000/svg', 'svg')) : sandbox.body;
  host.appendChild(probe);
  const cs = sandbox.defaultView!.getComputedStyle(probe);
  map = new Map();
  for (let i = 0; i < cs.length; i += 1) map.set(cs[i], cs.getPropertyValue(cs[i]));
  (host === sandbox.body ? probe : host).remove();
  defaults.set(key, map);
  return map;
}

const SKIP = /^(transition|animation|will-change|cursor|pointer-events|user-select|-webkit-user|caret|scroll|view-transition|interpolate)/;
const imageCache = new Map<string, Promise<string>>();
const asData = (url: string) => {
  if (url.startsWith('data:')) return Promise.resolve(url);
  const abs = new URL(url, location.href).href;
  if (!imageCache.has(abs)) imageCache.set(abs, toDataUrl(abs).catch(() => ''));
  return imageCache.get(abs)!;
};
// A picture already on screen is copied from memory at three times its shown size, not fetched again.
const shrunk = new Map<string, string>();
async function imgData(img: HTMLImageElement): Promise<string> {
  const w = Math.max(1, Math.round(img.offsetWidth * 3));
  const key = `${img.currentSrc}|${w}`;
  const hit = shrunk.get(key);
  if (hit) return hit;
  if (img.complete && img.naturalWidth && !img.currentSrc.startsWith('data:image/svg')) {
    try {
      const scale = Math.min(1, w / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/png');
      shrunk.set(key, data);
      return data;
    } catch { /* a picture from another site: fetched below */ }
  }
  return asData(img.currentSrc);
}

async function inlineUrls(value: string): Promise<string> {
  const urls = [...value.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]).filter((u) => !u.startsWith('data:'));
  let out = value;
  for (const u of urls) out = out.split(u).join(await asData(u));
  return out;
}

// Properties a child takes from its parent: written only where they change.
const INHERITED = /^(color$|direction|font|letter-spacing|line-height|text-(align|indent|transform|shadow|rendering|emphasis|orientation|underline|wrap|decoration-skip|size-adjust|spacing|autospace)|white-space|word-|overflow-wrap|hyphen|tab-size|line-break|visibility|writing-mode|quotes|list-style|border-collapse|border-spacing|caption-side|empty-cells|paint-order|fill|stroke|marker|-webkit-text|-webkit-font|-webkit-locale|-webkit-border-(horizontal|vertical)|orphans|widows|image-rendering|dominant-baseline|text-anchor|shape-rendering|clip-rule|color-(interpolation|rendering|scheme)|ruby|print-color-adjust|accent-color)/;
// Logical twins of physical properties, and parts that draw nothing.
const TWIN = /^(--|row-rule|perspective-origin|block-size|inline-size|(min|max)-(block|inline)-size|inset-|(margin|padding|border|scroll-margin|scroll-padding|overflow|contain-intrinsic)-(block|inline)|border-(start|end)-|app-region|column-rule|outline-(color|width|offset))/;

const CURRENT = /^(text-decoration-color|text-emphasis-color|-webkit-text-fill-color|-webkit-text-stroke-color)$/;

// The properties worth copying, worked out once (about 250 of the ~650 the browser lists).
let PROPS: { name: string; inherited: boolean }[] | null = null;
const propList = () => {
  if (!PROPS) {
    const cs = getComputedStyle(document.documentElement);
    PROPS = [];
    for (let i = 0; i < cs.length; i += 1) {
      const name = cs[i];
      if (!SKIP.test(name) && !TWIN.test(name)) PROPS.push({ name, inherited: INHERITED.test(name) });
    }
  }
  return PROPS;
};

function styleText(cs: CSSStyleDeclaration, parent: CSSStyleDeclaration | null, def: Map<string, string>, urls: Promise<void>[], target: { css: string }) {
  let css = '';
  for (const { name, inherited } of propList()) {
    const v = cs.getPropertyValue(name);
    if (inherited) {
      if (parent ? v === parent.getPropertyValue(name) : v === def.get(name)) continue;
    } else if (v === def.get(name)) continue;
    if (CURRENT.test(name) && v === cs.color) continue;
    if (name === 'transform-origin' && cs.transform === 'none') continue;
    const side = name.match(/^border-(top|right|bottom|left)-(color|width)$/);
    if (side && cs.getPropertyValue(`border-${side[1]}-style`) === 'none') continue;
    if (v.includes('url(') && !v.includes('url("data:')) {
      const token = `\u0000${urls.length}\u0000`;
      css += `${name}:${token};`;
      urls.push(inlineUrls(v).then((nv) => { target.css = target.css.replace(token, nv); }));
      continue;
    }
    css += `${name}:${v};`;
  }
  return css;
}

async function drawSheet(sheet: HTMLElement, fontCss: string, scale: number): Promise<HTMLCanvasElement> {
  const width = sheet.offsetWidth;
  const height = sheet.offsetHeight;
  const clone = sheet.cloneNode(true) as HTMLElement;
  const origs = [sheet, ...sheet.querySelectorAll<Element>('*')];
  const copies = [clone, ...clone.querySelectorAll<Element>('*')];
  const jobs: Promise<void>[] = [];
  const styled: [Element, { css: string }][] = [];
  const csOf = new Map<Element, CSSStyleDeclaration>();
  origs.forEach((el, i) => {
    const copy = copies[i];
    const cs = getComputedStyle(el);
    csOf.set(el, cs);
    const parent = el === sheet ? null : csOf.get(el.parentElement!) ?? null;
    const box = { css: '' };
    box.css = styleText(cs, parent, defaultStyle(el), jobs, box);
    styled.push([copy, box]);
    for (const which of ['before', 'after'] as const) {
      const ps = getComputedStyle(el, `::${which}`);
      const content = ps.content;
      if (!content || content === 'none' || content === 'normal' || ps.display === 'none') continue;
      const pbox = { css: '' };
      const span = document.createElement('span');
      pbox.css = styleText(ps, cs, defaultStyle(span), jobs, pbox);
      const text = /^["']/.test(content) ? content.slice(1, -1).replace(/\\([0-9a-f]{1,6}) ?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))) : '';
      span.textContent = text;
      styled.push([span, pbox]);
      if (which === 'before') copy.insertBefore(span, copy.firstChild); else copy.appendChild(span);
    }
    if (el instanceof HTMLImageElement && el.currentSrc) {
      jobs.push(imgData(el).then((d) => { (copy as HTMLImageElement).src = d; copy.removeAttribute('srcset'); copy.removeAttribute('loading'); }));
    }
    copy.removeAttribute('class');
  });
  await Promise.all(jobs);
  // the sheet is drawn flat at the page's corner (written into the text: the app's CSP drops style set from code)
  styled[0][1].css += 'margin:0;position:static;transform:none;zoom:1;inset:auto;box-shadow:none;border-radius:0;';
  for (const [copy, box] of styled) copy.setAttribute('style', box.css);
  const xml = new XMLSerializer().serializeToString(clone);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="100%" height="100%"><style>${fontCss}</style>${xml}</foreignObject></svg>`;
  const img = new Image();
  img.decoding = 'sync';
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// A real yield: unlike setTimeout it is not slowed down when the tab is in the background.
const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

async function sheetsToPdf(sheets: HTMLElement[], onProgress: (done: number, total: number) => void): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const total = sheets.length + 1;
  onProgress(0, total);
  const fontEmbedCSS = await fontCssFor(sheets);
  // pages per sheet, known before drawing, so «صفحة i من n» needs no second pass
  const plan = sheets.map((sheet) => {
    const size = paperOf(sheet);
    const pageH = sheet.offsetWidth * (size[1] / size[0]);
    return { sheet, size, count: Math.max(1, Math.ceil(sheet.offsetHeight / pageH - 0.03)) };
  });
  const pageTotal = plan.reduce((n, p) => n + p.count, 0);
  let pdf: InstanceType<typeof jsPDF> | null = null;
  let pageNo = 0;
  for (let i = 0; i < plan.length; i += 1) {
    const { sheet, size } = plan[i];
    const whole = await drawSheet(sheet, fontEmbedCSS, 1.8);
    const pageH = Math.round(whole.width * (size[1] / size[0]));
    const count = Math.max(1, Math.ceil(whole.height / pageH - 0.03));
    const numbered = sheet.classList.contains('rs-sheet') && !sheet.classList.contains('rs-plain');
    const [w, h] = size;
    for (let p = 0; p < count; p += 1) {
      pageNo += 1;
      const canvas = document.createElement('canvas');
      canvas.width = whole.width;
      canvas.height = pageH;
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(whole, 0, p * pageH, whole.width, pageH, 0, 0, whole.width, pageH);
      if (numbered) {
        const px = canvas.width;
        g.font = `${Math.round(px * 0.012)}px "Noto Kufi Arabic Variable", "Noto Kufi Arabic", sans-serif`;
        g.fillStyle = '#6b6b6b';
        g.textAlign = 'center';
        g.direction = 'rtl';
        g.fillText(`صفحة ${pageNo} من ${Math.max(pageTotal, pageNo)}`, px / 2, canvas.height - px * 0.022);
      }
      if (!pdf) pdf = new jsPDF({ unit: 'mm', format: [w, h], orientation: w > h ? 'landscape' : 'portrait', compress: true });
      else pdf.addPage([w, h], w > h ? 'landscape' : 'portrait');
      // each page goes straight into the file, so a 55-page register never holds 55 big pictures
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.8), 'JPEG', 0, 0, w, h, undefined, 'FAST');
      canvas.width = 0;
    }
    whole.width = 0;
    onProgress(i + 1, total);
    await breathe();
  }
  onProgress(total, total);
  if (!pdf) throw new Error('لا توجد صفحات للتحميل');
  return pdf.output('blob');
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const safeName = (name: string) => `${name.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'تقرير'}.pdf`;
const mb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// ---------- the save folder (Chrome / Edge on a computer) ----------
// The user picks a folder once; the browser keeps its handle in IndexedDB and every PDF is written
// straight into it, with no Windows «Save as» window. Elsewhere the normal download is used.
interface DirHandle {
  name: string;
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  getFileHandle(name: string, o?: { create?: boolean }): Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }>;
}
type PickerWindow = Window & { showDirectoryPicker?: (o?: { id?: string; mode?: 'readwrite'; startIn?: string }) => Promise<DirHandle> };
export const folderSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window && window.top === window.self;

const idb = <T,>(run: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode = 'readonly') => new Promise<T>((resolve, reject) => {
  const open = indexedDB.open('ahbab-files', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const req = run(open.result.transaction('kv', mode).objectStore('kv'));
    req.onsuccess = () => { resolve(req.result); open.result.close(); };
    req.onerror = () => { reject(req.error); open.result.close(); };
  };
});

let folder: DirHandle | null | undefined; // undefined: not read yet
const folderListeners = new Set<() => void>();
const setFolder = (h: DirHandle | null) => { folder = h; folderListeners.forEach((l) => l()); };
async function loadFolder() {
  if (folder !== undefined) return folder;
  try { setFolder(folderSupported() ? ((await idb((s) => s.get('pdf-folder'))) as DirHandle | undefined) ?? null : null); } catch { setFolder(null); }
  return folder ?? null;
}
/** The chosen folder's name, or null for the browser's downloads. */
export function useSaveFolder(): string | null {
  const h = useSyncExternalStore((l) => { folderListeners.add(l); return () => { folderListeners.delete(l); }; }, () => folder);
  if (folder === undefined) void loadFolder();
  return h?.name ?? null;
}
export async function pickSaveFolder(): Promise<string | null> {
  const w = window as PickerWindow;
  if (!w.showDirectoryPicker) return null;
  try {
    const h = await w.showDirectoryPicker({ id: 'ahbab-pdf', mode: 'readwrite', startIn: 'documents' });
    await idb((s) => s.put(h, 'pdf-folder'), 'readwrite');
    setFolder(h);
    return h.name;
  } catch { return null; } // closed without choosing
}
export async function clearSaveFolder() {
  try { await idb((s) => s.delete('pdf-folder'), 'readwrite'); } catch { /* nothing kept */ }
  setFolder(null);
}
/** Asked right after the click (the browser allows its question only then): may we write in the folder? */
async function folderForSave(): Promise<DirHandle | null> {
  const h = await loadFolder();
  if (!h) return null;
  try {
    if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return h;
    return (await h.requestPermission({ mode: 'readwrite' })) === 'granted' ? h : null;
  } catch { return null; }
}
async function writeInFolder(dir: DirHandle, blob: Blob, name: string): Promise<string> {
  const base = name.replace(/\.pdf$/i, '');
  for (let n = 1; n < 100; n += 1) {
    const file = n === 1 ? name : `${base} (${n}).pdf`;
    try { await dir.getFileHandle(file); continue; } catch { /* free name */ }
    const w = await (await dir.getFileHandle(file, { create: true })).createWritable();
    await w.write(blob);
    await w.close();
    return file;
  }
  throw new Error('تعذّر اختيار اسم للملف');
}

// ---------- the download panel ----------
interface Job { id: number; name: string; done: number; total: number; state: 'work' | 'done' | 'error'; size?: number; error?: string; where?: string }
let job: Job | null = null;
const listeners = new Set<() => void>();
const setJob = (next: Job | null) => { job = next; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
let hideTimer = 0;

function Dock() {
  const dl = useSyncExternalStore(subscribe, () => job);
  if (!dl) return null;
  const pct = Math.round((dl.done / dl.total) * 100);
  return (
    <div key={dl.id} className={`rp-dl ${dl.state}`} role="status" aria-live="polite" aria-label="تحميل الملف">
      <span className="rp-dl-handle" aria-hidden />
      <header className="rp-dl-h">
        <span className="rp-dl-badge" aria-hidden>{dl.state === 'done' ? <Check size={18} /> : dl.state === 'error' ? <X size={18} /> : <Download size={18} />}</span>
        <div>
          <h4>{dl.state === 'work' ? 'جارٍ تحميل الملف' : dl.state === 'done' ? 'اكتمل التحميل' : 'تعذّر التحميل'}</h4>
          <small>{dl.state === 'work' ? (dl.done < dl.total - 1 ? `تجهيز الصفحات · ${dl.done} من ${dl.total - 1}` : 'إنشاء ملف PDF…') : dl.state === 'done' ? (dl.where ? <>حُفظ في مجلد «<bdi>{dl.where}</bdi>»</> : 'حُفظ الملف في مجلد التنزيلات') : dl.error}</small>
        </div>
        {dl.state !== 'work' && <button type="button" className="rp-dl-x" aria-label="إغلاق" onClick={() => setJob(null)}><X size={18} aria-hidden /></button>}
      </header>
      <div className="rp-dl-card">
        <span className="rp-dl-file" aria-hidden><i>PDF</i></span>
        <div className="rp-dl-b">
          <b className="rp-dl-name" title={dl.name}><bdi>{dl.name.replace(/\.pdf$/, '')}</bdi></b>
          <div className="rp-dl-track"><i style={{ width: `${dl.state === 'error' ? 100 : pct}%` }} /></div>
          <div className="rp-dl-meta"><span dir="ltr">PDF{dl.size ? ` · ${mb(dl.size)}` : ''}</span><em dir="ltr">{dl.state === 'error' ? '—' : `${pct}%`}</em></div>
        </div>
      </div>
      {dl.state === 'done' && folderSupported() && <FolderRow />}
    </div>
  );
}

function FolderRow() {
  const name = useSaveFolder();
  return (
    <div className="rp-dl-folder">
      <FolderOpen size={15} aria-hidden />
      <span>{name ? <>مجلد الحفظ: <bdi>{name}</bdi></> : 'تُحفظ الملفات في التنزيلات'}</span>
      <button type="button" onClick={() => { window.clearTimeout(hideTimer); void pickSaveFolder(); }}>{name ? 'تغيير' : 'اختيار مجلد'}</button>
    </div>
  );
}

let mounted = false;
function mountDock() {
  if (mounted) return;
  mounted = true;
  const host = document.createElement('div');
  host.className = 'pdf-dock-host';
  document.body.appendChild(host);
  createRoot(host).render(<Dock />);
}

const waitImages = async (root: HTMLElement[], wait = 4000) => {
  const images = root.flatMap((r) => [...r.querySelectorAll<HTMLImageElement>('img')]);
  const loaded = Promise.all(images.map((image) => (image.complete ? Promise.resolve() : new Promise<void>((resolve) => {
    image.addEventListener('load', () => resolve(), { once: true });
    image.addEventListener('error', () => resolve(), { once: true });
  }))));
  await Promise.race([loaded, new Promise((r) => setTimeout(r, wait))]);
};

let busy = false;
/** Saves the sheets as one PDF. `render` shows print-only sheets (hidden on screen) while they are drawn.
 *  Resolves true once the file is saved; on failure the print window comes back. */
export async function downloadPdf({ name, sheets, render = false }: { name: string; sheets: string | HTMLElement[]; render?: boolean }): Promise<boolean> {
  if (busy) return false;
  busy = true;
  mountDock();
  window.clearTimeout(hideTimer);
  const html = document.documentElement;
  const file = safeName(name);
  setJob({ id: Date.now(), name: file, done: 0, total: 2, state: 'work' });
  html.classList.add('pdf-busy');
  if (render) html.classList.add('pdf-render');
  const dirReady = folderForSave(); // started at once, while the click still counts for the browser
  try {
    await new Promise((r) => setTimeout(r, 420)); // the print window folds away, the panel rises
    const list = typeof sheets === 'string' ? [...document.querySelectorAll<HTMLElement>(sheets)] : sheets;
    if (!list.length) throw new Error('لا توجد صفحات للتحميل');
    await waitImages(list);
    const blob = await sheetsToPdf(list, (done, total) => job && setJob({ ...job, done, total }));
    const dir = await dirReady;
    let where: string | undefined;
    let saved = file;
    if (dir) {
      try { saved = await writeInFolder(dir, blob, file); where = dir.name; } catch { saveBlob(blob, file); }
    } else saveBlob(blob, file);
    if (job) setJob({ ...job, name: saved, state: 'done', size: blob.size, done: job.total, where });
    hideTimer = window.setTimeout(() => setJob(null), 6000);
    return true;
  } catch (e) {
    html.classList.remove('pdf-busy');
    if (job) setJob({ ...job, state: 'error', error: (e as Error).message });
    return false;
  } finally {
    html.classList.remove('pdf-render');
    // the caller closes its print window; keep it hidden until then
    window.setTimeout(() => html.classList.remove('pdf-busy'), 600);
    busy = false;
  }
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, Link2, X } from 'lucide-react';
import { useBranding } from '../../branding';
import '../../styles/pages/contests.css';

// What the share card shows; ContestsPage fills it from the contest.
export interface ShareCard {
  id: number; title: string; subtitle: string; category: string; color: string;
  status: string; prize: string | null; image: string | null; foundation: string; text: string;
  // The countdown: to the start while it is soon, to the end while it is open.
  deadline: number; soon: boolean; dateLine: string; progress: number;
}

// The short link that opens this contest in the app: #/c/<id>.
export const contestLink = (id: number) => `${location.origin}/#/c/${id}`;

const FONT = '"Noto Kufi Arabic Variable", "Noto Kufi Arabic", sans-serif';
// The foundation's name is written in the letterhead face (Reem Kufi), as on its printed sheets.
const DECO = '"Reem Kufi", "Noto Kufi Arabic Variable", sans-serif';
const W = 1080, MAX_H = 1800;
// Keeps numbers like 15-12-2026 left-to-right inside Arabic text.
export const ltr = (t: string) => `⁦${t}⁩`;

export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img); img.onerror = fail; img.src = src;
});

export function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

// Wraps right-to-left text onto lines no wider than max; returns the lines.
export function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, limit: number) {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const t = line ? `${line} ${word}` : word;
    if (ctx.measureText(t).width > max && line) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  if (out.length > limit) { out.length = limit; out[limit - 1] += '…'; }
  return out;
}

// The contest card as it looks in the app — photo, title, prize, the time left at the moment of
// sharing, the chips and the «شارك الآن» button with the link — drawn as one 1080×1350 picture.
async function drawCard(card: ShareCard, address: string | null): Promise<Blob> {
  await Promise.all([800, 700, 500].map((w) => document.fonts.load(`${w} 40px ${FONT}`).catch(() => null)));
  await document.fonts.load(`600 40px ${DECO}`).catch(() => null);
  // Content is drawn first on a tall sheet; the page and the white card go under it once its
  // height is known, so a long title never squeezes the button.
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = MAX_H;
  const ctx = cv.getContext('2d')!;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  const center = (fn: () => void) => { ctx.textAlign = 'center'; fn(); ctx.textAlign = 'right'; };

  const cx = 40, cy = 36, cw = W - 80;

  // The photo across the top of the card, fading into white.
  const photoH = 540;
  ctx.save(); round(ctx, cx, cy, cw, photoH, [56, 56, 0, 0]); ctx.clip();
  const img = card.image ? await loadImage(card.image).catch(() => null) : null;
  if (img) {
    const s = Math.max(cw / img.width, photoH / img.height);
    ctx.drawImage(img, cx + (cw - img.width * s) / 2, cy + (photoH - img.height * s) / 2, img.width * s, img.height * s);
  } else {
    const g = ctx.createLinearGradient(0, cy, W, cy + photoH);
    g.addColorStop(0, '#2a2457'); g.addColorStop(1, card.color);
    ctx.fillStyle = g; ctx.fillRect(cx, cy, cw, photoH);
    ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 3;
    for (const r of [130, 200, 270]) { ctx.beginPath(); ctx.arc(W / 2, cy + 250, r, 0, Math.PI * 2); ctx.stroke(); }
    center(() => { ctx.font = `170px ${FONT}`; ctx.fillText('🏆', W / 2, cy + 310); });
  }
  const fade = ctx.createLinearGradient(0, cy + photoH - 220, 0, cy + photoH);
  fade.addColorStop(0, 'rgba(255,255,255,0)'); fade.addColorStop(1, '#fff');
  ctx.fillStyle = fade; ctx.fillRect(cx, cy + photoH - 220, cw, 220);
  ctx.restore();

  // Title, subtitle and prize.
  let y = cy + photoH - 10;
  ctx.fillStyle = '#151b2c'; ctx.font = `800 70px ${FONT}`;
  for (const line of wrap(ctx, card.title, cw - 120, 2)) { y += 84; ctx.fillText(line, cx + cw - 60, y); }
  ctx.fillStyle = '#6b7280'; ctx.font = `500 34px ${FONT}`;
  y += 54; ctx.fillText(wrap(ctx, card.subtitle, cw - 120, 1)[0] ?? '', cx + cw - 60, y);
  if (card.prize) {
    ctx.fillStyle = '#b7791f'; ctx.font = `800 44px ${FONT}`;
    y += 70; ctx.fillText(`🎁 ${ltr(card.prize)}`, cx + cw - 60, y);
  }

  // The countdown box, red when less than a day is left, as on the card.
  const left = Math.max(0, card.deadline - Date.now());
  const urgent = !card.soon && left < 86_400_000;
  const bx = cx + 50, bw = cw - 100, by = y + 36, bh = 280;
  round(ctx, bx, by, bw, bh, 36);
  ctx.fillStyle = urgent ? '#fdeef1' : '#f3f1fd'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = urgent ? '#f2a3b1' : '#d9d3fb'; ctx.stroke();
  ctx.font = `800 36px ${FONT}`; ctx.fillStyle = urgent ? '#e0384f' : '#5b45d6';
  ctx.fillText(urgent ? '⚠ أوشكت على الانتهاء!' : card.soon ? '⏳ تبدأ بعد' : '⏳ تنتهي بعد', bx + bw - 34, by + 62);
  const sec = Math.floor(left / 1000);
  const units: [number, string][] = [[sec % 60, 'ثانية'], [Math.floor(sec / 60) % 60, 'دقيقة'], [Math.floor(sec / 3600) % 24, 'ساعة'], [Math.floor(sec / 86400), 'يوم']];
  const gap = 18, tw = (bw - 68 - gap * 3) / 4, ty = by + 92;
  units.forEach(([val, label], i) => {
    const x = bx + bw - 34 - (i + 1) * tw - i * gap;
    round(ctx, x, ty, tw, 128, 26); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = urgent ? '#f6c5ce' : '#e4e0fb'; ctx.stroke();
    center(() => {
      ctx.font = `800 52px ${FONT}`; ctx.fillStyle = i === 0 && urgent ? '#e0384f' : '#151b2c';
      ctx.fillText(String(val).padStart(2, '0'), x + tw / 2, ty + 70);
      ctx.font = `600 26px ${FONT}`; ctx.fillStyle = '#6b7280'; ctx.fillText(label, x + tw / 2, ty + 110);
    });
  });
  const py = by + bh - 42;
  round(ctx, bx + 34, py, bw - 68, 14, 7); ctx.fillStyle = urgent ? '#f8d3da' : '#e4e0fb'; ctx.fill();
  const pw = Math.max(14, ((bw - 68) * Math.min(100, card.progress)) / 100);
  round(ctx, bx + bw - 34 - pw, py, pw, 14, 7); ctx.fillStyle = urgent ? '#f0566c' : '#7c5cff'; ctx.fill();

  // Chips: status, category, the date and time.
  let x = cx + cw - 50;
  const chipY = by + bh + 30;
  ctx.font = `700 30px ${FONT}`;
  for (const [text, color] of [[card.status, '#16a34a'], [card.category, card.color], [card.dateLine, '#475569']] as [string, string][]) {
    const w = ctx.measureText(text).width + 48;
    if (x - w < cx + 40) break;
    round(ctx, x - w, chipY, w, 62, 31); ctx.fillStyle = '#f1f3f9'; ctx.fill();
    ctx.fillStyle = color; ctx.fillText(text, x - 24, chipY + 43);
    x -= w + 14;
  }

  // «شارك الآن» with the foundation's name under it (the link goes in the message, not on the picture).
  const fy = chipY + 92, fh = 150;
  const ch = fy + fh + 44 - cy, H = cy + ch + 64;
  round(ctx, cx + 50, fy, cw - 100, fh, 34); ctx.fillStyle = '#151b2c'; ctx.fill();
  center(() => {
    ctx.fillStyle = '#fff'; ctx.font = `800 40px ${FONT}`; ctx.fillText('مشاركة المسابقة', W / 2, fy + fh / 2 - 8);
    // The foundation's name in the letterhead face, gold, between two small diamonds and fine rules.
    const ny = fy + fh / 2 + 40;
    ctx.font = `600 34px ${DECO}`;
    const nameW = Math.min(ctx.measureText(card.foundation).width, cw - 260);
    const gold = ctx.createLinearGradient(W / 2 - nameW / 2, 0, W / 2 + nameW / 2, 0);
    gold.addColorStop(0, '#c9962b'); gold.addColorStop(0.5, '#ffe08a'); gold.addColorStop(1, '#c9962b');
    ctx.fillStyle = gold; ctx.fillText(card.foundation, W / 2, ny, cw - 260);
    ctx.strokeStyle = 'rgb(242 193 78 / 55%)'; ctx.lineWidth = 2; ctx.fillStyle = '#f2c14e';
    for (const side of [-1, 1]) {
      const x0 = W / 2 + side * (nameW / 2 + 18), x1 = x0 + side * 46;
      ctx.beginPath(); ctx.moveTo(x0, ny - 12); ctx.lineTo(x1, ny - 12); ctx.stroke();
      ctx.save(); ctx.translate(x1 + side * 10, ny - 12); ctx.rotate(Math.PI / 4); ctx.fillRect(-5, -5, 10, 10); ctx.restore();
    }
    if (address) { ctx.fillStyle = '#64748b'; ctx.font = `600 28px ${FONT}`; ctx.fillText(address, W / 2, H - 22, W - 80); }
  });

  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const o = out.getContext('2d')!;
  const bg = o.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#eef0fb'); bg.addColorStop(1, '#e2e6f7');
  o.fillStyle = bg; o.fillRect(0, 0, W, H);
  o.save();
  o.shadowColor = 'rgba(40,40,110,.18)'; o.shadowBlur = 50; o.shadowOffsetY = 18;
  o.beginPath(); o.roundRect(cx, cy, cw, ch, 56); o.fillStyle = '#fff'; o.fill();
  o.restore();
  o.drawImage(cv, 0, 0);
  return new Promise((ok, fail) => out.toBlob((b) => (b ? ok(b) : fail(new Error('تعذّر إنشاء الصورة'))), 'image/png'));
}

const WhatsApp = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden>
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3Z" />
  </svg>
);
const Facebook = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden>
    <path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.4a22 22 0 0 0-2.5-.1c-2.5 0-4.1 1.5-4.1 4.2v2.3H7.4V14h2.8v8h3.3Z" />
  </svg>
);

// «نشر»: a small sheet with the card as a picture and the ways to send it.
export function ShareSheet({ card, onClose }: { card: ShareCard; onClose: () => void }) {
  const { address: place, share_line } = useBranding();
  const address = share_line ?? place;
  const draw = useCallback(() => drawCard(card, address), [card, address]);
  return <PictureSheet draw={draw} heading="نشر المسابقة" title={card.title} name={`مسابقة-${card.id}`} text={card.text} link={contestLink(card.id)} onClose={onClose} />;
}

/** The sheet itself: any picture and the ways to send it (contests and announcements use it). */
export function PictureSheet({ draw, heading, title, name, text, link, onClose }: {
  draw: () => Promise<Blob>; heading: string; title: string; name: string; text: string; link: string; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => {
    let u: string | null = null;
    let live = true;
    draw().then((b) => { if (!live) return; setBlob(b); u = URL.createObjectURL(b); setUrl(u); }).catch((e: Error) => { if (live) setErr(e.message); });
    return () => { live = false; if (u) URL.revokeObjectURL(u); };
  }, [draw]);

  const message = `${text}\n${link}`;
  const file = blob ? new File([blob], `${name}.png`, { type: 'image/png' }) : null;
  const save = () => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url; a.download = `${name}.png`; a.click();
  };
  // Phones send the picture itself through the share sheet: the person picks WhatsApp, then the
  // contact, and the card goes as a picture with the text and link. Computers cannot attach a picture
  // from a web page, so the card is copied to the clipboard and the WhatsApp app opens with the text
  // and link ready — the person picks the contact and pastes the picture (Ctrl+V).
  const send = async (app: 'wa' | 'fb') => {
    if (file && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text: message, title }); onClose(); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    if (blob && 'ClipboardItem' in window) {
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); } catch { /* ignore */ }
    }
    if (app === 'wa') {
      // The installed WhatsApp app first; WhatsApp Web when the computer has no app.
      let left = false;
      const away = () => { left = true; };
      addEventListener('blur', away, { once: true });
      const a = document.createElement('a');
      a.href = `whatsapp://send?text=${encodeURIComponent(message)}`;
      a.click();
      setTimeout(() => {
        removeEventListener('blur', away);
        if (!left) window.open(`https://web.whatsapp.com/send?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
      }, 1500);
    } else {
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}&quote=${encodeURIComponent(text)}`, '_blank', 'noopener');
    }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* ignore */ }
  };

  return (
    <dialog ref={ref} className="cn-sharesheet" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-label={`${heading}: ${title}`}>
      <header>
        <h3>{heading}</h3>
        <button type="button" className="x" onClick={onClose} aria-label="إغلاق"><X size={18} aria-hidden /></button>
      </header>
      <div className="pic">
        {url ? <img src={url} alt={title} /> : <span className={err ? 'err' : 'wait'}>{err || 'جارٍ تجهيز الصورة…'}</span>}
      </div>
      <div className="apps">
        <button type="button" className="wa" onClick={() => send('wa')} disabled={!blob}><span><WhatsApp /></span>واتساب</button>
        <button type="button" className="fb" onClick={() => send('fb')} disabled={!blob}><span><Facebook /></span>فيسبوك</button>
        <button type="button" className="dl" onClick={save} disabled={!blob}><span><Download size={24} aria-hidden /></span>حفظ</button>
        <button type="button" className="ln" onClick={copy}><span>{copied ? <Check size={24} aria-hidden /> : <Link2 size={24} aria-hidden />}</span>{copied ? 'تم النسخ' : 'نسخ الرابط'}</button>
      </div>
    </dialog>
  );
}

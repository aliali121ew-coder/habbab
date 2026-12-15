import { useEffect, useRef, useState } from 'react';
import { Check, Download, Link2, X } from 'lucide-react';

// What the share card shows; ContestsPage fills it from the contest.
export interface ShareCard {
  id: number; title: string; subtitle: string; category: string; color: string;
  status: string; when: string; prize: string | null; points: string | null;
  image: string | null; foundation: string; text: string;
}

// The link that opens this contest in the app: #/soon/contests/<id>.
export const contestLink = (id: number) => `${location.origin}${location.pathname}#/soon/contests/${id}`;

const FONT = '"Noto Kufi Arabic Variable", "Noto Kufi Arabic", sans-serif';
const W = 1080, H = 1350;

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img); img.onerror = fail; img.src = src;
});

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

// Wraps right-to-left text onto lines no wider than max; returns the lines.
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, limit: number) {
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

// The whole contest card drawn as one picture (1080×1350, the size social apps show in full).
async function drawCard(card: ShareCard, link: string): Promise<Blob> {
  await Promise.all([700, 500].map((w) => document.fonts.load(`${w} 40px ${FONT}`).catch(() => null)));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';

  // Background: deep night blue fading into the category colour.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#171a2e'); bg.addColorStop(0.55, '#2a2457'); bg.addColorStop(1, card.color);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  // The contest photo across the top, fading into the card.
  const photoH = 620;
  const img = card.image ? await loadImage(card.image).catch(() => null) : null;
  if (img) {
    const s = Math.max(W / img.width, photoH / img.height);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, photoH); ctx.clip();
    ctx.drawImage(img, (W - img.width * s) / 2, (photoH - img.height * s) / 2, img.width * s, img.height * s);
    ctx.restore();
  } else {
    const glow = ctx.createRadialGradient(W * 0.3, 220, 20, W * 0.3, 220, 520);
    glow.addColorStop(0, `${card.color}cc`); glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, photoH);
    // Rings with a trophy, as on the cards without a photo.
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 3;
    for (const r of [150, 230, 310]) { ctx.beginPath(); ctx.arc(W / 2, 330, r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.textAlign = 'center'; ctx.font = `180px ${FONT}`; ctx.fillText('🏆', W / 2, 400); ctx.textAlign = 'right';
  }
  const fade = ctx.createLinearGradient(0, photoH - 300, 0, photoH + 10);
  fade.addColorStop(0, 'rgba(23,26,46,0)'); fade.addColorStop(1, '#1d1d3d');
  ctx.fillStyle = fade; ctx.fillRect(0, photoH - 300, W, 310);
  ctx.fillStyle = '#1d1d3d'; ctx.fillRect(0, photoH + 8, W, 2);

  // Category and status chips on the photo.
  ctx.font = `700 34px ${FONT}`;
  const chip = (text: string, x: number, fill: string, color: string) => {
    const w = ctx.measureText(text).width + 56;
    round(ctx, x - w, 48, w, 68, 34); ctx.fillStyle = fill; ctx.fill();
    ctx.fillStyle = color; ctx.fillText(text, x - 28, 94);
    return x - w - 14;
  };
  const next = chip(card.category, W - 48, 'rgba(255,255,255,.92)', card.color);
  chip(card.status, next, 'rgba(23,26,46,.7)', '#fff');

  // Title and subtitle.
  let y = photoH + 20;
  ctx.fillStyle = '#fff';
  ctx.font = `800 76px ${FONT}`;
  for (const line of wrap(ctx, card.title, W - 120, 2)) { y += 96; ctx.fillText(line, W - 60, y); }
  ctx.font = `500 38px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,.78)';
  for (const line of wrap(ctx, card.subtitle, W - 120, 2)) { y += 58; ctx.fillText(line, W - 60, y); }

  // Facts: date, prize, points — white tiles.
  y += 44;
  const facts = [['الموعد', card.when], card.prize ? ['الجائزة', card.prize] : null, card.points ? ['النقاط', card.points] : null]
    .filter(Boolean) as string[][];
  const gap = 20, tw = (W - 120 - gap * (facts.length - 1)) / facts.length;
  facts.forEach(([label, value], i) => {
    const x = W - 60 - (i + 1) * tw - i * gap;
    round(ctx, x, y, tw, 150, 28); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = `600 30px ${FONT}`; ctx.fillStyle = '#6b7280'; ctx.fillText(label, x + tw / 2, y + 52);
    ctx.font = `800 ${facts.length > 2 ? 38 : 44}px ${FONT}`; ctx.fillStyle = '#171a2e';
    ctx.fillText(value, x + tw / 2, y + 112, tw - 24);
    ctx.textAlign = 'right';
  });

  // Footer: the call to join with the link, and the foundation's name.
  const fy = H - 190;
  round(ctx, 60, fy, W - 120, 130, 34);
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
  ctx.fillStyle = '#f2c14e'; ctx.font = `800 40px ${FONT}`;
  ctx.fillText('شارك الآن عبر الرابط', W - 100, fy + 58);
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `500 26px ${FONT}`;
  ctx.direction = 'ltr'; ctx.textAlign = 'left';
  ctx.fillText(link.replace(/^https?:\/\//, ''), 100, fy + 100, W - 200);
  ctx.direction = 'rtl'; ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `600 28px ${FONT}`;
  ctx.fillText(card.foundation, W - 60, H - 30);

  return new Promise((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error('تعذّر إنشاء الصورة'))), 'image/png'));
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
  const ref = useRef<HTMLDialogElement>(null);
  const link = contestLink(card.id);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => {
    let u: string | null = null;
    drawCard(card, link).then((b) => { setBlob(b); u = URL.createObjectURL(b); setUrl(u); }).catch((e: Error) => setErr(e.message));
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [card, link]);

  const message = `${card.text}\n\n🔗 للمشاركة: ${link}`;
  const file = blob ? new File([blob], `مسابقة-${card.id}.png`, { type: 'image/png' }) : null;
  const save = () => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url; a.download = `مسابقة-${card.id}.png`; a.click();
  };
  // Phones send the picture itself through the share sheet: the person picks WhatsApp, then the
  // contact, and the card goes as a picture with the text and link. Computers cannot attach a picture
  // from a web page, so the card is copied to the clipboard and the WhatsApp app opens with the text
  // and link ready — the person picks the contact and pastes the picture (Ctrl+V).
  const send = async (app: 'wa' | 'fb') => {
    if (file && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text: message, title: card.title }); onClose(); return; }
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
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}&quote=${encodeURIComponent(card.text)}`, '_blank', 'noopener');
    }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* ignore */ }
  };

  return (
    <dialog ref={ref} className="cn-sharesheet" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-label={`نشر ${card.title}`}>
      <header>
        <h3>نشر المسابقة</h3>
        <button type="button" className="x" onClick={onClose} aria-label="إغلاق"><X size={18} aria-hidden /></button>
      </header>
      <div className="pic">
        {url ? <img src={url} alt={`صورة مسابقة ${card.title}`} /> : <span className={err ? 'err' : 'wait'}>{err || 'جارٍ تجهيز الصورة…'}</span>}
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

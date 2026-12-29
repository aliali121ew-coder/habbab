import { useCallback } from 'react';
import { useBranding } from '../../branding';
import { PictureSheet, loadImage, round, wrap } from '../contests/ShareSheet';
import { dateText, catLabel, type Ad } from './adsStore';

const FONT = '"Noto Kufi Arabic Variable", "Noto Kufi Arabic", sans-serif';
const DECO = '"Reem Kufi", "Noto Kufi Arabic Variable", sans-serif';
const W = 1080;

// The announcement as one picture: its photo, title, description, facts and the foundation's name,
// in the colour of the chosen theme.
async function drawAd(ad: Ad, foundation: string, address: string | null): Promise<Blob> {
  await Promise.all([800, 700, 500].map((w) => document.fonts.load(`${w} 40px ${FONT}`).catch(() => null)));
  await document.fonts.load(`600 40px ${DECO}`).catch(() => null);
  const probe = document.createElement('i');
  probe.style.color = 'var(--bar-active)';
  document.body.append(probe);
  const tint = getComputedStyle(probe).color;
  probe.remove();

  const cv = document.createElement('canvas');
  cv.width = W; cv.height = 2000;
  const ctx = cv.getContext('2d')!;
  ctx.direction = 'rtl'; ctx.textAlign = 'right';
  const cx = 40, cy = 36, cw = W - 80, right = cx + cw - 60;

  const photoH = 640;
  ctx.save(); round(ctx, cx, cy, cw, photoH, [56, 56, 0, 0]); ctx.clip();
  ctx.fillStyle = tint; ctx.fillRect(cx, cy, cw, photoH);
  const img = await loadImage(ad.image).catch(() => null);
  if (img?.width) {
    const s = Math.max(cw / img.width, photoH / img.height);
    ctx.drawImage(img, cx + (cw - img.width * s) / 2, cy + (photoH - img.height * s) / 2, img.width * s, img.height * s);
  }
  const shade = ctx.createLinearGradient(0, cy + photoH - 330, 0, cy + photoH);
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.82)');
  ctx.fillStyle = shade; ctx.fillRect(cx, cy + photoH - 330, cw, 330);
  ctx.restore();

  // Title over the foot of the photo, its kind above it.
  ctx.font = `800 68px ${FONT}`;
  const title = wrap(ctx, ad.title, cw - 120, 2);
  let y = cy + photoH - 50 - (title.length - 1) * 88;
  ctx.fillStyle = '#fff';
  title.forEach((line, i) => ctx.fillText(line, right, y + i * 88));
  ctx.font = `700 30px ${FONT}`;
  let x = right;
  for (const t of [catLabel(ad), ad.tag].filter(Boolean)) {
    const w = ctx.measureText(t).width + 44;
    round(ctx, x - w, y - 142, w, 56, 28); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(t, x - 22, y - 103);
    x -= w + 12;
  }

  y = cy + photoH + 14;
  if (ad.body) {
    ctx.fillStyle = '#374151'; ctx.font = `500 36px ${FONT}`;
    for (const line of wrap(ctx, ad.body, cw - 120, 5)) { y += 62; ctx.fillText(line, right, y); }
  }
  const meta = [ad.place, dateText(ad.date)].filter(Boolean).join('  ·  ');
  if (meta) { y += 66; ctx.fillStyle = '#6b7280'; ctx.font = `700 32px ${FONT}`; ctx.fillText(wrap(ctx, meta, cw - 120, 1)[0], right, y); }

  const facts = ([['المستفيدون', ad.people], ['الكلفة', ad.cost]] as [string, string | undefined][]).filter(([, v]) => v);
  if (facts.length) {
    y += 40;
    const gap = 18, w = (cw - 100 - gap * (facts.length - 1)) / facts.length;
    facts.forEach(([label, value], i) => {
      const bx = cx + cw - 50 - (i + 1) * w - i * gap;
      round(ctx, bx, y, w, 140, 30);
      ctx.save(); ctx.globalAlpha = 0.1; ctx.fillStyle = tint; ctx.fill(); ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6b7280'; ctx.font = `600 27px ${FONT}`; ctx.fillText(label, bx + w / 2, y + 52);
      ctx.fillStyle = tint; ctx.font = `800 36px ${FONT}`; ctx.fillText(value!, bx + w / 2, y + 104, w - 28);
      ctx.textAlign = 'right';
    });
    y += 140;
  }

  y += 40;
  round(ctx, cx + 50, y, cw - 100, 104, 32); ctx.fillStyle = tint; ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.font = `600 38px ${DECO}`; ctx.fillText(foundation, W / 2, y + 66, cw - 160);
  const ch = y + 104 + 44 - cy, H = cy + ch + 64;
  if (address) { ctx.fillStyle = '#64748b'; ctx.font = `600 28px ${FONT}`; ctx.fillText(address, W / 2, H - 22, W - 80); }

  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const o = out.getContext('2d')!;
  o.fillStyle = '#eef1f7'; o.fillRect(0, 0, W, H);
  o.save();
  o.shadowColor = 'rgba(30,40,80,.18)'; o.shadowBlur = 50; o.shadowOffsetY = 18;
  o.beginPath(); o.roundRect(cx, cy, cw, ch, 56); o.fillStyle = '#fff'; o.fill();
  o.restore();
  o.drawImage(cv, 0, 0);
  return new Promise((ok, fail) => out.toBlob((b) => (b ? ok(b) : fail(new Error('تعذّر إنشاء الصورة'))), 'image/png'));
}

/** Sharing an announcement, exactly as a contest is shared: its picture and the ways to send it. */
export default function AdShareSheet({ ad, foundation, onClose }: { ad: Ad; foundation: string; onClose: () => void }) {
  const { address: place, share_line } = useBranding();
  const address = share_line ?? place;
  const draw = useCallback(() => drawAd(ad, foundation, address), [ad, foundation, address]);
  const text = [`*${ad.title}*`, ad.body, [ad.place, ad.date].filter(Boolean).join(' · '), `— ${foundation}`].filter(Boolean).join('\n');
  return <PictureSheet draw={draw} heading="مشاركة الإعلان" title={ad.title} name={`إعلان-${ad.title.replace(/[^\p{L}\p{N}]+/gu, '-')}`} text={text} link={`${location.origin}/#/ads`} onClose={onClose} />;
}

// The person's sign-in details as one picture, ready for their WhatsApp chat: who they are, how they
// sign in, and the new password on its own panel.
export interface LoginDetails { name: string; phone: string | null; email: string | null; login: string; password: string }

const FONT = '"Noto Kufi Arabic Variable", "Noto Kufi Arabic", sans-serif';
const W = 1080;
const PAD = 72;
const ROW = 138;

export async function drawLogin(d: LoginDetails, foundation: { name: string; logo: string | null }, site: string): Promise<Blob> {
  const logo = new Image();
  if (foundation.logo) logo.src = foundation.logo;
  await Promise.all([logo.decode().catch(() => null), ...[800, 700, 500].map((w) => document.fonts.load(`${w} 40px ${FONT}`, 'أ A1').catch(() => null))]);

  // The sign-in name has a row of its own only when it is not the phone already shown.
  const rows: [string, string][] = [['الاسم', d.name], ['رقم الهاتف', d.phone || '—'], ['البريد الإلكتروني', d.email || '—']];
  if (d.login !== d.phone) rows.push(['اسم الدخول', d.login]);
  const head = 230, panel = head + 24 + rows.length * ROW + 30, height = panel + 220 + 190;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  const right = W - PAD;
  const write = (text: string, y: number, font: string, colour: string, dir: CanvasDirection = 'rtl') => {
    g.font = `${font} ${FONT}`; g.fillStyle = colour; g.direction = dir; g.textAlign = 'right';
    g.fillText(text, right, y, W - PAD * 2);
  };
  const centred = (text: string, y: number, font: string, colour: string, dir: CanvasDirection = 'rtl') => {
    g.font = `${font} ${FONT}`; g.fillStyle = colour; g.direction = dir; g.textAlign = 'center';
    g.fillText(text, W / 2, y, W - PAD * 2);
  };

  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, height);
  const blue = g.createLinearGradient(W, 0, 0, head);
  blue.addColorStop(0, '#17336f'); blue.addColorStop(1, '#1f4fc4');
  g.fillStyle = blue;
  g.fillRect(0, 0, W, head);
  let start = right;
  if (logo.naturalWidth) {
    const size = 134, x = right - size, y = (head - size) / 2;
    const fit = Math.min(size / logo.naturalWidth, size / logo.naturalHeight);
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x + size / 2, y + size / 2, size / 2 + 6, 0, Math.PI * 2); g.fill();
    g.save();
    g.beginPath(); g.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2); g.clip();
    g.drawImage(logo, x + (size - logo.naturalWidth * fit) / 2, y + (size - logo.naturalHeight * fit) / 2, logo.naturalWidth * fit, logo.naturalHeight * fit);
    g.restore();
    start = x - 34;
  }
  g.direction = 'rtl'; g.textAlign = 'right';
  g.fillStyle = '#fff'; g.font = `800 52px ${FONT}`; g.fillText('بيانات الدخول', start, 112, start - PAD);
  g.fillStyle = '#dbe6ff'; g.font = `500 32px ${FONT}`; g.fillText(foundation.name, start, 170, start - PAD);

  rows.forEach(([label, value], i) => {
    const y = head + 24 + i * ROW;
    write(label, y + 48, '500 29px', '#64748b');
    // Numbers, addresses and codes read left to right.
    write(value, y + 103, '700 42px', '#0f172a', /[؀-ۿ]/.test(value) ? 'rtl' : 'ltr');
    if (i < rows.length - 1) { g.fillStyle = '#e5eaf3'; g.fillRect(PAD, y + ROW - 2, W - PAD * 2, 2); }
  });

  g.beginPath(); g.roundRect(PAD, panel, W - PAD * 2, 190, 36);
  g.fillStyle = '#dcfaed'; g.fill();
  centred('كلمة المرور الجديدة', panel + 62, '700 30px', '#0b6b4a');
  centred(d.password, panel + 143, '800 66px', '#04382a', 'ltr');
  centred('تختار كلمة مرورك الخاصة عند أول دخول', panel + 262, '500 32px', '#475569');
  centred(site, panel + 322, '700 32px', '#1f4fc4', 'ltr');

  return new Promise((ok, fail) => { canvas.toBlob((b) => (b ? ok(b) : fail(new Error('تعذّر إنشاء الصورة'))), 'image/png'); });
}

const MAX_BYTES = 300 * 1024;
const AVATAR_SIDE = 320;

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

// Square centre crop, so every portrait fits the arch frame the same way.
export async function compressAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('تعذّر قراءة الصورة');
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIDE;
  canvas.height = AVATAR_SIDE;
  canvas.getContext('2d')!.drawImage(
    bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIDE, AVATAR_SIDE,
  );
  bitmap.close();

  // Safari silently returns PNG for WebP, so check the result and fall back to JPEG.
  const webp = await encode(canvas, 'image/webp', 0.8);
  const blob = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg', 0.8);
  if (!blob || blob.size > MAX_BYTES) throw new Error('تعذّر ضغط الصورة، جرّب صورة أخرى');
  return blob;
}

/** A square of the source picture, in its own pixels, as chosen in the photo framer. */
export interface AvatarCrop { sx: number; sy: number; side: number }

// The framed square, at the same size and quality as compressAvatar's centre crop.
export async function cropAvatar(file: Blob, crop: AvatarCrop): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('تعذّر قراءة الصورة');
  });
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIDE;
  canvas.height = AVATAR_SIDE;
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, crop.sx, crop.sy, crop.side, crop.side, 0, 0, AVATAR_SIDE, AVATAR_SIDE);
  bitmap.close();
  const webp = await encode(canvas, 'image/webp', 0.85);
  const blob = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg', 0.85);
  if (!blob || blob.size > MAX_BYTES) throw new Error('تعذّر ضغط الصورة، جرّب صورة أخرى');
  return blob;
}

const RECEIPT_SIDE = 1800;
const RECEIPT_MAX = 1536 * 1024;

// A photographed receipt, scaled so its longest side is at most 1800px; PDFs pass through as they are.
export async function compressReceipt(file: File): Promise<Blob> {
  if (file.type === 'application/pdf') return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('تعذّر قراءة الصورة');
  });
  const scale = Math.min(1, RECEIPT_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const webp = await encode(canvas, 'image/webp', 0.82);
  const blob = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg', 0.82);
  if (!blob || blob.size > RECEIPT_MAX) throw new Error('تعذّر ضغط الصورة، جرّب صورة أوضح أو أصغر');
  return blob;
}

/** A stamp or signature photographed on white paper: the paper turns clear, the ink keeps its colour, and the
 *  empty margins are cut off. A picture that is already clear only loses its margins. */
export async function clearPaper(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('تعذّر قراءة الصورة'); });
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const image = context.getImageData(0, 0, w, h);
  const px = image.data;
  // The paper's own shade: the middle value of the picture's edge, per channel.
  const edge: number[] = [];
  for (let x = 0; x < w; x += 1) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 1) edge.push(y * w, y * w + w - 1);
  const middle = (channel: number) => { const v = edge.map((i) => px[i * 4 + channel]).sort((a, b) => a - b); return v[v.length >> 1]; };
  if (middle(3) > 250) {
    const paper = [0, 1, 2].map((c) => Math.max(60, middle(c) * 0.94));
    for (let i = 0; i < px.length; i += 4) {
      const lit = [0, 1, 2].map((c) => Math.min(1, px[i + c] / paper[c]));
      const ink = 1 - Math.min(...lit);
      const alpha = ink < 0.1 ? 0 : Math.min(1, ink * 1.25);
      if (alpha) for (let c = 0; c < 3; c += 1) px[i + c] = Math.max(0, Math.round(((lit[c] - 1 + alpha) / alpha) * 255));
      px[i + 3] = Math.round(alpha * 255);
    }
    context.putImageData(image, 0, 0);
  }
  let [left, top, right, bottom] = [w, h, -1, -1];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (px[(y * w + x) * 4 + 3] > 40) {
    if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
  }
  if (right < 0) throw new Error('لا يظهر حبر في الصورة، جرّب صورة أوضح');
  const cut = document.createElement('canvas');
  cut.width = right - left + 1;
  cut.height = bottom - top + 1;
  cut.getContext('2d')!.drawImage(canvas, -left, -top);
  const blob = await encode(cut, 'image/png', 1);
  if (!blob) throw new Error('تعذّر تجهيز الصورة');
  return new File([blob], 'ink.png', { type: 'image/png' });
}

const BRAND_MAX = 600 * 1024;

// A logo, stamp or signature: scaled to at most `side` pixels on its longest edge, keeping its
// transparent background (WebP, or PNG where the browser cannot write WebP — never JPEG, which
// would put a white box behind a stamp or signature).
export async function compressBrandImage(file: File, side = 800): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('تعذّر قراءة الصورة');
  });
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // A large picture full of detail is written a little lighter rather than refused.
  let webp = await encode(canvas, 'image/webp', 0.9);
  for (const quality of [0.8, 0.65]) if (webp?.type === 'image/webp' && webp.size > BRAND_MAX) webp = await encode(canvas, 'image/webp', quality);
  const blob = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/png', 1);
  if (!blob || blob.size > BRAND_MAX) throw new Error('الصورة كبيرة جداً، جرّب صورة أصغر');
  return blob;
}

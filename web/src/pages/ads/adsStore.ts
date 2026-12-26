import { api } from '../../api';
import slideFood from '../../assets/hero/slide-food.webp';
import slideMedical from '../../assets/hero/slide-medical.svg';
import slideFamily from '../../assets/hero/slide-family.svg';

/** The four kinds the page's tabs filter by. */
export type AdKind = 'distribution' | 'charity' | 'campaign' | 'news';

export const KINDS: { id: AdKind; label: string }[] = [
  { id: 'distribution', label: 'توزيعات' },
  { id: 'charity', label: 'أعمال خيرية' },
  { id: 'campaign', label: 'حملات' },
  { id: 'news', label: 'أخبار المؤسسات' },
];

export const kindLabel = (k: AdKind) => KINDS.find((x) => x.id === k)?.label ?? '';

/** One of the built-in drawings, or the manager's own picture. */
export type Picture = 'food' | 'medical' | 'family' | 'own';

export interface Ad {
  /** Empty until it is published. */
  id: string;
  kind: AdKind;
  /** A short word on the picture, such as «صحي» or «قيد التنفيذ». */
  tag: string;
  title: string;
  body: string;
  place: string;
  date: string;
  picture: Picture;
  /** The picture's address (a data: address for one just chosen). */
  image: string;
  /** Shown in the large slide at the top. */
  featured: boolean;
  /** Where a distribution has reached, e.g. «المرحلة 2 من 3»; such ads appear under «متابعة التوزيع». */
  stage: string;
  /** Who it reached, e.g. «120 عائلة» — shown on «أعمال المؤسسة». */
  people?: string;
  /** What it cost, as written, e.g. «6,000,000 د.ع». */
  cost?: string;
  createdAt: number;
}

export const PRESET_IMAGES: { id: Picture; label: string; src: string }[] = [
  { id: 'food', label: 'السلة الغذائية', src: slideFood },
  { id: 'medical', label: 'المبادرة الطبية', src: slideMedical },
  { id: 'family', label: 'كسوة الأيتام', src: slideFamily },
];

/** The picture as a background. The built-in drawings keep their figure on the left, so a narrow
 *  frame shows that side instead of cutting the figure in half. */
export const picture = (src: string) => ({
  backgroundImage: `url(${src})`,
  ...(/\.svg|image\/svg/.test(src.slice(0, 200)) ? { backgroundPosition: '14% center' } : {}),
});

/** A date typed as digits (2026-12-18) keeps its order inside Arabic text. */
export const dateText = (date: string) => (/^\d[\d\-/.]*$/.test(date.trim()) ? `\u2066${date.trim()}\u2069` : date);

type ServerAd = Omit<Ad, 'id' | 'image' | 'createdAt'> & { id: number; image: string | null; created_at: string };

export async function fetchAds(): Promise<Ad[]> {
  const { items } = await api<{ items: ServerAd[] }>('/announcements');
  return items.map(({ id, image, created_at, ...a }) => ({
    ...a, id: String(id), createdAt: Date.parse(created_at),
    image: image ?? PRESET_IMAGES.find((p) => p.id === a.picture)?.src ?? slideFood,
  }));
}

function toBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(',');
  return new Blob([Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0))], { type: /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg' });
}

/** Publishes a new announcement, or saves the changes to one, for every account of the foundation. */
export async function publishAd(ad: Ad): Promise<void> {
  const { id, image, createdAt: _, ...data } = ad;
  const form = new FormData();
  form.set('data', JSON.stringify(data));
  if (ad.picture === 'own' && image.startsWith('data:')) form.set('image', toBlob(image), 'ad.jpg');
  await api(id ? `/announcements/${id}` : '/announcements', { method: id ? 'PUT' : 'POST', form });
}
export const deleteAd = (id: string) => api(`/announcements/${id}`, { method: 'DELETE' });
export const setFeatured = (ad: Ad, featured: boolean) => api(`/announcements/${ad.id}/featured`, { method: 'PUT', body: { featured } });

// Announcements used to live in the manager's own browser, beside made-up samples. What the manager
// wrote there is offered once for publishing; the samples (title and length of their text) are dropped.
const SAMPLES: Record<string, number> = {
  'سلة الخير': 105,
  'كسوة الشتاء للأيتام': 91,
  'علاج مريض': 74,
  'بيت أم علي': 55,
  'سلة رمضان': 72,
  'حقيبة مدرسية': 51,
  'رواتب الأيتام': 75,
  'اجتماع المندوبين الشهري': 77,
};
const oldKey = (foundationId: number) => `ahbab:ads-v1:${foundationId}`;

export function browserAds(foundationId: number): Ad[] {
  try {
    const list = JSON.parse(localStorage.getItem(oldKey(foundationId)) ?? '[]') as Partial<Ad>[];
    if (!Array.isArray(list)) return [];
    return list.filter((a) => a.title && !(a.id?.startsWith('ad-sample-') && SAMPLES[a.title] === a.body?.length)).map((a) => {
      const image = a.image ?? '';
      const own = /^data:image\/(jpeg|png|webp)/.test(image);
      const preset = PRESET_IMAGES.find((p) => p.src === image || image.includes(`slide-${p.id}`)) ?? PRESET_IMAGES[0];
      return {
        id: a.id ?? '', kind: a.kind ?? 'distribution', tag: a.tag ?? '', title: a.title!, body: a.body ?? '', place: a.place ?? '', date: a.date ?? '',
        stage: a.stage ?? '', people: a.people ?? '', cost: a.cost ?? '', featured: a.featured ?? false, createdAt: a.createdAt ?? 0,
        picture: own ? 'own' : preset.id, image: own ? image : preset.src,
      };
    });
  } catch {
    return [];
  }
}
export function keepBrowserAds(foundationId: number, ads: Ad[]) {
  try {
    if (ads.length) localStorage.setItem(oldKey(foundationId), JSON.stringify(ads));
    else localStorage.removeItem(oldKey(foundationId));
  } catch { /* the copy simply stays */ }
}

const FAV_KEY = 'ahbab:ads-fav';
export function loadFavs(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FAV_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}
export function saveFavs(favs: Set<string>) {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify([...favs]));
  } catch {
    // not worth bothering the user over
  }
}

/** Shrinks an uploaded picture to what the server accepts (600 KB). */
export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذّر قراءة الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ملف غير صالح كصورة'));
      img.onload = () => {
        const maxW = 1400;
        const scale = Math.min(1, maxW / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(String(reader.result)); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let quality = 0.8;
        let out = canvas.toDataURL('image/jpeg', quality);
        // base64 is a third longer than the file itself
        while (out.length * 0.75 > 560 * 1024 && quality > 0.3) { quality -= 0.1; out = canvas.toDataURL('image/jpeg', quality); }
        resolve(out);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

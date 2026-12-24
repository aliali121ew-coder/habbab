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

export interface Ad {
  id: string;
  kind: AdKind;
  /** A short word on the picture, such as «صحي» or «قيد التنفيذ». */
  tag: string;
  title: string;
  body: string;
  place: string;
  date: string;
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

export const PRESET_IMAGES = [
  { label: 'السلة الغذائية', src: slideFood },
  { label: 'المبادرة الطبية', src: slideMedical },
  { label: 'كسوة الأيتام', src: slideFamily },
];

/** The picture as a background. The built-in drawings keep their figure on the left, so a narrow
 *  frame shows that side instead of cutting the figure in half. */
export const picture = (src: string) => ({
  backgroundImage: `url(${src})`,
  ...(/\.svg|image\/svg/.test(src.slice(0, 200)) ? { backgroundPosition: '14% center' } : {}),
});

/** A date typed as digits (2026-12-18) keeps its order inside Arabic text. */
export const dateText = (date: string) => (/^\d[\d\-/.]*$/.test(date.trim()) ? `\u2066${date.trim()}\u2069` : date);

const DAY = 86_400_000;

function defaults(): Ad[] {
  const now = Date.now();
  const ad = (i: number, a: Omit<Ad, 'id' | 'createdAt'>): Ad => ({ ...a, id: `ad-sample-${i}`, createdAt: now - i * DAY });
  return [
    ad(0, { kind: 'distribution', tag: 'قيد التنفيذ', title: 'سلة الخير', body: 'توزيع 120 سلة غذائية متكاملة على العوائل المتعففة، بمشاركة مندوبي المناطق وتوثيق كل تسليم في سجل العائلة.', place: 'الشعلة والكرخ', date: '2026-12-18', image: slideFood, featured: true, stage: 'المرحلة 2 من 3' , people: '120 عائلة', cost: '6,000,000 د.ع' }),
    ad(1, { kind: 'distribution', tag: 'حملة موسمية', title: 'كسوة الشتاء للأيتام', body: 'توزيع الحصص الشتوية والبطانيات والقرطاسية على 85 عائلة أيتام بإشراف لجان التوزيع الميدانية.', place: 'الرصافة والمدينة', date: '2026-12', image: slideFamily, featured: true, stage: 'المرحلة 1 من 2' , people: '85 عائلة', cost: '4,250,000 د.ع' }),
    ad(2, { kind: 'charity', tag: 'صحي', title: 'علاج مريض', body: 'تكفّلت المؤسسة بعملية قلب لطفل من الديوانية مع متابعة الأدوية بعد العملية.', place: 'الديوانية', date: '2026-11', image: slideMedical, featured: false, stage: '' , people: 'طفل واحد', cost: '9,500,000 د.ع' }),
    ad(3, { kind: 'charity', tag: 'ترميم', title: 'بيت أم علي', body: 'إعادة تسقيف بيت أرملة تعيل ثلاثة أيتام قبل دخول الشتاء.', place: 'الكاظمية', date: '2026-11', image: slideFamily, featured: false, stage: '' , people: '5 أفراد', cost: '3,200,000 د.ع' }),
    ad(4, { kind: 'campaign', tag: 'تبرع', title: 'سلة رمضان', body: 'حملة لتجهيز 400 سلة رمضانية للعوائل المسجلة في المؤسسة. ساهم بما تستطيع.', place: 'جميع المناطق', date: 'قبل رمضان', image: slideFood, featured: true, stage: '' }),
    ad(5, { kind: 'charity', tag: 'تعليم', title: 'حقيبة مدرسية', body: '300 حقيبة كاملة لطلاب العوائل المسجلة مع القرطاسية.', place: 'بغداد', date: 'بداية الفصل الثاني', image: slideFamily, featured: false, stage: '' , people: '300 طالب', cost: '4,500,000 د.ع' }),
    ad(6, { kind: 'distribution', tag: 'كفالة شهرية', title: 'رواتب الأيتام', body: 'تسليم المخصصات الشهرية عبر المندوبين المعتمدين مع توثيق الوصولات في النظام.', place: 'كافة المناطق', date: 'كل شهر', image: slideFood, featured: false, stage: 'تبقّى 32 عائلة' , people: '49 عائلة', cost: '7,350,000 د.ع' }),
    ad(7, { kind: 'news', tag: 'خبر', title: 'اجتماع المندوبين الشهري', body: 'يعقد الاجتماع الشهري لمندوبي المناطق لمراجعة التوزيعات وتحديث بيانات العوائل.', place: 'مقر المؤسسة', date: '2026-12-24', image: slideMedical, featured: false, stage: '' }),
  ];
}

// The slides the home page (and then this page) kept before: carried over once, so nothing is lost.
const OLD_KEY = 'ahbab:hero-slides-v3';
function fromOldSlides(): Ad[] | null {
  try {
    const raw = localStorage.getItem(OLD_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as { id: string; badge?: string; title?: string; subtitle?: string; location?: string; dateLabel?: string; image?: string }[];
    if (!Array.isArray(list) || list.length === 0) return null;
    const now = Date.now();
    return list.map((s, i) => ({
      id: `ad-${s.id}`, kind: 'distribution', tag: s.badge ?? '', title: s.title ?? '', body: s.subtitle ?? '',
      place: s.location ?? '', date: s.dateLabel ?? '', image: s.image || slideFood, featured: i < 3, stage: '', createdAt: now - i * DAY,
    }));
  } catch {
    return null;
  }
}

// Kept per foundation: the system admin moves between foundations in the same browser.
const key = (foundationId: number) => `ahbab:ads-v1:${foundationId}`;

export function loadAds(foundationId: number): Ad[] {
  try {
    const raw = localStorage.getItem(key(foundationId));
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) return list as Ad[];
    }
  } catch {
    // fall through to the first-time list
  }
  return fromOldSlides() ?? defaults();
}

/** False when the browser's storage is full (usually too many large pictures). */
export function saveAds(foundationId: number, ads: Ad[]): boolean {
  try {
    localStorage.setItem(key(foundationId), JSON.stringify(ads));
    return true;
  } catch {
    return false;
  }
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

/** Shrinks an uploaded picture: these live in the browser's storage, which offline payments share. */
export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذّر قراءة الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ملف غير صالح كصورة'));
      img.onload = () => {
        const maxW = 1100;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(String(reader.result)); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.74));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

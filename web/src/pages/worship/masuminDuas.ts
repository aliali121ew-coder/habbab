import { DUAS, type WorshipDoc } from './worshipData';
import { FAMOUS_DUAS_EXTRA } from './famousDuas';
import { MUNAJAT_15 } from './munajat15';
import { MASUMIN_EXTRA_DUAS } from './masuminExtraDuas';

export type MasumCategoryId = 'istighfar' | 'shifa' | 'rizq' | 'hifz' | 'hajah' | 'faraj';

export interface MasumCategoryMeta {
  id: MasumCategoryId;
  title: string;
  subtitle: string;
  tone: 'teal' | 'emerald' | 'amber' | 'royal' | 'sage' | 'crimson';
}

export const MASUM_CATEGORIES: MasumCategoryMeta[] = [
  { id: 'istighfar', title: 'الاستغفار', subtitle: 'التوبة وطلب المغفرة', tone: 'teal' },
  { id: 'shifa', title: 'الشفاء', subtitle: 'الشفاء والعافية من الأسقام', tone: 'emerald' },
  { id: 'rizq', title: 'الرزق', subtitle: 'سعة الرزق وقضاء الدين', tone: 'amber' },
  { id: 'hifz', title: 'الحفظ', subtitle: 'الأمان والأحراز والتحصين', tone: 'royal' },
  { id: 'hajah', title: 'قضاء الحاجة', subtitle: 'تيسير الأمور وإنجاح المطالب', tone: 'sage' },
  { id: 'faraj', title: 'الفرج', subtitle: 'كشف الكرب والهم والشدائد', tone: 'crimson' },
];

export interface MasumGroup {
  id: string;
  name: string;
  categories: Record<MasumCategoryId, WorshipDoc[]>;
}

const ALL_POOL: WorshipDoc[] = [...DUAS, ...FAMOUS_DUAS_EXTRA, ...MUNAJAT_15, ...MASUMIN_EXTRA_DUAS];
const pick = (...ids: string[]): WorshipDoc[] =>
  ids.map((id) => ALL_POOL.find((d) => d.id === id)).filter((d): d is WorshipDoc => Boolean(d));

export const MASUMIN_GROUPS: MasumGroup[] = [
  {
    id: 'prophet',
    name: 'النبي الأكرم محمد (ص)',
    categories: {
      istighfar: pick('masum-prophet-istighfar'),
      shifa: pick('masum-prophet-shifa'),
      rizq: pick('masum-prophet-rizq'),
      hifz: pick('dua-mujir', 'dua-jawshan-kabir'),
      hajah: pick('masum-prophet-hajah'),
      faraj: pick('dua-kisa'),
    },
  },
  {
    id: 'zahra',
    name: 'السيدة فاطمة الزهراء (ع)',
    categories: {
      istighfar: pick('masum-zahra-istighfar'),
      shifa: pick('masum-zahra-shifa'),
      rizq: pick('masum-zahra-rizq'),
      hifz: pick('masum-zahra-shifa'),
      hajah: pick('masum-zahra-hajah', 'dua-kisa'),
      faraj: pick('masum-zahra-faraj'),
    },
  },
  {
    id: 'ali',
    name: 'الإمام علي أمير المؤمنين (ع)',
    categories: {
      istighfar: pick('kumayl'),
      shifa: pick('dua-mashlul'),
      rizq: pick('sabah'),
      hifz: pick('dua-yastashir'),
      hajah: pick('masum-ali-hajah'),
      faraj: pick('dua-asharat', 'dua-hazin'),
    },
  },
  {
    id: 'hasan',
    name: 'الإمام الحسن المجتبى (ع)',
    categories: {
      istighfar: pick('masum-hasan-istighfar'),
      shifa: pick('masum-hasan-shifa'),
      rizq: pick('masum-hasan-rizq'),
      hifz: pick('masum-hasan-hifz'),
      hajah: pick('masum-hasan-hajah'),
      faraj: pick('masum-hasan-faraj'),
    },
  },
  {
    id: 'husayn',
    name: 'الإمام الحسين الشهيد (ع)',
    categories: {
      istighfar: pick('masum-husayn-arafah'),
      shifa: pick('masum-husayn-shifa'),
      rizq: pick('masum-husayn-rizq'),
      hifz: pick('masum-husayn-hifz'),
      hajah: pick('dua-ya-uddati', 'dua-ya-mafzai'),
      faraj: pick('dua-ya-mafzai', 'dua-ya-uddati'),
    },
  },
  {
    id: 'sajjad',
    name: 'الإمام علي زين العابدين (ع)',
    categories: {
      istighfar: pick('munajat-1-taibin', 'munajat-3-khaifin'),
      shifa: pick('masum-sajjad-marad', 'munajat-2-shakin'),
      rizq: pick('dua-abu-hamza', 'munajat-11-muftaqirin'),
      hifz: pick('masum-sajjad-hirz', 'dua-ahl-thughur'),
      hajah: pick('masum-sajjad-hawaaj', 'munajat-10-mutawassilin'),
      faraj: pick('masum-sajjad-faraj'),
    },
  },
  {
    id: 'baqir',
    name: 'الإمام محمد الباقر (ع)',
    categories: {
      istighfar: pick('masum-baqir-istighfar'),
      shifa: pick('masum-baqir-shifa'),
      rizq: pick('masum-baqir-rizq'),
      hifz: pick('masum-baqir-hifz'),
      hajah: pick('dua-baha'),
      faraj: pick('masum-baqir-faraj'),
    },
  },
  {
    id: 'sadiq',
    name: 'الإمام جعفر الصادق (ع)',
    categories: {
      istighfar: pick('dua-adilah'),
      shifa: pick('masum-sadiq-shifa'),
      rizq: pick('masum-sadiq-rizq'),
      hifz: pick('dua-safar'),
      hajah: pick('dua-um-dawud', 'dua-alqamah'),
      faraj: pick('ahd', 'dua-hazin'),
    },
  },
  {
    id: 'kadhim',
    name: 'الإمام موسى الكاظم (ع)',
    categories: {
      istighfar: pick('masum-kadhim-istighfar'),
      shifa: pick('masum-kadhim-shifa'),
      rizq: pick('masum-kadhim-rizq'),
      hifz: pick('dua-jawshan-saghir'),
      hajah: pick('masum-kadhim-hajah'),
      faraj: pick('masum-kadhim-faraj'),
    },
  },
  {
    id: 'ridha',
    name: 'الإمام علي الرضا (ع)',
    categories: {
      istighfar: pick('masum-ridha-istighfar'),
      shifa: pick('masum-ridha-shifa'),
      rizq: pick('masum-ridha-rizq'),
      hifz: pick('masum-ridha-hifz'),
      hajah: pick('masum-ridha-hajah'),
      faraj: pick('masum-ridha-faraj'),
    },
  },
  {
    id: 'jawad',
    name: 'الإمام محمد الجواد (ع)',
    categories: {
      istighfar: pick('masum-jawad-istighfar'),
      shifa: pick('masum-jawad-shifa'),
      rizq: pick('masum-jawad-rizq'),
      hifz: pick('masum-jawad-hifz'),
      hajah: pick('masum-jawad-hajah'),
      faraj: pick('masum-jawad-faraj'),
    },
  },
  {
    id: 'hadi',
    name: 'الإمام علي الهادي (ع)',
    categories: {
      istighfar: pick('masum-hadi-istighfar'),
      shifa: pick('masum-hadi-shifa'),
      rizq: pick('masum-hadi-rizq'),
      hifz: pick('masum-hadi-hifz'),
      hajah: pick('masum-hadi-hajah'),
      faraj: pick('masum-hadi-faraj'),
    },
  },
  {
    id: 'askari',
    name: 'الإمام الحسن العسكري (ع)',
    categories: {
      istighfar: pick('masum-askari-istighfar'),
      shifa: pick('masum-askari-shifa'),
      rizq: pick('masum-askari-rizq'),
      hifz: pick('masum-askari-hifz'),
      hajah: pick('masum-askari-hajah'),
      faraj: pick('masum-askari-faraj'),
    },
  },
  {
    id: 'mahdi',
    name: 'الإمام المهدي المنتظر (عج)',
    categories: {
      istighfar: pick('masum-mahdi-istighfar'),
      shifa: pick('masum-mahdi-istighatha'),
      rizq: pick('masum-mahdi-rizq'),
      hifz: pick('dua-ghaybah'),
      hajah: pick('dua-iftitah', 'tawassul'),
      faraj: pick('faraj', 'dua-nudbah'),
    },
  },
];

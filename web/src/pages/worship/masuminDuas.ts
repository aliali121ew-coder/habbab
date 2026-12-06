import { DUAS, type WorshipDoc } from './worshipData';
import { FAMOUS_DUAS_EXTRA } from './famousDuas';
import { MUNAJAT_15 } from './munajat15';

export interface MasumGroup {
  id: string;
  name: string;
  docs: WorshipDoc[];
}

const ALL_POOL: WorshipDoc[] = [...DUAS, ...FAMOUS_DUAS_EXTRA, ...MUNAJAT_15];
const pick = (...ids: string[]): WorshipDoc[] =>
  ids.map((id) => ALL_POOL.find((d) => d.id === id)).filter((d): d is WorshipDoc => Boolean(d));

export const MASUMIN_GROUPS: MasumGroup[] = [
  { id: 'prophet', name: 'النبي الأكرم محمد (ص)', docs: pick('dua-mujir', 'dua-jawshan-kabir', 'dua-kisa') },
  { id: 'zahra', name: 'السيدة فاطمة الزهراء (ع)', docs: pick('dua-kisa') },
  { id: 'ali', name: 'الإمام علي أمير المؤمنين (ع)', docs: pick('sabah', 'kumayl', 'dua-yastashir', 'dua-mashlul') },
  { id: 'hasan', name: 'الإمام الحسن المجتبى (ع)', docs: [] },
  { id: 'husayn', name: 'الإمام الحسين الشهيد (ع)', docs: [] },
  { id: 'sajjad', name: 'الإمام علي زين العابدين (ع)', docs: [...pick('dua-abu-hamza', 'dua-ahl-thughur'), ...MUNAJAT_15] },
  { id: 'baqir', name: 'الإمام محمد الباقر (ع)', docs: pick('dua-baha') },
  { id: 'sadiq', name: 'الإمام جعفر الصادق (ع)', docs: pick('ahd', 'dua-adilah', 'dua-alqamah', 'dua-um-dawud') },
  { id: 'kadhim', name: 'الإمام موسى الكاظم (ع)', docs: pick('dua-jawshan-saghir') },
  { id: 'ridha', name: 'الإمام علي الرضا (ع)', docs: [] },
  { id: 'jawad', name: 'الإمام محمد الجواد (ع)', docs: [] },
  { id: 'hadi', name: 'الإمام علي الهادي (ع)', docs: [] },
  { id: 'askari', name: 'الإمام الحسن العسكري (ع)', docs: [] },
  { id: 'mahdi', name: 'الإمام المهدي المنتظر (عج)', docs: pick('faraj', 'dua-iftitah', 'dua-ghaybah', 'dua-nudbah') },
];

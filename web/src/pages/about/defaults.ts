import type { Feature } from '../../api';

// «من نحن» says this until the manager writes something else (بيانات المؤسسة ← من نحن).
export const OWNER_FOUNDATION = 1;
export const VISION_OWN = 'نسعى لتقديم يد العون والرعاية الشاملة للعوائل المتعففة، ورعاية المرضى، وكفالة الأيتام، وتنظيم العمل الخيري بأساليب تقنية حديثة وموثوقة.';
export const VISION = 'نسعى لتقديم يد العون للمحتاجين، وتنظيم العمل الخيري بأساليب تقنية حديثة وموثوقة.';

export interface Work { badge: string; title: string; text: string }
export type WorkId = Extract<Feature, 'subscribers' | 'families' | 'worship' | 'expenses'>;
export const WORK_IDS: WorkId[] = ['subscribers', 'families', 'worship', 'expenses'];
export const WORKS: Record<WorkId, Work> = {
  subscribers: { badge: 'تقني متكامل', title: 'العمل الخيري والتقني', text: 'تنظيم التحصيلات والمساعدات' },
  families: { badge: 'رعاية شاملة', title: 'رعاية المتعففين', text: 'سلال غذائية ودعم وعلاج وكفالة أيتام' },
  worship: { badge: 'خدمات روحية', title: 'العبادة والثقافة', text: 'مواقيت الصلاة والأدعية والزيارات' },
  expenses: { badge: 'أمانة وشفافية', title: 'صناديق الصدقات', text: 'توزيع دوري وإحصاء دقيق' },
};

export interface ReciterInfo {
  id: string;
  name: string;
  style: string;
  bitrate: number;
}

export const QURAN_RECITERS: ReciterInfo[] = [
  { id: 'ar.alafasy', name: 'مشاري راشد العفاسي', style: 'مرتل', bitrate: 128 },
  { id: 'ar.husary', name: 'محمود خليل الحصري', style: 'مرتل متقن', bitrate: 128 },
  { id: 'ar.minshawi', name: 'محمد صديق المنشاوي', style: 'مرتل خاشع', bitrate: 128 },
  { id: 'ar.abdulbasitmurattal', name: 'عبد الباسط عبد الصمد', style: 'مرتل', bitrate: 192 },
  { id: 'ar.mahermuaiqly', name: 'ماهر المعيقلي', style: 'الحرم المكي', bitrate: 128 },
  { id: 'ar.abdurrahmaansudais', name: 'عبد الرحمن السديس', style: 'الحرم المكي', bitrate: 192 },
];

export function getReciterById(id: string): ReciterInfo {
  return QURAN_RECITERS.find((r) => r.id === id) ?? QURAN_RECITERS[0];
}

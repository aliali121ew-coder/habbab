export interface ReciterInfo {
  id: string;
  name: string;
  style: string;
  bitrate: number;
}

export const QURAN_RECITERS: ReciterInfo[] = [
  { id: 'ar.abdulbasitmurattal', name: 'الشيخ عبد الباسط عبد الصمد', style: 'مرتل', bitrate: 192 },
  { id: 'ar.minshawi', name: 'الشيخ محمد صديق المنشاوي', style: 'مرتل خاشع', bitrate: 128 },
];

export const TOTAL_QURAN_AYAHS = 6236;

export function getReciterById(id: string): ReciterInfo {
  return QURAN_RECITERS.find((r) => r.id === id) ?? QURAN_RECITERS[0];
}

export function getAyahAudioUrl(reciterId: string, globalAyah: number): string {
  return `/api/worship/quran-audio/${reciterId}/${globalAyah}`;
}

export function ayahAudioKey(reciterId: string, globalAyah: number): string {
  return `${reciterId}:${globalAyah}`;
}

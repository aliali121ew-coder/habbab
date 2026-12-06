export interface WorshipAudioTrack {
  reciter: string;
  url: string;
  fallbackUrl?: string;
  /** Optional per-paragraph start times (in seconds) for exact audio-to-text highlighting. */
  cues?: number[];
}

/**
 * تلاوات الزيارات والأدعية الصوتية عبر خادم التطبيق المباشر (/api/worship/audio/:id)
 * بصوت القارئ الحاج علي الكعبي للتسجيلات المتوفرة له، ونخبة القراء لبقية الزيارات والأدعية.
 */
export const WORSHIP_AUDIO: Record<string, WorshipAudioTrack> = {
  // ── القارئ الحاج علي الكعبي ──
  'ashura-main': {
    reciter: 'القارئ الحاج علي الكعبي',
    url: '/api/worship/audio/ashura-main',
  },
  ashura: {
    reciter: 'القارئ الحاج علي الكعبي',
    url: '/api/worship/audio/ashura',
  },
  sabah: {
    reciter: 'القارئ الحاج علي الكعبي',
    url: '/api/worship/audio/sabah',
  },
  warith: {
    reciter: 'القارئ الحاج علي الكعبي',
    url: '/api/worship/audio/warith',
  },
  abbas: {
    reciter: 'القارئ الحاج علي الكعبي',
    url: '/api/worship/audio/abbas',
  },

  // ── زيارات الإمام المهدي (عج) ──
  'mahdi-al-yasin': {
    reciter: 'الحاج ميثم كاظم',
    url: '/api/worship/audio/mahdi-al-yasin',
  },
  'al-yasin': {
    reciter: 'الحاج ميثم كاظم',
    url: '/api/worship/audio/al-yasin',
  },
  'mahdi-friday': {
    reciter: 'الشيخ موسى الأسدي',
    url: '/api/worship/audio/mahdi-friday',
  },
  'day-fri': {
    reciter: 'الشيخ موسى الأسدي',
    url: '/api/worship/audio/day-fri',
  },
  'mahdi-fajr': {
    reciter: 'الشيخ موسى الأسدي',
    url: '/api/worship/audio/mahdi-fajr',
  },
  'mahdi-sardab': {
    reciter: 'الشيخ عادل الشواف',
    url: '/api/worship/audio/mahdi-sardab',
  },
  'mahdi-jamiah': {
    reciter: 'الحاج ميثم كاظم',
    url: '/api/worship/audio/mahdi-jamiah',
  },

  // ── الأدعية المأثورة ──
  faraj: {
    reciter: 'أباذر الحلواجي',
    url: '/api/worship/audio/faraj',
  },
  kumayl: {
    reciter: 'الشيخ ميثم التمار',
    url: '/api/worship/audio/kumayl',
  },
  ahd: {
    reciter: 'الشيخ موسى الأسدي',
    url: '/api/worship/audio/ahd',
  },
  tawassul: {
    reciter: 'أباذر الحلواجي',
    url: '/api/worship/audio/tawassul',
  },
};

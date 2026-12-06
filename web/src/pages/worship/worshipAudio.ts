export interface WorshipAudioTrack {
  reciter: string;
  url: string;
  fallbackUrl?: string;
  /** Optional per-paragraph start times (in seconds) for exact audio-to-text highlighting. */
  cues?: number[];
}

/**
 * تلاوات الزيارات والأدعية الصوتية عبر خادم التطبيق المباشر (/api/worship/audio/:id)
 * يدعم تسجيلات متعددة لنفس الدعاء/الزيارة للتبديل بين القرّاء.
 */
export const WORSHIP_AUDIO: Record<string, WorshipAudioTrack | WorshipAudioTrack[]> = {
  // ── زيارة عاشوراء (4 قرّاء) ──
  'ashura-main': [
    {
      reciter: 'القارئ الحاج علي الكعبي',
      url: '/api/worship/audio/ashura-main',
    },
    {
      reciter: 'أباذر الحلواجي',
      url: '/api/worship/audio/ashura-halwaji',
    },
    {
      reciter: 'حيدر محسن البزوني',
      url: '/api/worship/audio/ashura-bazzuni',
    },
    {
      reciter: 'علي حمادي',
      url: '/api/worship/audio/ashura-hammadi',
    },
  ],
  ashura: [
    {
      reciter: 'القارئ الحاج علي الكعبي',
      url: '/api/worship/audio/ashura',
    },
    {
      reciter: 'أباذر الحلواجي',
      url: '/api/worship/audio/ashura-halwaji',
    },
    {
      reciter: 'حيدر محسن البزوني',
      url: '/api/worship/audio/ashura-bazzuni',
    },
    {
      reciter: 'علي حمادي',
      url: '/api/worship/audio/ashura-hammadi',
    },
  ],
  sabah: [
    {
      reciter: 'القارئ الحاج علي الكعبي',
      url: '/api/worship/audio/sabah',
    },
    {
      reciter: 'أباذر الحلواجي',
      url: '/api/worship/audio/sabah-halwaji',
    },
  ],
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

  // ── تعقيبات الصلوات الخمس ──
  'taqib-fajr': {
    reciter: 'محمد التميمي',
    url: '/api/worship/audio/taqib-fajr',
  },
  'taqib-dhuhr': {
    reciter: 'محمد التميمي',
    url: '/api/worship/audio/taqib-dhuhr',
  },
  'taqib-asr': {
    reciter: 'محمد التميمي',
    url: '/api/worship/audio/taqib-asr',
  },
  'taqib-maghrib': {
    reciter: 'محمد التميمي',
    url: '/api/worship/audio/taqib-maghrib',
  },
  'taqib-isha': {
    reciter: 'محمد التميمي',
    url: '/api/worship/audio/taqib-isha',
  },
};

export function getWorshipTracks(docId: string): WorshipAudioTrack[] {
  const entry = WORSHIP_AUDIO[docId];
  if (!entry) return [];
  return Array.isArray(entry) ? entry : [entry];
}

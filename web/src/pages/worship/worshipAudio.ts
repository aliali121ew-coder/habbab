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
    {
      reciter: 'تلاوة حقيبة المؤمن',
      url: '/api/worship/audio/sabah-hmomen',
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
  kumayl: [
    {
      reciter: 'الشيخ ميثم التمار',
      url: '/api/worship/audio/kumayl',
    },
    {
      reciter: 'تلاوة حقيبة المؤمن',
      url: '/api/worship/audio/kumayl-hmomen',
    },
  ],
  ahd: [
    {
      reciter: 'الشيخ موسى الأسدي',
      url: '/api/worship/audio/ahd',
    },
    {
      reciter: 'تلاوة حقيبة المؤمن',
      url: '/api/worship/audio/ahd-hmomen',
    },
  ],
  tawassul: [
    {
      reciter: 'أباذر الحلواجي',
      url: '/api/worship/audio/tawassul',
    },
    {
      reciter: 'تلاوة حقيبة المؤمن',
      url: '/api/worship/audio/tawassul-hmomen',
    },
  ],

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

  // ── المناجاة الخمس عشرة (أباذر الحلواجي) ──
  'munajat-1-taibin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-1-taibin' },
  'munajat-2-shakin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-2-shakin' },
  'munajat-3-khaifin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-3-khaifin' },
  'munajat-4-rajin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-4-rajin' },
  'munajat-5-raghibin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-5-raghibin' },
  'munajat-6-shakirin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-6-shakirin' },
  'munajat-7-mutiin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-7-mutiin' },
  'munajat-8-muridin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-8-muridin' },
  'munajat-9-muhibbin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-9-muhibbin' },
  'munajat-10-mutawassilin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-10-mutawassilin' },
  'munajat-11-muftaqirin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-11-muftaqirin' },
  'munajat-12-arifin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-12-arifin' },
  'munajat-13-dhakirin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-13-dhakirin' },
  'munajat-14-mutasimin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-14-mutasimin' },
  'munajat-15-zahidin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/munajat-15-zahidin' },

  // ── الأدعية المشهورة الإضافية (حقيبة المؤمن) ──
  'dua-asharat': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-asharat' },
  'dua-simat': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-simat' },
  'dua-mashlul': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-mashlul' },
  'dua-yastashir': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-yastashir' },
  'dua-mujir': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-mujir' },
  'dua-adilah': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-adilah' },
  'dua-jawshan-kabir': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-jawshan-kabir' },
  'dua-jawshan-saghir': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-jawshan-saghir' },
  'dua-qamus': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-qamus' },
  'dua-nudbah': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-nudbah' },
  'dua-ahl-thughur': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-ahl-thughur' },
  'dua-abu-hamza': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-abu-hamza' },
  'dua-iftitah': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-iftitah' },
  'dua-baha': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-baha' },
  'dua-ya-mafzai': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-ya-mafzai' },
  'dua-ya-uddati': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-ya-uddati' },
  'dua-kisa': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-kisa' },
  'dua-ghaybah': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-ghaybah' },
  'dua-safar': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-safar' },
  'dua-hazin': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-hazin' },
  'dua-um-dawud': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/dua-um-dawud' },

  // ── زيارات الأيام السبعة (حقيبة المؤمن) ──
  'zyarat-sat': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/zyarat-sat' },
  'zyarat-sun': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/zyarat-sun' },
  'zyarat-mon': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/zyarat-mon' },
  'zyarat-tue': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/zyarat-tue' },
  'zyarat-wed': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/zyarat-wed' },
  'zyarat-thu': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/zyarat-thu' },
  'zyarat-fri': { reciter: 'حقيبة المؤمن', url: '/api/worship/audio/zyarat-fri' },
};

export function getWorshipTracks(docId: string): WorshipAudioTrack[] {
  const entry = WORSHIP_AUDIO[docId];
  if (!entry) return [];
  return Array.isArray(entry) ? entry : [entry];
}

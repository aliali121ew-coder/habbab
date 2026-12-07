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
      reciter: 'عامر الكاظمي',
      url: '/api/worship/audio/sabah-kazimi',
    },
  ],
  warith: [
    {
      reciter: 'الشيخ شبّر معلة',
      url: '/api/worship/audio/warith-shubbar',
    },
    {
      reciter: 'القارئ الحاج علي الكعبي',
      url: '/api/worship/audio/warith',
    },
    {
      reciter: 'عبد الحي آل قنبر',
      url: '/api/worship/audio/warith-qanbar',
    },
    {
      reciter: 'حيدر محسن البزوني',
      url: '/api/worship/audio/warith-bazzuni',
    },
  ],
  abbas: [
    {
      reciter: 'الشيخ شبّر معلة',
      url: '/api/worship/audio/abbas-shubbar',
    },
    {
      reciter: 'القارئ الحاج علي الكعبي',
      url: '/api/worship/audio/abbas',
    },
  ],

  // ── زيارات الإمام المهدي (عج) ──
  'mahdi-al-yasin': [
    {
      reciter: 'الشيخ شبّر معلة',
      url: '/api/worship/audio/mahdi-al-yasin-shubbar',
    },
    {
      reciter: 'الحاج ميثم كاظم',
      url: '/api/worship/audio/mahdi-al-yasin',
    },
    {
      reciter: 'قاسم الجبوري',
      url: '/api/worship/audio/mahdi-al-yasin-juburi',
    },
  ],
  'al-yasin': [
    {
      reciter: 'الشيخ شبّر معلة',
      url: '/api/worship/audio/mahdi-al-yasin-shubbar',
    },
    {
      reciter: 'الحاج ميثم كاظم',
      url: '/api/worship/audio/al-yasin',
    },
    {
      reciter: 'قاسم الجبوري',
      url: '/api/worship/audio/mahdi-al-yasin-juburi',
    },
  ],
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
      reciter: 'أباذر الحلواجي',
      url: '/api/worship/audio/kumayl-halwaji',
    },
    {
      reciter: 'عامر الكاظمي',
      url: '/api/worship/audio/kumayl-kazimi',
    },
    {
      reciter: 'حيدر محسن البزوني',
      url: '/api/worship/audio/kumayl-bazzuni',
    },
    {
      reciter: 'الشيخ ميثم التمار',
      url: '/api/worship/audio/kumayl',
    },
  ],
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

  // ── الأدعية المشهورة (أباذر الحلواجي، عامر الكاظمي، حيدر محسن البزوني) ──
  'dua-asharat': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-asharat' },
  'dua-simat': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-simat' },
  'dua-mashlul': { reciter: 'علي حمادي', url: '/api/worship/audio/dua-mashlul' },
  'dua-yastashir': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-yastashir' },
  'dua-mujir': [
    { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-mujir-halwaji' },
    { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-mujir-kazimi' },
  ],
  'dua-adilah': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-adilah' },
  'dua-jawshan-kabir': [
    { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-jawshan-kabir-halwaji' },
    { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-jawshan-kabir-kazimi' },
  ],
  'dua-jawshan-saghir': [
    { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-jawshan-saghir-halwaji' },
    { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-jawshan-saghir-kazimi' },
  ],
  'dua-qamus': { reciter: 'تلاوة صوتية', url: '/api/worship/audio/dua-qamus' },
  'dua-nudbah': { reciter: 'حيدر محسن البزوني', url: '/api/worship/audio/dua-nudbah' },
  'dua-ahl-thughur': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-ahl-thughur' },
  'dua-abu-hamza': [
    { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-abu-hamza-halwaji' },
    { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-abu-hamza-kazimi' },
  ],
  'dua-iftitah': [
    { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-iftitah-kazimi' },
    { reciter: 'حيدر محسن البزوني', url: '/api/worship/audio/dua-iftitah-bazzuni' },
  ],
  'dua-baha': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-baha' },
  'dua-ya-mafzai': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-ya-mafzai' },
  'dua-ya-uddati': { reciter: 'مهدي سهوان', url: '/api/worship/audio/dua-ya-uddati' },
  'dua-kisa': [
    { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-kisa-halwaji' },
    { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-kisa-kazimi' },
  ],
  'dua-ghaybah': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-ghaybah' },
  'dua-safar': { reciter: 'تلاوة صوتية', url: '/api/worship/audio/dua-safar' },
  'dua-qubur': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-qubur' },
  'dua-alqamah': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-alqamah' },
  'dua-hazin': { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-hazin' },
  'dua-um-dawud': { reciter: 'علي حمادي', url: '/api/worship/audio/dua-um-dawud' },

  // ── أدعية الأيام السبعة ──
  'dua-sat': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-sat' },
  'dua-sun': [
    { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/dua-sun-halwaji' },
    { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-sun-kazimi' },
  ],
  'dua-mon': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-mon' },
  'dua-tue': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-tue' },
  'dua-wed': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-wed' },
  'dua-thu': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-thu' },
  'dua-fri': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/dua-fri' },

  // ── زيارات الأيام السبعة ──
  'zyarat-sat': { reciter: 'تلاوة صوتية', url: '/api/worship/audio/zyarat-sat' },
  'zyarat-sun': { reciter: 'تلاوة صوتية', url: '/api/worship/audio/zyarat-sun' },
  'zyarat-mon': { reciter: 'تلاوة صوتية', url: '/api/worship/audio/zyarat-mon' },
  'zyarat-tue': { reciter: 'تلاوة صوتية', url: '/api/worship/audio/zyarat-tue' },
  'zyarat-wed': { reciter: 'تلاوة صوتية', url: '/api/worship/audio/zyarat-wed' },
  'zyarat-thu': { reciter: 'تلاوة صوتية', url: '/api/worship/audio/zyarat-thu' },
  'zyarat-fri': { reciter: 'تلاوة صوتية', url: '/api/worship/audio/zyarat-fri' },
  'zyarat-zahra-famous': [
    { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-zahra-shubbar' },
    { reciter: 'حيدر محسن البزوني', url: '/api/worship/audio/zyarat-zahra-famous' },
    { reciter: 'ميثم كاظم', url: '/api/worship/audio/zyarat-zahra-kazim' },
  ],
  'zyarat-zaynab': [
    { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-zaynab-shubbar' },
    { reciter: 'حيدر محسن البزوني', url: '/api/worship/audio/zyarat-zaynab' },
    { reciter: 'علي يوسف', url: '/api/worship/audio/zyarat-zaynab-yusuf' },
  ],
  'zyarat-umm-banin': [
    { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-umm-banin-shubbar' },
    { reciter: 'حيدر محسن البزوني', url: '/api/worship/audio/zyarat-umm-banin' },
    { reciter: 'علي هلال', url: '/api/worship/audio/zyarat-umm-banin-hilal' },
  ],

  // ── زيارات المعصومين والعامة (الشيخ شبّر معلة) ──
  'zyarat-nabi-buad': { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-nabi-buad' },
  'amin-allah': { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/amin-allah-shubbar' },
  'zyarat-arbaeen': [
    { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-arbaeen-shubbar' },
    { reciter: 'الشيخ عبد الحي آل قمبر', url: '/api/worship/audio/zyarat-arbaeen-qanbar' },
  ],
  'zyarat-sajjad': { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-sajjad' },
  'zyarat-baqir': { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-baqir' },
  'zyarat-sadiq': { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-sadiq' },
  'zyarat-kadhim': [
    { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-kadhim-shubbar' },
    { reciter: 'ميرزا محمّد الخيّاط', url: '/api/worship/audio/zyarat-kadhim-khayyat' },
    { reciter: 'ميثم كاظم', url: '/api/worship/audio/zyarat-kadhim-kazim' },
  ],
  'zyarat-ridha-mutlaqa': { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-ridha-mutlaqa' },
  'zyarat-jawad': { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-jawad' },
  'zyarat-hadi': { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-hadi' },
  'zyarat-askari': { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-askari' },
  'zyarat-baqi': [
    { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-baqi-shubbar' },
    { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/zyarat-baqi-halwaji' },
  ],
  'zyarat-jamiah-kabirah': [
    { reciter: 'الشيخ شبّر معلة', url: '/api/worship/audio/zyarat-jamiah-kabirah-shubbar' },
    { reciter: 'حسين الحكيم', url: '/api/worship/audio/zyarat-jamiah-kabirah-hakim' },
  ],

  // ── أدعية المعصومين الإضافية (صوت الشيعة) ──
  'masum-zahra-shifa': [
    { reciter: 'أباذر الحلواجي', url: '/api/worship/audio/masum-zahra-shifa-halwaji' },
    { reciter: 'عامر الكاظمي', url: '/api/worship/audio/masum-zahra-shifa-kazimi' },
    { reciter: 'السيد وليد المزيدي', url: '/api/worship/audio/masum-zahra-shifa-mazidi' },
  ],
  'masum-zahra-hajah': { reciter: 'عبد الله بن رستم', url: '/api/worship/audio/masum-zahra-hajah' },
  'masum-husayn-arafah': { reciter: 'عامر الكاظمي', url: '/api/worship/audio/masum-husayn-arafah' },
  'masum-sajjad-faraj': { reciter: 'عبد الله بن رستم', url: '/api/worship/audio/masum-sajjad-faraj' },
  'masum-kadhim-faraj': { reciter: 'جواد بناهي طوسي', url: '/api/worship/audio/masum-kadhim-faraj' },
  'masum-mahdi-istighatha': { reciter: 'حيدر الصغير', url: '/api/worship/audio/masum-mahdi-istighatha' },

  // ── الصحيفة السجادية (54 دعاء) ──
  'sahifa-1': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-1' },
  'sahifa-2': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-2' },
  'sahifa-3': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-3' },
  'sahifa-4': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-4' },
  'sahifa-5': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-5' },
  'sahifa-6': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-6' },
  'sahifa-7': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-7' },
  'sahifa-8': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-8' },
  'sahifa-9': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-9' },
  'sahifa-10': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-10' },
  'sahifa-11': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-11' },
  'sahifa-12': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-12' },
  'sahifa-13': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-13' },
  'sahifa-14': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-14' },
  'sahifa-15': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-15' },
  'sahifa-16': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-16' },
  'sahifa-17': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-17' },
  'sahifa-18': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-18' },
  'sahifa-19': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-19' },
  'sahifa-20': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-20' },
  'sahifa-21': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-21' },
  'sahifa-22': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-22' },
  'sahifa-23': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-23' },
  'sahifa-24': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-24' },
  'sahifa-25': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-25' },
  'sahifa-26': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-26' },
  'sahifa-27': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-27' },
  'sahifa-28': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-28' },
  'sahifa-29': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-29' },
  'sahifa-30': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-30' },
  'sahifa-31': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-31' },
  'sahifa-32': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-32' },
  'sahifa-33': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-33' },
  'sahifa-34': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-34' },
  'sahifa-35': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-35' },
  'sahifa-36': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-36' },
  'sahifa-37': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-37' },
  'sahifa-38': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-38' },
  'sahifa-39': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-39' },
  'sahifa-40': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-40' },
  'sahifa-41': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-41' },
  'sahifa-42': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-42' },
  'sahifa-43': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-43' },
  'sahifa-44': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-44' },
  'sahifa-45': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-45' },
  'sahifa-46': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-46' },
  'sahifa-47': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-47' },
  'sahifa-48': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-48' },
  'sahifa-49': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-49' },
  'sahifa-50': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-50' },
  'sahifa-51': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-51' },
  'sahifa-52': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-52' },
  'sahifa-53': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-53' },
  'sahifa-54': { reciter: 'العتبة العلوية المقدسة', url: '/api/worship/audio/sahifa-54' },
};

export function getWorshipTracks(docId: string): WorshipAudioTrack[] {
  const entry = WORSHIP_AUDIO[docId];
  if (!entry) return [];
  return Array.isArray(entry) ? entry : [entry];
}

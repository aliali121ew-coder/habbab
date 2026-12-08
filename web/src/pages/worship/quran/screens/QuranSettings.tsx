import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen, Check, Download, HardDrive, LoaderCircle, Moon, Palette,
  Smartphone, Sparkles, Square, Sun, Trash2, Type, Upload, Volume2,
} from 'lucide-react';
import { TOTAL_PAGES } from '../data/mushafMeta';
import { loadMushafPage } from '../data/pageLoader';
import {
  ayahAudioKey, getAyahAudioUrl, QURAN_RECITERS, TOTAL_QURAN_AYAHS,
} from '../data/reciters';
import {
  idbClear, idbCount, idbGet, idbGetAll, idbSet,
  type KhatmahRecord, type StoredBookmark,
} from '../db/quranDb';
import {
  getQuranFont, QURAN_FONTS, useQuran,
  type DigitStyle, type FlipMode, type QuranSettings as QuranSettingsType, type QuranThemePref,
} from '../store/quranStore';
import { QButton } from '../components/ui/Primitives';

export function QuranSettings() {
  const { settings, lastRead, updateSettings, setLastRead, num } = useQuran();
  const [cachedPages, setCachedPages] = useState(0);
  const [cachedAudio, setCachedAudio] = useState(0);
  const [downloadingPages, setDownloadingPages] = useState(false);
  const [pageProgress, setPageProgress] = useState(0);
  const pageAbortRef = useRef<AbortController | null>(null);

  const [dlReciter, setDlReciter] = useState<string | null>(null);
  const [dlProgress, setDlProgress] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const r of QURAN_RECITERS) {
      try {
        init[r.id] = Number(localStorage.getItem(`ahbab:quran-dl:${r.id}`)) || 0;
      } catch {
        init[r.id] = 0;
      }
    }
    return init;
  });
  const audioAbortRef = useRef<AbortController | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState('');

  const refreshCounts = useCallback(async () => {
    const [pCount, aCount] = await Promise.all([
      idbCount('pages'),
      idbCount('audio'),
    ]);
    setCachedPages(pCount);
    setCachedAudio(aCount);
  }, []);

  useEffect(() => {
    void refreshCounts();
    return () => {
      pageAbortRef.current?.abort();
      audioAbortRef.current?.abort();
    };
  }, [refreshCounts]);

  const activeFont = getQuranFont(settings.fontFamily);

  const downloadAllPages = async () => {
    if (downloadingPages) {
      pageAbortRef.current?.abort();
      pageAbortRef.current = null;
      setDownloadingPages(false);
      return;
    }
    const ctrl = new AbortController();
    pageAbortRef.current = ctrl;
    setDownloadingPages(true);
    setPageProgress(cachedPages);

    let nextP = 1;
    let done = 0;
    const worker = async () => {
      while (!ctrl.signal.aborted) {
        const p = nextP++;
        if (p > TOTAL_PAGES) break;
        try {
          await loadMushafPage(p);
        } catch {
          if (ctrl.signal.aborted) break;
        }
        done++;
        if (done % 10 === 0 || done === TOTAL_PAGES) {
          setPageProgress(done);
        }
      }
    };

    await Promise.all(Array.from({ length: 6 }, () => worker()));
    if (pageAbortRef.current === ctrl) {
      pageAbortRef.current = null;
      setDownloadingPages(false);
      void refreshCounts();
    }
  };

  const startReciterDownload = async (reciterId: string) => {
    if (dlReciter) {
      audioAbortRef.current?.abort();
      audioAbortRef.current = null;
      const wasSame = dlReciter === reciterId;
      setDlReciter(null);
      if (wasSame) return;
    }
    const ctrl = new AbortController();
    audioAbortRef.current = ctrl;
    setDlReciter(reciterId);

    let doneCount = 0;
    let nextAyah = 1;
    const worker = async () => {
      while (!ctrl.signal.aborted) {
        const ayah = nextAyah++;
        if (ayah > TOTAL_QURAN_AYAHS) break;
        const key = ayahAudioKey(reciterId, ayah);
        try {
          const existing = await idbGet<Blob>('audio', key);
          if (!existing) {
            const res = await fetch(getAyahAudioUrl(reciterId, ayah), { signal: ctrl.signal });
            if (res.ok) {
              await idbSet('audio', key, await res.blob());
            }
          }
          doneCount++;
          if (doneCount % 15 === 0 || doneCount === TOTAL_QURAN_AYAHS) {
            setDlProgress((prev) => ({ ...prev, [reciterId]: doneCount }));
            try { localStorage.setItem(`ahbab:quran-dl:${reciterId}`, String(doneCount)); } catch { /* quota */ }
          }
        } catch {
          if (ctrl.signal.aborted) break;
        }
      }
    };

    await Promise.all(Array.from({ length: 6 }, () => worker()));
    if (!ctrl.signal.aborted) {
      setDlProgress((prev) => ({ ...prev, [reciterId]: TOTAL_QURAN_AYAHS }));
      try { localStorage.setItem(`ahbab:quran-dl:${reciterId}`, String(TOTAL_QURAN_AYAHS)); } catch { /* quota */ }
    }
    if (audioAbortRef.current === ctrl) {
      audioAbortRef.current = null;
      setDlReciter(null);
      void refreshCounts();
    }
  };

  const clearAudioCache = async () => {
    await idbClear('audio');
    const reset: Record<string, number> = {};
    for (const r of QURAN_RECITERS) {
      reset[r.id] = 0;
      try { localStorage.removeItem(`ahbab:quran-dl:${r.id}`); } catch { /* ignore */ }
    }
    setDlProgress(reset);
    void refreshCounts();
  };

  const exportBackup = async () => {
    const [bookmarks, khatmah] = await Promise.all([
      idbGetAll<StoredBookmark>('bookmarks'),
      idbGet<KhatmahRecord>('khatmah', 'active'),
    ]);
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      lastRead,
      bookmarks,
      khatmah: khatmah ?? null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ahbab-quran-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setBackupMsg('تم تصدير النسخة الاحتياطية بنجاح.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        settings?: Partial<QuranSettingsType>;
        lastRead?: { surah: number; ayah: number; page: number };
        bookmarks?: StoredBookmark[];
        khatmah?: KhatmahRecord | null;
      };
      if (parsed.settings && typeof parsed.settings === 'object') {
        updateSettings(parsed.settings);
      }
      if (parsed.lastRead && parsed.lastRead.surah >= 1 && parsed.lastRead.surah <= 114) {
        setLastRead(parsed.lastRead);
      }
      if (Array.isArray(parsed.bookmarks)) {
        for (const bm of parsed.bookmarks) {
          if (bm?.id && bm.surah && bm.page) await idbSet('bookmarks', bm.id, bm);
        }
      }
      if (parsed.khatmah?.id) {
        await idbSet('khatmah', 'active', parsed.khatmah);
      }
      setBackupMsg('تمت استعادة النسخة الاحتياطية بنجاح.');
    } catch {
      setBackupMsg('تعذّر قراءة ملف النسخة الاحتياطية.');
    }
  };

  const themes: { id: QuranThemePref; label: string; bg: string; border: string; ink: string }[] = [
    { id: 'light', label: 'نهاري', bg: '#FDFBF5', border: '#C8AD68', ink: '#1B1B1B' },
    { id: 'sepia', label: 'ورقي دافئ', bg: '#F7EFE0', border: '#B3924D', ink: '#3B2F1E' },
    { id: 'dark', label: 'ليلي داكن', bg: '#070908', border: '#6B5A2C', ink: '#E8E6E1' },
    { id: 'auto', label: 'تلقائي', bg: 'linear-gradient(135deg, #FDFBF5 50%, #070908 50%)', border: '#1F6B4A', ink: '#1F6B4A' },
  ];

  return (
    <div className="q-settings-wrap">
      {/* 1. معاينة الخطوط والمظهر */}
      <section className="q-card q-settings-card">
        <div className="q-section-head">
          <div>
            <strong><Type size={15} /> الخطوط والمظهر</strong>
            <small>معاينة فورية وتخصيص خط المصحف وحجمه</small>
          </div>
          <span className="q-pill-tag">{activeFont.label}</span>
        </div>

        <div className="q-preview-box">
          <p
            style={{
              fontFamily: activeFont.cssFamily,
              fontSize: `${Math.max(18, Math.min(30, Math.round(settings.fontSize * 0.9)))}px`,
            }}
          >
            بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ <span>﴿{num(1)}﴾</span>
          </p>
        </div>

        <div className="q-font-grid" role="radiogroup" aria-label="نوع الخط">
          {QURAN_FONTS.map((f) => {
            const active = settings.fontFamily === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`q-font-card${active ? ' on' : ''}`}
                onClick={() => updateSettings({ fontFamily: f.id })}
              >
                <span className="q-font-sample" style={{ fontFamily: f.cssFamily }}>{f.sample}</span>
                <span className="q-font-label">
                  {active && <Check size={12} />}
                  <span>{f.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="q-size-row">
          <button
            type="button"
            className="q-step-btn"
            onClick={() => updateSettings({ fontSize: Math.max(18, settings.fontSize - 2) })}
            aria-label="تصغير النص"
          >
            أ−
          </button>
          <input
            type="range"
            min={18}
            max={34}
            step={1}
            value={settings.fontSize}
            onChange={(e) => updateSettings({ fontSize: Number(e.target.value) })}
            aria-label="حجم النص"
          />
          <button
            type="button"
            className="q-step-btn"
            onClick={() => updateSettings({ fontSize: Math.min(34, settings.fontSize + 2) })}
            aria-label="تكبير النص"
          >
            أ+
          </button>
          <b className="q-pill-tag">{num(settings.fontSize)}</b>
        </div>

        <div className="q-theme-grid">
          {themes.map((t) => {
            const active = settings.themePref === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`q-theme-card${active ? ' on' : ''}`}
                onClick={() => updateSettings({ themePref: t.id })}
              >
                <span className="q-theme-swatch" style={{ background: t.bg, borderColor: t.border, color: t.ink }}>
                  {t.id === 'dark' ? <Moon size={13} /> : <Sun size={13} />}
                </span>
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. خيارات القراءة */}
      <section className="q-card q-settings-card">
        <div className="q-section-head">
          <div>
            <strong><BookOpen size={15} /> خيارات القراءة والتقليب</strong>
            <small>نمط التصفح والتجويد والأرقام</small>
          </div>
        </div>

        <div className="q-seg-3">
          {([
            { id: 'curl', label: 'تقليب ورقي' },
            { id: 'slide', label: 'انزلاق ناعم' },
            { id: 'scroll', label: 'تمرير عمودي' },
          ] as { id: FlipMode; label: string }[]).map((m) => (
            <button
              key={m.id}
              type="button"
              className={settings.flipMode === m.id ? 'on' : ''}
              onClick={() => updateSettings({ flipMode: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="q-toggle-list">
          <button
            type="button"
            className="q-toggle-row"
            onClick={() => updateSettings({ tajweed: !settings.tajweed })}
          >
            <span><Sparkles size={15} /> تلوين أحكام التجويد</span>
            <span className={`q-pill-tag${settings.tajweed ? ' on' : ''}`}>
              {settings.tajweed ? 'مفعّل' : 'متوقف'}
            </span>
          </button>

          <button
            type="button"
            className="q-toggle-row"
            onClick={() => updateSettings({ wakeLock: !settings.wakeLock })}
          >
            <span><Smartphone size={15} /> إبقاء الشاشة مضاءة</span>
            <span className={`q-pill-tag${settings.wakeLock ? ' on' : ''}`}>
              {settings.wakeLock ? 'مفعّل' : 'متوقف'}
            </span>
          </button>

          <button
            type="button"
            className="q-toggle-row"
            onClick={() => updateSettings({ flipSound: !settings.flipSound })}
          >
            <span><Volume2 size={15} /> صوت تقليب الورق</span>
            <span className={`q-pill-tag${settings.flipSound ? ' on' : ''}`}>
              {settings.flipSound ? 'مفعّل' : 'متوقف'}
            </span>
          </button>

          <div className="q-toggle-row static">
            <span><Palette size={15} /> شكل الأرقام</span>
            <div className="q-seg-2">
              {(['arabic', 'latin'] as DigitStyle[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={settings.digits === d ? 'on' : ''}
                  onClick={() => updateSettings({ digits: d })}
                >
                  {d === 'arabic' ? '١٢٣' : '123'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. إدارة التحميلات دون إنترنت */}
      <section className="q-card q-settings-card">
        <div className="q-section-head">
          <div>
            <strong><HardDrive size={15} /> التحميلات والعمل دون إنترنت</strong>
            <small>
              صفحات محفوظة: {num(cachedPages)} / {num(TOTAL_PAGES)} · مقاطع صوتية: {num(cachedAudio)}
            </small>
          </div>
        </div>

        <QButton
          variant={cachedPages >= TOTAL_PAGES ? 'default' : 'primary'}
          onClick={() => void downloadAllPages()}
        >
          {downloadingPages ? (
            <>
              <Square size={14} />
              <span>إيقاف تحميل الصفحات ({num(pageProgress)} / {num(TOTAL_PAGES)})</span>
              <LoaderCircle size={14} className="q-spin" />
            </>
          ) : cachedPages >= TOTAL_PAGES ? (
            <>
              <Check size={16} />
              <span>المصحف بالكامل محفوظ دون إنترنت</span>
            </>
          ) : (
            <>
              <Download size={16} />
              <span>تحميل جميع صفحات المصحف ({num(TOTAL_PAGES)} صفحة)</span>
            </>
          )}
        </QButton>

        <div className="q-reciter-dl-list">
          {QURAN_RECITERS.map((r) => {
            const isBusy = dlReciter === r.id;
            const count = dlProgress[r.id] ?? 0;
            const done = count >= TOTAL_QURAN_AYAHS;
            return (
              <div key={r.id} className="q-reciter-dl-row">
                <div>
                  <strong>{r.name}</strong>
                  <small>{r.style} · {done ? 'محمّل بالكامل' : `${num(count)} / ${num(TOTAL_QURAN_AYAHS)}`}</small>
                </div>
                <button
                  type="button"
                  className={`q-chip${isBusy || done ? ' on' : ''}`}
                  onClick={() => void startReciterDownload(r.id)}
                >
                  {isBusy ? <Square size={13} /> : done ? <Check size={13} /> : <Download size={13} />}
                  <span>{isBusy ? 'إيقاف' : done ? 'جاهز' : 'تحميل'}</span>
                </button>
              </div>
            );
          })}
        </div>

        {cachedAudio > 0 && (
          <QButton variant="ghost" onClick={() => void clearAudioCache()} style={{ color: 'var(--q-danger)' }}>
            <Trash2 size={15} />
            <span>حذف الملفات الصوتية المخزنة ({num(cachedAudio)})</span>
          </QButton>
        )}
      </section>

      {/* 4. النسخ الاحتياطي والاستعادة */}
      <section className="q-card q-settings-card">
        <div className="q-section-head">
          <div>
            <strong>النسخ الاحتياطي والاستعادة</strong>
            <small>حفظ أو استرجاع الفواصل والختمة والإعدادات</small>
          </div>
        </div>

        <div className="q-backup-actions">
          <QButton onClick={() => void exportBackup()}>
            <Download size={16} />
            <span>تصدير نسخة احتياطية</span>
          </QButton>
          <QButton onClick={() => importInputRef.current?.click()}>
            <Upload size={16} />
            <span>استيراد نسخة</span>
          </QButton>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => void handleImportFile(e)}
          />
        </div>
        {backupMsg && <small className="q-backup-msg">{backupMsg}</small>}
      </section>
    </div>
  );
}

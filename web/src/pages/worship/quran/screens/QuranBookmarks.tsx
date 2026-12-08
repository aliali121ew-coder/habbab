import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark, BookOpen, Calendar, CheckCircle2, Flame, RotateCcw, Trash2,
} from 'lucide-react';
import { MUSHAF_SURAHS, surahForPage, TOTAL_PAGES } from '../data/mushafMeta';
import {
  idbDelete, idbGet, idbGetAll, idbSet,
  type KhatmahRecord, type StoredBookmark,
} from '../db/quranDb';
import { useQuran } from '../store/quranStore';
import type { OpenTarget } from './QuranIndex';
import { QButton } from '../components/ui/Primitives';

const BOOKMARK_CATEGORIES = [
  { id: 'all', label: 'الكل', color: '' },
  { id: 'للورد', label: 'للورد', color: '#1F6B4A' },
  { id: 'للحفظ', label: 'للحفظ', color: '#B8963E' },
  { id: 'للتدبر', label: 'للتدبر', color: '#1D70B8' },
  { id: 'مهمة', label: 'مهمة', color: '#C53030' },
] as const;

const KHATMAH_PRESETS = [
  { days: 30, label: '٣٠ يوماً', sub: 'جزء يومياً' },
  { days: 15, label: '١٥ يوماً', sub: 'جزآن يومياً' },
  { days: 60, label: '٦٠ يوماً', sub: 'نصف جزء' },
  { days: 7, label: '٧ أيام', sub: 'تحزيب أسبوعي' },
] as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function calcStreak(days: string[]): number {
  if (days.length === 0) return 0;
  const set = new Set(days);
  const d = new Date();
  let streak = 0;
  // Allow streak starting today or yesterday
  if (!set.has(d.toISOString().slice(0, 10))) {
    d.setDate(d.getDate() - 1);
  }
  while (set.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function QuranBookmarks({ onOpen }: { onOpen: (target: OpenTarget) => void }) {
  const { lastRead, num } = useQuran();
  const [bookmarks, setBookmarks] = useState<StoredBookmark[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [khatmah, setKhatmah] = useState<KhatmahRecord | null>(null);
  const [targetDays, setTargetDays] = useState<number>(30);
  const [confirmReset, setConfirmReset] = useState(false);

  const loadData = useCallback(async () => {
    const [bms, kh] = await Promise.all([
      idbGetAll<StoredBookmark>('bookmarks'),
      idbGet<KhatmahRecord>('khatmah', 'active'),
    ]);
    bms.sort((a, b) => b.createdAt - a.createdAt);
    setBookmarks(bms);
    setKhatmah(kh ?? null);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const startKhatmah = async () => {
    const record: KhatmahRecord = {
      id: 'active',
      startDate: todayIso(),
      targetDays,
      completedPages: [],
      completedDays: [],
    };
    await idbSet('khatmah', 'active', record);
    setKhatmah(record);
    setConfirmReset(false);
  };

  const completeTodayWird = async () => {
    if (!khatmah) return;
    const pagesPerDay = Math.max(1, Math.ceil(TOTAL_PAGES / khatmah.targetDays));
    const completedSet = new Set(khatmah.completedPages);
    // Mark up to pagesPerDay starting from the first unread page (or from lastRead.page)
    let added = 0;
    for (let p = 1; p <= TOTAL_PAGES && added < pagesPerDay; p++) {
      if (!completedSet.has(p)) {
        completedSet.add(p);
        added++;
      }
    }
    const today = todayIso();
    const daysSet = new Set(khatmah.completedDays);
    daysSet.add(today);
    const nextPages = [...completedSet].sort((a, b) => a - b);
    const next: KhatmahRecord = {
      ...khatmah,
      completedPages: nextPages,
      completedDays: [...daysSet].sort(),
      finishedAt: nextPages.length >= TOTAL_PAGES ? Date.now() : undefined,
    };
    await idbSet('khatmah', 'active', next);
    setKhatmah(next);
  };

  const resetKhatmah = async () => {
    await idbDelete('khatmah', 'active');
    setKhatmah(null);
    setConfirmReset(false);
  };

  const cycleBookmarkColor = async (bm: StoredBookmark) => {
    const cats = BOOKMARK_CATEGORIES.slice(1);
    const idx = cats.findIndex((c) => c.id === bm.label);
    const nextCat = cats[(idx + 1) % cats.length];
    const updated: StoredBookmark = { ...bm, label: nextCat.label, color: nextCat.color };
    await idbSet('bookmarks', bm.id, updated);
    setBookmarks((prev) => prev.map((x) => (x.id === bm.id ? updated : x)));
  };

  const removeBookmark = async (id: string) => {
    await idbDelete('bookmarks', id);
    setBookmarks((prev) => prev.filter((x) => x.id !== id));
  };

  const filteredBookmarks = useMemo(
    () => (filter === 'all' ? bookmarks : bookmarks.filter((b) => b.label === filter)),
    [bookmarks, filter],
  );

  const khatmahStats = useMemo(() => {
    if (!khatmah) return null;
    const done = khatmah.completedPages.length;
    const pct = Math.min(100, Math.round((done / TOTAL_PAGES) * 100));
    const perDay = Math.max(1, Math.ceil(TOTAL_PAGES / khatmah.targetDays));
    const streak = calcStreak(khatmah.completedDays);
    const doneSet = new Set(khatmah.completedPages);
    let nextPage = 1;
    while (nextPage <= TOTAL_PAGES && doneSet.has(nextPage)) nextPage++;
    if (nextPage > TOTAL_PAGES) nextPage = TOTAL_PAGES;
    const todayDone = khatmah.completedDays.includes(todayIso());
    return { done, pct, perDay, streak, nextPage, todayDone };
  }, [khatmah]);

  return (
    <div className="q-bookmarks-wrap">
      {/* 1. متتبع الختمة وورد اليوم */}
      <section className="q-card q-khatmah-card">
        <div className="q-section-head">
          <div>
            <strong>متتبع الختمة وورد اليوم</strong>
            <small>نظّم ختمتك اليومية وتابع سلسلة أيامك</small>
          </div>
          {khatmahStats && (
            <span className="q-streak-pill" title="سلسلة الأيام المتواصلة">
              <Flame size={14} />
              <span>{num(khatmahStats.streak)} يوم</span>
            </span>
          )}
        </div>

        {!khatmah || !khatmahStats ? (
          <div className="q-khatmah-setup">
            <div className="q-khatmah-presets">
              {KHATMAH_PRESETS.map((p) => (
                <button
                  key={p.days}
                  type="button"
                  className={`q-khatmah-preset${targetDays === p.days ? ' on' : ''}`}
                  onClick={() => setTargetDays(p.days)}
                >
                  <strong>{p.label}</strong>
                  <small>{p.sub}</small>
                </button>
              ))}
            </div>
            <QButton variant="primary" onClick={() => void startKhatmah()}>
              <Calendar size={16} />
              <span>بدء ختمة جديدة ({num(Math.ceil(TOTAL_PAGES / targetDays))} صفحة/يوم)</span>
            </QButton>
          </div>
        ) : (
          <div className="q-khatmah-active">
            <div className="q-khatmah-progress-row">
              <span>
                أنجزت <b>{num(khatmahStats.done)}</b> من {num(TOTAL_PAGES)} صفحة
              </span>
              <b>{num(khatmahStats.pct)}%</b>
            </div>
            <div className="q-khatmah-bar">
              <span style={{ width: `${khatmahStats.pct}%` }} />
            </div>

            <div className="q-khatmah-meta">
              <span>الورد اليومي: {num(khatmahStats.perDay)} صفحة</span>
              <span>الصفحة التالية: {num(khatmahStats.nextPage)}</span>
            </div>

            <div className="q-khatmah-actions">
              <QButton
                variant="primary"
                onClick={() => void completeTodayWird()}
                disabled={khatmahStats.done >= TOTAL_PAGES}
              >
                <CheckCircle2 size={16} />
                <span>
                  {khatmahStats.done >= TOTAL_PAGES
                    ? 'تمت الختمة بحمد الله'
                    : khatmahStats.todayDone
                      ? 'إضافة ورد إضافي'
                      : 'إتمام ورد اليوم'}
                </span>
              </QButton>
              <QButton
                onClick={() => {
                  const targetPage = khatmahStats.nextPage || lastRead.page;
                  onOpen({ surah: surahForPage(targetPage).n, page: targetPage });
                }}
              >
                <BookOpen size={16} />
                <span>اقرأ</span>
              </QButton>
              {!confirmReset ? (
                <QButton
                  variant="ghost"
                  onClick={() => setConfirmReset(true)}
                  aria-label="إعادة ضبط الختمة"
                >
                  <RotateCcw size={16} />
                </QButton>
              ) : (
                <QButton
                  variant="ghost"
                  onClick={() => void resetKhatmah()}
                  style={{ color: 'var(--q-danger)' }}
                >
                  تأكيد الإلغاء
                </QButton>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 2. الفواصل الملونة */}
      <section className="q-card q-bm-section">
        <div className="q-section-head">
          <div>
            <strong>الفواصل الملونة</strong>
            <small>{num(bookmarks.length)} فاصل محفوظ على جهازك</small>
          </div>
        </div>

        <div className="q-bm-filters" role="tablist" aria-label="تصفية الفواصل">
          {BOOKMARK_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={filter === c.id}
              className={`q-chip${filter === c.id ? ' on' : ''}`}
              onClick={() => setFilter(c.id)}
            >
              {c.color && <span className="q-bm-dot" style={{ background: c.color }} />}
              <span>{c.label}</span>
            </button>
          ))}
        </div>

        {filteredBookmarks.length === 0 ? (
          <div className="q-bm-empty">
            <Bookmark size={28} />
            <strong>لا توجد فواصل محفوظة{filter !== 'all' ? ` في «${filter}»` : ''}</strong>
            <small>اضغط مطولاً على أي آية أو انقر على رقمها داخل المصحف لحفظ فاصل.</small>
          </div>
        ) : (
          <div className="q-bm-list">
            {filteredBookmarks.map((bm) => {
              const surahName = MUSHAF_SURAHS[bm.surah - 1]?.name ?? `سورة ${bm.surah}`;
              return (
                <article key={bm.id} className="q-bm-item">
                  <button
                    type="button"
                    className="q-bm-main"
                    onClick={() => onOpen({ surah: bm.surah, page: bm.page, ayah: bm.ayah })}
                  >
                    <div className="q-bm-top">
                      <strong>سورة {surahName} · آية {num(bm.ayah)}</strong>
                      <span
                        className="q-bm-badge"
                        style={{
                          borderColor: bm.color,
                          color: bm.color,
                          background: `color-mix(in srgb, ${bm.color} 12%, transparent)`,
                        }}
                      >
                        {bm.label} · ص {num(bm.page)}
                      </span>
                    </div>
                    {bm.note && <p className="q-bm-note">{bm.note}…</p>}
                  </button>
                  <div className="q-bm-ops">
                    <button
                      type="button"
                      className="q-bm-op-btn"
                      onClick={() => void cycleBookmarkColor(bm)}
                      title="تغيير التصنيف واللون"
                      aria-label="تغيير لون الفاصل"
                    >
                      <span className="q-bm-dot" style={{ background: bm.color }} />
                    </button>
                    <button
                      type="button"
                      className="q-bm-op-btn danger"
                      onClick={() => void removeBookmark(bm.id)}
                      title="حذف الفاصل"
                      aria-label="حذف الفاصل"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

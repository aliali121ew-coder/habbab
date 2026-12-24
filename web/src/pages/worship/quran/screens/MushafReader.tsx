import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Bookmark, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle, MoreVertical, Pause, Play, X,
} from 'lucide-react';
import '../styles/quran-reader.css';
import {
  getCachedPageSync, loadMushafPage, preloadAdjacentPages,
  type MushafAyah, type MushafPageData,
} from '../data/pageLoader';
import { TOTAL_PAGES, juzForPage, surahForPage } from '../data/mushafMeta';
import { ayahAudioKey, getAyahAudioUrl, getReciterById } from '../data/reciters';
import { getQuranFont, useQuran } from '../store/quranStore';
import { playPageFlipSound, warmPageAudio } from '../utils/pageSound';
import { prewarmPageCanvases, renderMushafPageCanvas } from '../utils/mushafCanvasRenderer';
import { QIconButton } from '../components/ui/Primitives';
import { AyahContextMenu } from '../components/AyahContextMenu';
import { ReaderOptionsSheet } from '../components/ReaderOptionsSheet';
import { idbGet, idbSet, type StoredBookmark } from '../db/quranDb';
import type { WebGLCurlFrame } from '../components/WebGLPageCurl';

// Lazy-load Three.js WebGL Page Curl ONLY when MushafReader opens
const LazyWebGLPageCurl = lazy(() => import('../components/WebGLPageCurl'));

function checkWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

function renderTajweedText(text: string, enabled: boolean) {
  if (!enabled) return text;
  const parts = text.split(/([نم]ّ|[قطبجد]ْ|[\u0622\u0653])/g);
  return parts.map((p, i) => {
    if (/^[نم]ّ$/.test(p)) return <span key={i} className="qr-tj-ghunna">{p}</span>;
    if (/^[قطبجد]ْ$/.test(p)) return <span key={i} className="qr-tj-qalqala">{p}</span>;
    if (/^[\u0622\u0653]$/.test(p)) return <span key={i} className="qr-tj-madd">{p}</span>;
    return <span key={i}>{p}</span>;
  });
}

function MushafPageSheet({
  data,
  loading,
  error,
  onRetry,
  fontSize,
  scrollMode,
  fitTrigger,
  tajweed,
  hifzMode,
  revealedAyahs,
  highlightedAyah,
  showCornerHint,
  num,
  onAyahSelect,
}: {
  data: MushafPageData | undefined;
  loading: boolean;
  error: string;
  onRetry: () => void;
  fontSize: number;
  scrollMode: boolean;
  fitTrigger: string;
  tajweed: boolean;
  hifzMode: boolean;
  revealedAyahs: Set<string>;
  highlightedAyah: string | null;
  showCornerHint: boolean;
  num: (v: number | string) => string;
  onAyahSelect: (ayah: MushafAyah, clientY: number) => void;
}) {
  const longPressTimer = useRef<number | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  const updateScrollHint = useCallback(() => {
    const body = bodyRef.current;
    if (!body || scrollMode) {
      setHasMoreBelow(false);
      return;
    }
    setHasMoreBelow(body.scrollHeight - body.scrollTop - body.clientHeight > 10);
  }, [scrollMode]);

  // Auto-fit 100% of the page's Quran text strictly inside the paper borders (ZERO vertical scroll!)
  useLayoutEffect(() => {
    if (scrollMode || !data) return;
    const body = bodyRef.current;
    const inner = innerRef.current;
    if (!body || !inner) return;

    const availH = body.clientHeight - 16;
    if (availH < 80) return;

    const textNodes = inner.querySelectorAll<HTMLElement>('.qr-mushaf-text');
    const banners = inner.querySelectorAll<HTMLElement>('.qr-surah-banner');
    const basmalas = inner.querySelectorAll<HTMLElement>('.qr-basmala');

    const applySize = (fs: number, lh: number) => {
      textNodes.forEach((n) => {
        n.style.fontSize = `${fs.toFixed(2)}px`;
        n.style.lineHeight = lh.toFixed(3);
      });
      banners.forEach((b) => {
        b.style.fontSize = `${Math.max(15, Math.min(20, fs * 0.98)).toFixed(1)}px`;
        b.style.padding = `${Math.max(4, Math.round(fs * 0.28))}px 12px`;
        b.style.margin = '2px 0 6px';
      });
      basmalas.forEach((bs) => {
        bs.style.fontSize = `${(fs * 1.18).toFixed(1)}px`;
        bs.style.margin = '0 0 6px';
      });
    };

    const fontScale = (fontSize || 24) / 24;
    const baseLh = fontScale > 1
      ? Math.max(1.66, 1.92 - (fontScale - 1) * 0.62)
      : 1.92;

    // 7-step binary search in [10.5px, 30px] (< 0.5ms synchronous layout pass)
    let lo = 10.5;
    let hi = 30;
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2;
      applySize(mid, baseLh);
      if (inner.offsetHeight <= availH) lo = mid;
      else hi = mid;
    }

    const chosenFs = Math.max(11, Math.min(38, lo * fontScale));
    let bestLh = baseLh;
    applySize(chosenFs, bestLh);

    if (fontScale <= 1.01) {
      const usedH = inner.offsetHeight;
      if (fontScale >= 0.98 && usedH < availH * 0.94 && data.ayahs.length > 3) {
        let lhLo = baseLh;
        let lhHi = 2.24;
        for (let j = 0; j < 5; j++) {
          const lhMid = (lhLo + lhHi) / 2;
          applySize(chosenFs, lhMid);
          if (inner.offsetHeight <= availH) lhLo = lhMid;
          else lhHi = lhMid;
        }
        bestLh = lhLo;
      }
      applySize(chosenFs, bestLh);
    }

    const hasOverflow = inner.scrollHeight > body.clientHeight + 2;
    body.classList.toggle('is-overflow', hasOverflow);
    setHasMoreBelow(body.scrollHeight - body.scrollTop - body.clientHeight > 10);
  }, [data, scrollMode, fontSize, fitTrigger]);

  if (loading && !data) {
    return (
      <div className="qr-page-card" style={{ justifyContent: 'center', alignItems: 'center', gap: 10 }}>
        <LoaderCircle size={26} className="rq-spin" style={{ color: 'var(--q-primary)' }} />
        <small style={{ color: 'var(--q-ink-3)', fontWeight: 700 }}>جارٍ تجهيز صفحة المصحف…</small>
      </div>
    );
  }
  if (error && !data) {
    return (
      <div className="qr-page-card" style={{ justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24, textAlign: 'center' }}>
        <strong style={{ color: 'var(--q-danger)' }}>{error}</strong>
        <button type="button" className="q-btn primary" onClick={onRetry}>إعادة المحاولة</button>
      </div>
    );
  }
  if (!data) return <div className="qr-page-card" />;

  const surahMeta = surahForPage(data.page);
  const juzMeta = juzForPage(data.page);

  const blocks: { surah: number; surahName: string; startsSurah: boolean; ayahs: MushafAyah[] }[] = [];
  for (const a of data.ayahs) {
    const last = blocks[blocks.length - 1];
    if (!last || last.surah !== a.surah) {
      blocks.push({ surah: a.surah, surahName: a.surahName, startsSurah: a.n === 1, ayahs: [a] });
    } else {
      last.ayahs.push(a);
    }
  }

  return (
    <div className="qr-page-card">
      <div className="qr-page-head">
        <span>سورة {surahMeta.name}</span>
        <span>{juzMeta.name}</span>
      </div>

      <div
        ref={bodyRef}
        className={`qr-page-body${scrollMode ? ' is-scroll' : ''}`}
        onScroll={scrollMode ? undefined : updateScrollHint}
      >
        <div ref={innerRef} className="qr-page-fit-inner">
          {blocks.map((block, bIdx) => (
            <div key={`${block.surah}-${bIdx}`}>
              {block.startsSurah && (
                <>
                  <div className="qr-surah-banner">{block.surahName}</div>
                  {block.surah !== 1 && block.surah !== 9 && (
                    <p className="qr-basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
                  )}
                </>
              )}
              <div className="qr-mushaf-text" style={scrollMode ? { fontSize } : undefined}>
                {block.ayahs.map((a) => {
                  const key = `${a.surah}:${a.n}`;
                  const isHl = highlightedAyah === key;
                  const isRevealed = revealedAyahs.has(key);
                  return (
                    <span
                      key={key}
                      className={`qr-ayah${isHl ? ' hl' : ''}${hifzMode ? ' hidden-hifz' : ''}${isRevealed ? ' revealed' : ''}`}
                      onPointerDown={(e) => {
                        const y = e.clientY;
                        longPressTimer.current = window.setTimeout(() => onAyahSelect(a, y), 420);
                      }}
                      onPointerUp={() => {
                        if (longPressTimer.current) { window.clearTimeout(longPressTimer.current); longPressTimer.current = null; }
                      }}
                      onPointerMove={() => {
                        if (longPressTimer.current) { window.clearTimeout(longPressTimer.current); longPressTimer.current = null; }
                      }}
                      onPointerCancel={() => {
                        if (longPressTimer.current) { window.clearTimeout(longPressTimer.current); longPressTimer.current = null; }
                      }}
                      onClick={(e) => {
                        if (hifzMode) {
                          e.stopPropagation();
                          onAyahSelect(a, e.clientY);
                        }
                      }}
                    >
                      {renderTajweedText(a.text, tajweed)}
                      {a.sajda && <span className="qr-sajda" title="موضع سجدة">۩</span>}
                      <span
                        className="qr-ayah-rosette"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAyahSelect(a, e.clientY);
                        }}
                      >
                        ﴿{num(a.n)}﴾
                      </span>{' '}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {hasMoreBelow && !scrollMode && (
        <button
          type="button"
          className="qr-scroll-down-hint"
          aria-label="مرر للأسفل لقراءة بقية الصفحة"
          onClick={(e) => {
            e.stopPropagation();
            const body = bodyRef.current;
            if (body) body.scrollBy({ top: Math.round(body.clientHeight * 0.65), behavior: 'smooth' });
          }}
        >
          <ChevronDown size={15} />
          <span>مرر للأسفل</span>
        </button>
      )}

      <div className="qr-page-foot">
        <span className="qr-page-num-pill">{num(data.page)}</span>
      </div>
      <div className="qr-gut" aria-hidden="true" />
      {showCornerHint && data.page < TOTAL_PAGES && (
        <span className="qr-top-corner-hint" aria-hidden="true" />
      )}
    </div>
  );
}

const IDLE_FRAME: WebGLCurlFrame = {
  active: false,
  dir: 1,
  progress: 0,
  cornerTilt: 0.35,
  speed: 0,
};

interface ActiveTurn {
  fromPage: number;
  toPage: number;
  dir: 1 | -1;
  mode: 'webgl' | 'slide';
  progress: number;
}

export function MushafReader({
  initialPage,
  initialAyah,
  onClose,
}: {
  initialPage: number;
  initialAyah?: number;
  onClose: () => void;
}) {
  const { settings, resolvedTheme, setLastRead, num } = useQuran();
  const [page, setPage] = useState(() => Math.max(1, Math.min(TOTAL_PAGES, initialPage)));
  const [pagesMap, setPagesMap] = useState<Record<number, MushafPageData>>(() => {
    const init: Record<number, MushafPageData> = {};
    for (const p of [initialPage, initialPage + 1, initialPage - 1]) {
      const hit = getCachedPageSync(p);
      if (hit) init[p] = hit;
    }
    return init;
  });
  const [loading, setLoading] = useState(!getCachedPageSync(initialPage));
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [hifzMode, setHifzMode] = useState(false);
  const [revealedAyahs, setRevealedAyahs] = useState<Set<string>>(new Set());
  const [playingAyah, setPlayingAyah] = useState<MushafAyah | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const pendingNextPageAutoPlayRef = useRef(false);
  const [selectedAyah, setSelectedAyah] = useState<{ ayah: MushafAyah; y: number } | null>(null);
  const [quickBookmarked, setQuickBookmarked] = useState(false);

  const webglSupported = useMemo(checkWebGLAvailable, []);
  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );
  const isScrollMode = settings.flipMode === 'scroll';
  const useWebGL = webglSupported && !reducedMotion && settings.flipMode === 'curl';

  const stageRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<HTMLDivElement | null>(null);
  const scrollFeedRef = useRef<HTMLDivElement | null>(null);
  const scrollChangingPageRef = useRef(false);
  const [scrollRange, setScrollRange] = useState<{ start: number; end: number }>(() => ({
    start: Math.max(1, initialPage - 1),
    end: Math.min(TOTAL_PAGES, initialPage + 2),
  }));
  const [bookSize, setBookSize] = useState<{ w: number; h: number }>({ w: 360, h: 580 });

  useEffect(() => {
    const el = bookRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const r = { width: el.offsetWidth, height: el.offsetHeight };
      if (r.width > 40 && r.height > 40) {
        setBookSize((prev) =>
          Math.abs(prev.w - r.width) < 1 && Math.abs(prev.h - r.height) < 1
            ? prev
            : { w: Math.round(r.width), h: Math.round(r.height) },
        );
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const frameRef = useRef<WebGLCurlFrame>({ ...IDLE_FRAME });
  const [turnState, setTurnState] = useState<ActiveTurn | null>(null);
  const [webglCanvases, setWebglCanvases] = useState<{
    front: HTMLCanvasElement | null;
    back: HTMLCanvasElement | null;
  }>({ front: null, back: null });

  const springRafRef = useRef<number | null>(null);
  const pageRef = useRef(page);
  pageRef.current = page;
  const pagesMapRef = useRef(pagesMap);
  pagesMapRef.current = pagesMap;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const themeRef = useRef(resolvedTheme);
  themeRef.current = resolvedTheme;
  const numRef = useRef(num);
  numRef.current = num;
  const bookSizeRef = useRef(bookSize);
  bookSizeRef.current = bookSize;
  const useWebGLRef = useRef(useWebGL);
  useWebGLRef.current = useWebGL;
  const selectedRef = useRef(selectedAyah);
  selectedRef.current = selectedAyah;
  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen;

  const cancelSpring = useCallback(() => {
    if (springRafRef.current !== null) {
      cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }
  }, []);

  const ensurePages = useCallback((nums: number[]) => {
    for (const p of nums) {
      if (p < 1 || p > TOTAL_PAGES) continue;
      const hit = getCachedPageSync(p);
      if (hit) {
        setPagesMap((prev) => (prev[p] === hit ? prev : { ...prev, [p]: hit }));
      } else {
        void loadMushafPage(p)
          .then((d) => setPagesMap((prev) => (prev[p] === d ? prev : { ...prev, [p]: d })))
          .catch(() => undefined);
      }
    }
  }, []);

  const fetchCurrent = useCallback((p: number) => {
    const cached = getCachedPageSync(p);
    if (cached) {
      setPagesMap((prev) => (prev[p] === cached ? prev : { ...prev, [p]: cached }));
      setLoading(false);
      setError('');
    } else {
      setLoading(true);
      setError('');
    }
    void loadMushafPage(p)
      .then((d) => {
        setPagesMap((prev) => (prev[p] === d ? prev : { ...prev, [p]: d }));
        setLoading(false);
        const first = d.ayahs[0];
        if (first) {
          setLastRead({ surah: first.surah, page: p, ayah: p === initialPage && initialAyah ? initialAyah : first.n });
        }
      })
      .catch((e) => {
        setError((e as Error).message || 'تعذّر تحميل الصفحة');
        setLoading(false);
      });
    ensurePages([p + 1, p - 1, p + 2]);
    preloadAdjacentPages(p);
  }, [ensurePages, initialAyah, initialPage, setLastRead]);

  useEffect(() => {
    fetchCurrent(page);
    setRevealedAyahs((prev) => (prev.size === 0 ? prev : new Set()));
  }, [page, fetchCurrent]);

  // Continuous vertical scroll mode: keep page window loaded and jump when page changes externally
  useEffect(() => {
    if (!isScrollMode) return;
    if (scrollChangingPageRef.current) {
      scrollChangingPageRef.current = false;
      return;
    }
    setScrollRange((prev) => {
      if (page >= prev.start && page <= prev.end) return prev;
      return {
        start: Math.max(1, page - 1),
        end: Math.min(TOTAL_PAGES, page + 2),
      };
    });
    requestAnimationFrame(() => {
      const feed = scrollFeedRef.current;
      const target = feed?.querySelector<HTMLElement>(`[data-scroll-page="${page}"]`);
      if (target) target.scrollIntoView({ block: 'start' });
    });
  }, [isScrollMode, page]);

  useEffect(() => {
    if (!isScrollMode) return;
    const nums: number[] = [];
    for (let p = scrollRange.start; p <= scrollRange.end; p++) nums.push(p);
    ensurePages(nums);
  }, [isScrollMode, scrollRange.start, scrollRange.end, ensurePages]);

  // Pre-warm full-DPR (up to 3x Retina) auto-fitted Canvas textures in idle time
  useEffect(() => {
    if (!useWebGL) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    prewarmPageCanvases(
      [pagesMap[page], pagesMap[page + 1], pagesMap[page - 1]],
      {
        width: bookSize.w,
        height: bookSize.h,
        dpr,
        theme: resolvedTheme,
        fontSize: settings.fontSize,
        fontFamily: getQuranFont(settings.fontFamily).canvasFamily,
        tajweed: settings.tajweed,
        num,
      },
    );
  }, [useWebGL, page, pagesMap, bookSize.w, bookSize.h, resolvedTheme, settings.fontSize, settings.fontFamily, settings.tajweed, num]);

  // Wake Lock API
  useEffect(() => {
    if (!settings.wakeLock || !('wakeLock' in navigator)) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    const lockApi = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    void lockApi?.request('screen').then((s) => { sentinel = s; }).catch(() => undefined);
    return () => { void sentinel?.release().catch(() => undefined); };
  }, [settings.wakeLock]);

  const prepareTurnTextures = useCallback((currPage: number, dir: 1 | -1) => {
    const targetPage = currPage + dir;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const sz = bookSizeRef.current;
    const baseOpts = {
      width: sz.w,
      height: sz.h,
      dpr,
      theme: themeRef.current,
      fontSize: settingsRef.current.fontSize,
      fontFamily: getQuranFont(settingsRef.current.fontFamily).canvasFamily,
      tajweed: settingsRef.current.tajweed,
      num: numRef.current,
    };
    const currData = pagesMapRef.current[currPage] ?? getCachedPageSync(currPage);
    const nextData = pagesMapRef.current[targetPage] ?? getCachedPageSync(targetPage);

    const front = renderMushafPageCanvas(currData, baseOpts);
    const back = renderMushafPageCanvas(nextData, baseOpts);
    setWebglCanvases({ front, back });
  }, []);

  // Calm, dignified critically-damped paper spring — commits atomically with ZERO post-flip jitter!
  const runSpringTo = useCallback((
    fromPage: number,
    toPage: number,
    dir: 1 | -1,
    mode: 'webgl' | 'slide',
    target: 0 | 1,
    initialVelocityProgressPerSec: number,
  ) => {
    cancelSpring();
    const speedMul = Math.max(0.4, Math.min(2.0, settingsRef.current.flipSpeed ?? 1));
    const omega = 5.8 * speedMul;
    const stiffness = omega * omega;
    const damping = 2 * omega * 1.06;

    let pos = frameRef.current.progress;
    const maxInitVel = 1.45 * speedMul;
    let vel = Math.max(-maxInitVel, Math.min(maxInitVel, initialVelocityProgressPerSec * 0.42));
    let lastT = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;

      const force = -stiffness * (pos - target) - damping * vel;
      vel += force * dt;
      pos += vel * dt;

      const clampedPos = Math.max(0, Math.min(1, pos));
      frameRef.current.progress = clampedPos;
      frameRef.current.speed = Math.min(1.2, Math.abs(vel) * 0.35);

      if (mode === 'slide') {
        setTurnState({ fromPage, toPage, dir, mode: 'slide', progress: clampedPos });
      }

      // Finish cleanly the moment the curled leaf clears the edge (pos >= 0.985) so there is NO delayed tail!
      const done = target === 1
        ? pos >= 0.985 || (Math.abs(pos - 1) < 0.012 && Math.abs(vel) < 0.04)
        : pos <= 0.004 && Math.abs(vel) < 0.03;

      if (!done) {
        springRafRef.current = requestAnimationFrame(tick);
      } else {
        springRafRef.current = null;
        frameRef.current = { ...IDLE_FRAME };
        // Atomic React 18 batch: `page` updates and `turnState` clears in the EXACT SAME frame!
        if (target === 1) {
          setPage(toPage);
        }
        setTurnState(null);
      }
    };

    springRafRef.current = requestAnimationFrame(tick);
  }, [cancelSpring]);

  // Programmatic flip (side arrows / keyboard)
  const flipTo = useCallback((dir: 1 | -1) => {
    const curr = pageRef.current;
    const next = curr + dir;
    if (next < 1 || next > TOTAL_PAGES || springRafRef.current !== null) return;

    const speedMul = Math.max(0.4, Math.min(2.0, settingsRef.current.flipSpeed ?? 1));
    ensurePages([next, next + 1]);
    if (settingsRef.current.flipSound) {
      playPageFlipSound(settingsRef.current.flipSoundStyle ?? 'soft', speedMul);
    }

    if (settingsRef.current.flipMode === 'scroll' || reducedMotion) {
      setPage(next);
      return;
    }

    const mode: 'webgl' | 'slide' = useWebGLRef.current ? 'webgl' : 'slide';
    if (mode === 'webgl') {
      prepareTurnTextures(curr, dir);
    }
    frameRef.current = {
      active: true,
      dir,
      progress: 0.01,
      cornerTilt: 0.45,
      speed: 0.35 * speedMul,
    };
    setTurnState({ fromPage: curr, toPage: next, dir, mode, progress: 0.01 });
    runSpringTo(curr, next, dir, mode, 1, 0.75 * speedMul);
  }, [ensurePages, prepareTurnTextures, reducedMotion, runSpringTo]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (menuOpenRef.current) {
        if (e.key === 'Escape') setMenuOpen(false);
        return;
      }
      if (e.key === 'ArrowLeft') { e.preventDefault(); flipTo(1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); flipTo(-1); }
      else if (e.key === 'Escape') { onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flipTo, onClose]);

  // Real-time Pointer Tracking
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const drag = {
      down: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastTime: 0,
      vxPxPerMs: 0,
      width: 360,
      height: 580,
      top: 0,
      cornerTilt: 0.35,
      locked: 'none' as 'none' | 'horizontal' | 'vertical',
      dir: 1 as 1 | -1,
      fromPage: 1,
      preparedDir: 0 as 0 | 1 | -1,
    };

    const startGesture = (clientX: number, clientY: number) => {
      if (
        settingsRef.current.flipMode === 'scroll'
        || selectedRef.current
        || menuOpenRef.current
        || springRafRef.current !== null
      ) return;
      warmPageAudio();
      const rect = bookRef.current?.getBoundingClientRect();
      drag.down = true;
      drag.startX = clientX;
      drag.startY = clientY;
      drag.lastX = clientX;
      drag.lastTime = performance.now();
      drag.vxPxPerMs = 0;
      drag.width = rect?.width || window.innerWidth;
      drag.height = rect?.height || window.innerHeight;
      drag.top = rect?.top || 0;
      drag.locked = 'none';
      drag.fromPage = pageRef.current;
      drag.preparedDir = 0;

      const relY = Math.max(0, Math.min(1, (clientY - drag.top) / drag.height));
      drag.cornerTilt = Math.max(-0.9, Math.min(0.95, (0.58 - relY) * 1.7));
    };

    const moveGesture = (clientX: number, clientY: number, prevent?: () => void) => {
      if (!drag.down) return;
      const dx = clientX - drag.startX;
      const dy = clientY - drag.startY;

      if (drag.locked === 'none') {
        if (Math.abs(dx) > 6) {
          drag.locked = 'horizontal';
          drag.dir = dx >= 0 ? 1 : -1;
        } else if (Math.abs(dy) > 18) {
          drag.locked = 'vertical';
          return;
        } else {
          return;
        }
      }
      if (drag.locked !== 'horizontal') return;
      prevent?.();

      const curr = drag.fromPage;
      const dir: 1 | -1 = dx >= 0 ? 1 : -1;
      drag.dir = dir;
      const targetPage = curr + dir;
      if (targetPage < 1 || targetPage > TOTAL_PAGES) return;

      const mode: 'webgl' | 'slide' = useWebGLRef.current ? 'webgl' : 'slide';
      if (drag.preparedDir !== dir) {
        drag.preparedDir = dir;
        ensurePages([targetPage]);
        if (mode === 'webgl') {
          prepareTurnTextures(curr, dir);
        }
        setTurnState({ fromPage: curr, toPage: targetPage, dir, mode, progress: 0.005 });
      }

      const now = performance.now();
      const dt = Math.max(4, now - drag.lastTime);
      const instVx = (clientX - drag.lastX) / dt;
      drag.vxPxPerMs = drag.vxPxPerMs * 0.65 + instVx * 0.35;
      drag.lastX = clientX;
      drag.lastTime = now;

      const liveRelY = Math.max(0, Math.min(1, (clientY - drag.top) / drag.height));
      const liveTilt = Math.max(-0.9, Math.min(0.95, (0.55 - liveRelY) * 1.65));
      drag.cornerTilt = drag.cornerTilt * 0.78 + liveTilt * 0.22;

      const progress = Math.max(0.005, Math.min(0.97, Math.abs(dx) / (drag.width * 0.94)));
      const normSpeed = Math.min(1.2, Math.abs(drag.vxPxPerMs) * 0.7);

      frameRef.current = {
        active: true,
        dir,
        progress,
        cornerTilt: drag.cornerTilt,
        speed: normSpeed,
      };

      if (mode === 'slide') {
        setTurnState({ fromPage: curr, toPage: targetPage, dir, mode: 'slide', progress });
      }
    };

    const endGesture = () => {
      if (!drag.down) return;
      drag.down = false;
      if (drag.locked !== 'horizontal' || drag.preparedDir === 0) return;

      const curr = drag.fromPage;
      const dir = drag.dir;
      const next = curr + dir;
      const mode: 'webgl' | 'slide' = useWebGLRef.current ? 'webgl' : 'slide';
      const p = frameRef.current.progress;
      const signedVx = dir === 1 ? drag.vxPxPerMs : -drag.vxPxPerMs;
      const progressVelPerSec = (signedVx * 1000) / Math.max(240, drag.width);
      const speedMul = Math.max(0.4, Math.min(2.0, settingsRef.current.flipSpeed ?? 1));

      const shouldCommit = next >= 1 && next <= TOTAL_PAGES
        && (p > 0.24 || (signedVx > 0.32 && p > 0.05))
        && signedVx > -0.45;

      if (shouldCommit) {
        if (settingsRef.current.flipSound) {
          playPageFlipSound(settingsRef.current.flipSoundStyle ?? 'soft', speedMul);
        }
        runSpringTo(curr, next, dir, mode, 1, Math.max(0.35 * speedMul, progressVelPerSec));
      } else {
        runSpringTo(curr, next, dir, mode, 0, Math.min(-0.3 * speedMul, progressVelPerSec));
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      startGesture(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      moveGesture(e.touches[0].clientX, e.touches[0].clientY, () => e.preventDefault());
    };
    const onTouchEnd = () => endGesture();

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      startGesture(e.clientX, e.clientY);
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!drag.down) return;
      moveGesture(e.clientX, e.clientY, () => e.preventDefault());
    };
    const onMouseUp = () => endGesture();

    stage.addEventListener('touchstart', onTouchStart, { passive: true });
    stage.addEventListener('touchmove', onTouchMove, { passive: false });
    stage.addEventListener('touchend', onTouchEnd, { passive: true });
    stage.addEventListener('touchcancel', onTouchEnd, { passive: true });
    stage.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      cancelSpring();
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', onTouchEnd);
      stage.removeEventListener('touchcancel', onTouchEnd);
      stage.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [cancelSpring, ensurePages, prepareTurnTextures, runSpringTo]);

  const quickBookmarkPage = async () => {
    const first = pagesMap[page]?.ayahs[0];
    if (!first) return;
    const id = `${first.surah}:${first.n}`;
    const entry: StoredBookmark = {
      id,
      surah: first.surah,
      ayah: first.n,
      page,
      color: '#B8963E',
      label: 'علامة صفحة',
      note: `صفحة ${page} · ${first.surahName}`,
      createdAt: Date.now(),
    };
    await idbSet('bookmarks', id, entry);
    setQuickBookmarked(true);
    setTimeout(() => setQuickBookmarked(false), 1500);
  };

  const handleAyahSelect = (ayah: MushafAyah, y: number) => {
    if (hifzMode) {
      const key = `${ayah.surah}:${ayah.n}`;
      setRevealedAyahs((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    } else {
      setSelectedAyah({ ayah, y });
    }
  };

  const activeReciter = getReciterById(settings.reciterId);

  const stopAudio = useCallback(() => {
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.removeAttribute('src');
      a.load();
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    pendingNextPageAutoPlayRef.current = false;
    setIsAudioPlaying(false);
    setAudioLoading(false);
    setPlayingAyah(null);
  }, []);

  const playAyah = useCallback(async (ayah: MushafAyah) => {
    const a = audioRef.current;
    if (!a) return;
    setPlayingAyah(ayah);
    setAudioLoading(true);
    const reciterId = settingsRef.current.reciterId;
    const key = ayahAudioKey(reciterId, ayah.global);
    const url = getAyahAudioUrl(reciterId, ayah.global);

    try {
      let src = url;
      const cachedBlob = await idbGet<Blob>('audio', key).catch(() => undefined);
      if (cachedBlob) {
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        const objUrl = URL.createObjectURL(cachedBlob);
        objectUrlRef.current = objUrl;
        src = objUrl;
      } else {
        // Fetch and cache in IndexedDB for future offline playback
        void fetch(url)
          .then((r) => (r.ok ? r.blob() : null))
          .then((b) => { if (b) void idbSet('audio', key, b); })
          .catch(() => undefined);
      }

      a.src = src;
      a.playbackRate = settingsRef.current.playbackRate || 1;
      await a.play();
      setIsAudioPlaying(true);
      setAudioLoading(false);
    } catch {
      setAudioLoading(false);
      setIsAudioPlaying(false);
    }
  }, []);

  const toggleAudioPlayPause = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    if (playingAyah) {
      if (isAudioPlaying) {
        a.pause();
        setIsAudioPlaying(false);
      } else {
        void a.play().then(() => setIsAudioPlaying(true)).catch(() => undefined);
      }
      return;
    }
    const first = pagesMapRef.current[pageRef.current]?.ayahs[0];
    if (first) void playAyah(first);
  }, [isAudioPlaying, playAyah, playingAyah]);

  const stepAudioAyah = useCallback((delta: 1 | -1) => {
    const currPageData = pagesMapRef.current[pageRef.current];
    if (!currPageData || currPageData.ayahs.length === 0) return;
    if (!playingAyah) {
      void playAyah(currPageData.ayahs[0]);
      return;
    }
    const idx = currPageData.ayahs.findIndex(
      (x) => x.surah === playingAyah.surah && x.n === playingAyah.n,
    );
    if (idx !== -1) {
      const target = currPageData.ayahs[idx + delta];
      if (target) {
        void playAyah(target);
        return;
      }
    }
    const nextPageNum = pageRef.current + delta;
    if (nextPageNum >= 1 && nextPageNum <= TOTAL_PAGES) {
      pendingNextPageAutoPlayRef.current = true;
      setPage(nextPageNum);
    } else if (delta === 1) {
      stopAudio();
    }
  }, [playAyah, playingAyah, stopAudio]);

  // If page advanced automatically during recitation, play its first ayah once loaded
  useEffect(() => {
    if (!pendingNextPageAutoPlayRef.current) return;
    const pData = pagesMap[page];
    if (pData && pData.ayahs.length > 0) {
      pendingNextPageAutoPlayRef.current = false;
      void playAyah(pData.ayahs[0]);
    }
  }, [page, pagesMap, playAyah]);

  // Scroll the highlighted ayah into view when reciting in scroll/overflow modes
  useEffect(() => {
    if (!playingAyah) return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>('.qr-ayah.hl');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [playingAyah]);

  useEffect(() => () => stopAudio(), [stopAudio]);

  const surahMeta = surahForPage(page);
  const juzMeta = juzForPage(page);
  const fitTrigger = `${bookSize.w}x${bookSize.h}:${settings.fontFamily}`;

  // Numerically sorted active sheet keys so React NEVER moves, unmounts, or remounts the winning page DOM!
  const activeSheetPages = turnState
    ? [turnState.fromPage, turnState.toPage].sort((a, b) => a - b)
    : [page];

  const webglActive = Boolean(turnState && turnState.mode === 'webgl');

  return (
    <div className="q-root qr-fullscreen" dir="rtl" data-q-theme={resolvedTheme} data-q-font={settings.fontFamily}>
      {/* Clean Top Header Bar with 3-Dots Options Button */}
      <header className="qr-topbar">
        <QIconButton onClick={onClose} aria-label="العودة إلى الفهرس">
          <ArrowRight size={22} />
        </QIconButton>

        <div className="qr-top-meta">
          <strong>سورة {surahMeta.name}</strong>
          <small>{juzMeta.name} · صفحة {num(page)} من {num(TOTAL_PAGES)}</small>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <QIconButton
            active={isAudioPlaying || audioLoading}
            onClick={toggleAudioPlayPause}
            aria-label={isAudioPlaying ? 'إيقاف التلاوة مؤقتاً' : 'تشغيل التلاوة'}
          >
            {audioLoading
              ? <LoaderCircle size={18} className="qr-spin" />
              : isAudioPlaying
                ? <Pause size={18} />
                : <Play size={18} />}
          </QIconButton>
          <QIconButton
            active={quickBookmarked}
            onClick={() => void quickBookmarkPage()}
            aria-label="حفظ علامة لهذه الصفحة"
          >
            <Bookmark size={19} fill={quickBookmarked ? 'currentColor' : 'none'} />
          </QIconButton>
          <QIconButton
            active={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="خيارات وإعدادات القراءة"
          >
            <MoreVertical size={20} />
          </QIconButton>
        </div>
      </header>

      {/* Main Stage — Full-height Mushaf sheet (cluttered bottom footer removed!) */}
      <main ref={stageRef} className="qr-stage">
        {!isScrollMode && page > 1 && (
          <button
            type="button"
            className="qr-edge-btn prev"
            onClick={(e) => { e.stopPropagation(); flipTo(-1); }}
            aria-label="الصفحة السابقة"
          >
            <ChevronRight size={22} />
          </button>
        )}
        {!isScrollMode && page < TOTAL_PAGES && (
          <button
            type="button"
            className="qr-edge-btn next"
            onClick={(e) => { e.stopPropagation(); flipTo(1); }}
            aria-label="الصفحة التالية"
          >
            <ChevronLeft size={22} />
          </button>
        )}

        {isScrollMode ? (
          <div
            ref={scrollFeedRef}
            className="qr-vertical-feed"
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.scrollTop + el.clientHeight >= el.scrollHeight - 700 && scrollRange.end < TOTAL_PAGES) {
                setScrollRange((prev) => ({
                  ...prev,
                  end: Math.min(TOTAL_PAGES, prev.end + 3),
                }));
              }
              const cards = el.querySelectorAll<HTMLElement>('[data-scroll-page]');
              const midY = el.getBoundingClientRect().top + el.clientHeight * 0.35;
              let bestPage = page;
              let bestDist = Infinity;
              cards.forEach((c) => {
                const r = c.getBoundingClientRect();
                const dist = Math.abs(r.top - midY);
                if (dist < bestDist) {
                  bestDist = dist;
                  bestPage = Number(c.dataset.scrollPage) || bestPage;
                }
              });
              if (bestPage !== page) {
                scrollChangingPageRef.current = true;
                setPage(bestPage);
              }
            }}
          >
            {scrollRange.start > 1 && (
              <button
                type="button"
                className="qr-scroll-load-prev"
                onClick={() => {
                  const prevStart = Math.max(1, scrollRange.start - 3);
                  setScrollRange((prev) => ({ ...prev, start: prevStart }));
                }}
              >
                عرض الصفحات السابقة ({num(scrollRange.start - 1)})
              </button>
            )}
            {Array.from(
              { length: scrollRange.end - scrollRange.start + 1 },
              (_, idx) => scrollRange.start + idx,
            ).map((slotPage) => (
              <div key={slotPage} data-scroll-page={slotPage} className="qr-scroll-page-card">
                <MushafPageSheet
                  data={pagesMap[slotPage]}
                  loading={!pagesMap[slotPage]}
                  error={slotPage === page ? error : ''}
                  onRetry={() => fetchCurrent(slotPage)}
                  fontSize={settings.fontSize}
                  scrollMode
                  fitTrigger={fitTrigger}
                  tajweed={settings.tajweed}
                  hifzMode={hifzMode}
                  revealedAyahs={revealedAyahs}
                  highlightedAyah={
                    playingAyah
                      ? `${playingAyah.surah}:${playingAyah.n}`
                      : slotPage === page && selectedAyah
                        ? `${selectedAyah.ayah.surah}:${selectedAyah.ayah.n}`
                        : null
                  }
                  showCornerHint={false}
                  num={num}
                  onAyahSelect={handleAyahSelect}
                />
              </div>
            ))}
          </div>
        ) : (
        <div ref={bookRef} className="qr-book">
          {activeSheetPages.map((slotPage) => {
            const isOutgoing = turnState !== null && slotPage === turnState.fromPage;
            const isIncoming = turnState !== null && slotPage === turnState.toPage;
            const hiddenUnderWebGL = isOutgoing && turnState?.mode === 'webgl';
            const slideStyle = isOutgoing && turnState?.mode === 'slide'
              ? `translateX(${(turnState.dir * turnState.progress * 102).toFixed(2)}%)`
              : undefined;

            return (
              <div
                key={slotPage}
                className="qr-sheet-slot"
                style={{
                  zIndex: isOutgoing ? 6 : isIncoming ? 4 : 5,
                  opacity: hiddenUnderWebGL ? 0 : 1,
                  transform: slideStyle,
                  pointerEvents: turnState ? 'none' : undefined,
                }}
              >
                <MushafPageSheet
                  data={pagesMap[slotPage]}
                  loading={slotPage === page && loading && !pagesMap[slotPage]}
                  error={slotPage === page ? error : ''}
                  onRetry={() => fetchCurrent(slotPage)}
                  fontSize={settings.fontSize}
                  scrollMode={isScrollMode}
                  fitTrigger={fitTrigger}
                  tajweed={settings.tajweed}
                  hifzMode={hifzMode}
                  revealedAyahs={revealedAyahs}
                  highlightedAyah={
                    playingAyah
                      ? `${playingAyah.surah}:${playingAyah.n}`
                      : slotPage === page && selectedAyah
                        ? `${selectedAyah.ayah.surah}:${selectedAyah.ayah.n}`
                        : null
                  }
                  showCornerHint={useWebGL}
                  num={num}
                  onAyahSelect={handleAyahSelect}
                />
              </div>
            );
          })}

          {useWebGL && (
            <Suspense fallback={null}>
              <LazyWebGLPageCurl
                width={bookSize.w}
                height={bookSize.h}
                frontCanvas={webglCanvases.front}
                backCanvas={webglCanvases.back}
                frameRef={frameRef}
                visible={webglActive}
              />
            </Suspense>
          )}
        </div>
        )}
      </main>

      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => stepAudioAyah(1)}
        onPause={() => setIsAudioPlaying(false)}
        onPlay={() => setIsAudioPlaying(true)}
      />

      {playingAyah && (
        <div className="qr-audio-mini" role="region" aria-label="مشغل التلاوة">
          <div className="qr-audio-mini-info">
            <strong>{activeReciter.name}</strong>
            <small>{playingAyah.surahName} · الآية {num(playingAyah.n)}</small>
          </div>
          <div className="qr-audio-mini-controls">
            <button type="button" onClick={() => stepAudioAyah(-1)} aria-label="الآية السابقة">
              <ChevronRight size={17} />
            </button>
            <button
              type="button"
              className="primary"
              onClick={toggleAudioPlayPause}
              aria-label={isAudioPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            >
              {audioLoading
                ? <LoaderCircle size={16} className="qr-spin" />
                : isAudioPlaying
                  ? <Pause size={16} />
                  : <Play size={16} />}
            </button>
            <button type="button" onClick={() => stepAudioAyah(1)} aria-label="الآية التالية">
              <ChevronLeft size={17} />
            </button>
            <button type="button" onClick={stopAudio} aria-label="إغلاق المشغل">
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* 3-Dots Comprehensive Reader Options Sheet */}
      <ReaderOptionsSheet
        open={menuOpen}
        page={page}
        hifzMode={hifzMode}
        onChangePage={(nextPage) => setPage(nextPage)}
        onToggleHifz={() => setHifzMode((v) => !v)}
        onClose={() => setMenuOpen(false)}
      />

      {selectedAyah && (
        <AyahContextMenu
          ayah={selectedAyah.ayah}
          page={page}
          anchorY={selectedAyah.y}
          onPlayAyah={(a) => void playAyah(a)}
          onClose={() => setSelectedAyah(null)}
        />
      )}
    </div>
  );
}

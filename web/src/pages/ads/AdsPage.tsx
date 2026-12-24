import { pageScale } from '../../pageScale';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, Bell, ChevronLeft, ChevronRight, Flame, Heart, Megaphone, MoreHorizontal,
  Pencil, Plus, Search, Share2, Star, Trash2,
} from 'lucide-react';
import type { Me } from '../../api';
import { PhonePageTitle } from '../../components/PhonePageTitle';
import { dateText, kindLabel, loadAds, loadFavs, picture, saveAds, saveFavs, type Ad } from './adsStore';
import { AdDetails, AdEditor } from './AdDialogs';
import { ImpactNumbers } from './ImpactNumbers';
import { WorksCarousel } from './WorksCarousel';
import { WorksTable } from './WorksTable';
import '../../styles/pages/ads.css';

// The picture and its sheet load only when someone shares.
const AdShareSheet = lazy(() => import('./AdShareSheet'));

const WEEK = 7 * 86_400_000;
const INTERVAL_MS = 6000;

// These stand in «أعمال المؤسسة» and its register below the large slide.
const isWork = (a: Ad) => a.kind === 'distribution' || a.kind === 'charity';

type View = 'all' | 'favs' | 'new';

/** الإعلانات: the foundation's charity work, distributions, campaigns and news, laid out like the
 *  approved glass picture: a large featured slide, then its figures and the foundation's work. Kept in this browser, per foundation. */
export function AdsPage({ me }: { me: Me }) {
  const isAdmin = me.role === 'admin';
  const [ads, setAds] = useState<Ad[]>(() => loadAds(me.foundation_id));
  const [favs, setFavs] = useState<Set<string>>(loadFavs);
  const [view, setView] = useState<View>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Ad | null>(null);
  const [editing, setEditing] = useState<Ad | 'new' | null>(null);
  const [menu, setMenu] = useState<{ ad: Ad; top: number; left: number } | null>(null);
  const [notice, setNotice] = useState('');

  const commit = (next: Ad[]) => {
    setAds(next);
    if (!saveAds(me.foundation_id, next)) setNotice('امتلأت ذاكرة المتصفح؛ جرّب صورة أصغر أو احذف إعلاناً قديماً.');
  };
  const toggleFav = (id: string) => {
    const next = new Set(favs);
    if (next.has(id)) next.delete(id); else next.add(id);
    setFavs(next);
    saveFavs(next);
  };
  const [sharing, setSharing] = useState<Ad | null>(null);
  const share = (ad: Ad) => setSharing(ad);

  const sorted = useMemo(() => [...ads].sort((a, b) => b.createdAt - a.createdAt), [ads]);
  const fresh = sorted.filter((a) => Date.now() - a.createdAt < WEEK);
  const shown = useMemo(() => {
    const q = query.trim();
    return sorted.filter((a) =>
      (view !== 'favs' || favs.has(a.id))
      && (view !== 'new' || Date.now() - a.createdAt < WEEK)
      && (!q || [a.title, a.body, a.place, a.tag, kindLabel(a.kind)].some((t) => t.includes(q))));
  }, [sorted, view, favs, query]);

  const slides = useMemo(() => {
    // Campaigns and news have no other place on the page, so they follow the featured ones here.
    const f = [...shown.filter((a) => a.featured), ...shown.filter((a) => !a.featured && !isWork(a))];
    return (f.length ? f : shown).slice(0, 8);
  }, [shown]);
  const [[index, dir], setSlide] = useState<[number, number]>([0, 1]);
  const [paused, setPaused] = useState(false);
  const safe = index < slides.length ? index : 0;
  const hero = slides[safe];
  useEffect(() => {
    if (paused || open || editing || menu || sharing || slides.length < 2) return undefined;
    const t = window.setTimeout(() => setSlide(([i]) => [(i + 1) % slides.length, 1]), INTERVAL_MS);
    return () => window.clearTimeout(t);
  }, [paused, open, editing, menu, sharing, slides.length, safe]);
  const heroTouch = useRef<number | null>(null);
  const step = (d: number) => setSlide(([i]) => [(i + d + slides.length) % slides.length, d]);

  const works = shown.filter(isWork);

  const openMenu = (ad: Ad, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const w = 200;
    const scale = pageScale();
    setMenu({ ad, top: r.bottom / scale + 6, left: Math.max(8, Math.min(r.left / scale, window.innerWidth / scale - w - 8)) });
  };

  const save = (ad: Ad) => {
    const exists = ads.some((a) => a.id === ad.id);
    commit(exists ? ads.map((a) => (a.id === ad.id ? ad : a)) : [ad, ...ads]);
    setEditing(null);
    setOpen(null);
    if (!exists) { setView('all'); setQuery(''); setSlide([0, 1]); }
  };
  const remove = (id: string) => {
    commit(ads.filter((a) => a.id !== id));
    setEditing(null);
    setOpen(null);
  };

  const resetFilters = () => { setView('all'); setQuery(''); };

  return (
    <div dir="rtl" className="ads-root -mx-[14px] -my-3 min-h-[calc(100dvh-56px)] px-4 py-5 md:-mx-[18px] md:px-7 md:py-7">
      <PhonePageTitle icon={<Megaphone />} title="الإعلانات" />
      <div className="ads-desk">

        <div className="ads-board ads-glass">
          <label className="ads-search">
            <Search size={19} aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن إعلان" aria-label="ابحث عن إعلان" />
          </label>

          <div className="ads-bar">
            <div className="ads-tools">
              <button type="button" className={`ads-tool${view === 'favs' ? ' on' : ''}`} onClick={() => setView(view === 'favs' ? 'all' : 'favs')}
                aria-label="المفضلة" aria-pressed={view === 'favs'} title="المفضلة"><Heart size={19} /></button>
              {isAdmin && <button type="button" className="ads-tool" onClick={() => setEditing('new')} aria-label="نشر إعلان" title="نشر إعلان"><Plus size={20} /></button>}
            </div>
            <button type="button" className={`ads-bell${view === 'new' ? ' on' : ''}`} onClick={() => setView(view === 'new' ? 'all' : 'new')}
              aria-label={`الجديد هذا الأسبوع: ${fresh.length}`} title="الجديد هذا الأسبوع">
              <Bell size={19} aria-hidden />{fresh.length > 0 && <i aria-hidden />}
            </button>
            <div className="ads-who">
              <span className="ads-av" aria-hidden>{me.foundation_name.trim().charAt(0)}</span>
              <div><b>{me.foundation_name}</b><small>{me.full_name}</small></div>
            </div>
          </div>

          {notice && <p className="ads-notice" role="alert" onClick={() => setNotice('')}>{notice}</p>}

          <div className="ads-main">
            {hero ? (
              <section className="ads-hero" aria-roledescription="شرائح" aria-label="الإعلانات المميّزة"
                onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}
                onTouchStart={(e) => { heroTouch.current = e.touches[0].clientX; }}
                onTouchEnd={(e) => {
                  if (heroTouch.current == null) return;
                  const dx = e.changedTouches[0].clientX - heroTouch.current;
                  heroTouch.current = null;
                  // Right to left: a swipe to the right brings the next announcement.
                  if (Math.abs(dx) > 40 && slides.length > 1) step(dx > 0 ? 1 : -1);
                }}>
                <div key={hero.id} className={`ads-hero-slide ${dir >= 0 ? 'fwd' : 'back'}`} style={picture(hero.image)}>
                  <div className="ads-hero-flag"><Flame size={14} aria-hidden />{hero.featured ? 'إعلان مميّز' : 'الأحدث'}</div>
                  <h2 className="ads-hero-title">{hero.title}</h2>
                  <div className="ads-hero-info">
                    <div><span className="ads-tag">{kindLabel(hero.kind)}</span>{hero.tag && <span className="ads-tag">{hero.tag}</span>}</div>
                    {hero.body && <p>{hero.body}</p>}
                    {(hero.place || hero.date) && <p className="ads-hero-meta">{[hero.place, dateText(hero.date)].filter(Boolean).join(' · ')}</p>}
                    <div className="ads-hero-acts">
                      <button type="button" className="ads-btn white" onClick={() => setOpen(hero)}><ArrowLeft size={17} aria-hidden />التفاصيل</button>
                      <button type="button" className="ads-btn line ads-share" onClick={() => share(hero)} aria-label="مشاركة"><Share2 size={17} aria-hidden /><span>مشاركة</span></button>
                      <button type="button" className="ads-btn line round" onClick={(e) => openMenu(hero, e.currentTarget)} aria-label="خيارات الإعلان"><MoreHorizontal size={18} /></button>
                    </div>
                  </div>
                  <span className="ads-hero-mark">{me.foundation_name}</span>
                </div>
                {slides.length > 1 && (
                  <>
                    <div className="ads-hero-nav">
                      <button type="button" onClick={() => step(-1)} aria-label="السابق"><ChevronRight size={18} /></button>
                      <button type="button" onClick={() => step(1)} aria-label="التالي"><ChevronLeft size={18} /></button>
                    </div>
                    <div className="ads-hero-dots" aria-hidden>{slides.map((s, i) => <i key={s.id} className={i === safe ? 'on' : ''} />)}</div>
                  </>
                )}
              </section>
            ) : (
              <div className="ads-empty ads-glass">
                <Megaphone size={30} aria-hidden />
                <p>{ads.length === 0 ? 'لا توجد إعلانات بعد.' : 'لا توجد إعلانات تطابق هذا البحث.'}</p>
                {ads.length === 0 && isAdmin
                  ? <button type="button" className="ads-btn white" onClick={() => setEditing('new')}><Plus size={16} aria-hidden />نشر أول إعلان</button>
                  : <button type="button" className="ads-btn line" onClick={resetFilters}>عرض كل الإعلانات</button>}
              </div>
            )}


          </div>

          <ImpactNumbers isAdmin={isAdmin} />
          <WorksCarousel works={works} onOpen={setOpen} paused={Boolean(open || editing || menu || sharing)} />
          <WorksTable works={works} onOpen={setOpen} />
        </div>
      </div>

      {menu && (
        <AdMenu at={menu} isAdmin={isAdmin} fav={favs.has(menu.ad.id)} onClose={() => setMenu(null)}
          onEdit={() => setEditing(menu.ad)}
          onFeature={() => commit(ads.map((a) => (a.id === menu.ad.id ? { ...a, featured: !a.featured } : a)))}
          onFav={() => toggleFav(menu.ad.id)}
          onShare={() => share(menu.ad)}
          onDelete={() => { if (window.confirm(`حذف إعلان «${menu.ad.title}»؟`)) remove(menu.ad.id); }} />
      )}
      {open && (
        <AdDetails ad={open} foundation={me.foundation_name} isAdmin={isAdmin} fav={favs.has(open.id)} onFav={() => toggleFav(open.id)} onClose={() => setOpen(null)}
          onShare={() => share(open)} onEdit={() => { setEditing(open); setOpen(null); }} />
      )}
      {sharing && <Suspense fallback={null}><AdShareSheet ad={sharing} foundation={me.foundation_name} onClose={() => setSharing(null)} /></Suspense>}
      {editing && (
        <AdEditor ad={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSave={save} onDelete={remove} />
      )}
    </div>
  );
}

function AdMenu({ at, isAdmin, fav, onClose, onEdit, onFeature, onFav, onShare, onDelete }: {
  at: { ad: Ad; top: number; left: number }; isAdmin: boolean; fav: boolean; onClose: () => void;
  onEdit: () => void; onFeature: () => void; onFav: () => void; onShare: () => void; onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', onClose, { passive: true, capture: true });
    window.addEventListener('resize', onClose);
    ref.current?.querySelector('button')?.focus();
    return () => {
      document.removeEventListener('pointerdown', out);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', onClose, { capture: true });
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);
  const act = (fn: () => void) => () => { onClose(); fn(); };
  return createPortal(
    <div ref={ref} className="ads-menu" dir="rtl" role="menu" style={{ top: at.top, left: at.left }}>
      <button type="button" role="menuitem" onClick={act(onShare)}><Share2 size={15} aria-hidden />مشاركة</button>
      <button type="button" role="menuitem" onClick={act(onFav)}><Heart size={15} aria-hidden />{fav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}</button>
      {isAdmin && (
        <>
          <button type="button" role="menuitem" onClick={act(onFeature)}><Star size={15} aria-hidden />{at.ad.featured ? 'إلغاء التمييز' : 'تمييز الإعلان'}</button>
          <button type="button" role="menuitem" onClick={act(onEdit)}><Pencil size={15} aria-hidden />تعديل</button>
          <button type="button" role="menuitem" className="danger" onClick={act(onDelete)}><Trash2 size={15} aria-hidden />حذف</button>
        </>
      )}
    </div>,
    document.body,
  );
}

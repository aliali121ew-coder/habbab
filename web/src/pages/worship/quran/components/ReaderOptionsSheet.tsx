import { useState } from 'react';
import {
  BookOpen, Check, Eye, Gauge, Hash, Headphones, Moon, Palette,
  Smartphone, Sparkles, Sun, Type, Volume2, VolumeX, X,
} from 'lucide-react';
import { QURAN_RECITERS } from '../data/reciters';
import { TOTAL_PAGES } from '../data/mushafMeta';
import {
  useQuran,
  type DigitStyle,
  type FlipMode,
  type FlipSoundStyle,
  type QuranThemePref,
} from '../store/quranStore';
import { playPageFlipSound } from '../utils/pageSound';

function speedDescription(speed: number): string {
  if (speed <= 0.65) return 'هادئ';
  if (speed <= 1.15) return 'طبيعي';
  return 'سريع';
}

export function ReaderOptionsSheet({
  open,
  page,
  hifzMode,
  onChangePage,
  onToggleHifz,
  onClose,
}: {
  open: boolean;
  page: number;
  hifzMode: boolean;
  onChangePage: (nextPage: number) => void;
  onToggleHifz: () => void;
  onClose: () => void;
}) {
  const { settings, updateSettings, num } = useQuran();
  const [jumpInput, setJumpInput] = useState('');

  if (!open) return null;

  const currentSpeed = settings.flipSpeed ?? 1;
  const isScrollMode = settings.flipMode === 'scroll';

  const themes: { id: QuranThemePref; label: string; bg: string; border: string; ink: string }[] = [
    { id: 'light', label: 'نهاري', bg: '#FDFBF5', border: '#C8AD68', ink: '#1B1B1B' },
    { id: 'sepia', label: 'ورقي دافئ', bg: '#F7EFE0', border: '#B3924D', ink: '#3B2F1E' },
    { id: 'dark', label: 'ليلي داكن', bg: '#070908', border: '#6B5A2C', ink: '#E8E6E1' },
    { id: 'auto', label: 'تلقائي', bg: 'linear-gradient(135deg, #FDFBF5 50%, #070908 50%)', border: '#1F6B4A', ink: '#1F6B4A' },
  ];

  const flipModes: { id: FlipMode; label: string }[] = [
    { id: 'curl', label: 'تقليب ورقي' },
    { id: 'slide', label: 'انزلاق ناعم' },
    { id: 'scroll', label: 'تمرير عمودي' },
  ];

  const soundStyles: { id: FlipSoundStyle; label: string }[] = [
    { id: 'soft', label: 'ناعم' },
    { id: 'whisper', label: 'هادئ' },
    { id: 'crisp', label: 'كلاسيكي' },
  ];

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = jumpInput.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim();
    const target = Number(clean);
    if (Number.isFinite(target) && target >= 1 && target <= TOTAL_PAGES) {
      onChangePage(Math.round(target));
      setJumpInput('');
      onClose();
    }
  };

  return (
    <div className="qr-menu-backdrop" onClick={onClose} role="presentation">
      <section
        className="qr-menu-sheet"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="إعدادات وخيارات القراءة"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="qr-menu-grabber" aria-hidden="true" />

        <header className="qr-menu-header">
          <div>
            <strong>إعدادات القراءة والمصحف</strong>
            <small>تخصيص الخط والخلفية والتقليب والقارئ</small>
          </div>
          <button
            type="button"
            className="qr-menu-close"
            onClick={onClose}
            aria-label="إغلاق القائمة"
          >
            <X size={18} />
          </button>
        </header>

        <div className="qr-menu-scroll">
          {/* 1. الانتقال السريع بين الصفحات */}
          <div className="qr-menu-group">
            <div className="qr-menu-group-head">
              <span><BookOpen size={15} /> الانتقال في المصحف</span>
              <b className="qr-menu-pill">صفحة {num(page)} من {num(TOTAL_PAGES)}</b>
            </div>
            <div className="qr-menu-slider-wrap">
              <input
                type="range"
                min={1}
                max={TOTAL_PAGES}
                value={page}
                onChange={(e) => onChangePage(Number(e.target.value))}
                aria-label="شريط الانتقال بين الصفحات"
              />
            </div>
            <form className="qr-menu-jump" onSubmit={handleJumpSubmit}>
              <input
                type="text"
                inputMode="numeric"
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                placeholder={`اكتب رقم الصفحة (١ – ${num(TOTAL_PAGES)})`}
                aria-label="رقم الصفحة للانتقال المباشر"
              />
              <button type="submit">انتقال</button>
            </form>
          </div>

          {/* 2. حجم النص */}
          <div className="qr-menu-group">
            <div className="qr-menu-group-head">
              <span><Type size={15} /> حجم النص القرآني</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {settings.fontSize !== 24 && (
                  <button
                    type="button"
                    className="qr-menu-reset-btn"
                    onClick={() => updateSettings({ fontSize: 24 })}
                  >
                    تلقائي
                  </button>
                )}
                <b className="qr-menu-pill">{num(settings.fontSize)}</b>
              </div>
            </div>
            <div className="qr-menu-font-row">
              <button
                type="button"
                className="qr-menu-step-btn"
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
                className="qr-menu-step-btn"
                onClick={() => updateSettings({ fontSize: Math.min(34, settings.fontSize + 2) })}
                aria-label="تكبير النص"
              >
                أ+
              </button>
            </div>
          </div>

          {/* 3. الخلفية والمظهر */}
          <div className="qr-menu-group">
            <div className="qr-menu-group-head">
              <span><Palette size={15} /> لون الخلفية والورقة</span>
            </div>
            <div className="qr-menu-theme-grid">
              {themes.map((t) => {
                const active = settings.themePref === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`qr-menu-theme-card${active ? ' active' : ''}`}
                    onClick={() => updateSettings({ themePref: t.id })}
                  >
                    <span
                      className="qr-menu-swatch"
                      style={{ background: t.bg, borderColor: t.border, color: t.ink }}
                    >
                      {t.id === 'dark' ? <Moon size={13} /> : <Sun size={13} />}
                    </span>
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. طريقة القراءة وسرعة وصوت الورقة */}
          <div className="qr-menu-group">
            <div className="qr-menu-group-head">
              <span><BookOpen size={15} /> نمط القراءة وتقليب الورقة</span>
            </div>
            <div className="qr-menu-seg">
              {flipModes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={settings.flipMode === m.id ? 'active' : ''}
                  onClick={() => updateSettings({ flipMode: m.id })}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {!isScrollMode && (
              <>
                <div className="qr-menu-subrow">
                  <span className="qr-menu-sublabel">
                    <Gauge size={14} /> سرعة الورقة
                  </span>
                  <b className="qr-menu-pill gold">
                    {speedDescription(currentSpeed)} ({num(currentSpeed.toFixed(1))}×)
                  </b>
                </div>
                <div className="qr-menu-slider-wrap gold">
                  <input
                    type="range"
                    min={0.4}
                    max={1.8}
                    step={0.1}
                    value={currentSpeed}
                    onChange={(e) => updateSettings({ flipSpeed: Number(e.target.value) })}
                    aria-label="سرعة تقليب الورقة"
                  />
                </div>

                <div className="qr-menu-subrow">
                  <span className="qr-menu-sublabel">
                    {settings.flipSound ? <Volume2 size={14} /> : <VolumeX size={14} />} صوت تقليب الورق
                  </span>
                  <button
                    type="button"
                    className={`qr-menu-switch${settings.flipSound ? ' on' : ''}`}
                    onClick={() => updateSettings({ flipSound: !settings.flipSound })}
                    role="switch"
                    aria-checked={settings.flipSound}
                  >
                    <span />
                  </button>
                </div>

                {settings.flipSound && (
                  <div className="qr-menu-seg compact">
                    {soundStyles.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={(settings.flipSoundStyle ?? 'soft') === s.id ? 'active' : ''}
                        onClick={() => {
                          updateSettings({ flipSoundStyle: s.id });
                          playPageFlipSound(s.id, currentSpeed);
                        }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* 5. اختيار القارئ */}
          <div className="qr-menu-group">
            <div className="qr-menu-group-head">
              <span><Headphones size={15} /> اختيار القارئ</span>
            </div>
            <div className="qr-menu-reciters">
              {QURAN_RECITERS.map((r) => {
                const active = settings.reciterId === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`qr-menu-reciter${active ? ' active' : ''}`}
                    onClick={() => updateSettings({ reciterId: r.id })}
                  >
                    <div>
                      <strong>{r.name}</strong>
                      <small>{r.style}</small>
                    </div>
                    {active && <Check size={16} className="qr-menu-check" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6. خيارات إضافية للتجويد والحفظ والشاشة */}
          <div className="qr-menu-group">
            <div className="qr-menu-toggle-item" onClick={() => updateSettings({ tajweed: !settings.tajweed })}>
              <div className="qr-menu-toggle-info">
                <Sparkles size={16} />
                <div>
                  <strong>تلوين أحكام التجويد</strong>
                  <small>تمييز الغنّة والقلقلة والمدود بألوان هادئة</small>
                </div>
              </div>
              <button
                type="button"
                className={`qr-menu-switch${settings.tajweed ? ' on' : ''}`}
                role="switch"
                aria-checked={settings.tajweed}
              >
                <span />
              </button>
            </div>

            <div className="qr-menu-toggle-item" onClick={onToggleHifz}>
              <div className="qr-menu-toggle-info">
                <Eye size={16} />
                <div>
                  <strong>وضع الحفظ والتسميع</strong>
                  <small>إخفاء نص الآيات وإظهار كل آية عند لمسها</small>
                </div>
              </div>
              <button
                type="button"
                className={`qr-menu-switch${hifzMode ? ' on' : ''}`}
                role="switch"
                aria-checked={hifzMode}
              >
                <span />
              </button>
            </div>

            <div className="qr-menu-toggle-item" onClick={() => updateSettings({ wakeLock: !settings.wakeLock })}>
              <div className="qr-menu-toggle-info">
                <Smartphone size={16} />
                <div>
                  <strong>إبقاء الشاشة مضاءة</strong>
                  <small>منع انطفاء الشاشة تلقائياً أثناء القراءة</small>
                </div>
              </div>
              <button
                type="button"
                className={`qr-menu-switch${settings.wakeLock ? ' on' : ''}`}
                role="switch"
                aria-checked={settings.wakeLock}
              >
                <span />
              </button>
            </div>

            <div className="qr-menu-subrow" style={{ paddingTop: 4 }}>
              <span className="qr-menu-sublabel">
                <Hash size={15} /> شكل الأرقام
              </span>
              <div className="qr-menu-seg inline">
                {(['arabic', 'latin'] as DigitStyle[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={settings.digits === d ? 'active' : ''}
                    onClick={() => updateSettings({ digits: d })}
                  >
                    {d === 'arabic' ? '١٢٣' : '123'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

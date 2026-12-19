import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownUp, BarChart3, Bookmark, CalendarDays, ArrowRight, Check, ChevronDown, Eye, FileText, Layers, Printer,
  Search, Star, Trash2, X,
} from 'lucide-react';
import type { Me } from '../../api';
import { PhonePageTitle } from '../../components/PhonePageTitle';
import { MONTH_NAMES } from '../../format';
import { usePatients } from '../../data/patients';
import { CATEGORIES, type ExpenseCategory } from '../expenses/categories';
import { ExpensesPrintModal } from '../expenses/ExpensesPrintModal';
import type { ExpenseItem } from '../expenses/ExpensesPage';
import { PatientsReportSheet } from '../patients/PatientsReportSheet';
import type { Patient } from '../patients/sample';
import { RegisterPrintModal } from '../subscribers/RegisterPrintModal';
import { printWhenReady } from '../../components/printWhenReady';
import { api } from '../../api';
import { REPORTS, REPORT_BY_ID, SECTIONS } from './catalog';
import {
  defaultOptions, PAPER_LABELS, TEMPLATE_LABELS, type BuildCtx, type Paper, type PeriodKind, type PrintOptions,
  type ReportData, type ReportDef, type SectionId, type TemplateId,
} from './model';
import { ReportsDashboard } from './ReportsDashboard';
import { logPrinted, PrintPreview, printedLog, type PrintJob } from './PrintPreview';
import { clearReportCache, overview, periodFor, periodLabel, todayIso } from './sources';
import '../../styles/pages/reports.css';

const PERIODS: { id: PeriodKind; label: string }[] = [
  { id: 'day', label: 'اليوم' }, { id: 'month', label: 'هذا الشهر' }, { id: 'quarter', label: 'الربع' }, { id: 'year', label: 'السنة' }, { id: 'custom', label: 'مخصّص' },
];
const SAVED_KEY = 'ahbab:report-presets';
interface Saved { id: string; name: string; report: string; opts: PrintOptions }
const loadSaved = (): Saved[] => { try { return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]'); } catch { return []; } };

// A small picture of the paper the template prints, for the report cards and the template picker.
function Thumb({ template, land }: { template: TemplateId; land?: boolean }) {
  return (
    <span className={`rp-thumb t-${template}${land ? ' land' : ''}`} aria-hidden>
      {template !== 'compact' && <i className="hd" />}
      {template === 'summary' && <><i className="ch"><b style={{ height: '60%' }} /><b style={{ height: '90%' }} /><b style={{ height: '45%' }} /><b style={{ height: '75%' }} /></i><i className="dn" /></>}
      {template === 'cards' && <i className="cards"><b /><b /></i>}
      {template === 'statement' && <><i className="ln s" /><i className="tb" /></>}
      {template === 'signing' && <><i className="ln" /><i className="tb sign" /></>}
      {(template === 'register' || template === 'compact') && <i className={`tb${template === 'compact' ? ' dense' : ''}`} />}
      <i className="ln" /><i className="ln s" />
    </span>
  );
}

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="rp-opt" onClick={() => onChange(!on)}>
      <i className={`rp-sw${on ? ' on' : ''}`} />{label}
    </button>
  );
}

const PatientSort = { date: 'الأحدث', cash: 'الأعلى مساعدة', name: 'الاسم' } as const;

export function ReportsPage({ me }: { me: Me }) {
  const now = new Date();
  const thisYear = now.getFullYear();
  const canPatients = me.features.includes('patients');
  const PATIENTS = usePatients(canPatients && (me.role === 'admin' || me.role === 'health')).patients;
  const [delegates, setDelegates] = useState<{ id: number; name: string }[]>([]);
  useEffect(() => {
    clearReportCache();
    if (me.features.includes('subscribers')) void overview(thisYear).then((ov) => setDelegates(ov.delegates.map((d) => ({ id: d.id, name: d.full_name })))).catch(() => undefined);
  }, [me.features, thisYear]);

  const sections = SECTIONS.filter((s) => !s.feature || me.features.includes(s.feature));
  const reports = REPORTS.filter((r) => sections.some((s) => s.id === r.section));
  const [section, setSection] = useState<SectionId | 'saved'>('overall');
  const [query, setQuery] = useState('');
  const [periodKind, setPeriodKind] = useState<PeriodKind>('month');
  const [custom, setCustom] = useState({ from: `${todayIso().slice(0, 8)}01`, to: todayIso() });
  const period = useMemo(() => periodFor(periodKind, custom), [periodKind, custom]);
  const [view, setView] = useState<'dash' | 'library'>('dash');
  const [selected, setSelected] = useState<string | null>(null);
  const [optsBy, setOptsBy] = useState<Record<string, PrintOptions>>({});
  const [jobs, setJobs] = useState<{ list: PrintJob[]; cover?: string } | null>(null);
  const [saved, setSaved] = useState<Saved[]>(loadSaved);
  const log = useMemo(() => printedLog(), [jobs]);
  const printedThisMonth = log.filter((l) => l.at.slice(0, 7) === todayIso().slice(0, 7)).length;

  const def = selected ? REPORT_BY_ID.get(selected) ?? null : null;
  const opts = def ? optsBy[def.id] ?? defaultOptions(def) : null;
  const setOpts = (patch: Partial<PrintOptions>) => def && setOptsBy((all) => ({ ...all, [def.id]: { ...(all[def.id] ?? defaultOptions(def)), ...patch } }));

  const ctx: Omit<BuildCtx, 'filters'> = useMemo(() => ({ me, period, delegates, patients: PATIENTS as Patient[] }), [me, period, delegates, PATIENTS]);

  // The selected report's data, for the filter choices and the record count.
  const [probe, setProbe] = useState<{ id: string; data: ReportData | null; error: string } | null>(null);
  useEffect(() => {
    if (!def?.build) { setProbe(null); return undefined; }
    let live = true;
    setProbe({ id: def.id, data: null, error: '' });
    def.build({ ...ctx, filters: opts!.filters }).then((data) => live && setProbe({ id: def.id, data, error: '' }), (e: Error) => live && setProbe({ id: def.id, data: null, error: e.message }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, ctx, def?.id === 'late' ? opts?.filters.delegate : '']);
  const choices = useMemo(() => {
    const rows = probe?.data?.rows ?? [];
    const of = (k: string) => [...new Set(rows.map((r) => String(r[k] ?? '')).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
    return { delegate: def?.id === 'late' ? delegates.map((d) => d.name) : of('_delegate'), region: of('_region'), status: of('_status') };
  }, [probe, def, delegates]);

  const visible = useMemo(() => {
    const q = query.trim();
    if (q) return reports.filter((r) => r.title.includes(q) || r.desc.includes(q));
    if (section === 'saved') return [];
    return reports.filter((r) => r.section === section);
  }, [reports, section, query]);

  const jobOf = (id: string): PrintJob | null => {
    const d = REPORT_BY_ID.get(id);
    return d?.build ? { def: d, opts: optsBy[id] ?? defaultOptions(d) } : null;
  };

  // Special reports keep the app's official sheets.
  const [special, setSpecial] = useState<'register' | 'expenses' | 'patients' | null>(null);
  const [regDelegate, setRegDelegate] = useState('');
  const [regStatus, setRegStatus] = useState<'alive' | 'deceased'>('alive');
  const [regMonth, setRegMonth] = useState(now.getMonth());
  const [expYear, setExpYear] = useState(thisYear);
  const [expMonth, setExpMonth] = useState(now.getMonth());
  const [expCategory, setExpCategory] = useState<ExpenseCategory | ''>('');
  const [expItems, setExpItems] = useState<ExpenseItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [patientSort, setPatientSort] = useState<keyof typeof PatientSort>('date');
  const patientRows = useMemo(() => {
    const mapped = PATIENTS.map((p) => {
      const s = (k: 'cash' | 'medicine' | 'exams') => p.records.reduce((t, r) => t + r[k], 0);
      return { patient: p, cash: s('cash'), medicine: s('medicine'), exams: s('exams'), last: p.records[0] ?? { date: p.createdAt.slice(0, 10), doctor: '', delegate: '' } };
    });
    return mapped.sort((a, b) => (patientSort === 'name' ? a.patient.name.localeCompare(b.patient.name, 'ar') : patientSort === 'cash' ? b.cash - a.cash : b.last.date.localeCompare(a.last.date)));
  }, [PATIENTS, patientSort]);
  useEffect(() => {
    if (special !== 'patients') return undefined;
    const done = () => setSpecial(null);
    window.addEventListener('afterprint', done);
    const cancel = printWhenReady('.rec');
    return () => { cancel(); window.removeEventListener('afterprint', done); };
  }, [special]);

  const runSpecial = async () => {
    if (!def?.special) return;
    setError('');
    logPrinted([def.title]);
    if (def.special === 'expenses') {
      setBusy(true);
      try {
        const sheet = await api<{ items: ExpenseItem[] }>(`/expenses?month=${expYear}-${String(expMonth + 1).padStart(2, '0')}`);
        setExpItems(expCategory ? sheet.items.filter((i) => i.category === expCategory) : sheet.items);
      } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    } else setSpecial(def.special);
  };

  const preview = (ids: string[], cover?: string) => {
    const list = ids.map(jobOf).filter((j): j is PrintJob => !!j);
    if (list.length) setJobs({ list, cover });
  };
  const saveCurrent = () => {
    if (!def || !opts) return;
    const name = window.prompt('اسم هذا الإعداد', def.title);
    if (!name) return;
    const next = [{ id: String(Date.now()), name, report: def.id, opts }, ...saved].slice(0, 30);
    setSaved(next);
    localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  };
  const removeSaved = (id: string) => {
    const next = saved.filter((s) => s.id !== id);
    setSaved(next);
    localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  };

  const sectionLabel = section === 'saved' ? 'محفوظاتي' : SECTIONS.find((s) => s.id === section)?.label;
  const count = (id: SectionId) => reports.filter((r) => r.section === id).length;

  // A report opens straight in its preview; only the official sheets ask for their month and year first.
  const open = (r: ReportDef) => { if (r.build) preview([r.id]); else setSelected(r.id); };
  const reportCard = (r: ReportDef) => {
    const sec = SECTIONS.find((x) => x.id === r.section)!;
    const Icon = sec.icon;
    const paper = r.paper ?? (r.templates[0] === 'register' ? 'a4l' : 'a4p');
    const last = log.find((l) => l.t === r.title);
    return (
      <article key={r.id} className={`rp-rep tone-${r.section}${selected === r.id ? ' sel' : ''}`} title={r.desc} tabIndex={0}
        onClick={() => open(r)} onKeyDown={(e) => { if (e.key === 'Enter') open(r); }}>
        <span className="rp-rep-ic" aria-hidden><Icon size={20} /></span>
        <h4>{r.title}</h4>
        <ul className="rp-rep-meta">
          <li><Layers size={14} aria-hidden />{sec.label}</li>
          <li><FileText size={14} aria-hidden />{r.special ? 'الورقة الرسمية' : PAPER_LABELS[paper]}</li>
        </ul>
        <div className="rp-rep-foot">
          <div>
            <small>{r.special ? 'الشكل' : 'أشكال الطباعة'}</small>
            {r.special ? <b>رسمي</b> : <span className="rp-dots">{r.templates.slice(0, 4).map((t) => <i key={t} className={`t-${t}`} title={TEMPLATE_LABELS[t]} />)}{r.templates.length > 4 && <em>+{r.templates.length - 4}</em>}</span>}
          </div>
          <div>
            <small>آخر طباعة</small>
            <b>{last ? new Date(last.at).toLocaleDateString('ar-IQ', { day: 'numeric', month: 'short' }) : '—'}</b>
          </div>
          <button type="button" className="rp-rep-go" aria-label={r.build ? `معاينة ${r.title}` : `إعداد ${r.title}`} title={r.build ? 'معاينة وطباعة' : 'إعداد الطباعة'}
            onClick={(e) => { e.stopPropagation(); open(r); }}>
            {r.build ? <Eye size={16} aria-hidden /> : <Printer size={16} aria-hidden />}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className={`rp-root${def ? ' has-sel' : ''}`}>
      <PhonePageTitle icon={<BarChart3 />} title="التقارير" />

      {view === 'dash' ? (
        <ReportsDashboard me={me} period={period} periodKind={periodKind} setPeriodKind={setPeriodKind} setCustom={setCustom} reports={reports} sections={sections}
          onLibrary={() => { setView('library'); window.scrollTo({ top: 0 }); }} onPreview={(id) => { if (reports.some((r) => r.id === id)) preview([id]); }} onOpen={open} />
      ) : (<>
      <div className="rp-libhead">
        <button type="button" className="rp-back" aria-label="رجوع إلى لوحة التقارير" onClick={() => setView('dash')}><ArrowRight size={20} aria-hidden /></button>
        <div><h1>مكتبة التقارير</h1><p>{reports.length} تقريراً في {sections.length} أقسام{log[0] ? ` · آخر ما طُبع: ${log[0].t}` : ''}</p></div>
      </div>

      <div className="rp-bar">
        <label className="rp-search"><Search size={17} aria-hidden /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن تقرير: «كشف حساب»، «مرضى»، «مندوب»…" />{query && <button type="button" aria-label="مسح" onClick={() => setQuery('')}><X size={15} /></button>}</label>
        <div className="rp-seg" role="group" aria-label="الفترة">
          {PERIODS.map((p) => <button key={p.id} type="button" aria-pressed={periodKind === p.id} onClick={() => setPeriodKind(p.id)}>{p.label}</button>)}
        </div>
        {periodKind === 'custom' && (
          <div className="rp-range">
            <CalendarDays size={16} aria-hidden />
            <input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="من" />
            <span>—</span>
            <input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="إلى" />
          </div>
        )}
      </div>

      <div className="rp-layout">
        <nav className="rp-nav" aria-label="الأقسام">
          <h4>الأقسام</h4>
          {sections.map((s) => {
            const Icon = s.icon;
            return <button key={s.id} type="button" aria-current={section === s.id && !query ? 'true' : undefined} onClick={() => { setSection(s.id); setQuery(''); }}><span className="d"><Icon size={16} aria-hidden /></span>{s.label}<em>{count(s.id)}</em></button>;
          })}
          <hr />
          <button type="button" aria-current={section === 'saved' && !query ? 'true' : undefined} onClick={() => { setSection('saved'); setQuery(''); }}><span className="d"><Bookmark size={16} aria-hidden /></span>محفوظاتي<em>{saved.length}</em></button>
        </nav>

        <div className="rp-cat">
          <div className="rp-sec-h">
            <div><h3>{query ? `نتائج «${query}»` : sectionLabel}</h3><p>{query ? `${visible.length} تقرير` : section === 'saved' ? 'إعدادات حفظتها لتطبعها بضغطة' : 'اضغط على التقرير لمعاينته وطباعته'}</p></div>
          </div>
          {section === 'saved' && !query ? (
            saved.length === 0 ? <p className="rp-empty">لا محفوظات بعد. اختر تقريراً واضبطه ثم اضغط «حفظ الإعداد».</p> : (
              <div className="rp-saved">
                {saved.map((s) => {
                  const d = REPORT_BY_ID.get(s.report);
                  if (!d) return null;
                  return (
                    <div key={s.id} className="rp-saved-row">
                      <Star size={16} aria-hidden />
                      <div><b>{s.name}</b><small>{d.title} · {TEMPLATE_LABELS[s.opts.template]} · {PAPER_LABELS[s.opts.paper]}</small></div>
                      <button type="button" className="btn primary" onClick={() => setJobs({ list: [{ def: d, opts: s.opts }] })}><Printer size={15} aria-hidden /> طباعة</button>
                      <button type="button" className="icon-btn" aria-label="حذف" onClick={() => removeSaved(s.id)}><Trash2 size={16} aria-hidden /></button>
                    </div>
                  );
                })}
              </div>
            )
          ) : <div className="rp-grid">{visible.map(reportCard)}</div>}
        </div>

        {def && opts && <div className="rp-builder-back" onClick={() => setSelected(null)} aria-hidden />}
        <aside className="rp-builder" aria-label="إعداد التقرير" role={def ? 'dialog' : undefined} aria-modal={def ? true : undefined}>
          {!def || !opts ? null : (
            <>
              <header className="rp-builder-h">
                <h4><Printer size={17} aria-hidden /> {def.title}</h4>
                <button type="button" className="icon-btn rp-builder-x" aria-label="إغلاق" onClick={() => setSelected(null)}><X size={18} aria-hidden /></button>
              </header>
              {def.special ? (
                <div className="rp-fields one">
                  {def.special === 'register' && (
                    <>
                      <label className="rp-fld">المندوب<select value={regDelegate} onChange={(e) => setRegDelegate(e.target.value)}><option value="">كل المندوبين</option>{delegates.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
                      <div className="rp-fld">الفئة<div className="rp-seg small"><button type="button" aria-pressed={regStatus === 'alive'} onClick={() => setRegStatus('alive')}>الأحياء</button><button type="button" aria-pressed={regStatus === 'deceased'} onClick={() => setRegStatus('deceased')}>الأموات</button></div></div>
                      <label className="rp-fld">لغاية شهر<select value={regMonth} onChange={(e) => setRegMonth(Number(e.target.value))}>{MONTH_NAMES.map((m, i) => <option key={m} value={i}>{m}</option>)}</select></label>
                    </>
                  )}
                  {def.special === 'expenses' && (
                    <>
                      <label className="rp-fld">الشهر<select value={expMonth} onChange={(e) => setExpMonth(Number(e.target.value))}>{MONTH_NAMES.map((m, i) => <option key={m} value={i} disabled={expYear === thisYear && i > now.getMonth()}>{m}</option>)}</select></label>
                      <label className="rp-fld">السنة<select value={expYear} onChange={(e) => setExpYear(Number(e.target.value))}>{[thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
                      <label className="rp-fld">نوع الصرف<select value={expCategory} onChange={(e) => setExpCategory(e.target.value as ExpenseCategory | '')}><option value="">كل الأنواع</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
                    </>
                  )}
                  {def.special === 'patients' && (
                    <label className="rp-fld">الترتيب<select value={patientSort} onChange={(e) => setPatientSort(e.target.value as keyof typeof PatientSort)}>{Object.entries(PatientSort).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                  )}
                  {error && <p className="rp-error" role="alert">{error}</p>}
                  <button type="button" className="btn primary rp-go" onClick={() => void runSpecial()} disabled={busy}><Printer size={17} aria-hidden /> {busy ? 'جارٍ التحميل…' : 'معاينة وطباعة'}</button>
                </div>
              ) : (
                <>
                  <div>
                    <h6>شكل التقرير</h6>
                    <div className="rp-tpls">
                      {def.templates.map((t) => (
                        <button key={t} type="button" aria-pressed={opts.template === t} onClick={() => setOpts({ template: t, ...(t === 'register' && def.paper !== 'a4p' ? { paper: 'a4l' as Paper } : {}) })}>
                          <Thumb template={t} />{TEMPLATE_LABELS[t]}
                        </button>
                      ))}
                    </div>
                  </div>
                  {(def.filters?.length ?? 0) > 0 && (
                    <div>
                      <h6>التصفية</h6>
                      <div className="rp-fields">
                        {def.filters!.map((f) => (
                          <label key={f} className="rp-fld">{f === 'delegate' ? (def.id === 'audit' ? 'المستخدم' : 'المندوب') : f === 'region' ? 'المنطقة' : 'التصنيف'}
                            <select value={opts.filters[f]} onChange={(e) => setOpts({ filters: { ...opts.filters, [f]: e.target.value } })}>
                              <option value="">الكل</option>
                              {choices[f].map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                  {probe?.data && (
                    <>
                      <div>
                        <h6>الترتيب</h6>
                        <div className="rp-fields">
                          <label className="rp-fld">حسب<select value={opts.sort?.key ?? ''} onChange={(e) => setOpts({ sort: e.target.value ? { key: e.target.value, dir: opts.sort?.dir ?? 'desc' } : null })}><option value="">كما هو</option>{probe.data.columns.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
                          <button type="button" className="rp-fld rp-dir" disabled={!opts.sort} onClick={() => opts.sort && setOpts({ sort: { ...opts.sort, dir: opts.sort.dir === 'asc' ? 'desc' : 'asc' } })}>الاتجاه<span><ArrowDownUp size={14} aria-hidden /> {opts.sort?.dir === 'asc' ? 'تصاعدي' : 'تنازلي'}</span></button>
                        </div>
                      </div>
                      {['register', 'compact', 'summary'].includes(opts.template) && (
                        <div>
                          <h6>الأعمدة</h6>
                          <div className="rp-cols">
                            {probe.data.columns.map((c) => {
                              const on = !opts.hidden.includes(c.key);
                              return <button key={c.key} type="button" aria-pressed={on} onClick={() => setOpts({ hidden: on ? [...opts.hidden, c.key] : opts.hidden.filter((k) => k !== c.key) })}>{on && <Check size={12} aria-hidden />}{c.label}</button>;
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  <p className="rp-count">
                    {probe?.error ? <span className="rp-error">{probe.error}</span> : !probe?.data ? 'جارٍ قراءة البيانات…' : `${probe.data.rows.length} سجلاً في ${periodLabel(period)}`}
                  </p>
                  <div>
                    <h6>ما يظهر على الورقة</h6>
                    <div className="rp-opts">
                      <Toggle on={opts.letterhead} label="ترويسة المؤسسة" onChange={(v) => setOpts({ letterhead: v })} />
                      <Toggle on={opts.basmala} label="البسملة" onChange={(v) => setOpts({ basmala: v })} />
                      <Toggle on={opts.stamp} label="الختم" onChange={(v) => setOpts({ stamp: v })} />
                      <Toggle on={opts.signatures} label="التواقيع" onChange={(v) => setOpts({ signatures: v })} />
                      <Toggle on={opts.pageNumbers} label="ترقيم الصفحات" onChange={(v) => setOpts({ pageNumbers: v })} />
                      <Toggle on={opts.totals} label="سطر المجاميع" onChange={(v) => setOpts({ totals: v })} />
                      <Toggle on={opts.watermark} label="علامة مائية" onChange={(v) => setOpts({ watermark: v })} />
                      <Toggle on={opts.mono} label="أبيض وأسود" onChange={(v) => setOpts({ mono: v })} />
                    </div>
                  </div>
                  <label className="rp-fld">ملاحظة أسفل التقرير<textarea rows={2} value={opts.note} maxLength={300} onChange={(e) => setOpts({ note: e.target.value })} placeholder="اختياري" /></label>
                  <div>
                    <h6>الورق</h6>
                    <div className="rp-paper">
                      {(['a4p', 'a4l', 'a5'] as Paper[]).map((p) => <button key={p} type="button" aria-pressed={opts.paper === p} onClick={() => setOpts({ paper: p })}><i className={p} />{PAPER_LABELS[p]}</button>)}
                    </div>
                  </div>
                  <div className="rp-go-row">
                    <button type="button" className="btn primary" onClick={() => preview([def.id])}><Eye size={17} aria-hidden /> معاينة وطباعة</button>
                    <button type="button" className="btn" onClick={saveCurrent} title="حفظ الإعداد"><Bookmark size={17} aria-hidden /></button>
                  </div>
                </>
              )}
            </>
          )}
        </aside>
      </div>
      </>)}


      {jobs && <PrintPreview jobs={jobs.list} cover={jobs.cover} ctx={ctx} onClose={() => setJobs(null)} />}

      {special === 'register' && (
        <RegisterPrintModal year={thisYear} cutoff={regMonth} status={regStatus} delegateId={regDelegate ? Number(regDelegate) : null}
          delegateName={regDelegate ? delegates.find((d) => d.id === Number(regDelegate))?.name ?? '' : 'كل المندوبين'}
          currency={me.currency} canSend={me.role === 'admin'} onClose={() => setSpecial(null)} />
      )}
      {expItems && (
        <ExpensesPrintModal title={`${MONTH_NAMES[expMonth]} ${expYear}`} isMonth items={expItems}
          filterNote={expCategory ? `نوع الصرف: ${CATEGORIES.find((c) => c.id === expCategory)?.label ?? ''}` : ''}
          currency={me.currency} onClose={() => setExpItems(null)} />
      )}
      {special === 'patients' && createPortal(<PatientsReportSheet rows={patientRows} currency={me.currency} query="" sortLabel={PatientSort[patientSort]} />, document.body)}
    </div>
  );
}

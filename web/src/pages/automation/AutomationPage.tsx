import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, Ban, BellRing, Bot, CalendarClock, ChevronLeft, Clock, FlaskConical, History, PlugZap, Power, Share2, Smartphone, TriangleAlert } from 'lucide-react';
import { useBranding } from '../../branding';
import { DeleteConfirm } from '../../components/DeleteConfirm';
import { NetworkIcon, NETWORKS } from '../../social';
import { sender, type SenderState } from './sender';
import { clock, JOB, REASON } from './labels';
import { Switch } from './parts';
import { ControlContext, useSenderState } from './useSender';
import { Blocks } from './Blocks';
import { Events } from './Events';
import { Hours } from './Hours';
import { Log } from './Log';
import { Numbers } from './Numbers';
import { Publish } from './Publish';
import { Schedules } from './Schedules';
import { Social } from './Social';
import './automation.css';

// facts: the figures beside the title inside the section, three at most; the log and the blocks show their own.
interface Section { id: string; title: string; hint: string; icon: ReactNode; page: () => ReactNode; facts?: (s: SenderState) => [string, string | number][] }
const SECTIONS: Section[] = [
  { id: 'numbers', title: 'أرقام المؤسسة', hint: 'ربط الأرقام وتفعيلها وإغلاقها', icon: <Smartphone />, page: () => <Numbers />,
    facts: ({ numbers: n }) => [['مرتبط', n.filter((x) => x.state === 'linked').length], ['ينتظر الربط', n.filter((x) => x.state === 'scan' || x.state === 'starting').length], ['مغلق', n.filter((x) => x.state === 'off').length]] },
  { id: 'hours', title: 'أوقات الإرسال', hint: 'الساعات والأيام والحد اليومي', icon: <Clock />, page: () => <Hours />,
    facts: ({ settings: s }) => [['من', s.from], ['إلى', s.to], ['أيام الإرسال', s.days.length]] },
  { id: 'schedules', title: 'الجداول والتقارير', hint: 'كشوف وسجلات وملفات في موعدها', icon: <CalendarClock />, page: () => <Schedules />,
    facts: ({ schedules: x }) => [['كل الجداول', x.length], ['فعّال', x.filter((y) => y.enabled).length], ['متوقف', x.filter((y) => !y.enabled).length]] },
  { id: 'requests', title: 'الطلبات والتسديدات', hint: 'رسالة عند كل حدث، بالنص الذي تكتبه', icon: <BellRing />, page: () => <Events />,
    facts: ({ rules }) => {
      const requests = Object.entries(rules).filter(([id]) => id !== 'payment');
      return [['رسائل الطلبات', `${requests.filter(([, x]) => x.on).length} من ${requests.length}`], ['وصل التسديد', rules.payment.on ? 'مفعّل' : 'مغلق']];
    } },
  { id: 'blocks', title: 'الحظر', hint: 'مشتركون ومندوبون وأرقام لا يُرسل إليها', icon: <Ban />, page: () => <Blocks /> },
  { id: 'log', title: 'الطابور والسجل', hint: 'ما ينتظر وما أُرسل وما فشل ولماذا', icon: <History />, page: () => <Log /> },
];

// Opened from their own panel; they are kept with the foundation, so they need no sender program.
const OWN: Section[] = [{ id: 'social', title: 'حسابات التواصل الاجتماعي', hint: '', icon: <Share2 />, page: () => <Social /> },
  { id: 'publish', title: 'النشر على الصفحات', hint: '', icon: <Share2 />, page: () => <Publish /> }];

const sectionFromHash = () => [...SECTIONS, ...OWN].find((s) => location.hash === `#/automation/${s.id}`) ?? null;

// مركز الأتمتة: everything the foundation sends on WhatsApp by itself, each part on its own page.
export function AutomationPage() {
  const [section, setSection] = useState(sectionFromHash);
  useEffect(() => {
    const read = () => { setSection(sectionFromHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const { state, setState, load } = useSenderState();
  const [error, setError] = useState('');
  useEffect(() => setError(''), [section]);
  const act = async (path: string, body: object = {}) => {
    try { setState(await sender(path, body)); setError(''); return true; } catch (failure) {
      setError(failure instanceof TypeError ? 'برنامج الإرسال لا يستجيب' : (failure as Error).message);
      void load();
      return false;
    }
  };

  return (
    <div className={section ? 'am' : 'am am-hub'}>
      {section
        && (
          <header className="am-title">
            <a className="am-back" href="#/automation" aria-label="رجوع إلى مركز الأتمتة"><ArrowRight size={20} aria-hidden /></a>
            <div><nav aria-label="المسار"><a href="#/automation">مركز الأتمتة</a><ChevronLeft size={13} aria-hidden /><span>{section.title}</span></nav><h1>{section.title}</h1></div>
            {section.facts && typeof state === 'object' && <dl className={`am-facts ${section.id}`}>{section.facts(state).map(([name, value]) => <div key={name}><dt>{name}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>}
          </header>
        )}
      {!section && (state === undefined || (typeof state === 'string' && state)) && <h1 className="am-h1">مركز الأتمتة</h1>}
      {error && <p className="am-error" role="alert"><TriangleAlert size={17} aria-hidden /> {error}</p>}
      {section && OWN.includes(section) ? section.page() : state === undefined ? <p className="am-wait">جارٍ الاتصال ببرنامج الإرسال…</p>
        : typeof state === 'string' ? (section || state ? <Offline why={state} /> : <Overview state={null} act={act} />)
          : <ControlContext.Provider value={{ state, act }}>{section ? section.page() : <Overview state={state} act={act} />}</ControlContext.Provider>}
    </div>
  );
}

// How long a start may take before the page says it did not work.
const START_MS = 15_000;

/** Opens the program when it is not running at all (after the computer restarts). It lives on the
 *  foundation's Windows computer; a phone has nothing to start. */
function useStart() {
  const [step, setStep] = useState<'' | 'starting' | 'failed'>('');
  useEffect(() => {
    if (step !== 'starting') return;
    const timer = window.setTimeout(() => setStep('failed'), START_MS);
    return () => window.clearTimeout(timer);
  }, [step]);
  const here = /Windows/.test(navigator.userAgent);
  return {
    here,
    starting: step === 'starting',
    start: () => { setStep('starting'); window.location.href = 'ahbab-sender:start'; },
    hint: !here ? 'يُشغَّل الإرسال من كمبيوتر المؤسسة.'
      : step === 'failed' ? 'لم يعمل. في أول مرة على هذا الكمبيوتر، افتح ملف «تشغيل الإرسال» من مجلد wa-sender مرة واحدة.'
        : step === 'starting' ? 'جارٍ التشغيل… إذا سألك المتصفح، اضغط «فتح».' : 'لا تخرج أي رسالة وهو متوقف.',
  };
}

function Offline({ why }: { why: string }) {
  const { here, starting, start, hint } = useStart();
  return (
    <section className="am-card am-offline">
      <PlugZap size={44} aria-hidden />
      <h2>{why || 'الإرسال متوقف'}</h2>
      {!why && here && <button type="button" className="btn primary" disabled={starting} onClick={start}><Power size={18} aria-hidden /> {starting ? 'جارٍ التشغيل…' : 'تشغيل الإرسال'}</button>}
      {!why && <p role="status">{hint}</p>}
    </section>
  );
}

// Without the program (state null) the page stays as it is, its figures unknown and sending off.
const NOTHING: Pick<SenderState, 'power' | 'settings' | 'counts' | 'reason' | 'jobs'> = {
  power: false, reason: 'stopped', jobs: [], counts: { waiting: 0, sentToday: 0, failed: 0 },
  settings: { on: false, dryRun: false, from: '', to: '', days: [], gapSec: 0, dailyCap: 0 },
};

function Overview({ state, act }: { state: SenderState | null; act: (path: string, body?: object) => Promise<boolean> }) {
  const { settings: s, counts, reason, power, jobs } = state ?? NOTHING;
  const program = useStart();
  const figure = (n: number) => (state ? n : '—');
  const [asking, setAsking] = useState(false);
  const running = reason === '' || reason === 'busy';
  const { social = {} } = useBranding();
  const recent = jobs.slice(0, 3);
  return (
    <>
      <section className={`am-hero ${running ? 'on' : power && s.on ? 'held' : 'off'}`}>
        <a className="am-hero-back" href="#/soon/settings" aria-label="رجوع إلى الإعدادات" title="الإعدادات"><ArrowRight size={20} aria-hidden /></a>
        <span className="am-hero-icon" aria-hidden><Bot size={34} /></span>
        <div className="am-hero-text">
          <div><h1>مركز الأتمتة</h1><b role="status">{running ? (s.dryRun ? 'تعمل في وضع التجربة' : 'تعمل الآن') : REASON[reason]}</b></div>
          <p>{!state ? program.hint : !power ? 'لا تخرج أي رسالة حتى تشغّله، وما في الطابور يبقى محفوظاً.' : !s.on ? 'لا يُرسل شيء تلقائياً حتى تشغّلها.' : running ? (s.dryRun ? 'كل شيء يُنفَّذ ويُسجَّل، ولا تصل رسالة إلى أحد.' : 'الرسائل تخرج من رقم المؤسسة في موعدها.') : 'الرسائل تنتظر في الطابور ولا تضيع.'}</p>
        </div>
        <dl>
          <div><dt>أُرسل اليوم</dt><dd>{figure(counts.sentToday)}{state && <small> من {s.dailyCap}</small>}</dd><i aria-hidden><i style={{ width: `${Math.min(100, (counts.sentToday / (s.dailyCap || 1)) * 100)}%` }} /></i></div>
          <div><dt>بالانتظار</dt><dd>{figure(counts.waiting)}</dd></div>
          <div className={counts.failed ? 'bad' : ''}><dt>فشل</dt><dd>{figure(counts.failed)}</dd></div>
        </dl>
        <div className="am-hero-switches">
          <label><span><Power size={15} aria-hidden /> برنامج الإرسال</span><Switch on={power} label="برنامج الإرسال" disabled={!state && (!program.here || program.starting)} onChange={(on) => (state ? void act('/power', { on }) : program.start())} /></label>
          <label><span>تشغيل الأتمتة</span><Switch on={s.on} disabled={!state} label="تشغيل الأتمتة" onChange={(on) => void act('/settings', { on })} /></label>
          <label><span><FlaskConical size={15} aria-hidden /> وضع التجربة</span><Switch on={s.dryRun} disabled={!state} label="وضع التجربة" onChange={(on) => (on ? void act('/settings', { dryRun: true }) : setAsking(true))} /></label>
        </div>
      </section>

      <div className="am-sections">
        {SECTIONS.map((x) => (
          <a key={x.id} className={`am-section ${x.id}`} href={`#/automation/${x.id}`}>
            <span className="am-section-icon" aria-hidden>{x.icon}</span>
            <div><h3>{x.title}</h3><p>{x.hint}</p></div>
            <ChevronLeft size={20} aria-hidden />
          </a>
        ))}
      </div>
      <div className="am-panels">
        <section className="am-card am-side am-social">
          <header><div className="am-side-title"><Share2 size={19} aria-hidden /><h3>ربط التواصل الاجتماعي</h3></div><small className="am-side-count">{NETWORKS.filter((n) => social[n.id]).length} من {NETWORKS.length}</small><a href="#/automation/social">الحسابات</a><a className="btn primary" href="#/automation/publish">النشر التلقائي</a></header>
          <ul className="am-net-list">
            {NETWORKS.map((n) => {
              const url = social[n.id];
              return (
                <li key={n.id}>
                  <a href={url ?? '#/automation/social'} {...(url ? { target: '_blank', rel: 'noopener noreferrer' } : { className: 'none' })}>
                    <NetworkIcon id={n.id} /><b>{n.name}</b><small>{url ? 'مرتبط' : 'ربط الحساب'}</small>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="am-card am-side am-recent">
          <header><div className="am-side-title"><History size={19} aria-hidden /><h3>آخر الرسائل</h3></div><a href="#/automation/log">السجل كاملاً</a></header>
          {recent.length ? <ul>{recent.map((j) => <li key={j.id}><a href="#/automation/log"><b>{j.person.name || j.title}</b><span className={`am-badge ${j.state}`}>{JOB[j.state]}</span><bdi>{clock(j.at)}</bdi></a></li>)}</ul>
            : <div className="am-none"><History size={34} strokeWidth={1.5} aria-hidden /><p>{state ? 'لم يُرسل شيء بعد' : 'يظهر السجل بعد تشغيل الإرسال'}</p></div>}
        </section>
      </div>
      <p className="am-note">تعمل الأتمتة ما دام التطبيق مفتوحاً بحساب المدير على هذا الكمبيوتر، وبرنامج الإرسال شغّالاً.</p>
      {asking && (
        <DeleteConfirm wait={0} title="إيقاف وضع التجربة" name="الإرسال الفعلي" text={`تصل الرسائل بعدها إلى أصحاب الأرقام المسجلة.${counts.waiting ? ` في الطابور ${counts.waiting} رسالة ستخرج.` : ''}`}
          action="إيقاف التجربة" busyText="لحظات…" icon={<FlaskConical size={17} aria-hidden />} onClose={() => setAsking(false)}
          onConfirm={async () => { await act('/settings', { dryRun: false }); setAsking(false); }} />
      )}
    </>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, ExternalLink, FlaskConical, Megaphone, RotateCcw, Send, Trophy, Unlink, X } from 'lucide-react';
import { api, ApiError } from '../../api';
import { DeleteConfirm } from '../../components/DeleteConfirm';
import { numDate } from '../../format';
import { NetworkIcon } from '../../social';
import { DataTable, Who } from './DataTable';
import { Segments, Switch } from './parts';

type Net = 'telegram' | 'facebook';
type Kind = 'contests' | 'ads' | 'monthly';
interface NewRule { on: boolean; networks: Net[]; at: string }
interface Rules { on: boolean; dryRun: boolean; contests: NewRule; ads: NewRule; monthly: NewRule & { day: number; figures: string[]; money: boolean } }
interface Linked { network: Net; target: string; name: string; enabled: boolean }
interface Post { id: number; network: Net; kind: Kind; title: string; state: 'waiting' | 'sending' | 'sent' | 'test' | 'failed' | 'cancelled'; text: string; error: string; url: string; due: string; at: string }
interface State { rules: Rules; pages: Linked[]; posts: Post[]; previews: Record<Kind, string> }

const NETS: { id: Net; name: string; target: string; example: string; token: string; steps: string[] }[] = [
  { id: 'telegram', name: 'قناة تيليغرام', target: 'معرّف القناة', example: '@ahbab', token: 'مفتاح البوت',
    steps: ['افتح ‎@BotFather‎ في تيليغرام وأنشئ بوتاً، فيعطيك المفتاح', 'أضف البوت مشرفاً في قناتك مع صلاحية النشر', 'اكتب معرّف القناة والمفتاح هنا'] },
  { id: 'facebook', name: 'صفحة فيسبوك', target: 'رقم الصفحة', example: '100000000000000', token: 'مفتاح الصفحة',
    steps: ['أنشئ تطبيقاً في developers.facebook.com بحساب مدير الصفحة', 'خذ منه مفتاح الصفحة بصلاحية pages_manage_posts', 'اكتب رقم الصفحة والمفتاح هنا'] },
];
const KINDS: Record<Kind, { title: string; hint: string; icon: typeof Trophy }> = {
  contests: { title: 'المسابقات', hint: 'كل مسابقة جديدة مع صورتها', icon: Trophy },
  ads: { title: 'الإعلانات', hint: 'كل إعلان جديد مع صورته', icon: Megaphone },
  monthly: { title: 'الجرد الشهري', hint: 'أرقام الشهر الماضي، بدون أسماء', icon: CalendarDays },
};
const FIGURES: [string, string][] = [
  ['families', 'مساعدات العوائل'], ['patients', 'مساعدات المرضى'], ['requests_done', 'طلبات مسلّمة'], ['sub_aid', 'مساعدات المشتركين'],
  ['expense_aid', 'مساعدات من الصرف'], ['families_new', 'عوائل جديدة'], ['donations', 'التبرعات'], ['boxes', 'صناديق الصدقات'],
];
const STATE: Record<Post['state'], string> = { waiting: 'بانتظار موعده', sending: 'يُنشر الآن', sent: 'نُشر', test: 'تجربة', failed: 'لم يُنشر', cancelled: 'أُلغي' };
const BADGE: Partial<Record<Post['state'], string>> = { cancelled: '', waiting: '' };
const flip = <T,>(list: T[], one: T) => (list.includes(one) ? list.filter((x) => x !== one) : [...list, one]);

// النشر على الصفحات: which pages are linked, what goes out on them and when, and what went out.
export function Publish() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<'real' | Linked | null>(null);
  const act = useCallback(async (path = '', method: 'GET' | 'PUT' | 'PATCH' | 'POST' | 'DELETE' = 'GET', body?: object) => {
    setBusy(true);
    try { setState(await api<State>(`/social${path}`, { method, body })); setError(''); return true; } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'تعذّر الاتصال');
      return false;
    } finally { setBusy(false); }
  }, []);
  useEffect(() => { void act(); }, [act]);
  if (!state) return <p className={error ? 'am-error' : 'am-wait'}>{error || 'جارٍ التحميل…'}</p>;
  const { rules, pages } = state;
  const save = (next: Partial<Rules>) => void act('/rules', 'PUT', { ...rules, ...next });

  return (
    <>
      {error && <p className="am-error" role="alert">{error}</p>}
      <section className="am-card am-pub-bar">
        <label><Switch on={rules.on} disabled={busy} label="تشغيل النشر" onChange={(on) => save({ on })} /><span>تشغيل النشر</span></label>
        <label><Switch on={rules.dryRun} disabled={busy} label="وضع التجربة" onChange={(on) => (on ? save({ dryRun: true }) : setAsking('real'))} /><span>وضع التجربة</span></label>
        <p>{!rules.on ? 'النشر متوقف، ولا يخرج شيء.' : rules.dryRun ? 'يُسجَّل ما كان سيُنشر، ولا يصل شيء إلى الصفحات.' : 'ينشر الخادم وحده كل عشر دقائق، حتى لو كان الكمبيوتر مغلقاً.'}</p>
        <button type="button" className="btn" disabled={busy || !rules.on} onClick={() => void act('/run', 'POST')}><Send size={16} aria-hidden /> {rules.dryRun ? 'جرّب الآن' : 'انشر المستحق الآن'}</button>
      </section>
      <div className="am-pub-pages">
        {NETS.map((n) => <PageCard key={n.id} net={n} linked={pages.find((p) => p.network === n.id)} busy={busy} act={act} onUnlink={setAsking} />)}
      </div>
      <div className="am-pub-rules">
        {(Object.keys(KINDS) as Kind[]).map((kind) => {
          const rule = rules[kind];
          const { title, hint, icon: Icon } = KINDS[kind];
          const set = (next: Partial<Rules['monthly']>) => save({ [kind]: { ...rule, ...next } });
          return (
            <article key={kind} className={`am-card am-rule${rule.on ? ' on' : ''}`}>
              <header>
                <div className="am-pub-head"><span className="am-tile" aria-hidden><Icon /></span><div><h3>{title}</h3><p>{hint}</p></div></div>
                <Switch on={rule.on} disabled={busy} label={`نشر ${title}`} onChange={(on) => set({ on, networks: on && !rule.networks.length ? (pages.length ? pages.map((p) => p.network) : ['telegram', 'facebook']) : rule.networks })} />
              </header>
              <div className="am-days" role="group" aria-label="أين يُنشر">
                {NETS.map((n) => <button key={n.id} type="button" disabled={busy} aria-pressed={rule.networks.includes(n.id)} onClick={() => set({ networks: flip(rule.networks, n.id) })}>{n.name}</button>)}
              </div>
              {rule.on && !rule.networks.length && <p className="am-warn">اختر صفحة واحدة على الأقل.</p>}
              {kind === 'monthly' ? (
                <>
                  <div className="am-two">
                    <label><span>يوم النشر من كل شهر</span><select value={rules.monthly.day} disabled={busy} onChange={(e) => set({ day: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
                    <label><span>الساعة</span><Time value={rule.at} onSave={(at) => set({ at })} /></label>
                  </div>
                  <div className="am-days" role="group" aria-label="ما يظهر في الجرد">
                    {FIGURES.map(([id, name]) => <button key={id} type="button" disabled={busy} aria-pressed={rules.monthly.figures.includes(id)} onClick={() => set({ figures: flip(rules.monthly.figures, id) })}>{name}</button>)}
                  </div>
                  <div className="am-line"><span>إظهار المبالغ للناس</span><Switch on={rules.monthly.money} disabled={busy} label="إظهار المبالغ" onChange={(money) => set({ money })} /></div>
                </>
              ) : (
                <>
                  <Segments label="وقت النشر" value={rule.at ? 'at' : 'now'} onChange={(v) => set({ at: v === 'at' ? '18:00' : '' })} options={[['now', 'فور الإضافة'], ['at', 'بساعة محددة']]} />
                  {rule.at && <label><span>الساعة</span><Time value={rule.at} onSave={(at) => set({ at })} /></label>}
                </>
              )}
              <div className="am-pub-preview"><b>{kind === 'monthly' ? 'شكل المنشور بأرقام هذا الشهر' : 'شكل المنشور'}</b><p>{state.previews[kind] || (kind === 'monthly' ? 'لا توجد أرقام لهذا الشهر بعد.' : `لا توجد ${title} قائمة الآن.`)}</p></div>
            </article>
          );
        })}
      </div>
      <DataTable
        title="سجل المنشورات" icon={<Send size={22} />} rows={state.posts} keyOf={(p) => String(p.id)} textOf={(p) => `${p.title} ${STATE[p.state]}`}
        empty={{ title: 'لم يُنشر شيء بعد', text: 'يظهر هنا كل منشور وحالته ورابطه.' }}
        columns={[
          { label: 'المنشور', kind: 'main', cell: (p) => { const Icon = KINDS[p.kind].icon; return <Who mark={<Icon size={19} />} name={p.title} under={KINDS[p.kind].title} />; } },
          { label: 'الصفحة', cell: (p) => NETS.find((n) => n.id === p.network)!.name },
          { label: 'الموعد', cell: (p) => <bdi>{numDate(p.due)} {p.due.slice(11, 16)}</bdi> },
          { label: 'الحالة', cell: (p) => <div className="am-state"><span className={`am-badge ${BADGE[p.state] ?? p.state}`}><i aria-hidden />{STATE[p.state]}</span>{p.error && <small><bdi>{p.error}</bdi></small>}</div> },
          { label: 'إجراء', kind: 'acts', cell: (p) => (
            <>
              {p.url && <button type="button" onClick={() => window.open(p.url, '_blank', 'noopener')}><ExternalLink size={16} aria-hidden /> فتح</button>}
              {p.state === 'failed' && <button type="button" disabled={busy} onClick={() => void act(`/posts/${p.id}/retry`, 'POST')}><RotateCcw size={16} aria-hidden /> إعادة</button>}
              {p.state === 'waiting' && <button type="button" disabled={busy} onClick={() => void act(`/posts/${p.id}/cancel`, 'POST')}><X size={16} aria-hidden /> إلغاء</button>}
            </>
          ) },
        ]}
      />
      {asking === 'real' && (
        <DeleteConfirm wait={0} title="إيقاف وضع التجربة" name="النشر الفعلي" text="ما يُضاف بعد الآن يُنشر على صفحاتك ويراه الناس. ما أُضيف قبله لا يُنشر."
          action="إيقاف التجربة" busyText="لحظات…" icon={<FlaskConical size={17} aria-hidden />} onClose={() => setAsking(null)}
          onConfirm={async () => { await act('/rules', 'PUT', { ...rules, dryRun: false }); setAsking(null); }} />
      )}
      {asking && asking !== 'real' && (
        <DeleteConfirm wait={0} title="إلغاء ربط الصفحة" name={asking.name} text="يُحذف مفتاحها ويتوقف النشر عليها. المنشورات السابقة تبقى في الصفحة."
          action="إلغاء الربط" busyText="لحظات…" icon={<Unlink size={17} aria-hidden />} onClose={() => setAsking(null)}
          onConfirm={async () => { await act(`/pages/${asking.network}`, 'DELETE'); setAsking(null); }} />
      )}
    </>
  );
}

/** Saved when the field is left, not at every key. */
function Time({ value, onSave }: { value: string; onSave: (at: string) => void }) {
  return <input key={value} type="time" required defaultValue={value} onBlur={(e) => { if (e.target.value && e.target.value !== value) onSave(e.target.value); }} />;
}

function PageCard({ net, linked, busy, act, onUnlink }: {
  net: (typeof NETS)[number]; linked?: Linked; busy: boolean; onUnlink: (page: Linked) => void;
  act: (path: string, method: 'PUT' | 'PATCH', body: object) => Promise<boolean>;
}) {
  const [target, setTarget] = useState('');
  const [token, setToken] = useState('');
  const link = async (event: FormEvent) => {
    event.preventDefault();
    if (await act(`/pages/${net.id}`, 'PUT', { target: target.trim(), token: token.trim() })) { setTarget(''); setToken(''); }
  };
  return (
    <section className={`am-card am-net${linked?.enabled ? ' linked' : ''}`}>
      <header>
        <NetworkIcon id={net.id} />
        <div><h3>{linked?.name ?? net.name}</h3><span className="am-net-state"><i aria-hidden />{!linked ? 'غير مربوطة' : linked.enabled ? 'مربوطة' : 'مغلقة'}</span></div>
        {linked && <div className="am-pub-tools"><button type="button" className="btn" disabled={busy} onClick={() => onUnlink(linked)}><Unlink size={16} aria-hidden /> إلغاء الربط</button><Switch on={linked.enabled} disabled={busy} label={`النشر على ${net.name}`} onChange={(enabled) => void act(`/pages/${net.id}`, 'PATCH', { enabled })} /></div>}
      </header>
      {linked ? <p>{net.name} <bdi dir="ltr">{linked.target}</bdi></p> : (
        <form className="am-form am-pub-link" onSubmit={link}>
          <ol>{net.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <label><span>{net.target}</span><input required dir="ltr" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={net.example} autoComplete="off" /></label>
          <label><span>{net.token}</span><input required dir="ltr" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="new-password" /></label>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? 'لحظات…' : 'ربط الصفحة'}</button>
        </form>
      )}
    </section>
  );
}

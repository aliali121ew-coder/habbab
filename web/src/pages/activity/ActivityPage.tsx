import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, Banknote, Download, FileText, Lock, LogIn, type LucideIcon, Pencil, Plus, RefreshCw, RotateCcw, Save, Search,
  ShieldAlert, ShieldCheck, Trash2, UserCog, UserRound, UsersRound, Database, Eye, LogOut, PackageCheck,
} from 'lucide-react';
import { api, type Me } from '../../api';
import { StateMessage } from '../../components/StateMessage';
import { PhonePageTitle } from '../../components/PhonePageTitle';
import { useIsPhone } from '../../useIsPhone';
import { MONTH_NAMES, formatNumber } from '../../format';

import { describe, dayKey, dayTitle, ROLE, timeOf, type Entry } from './describeEntry';
import '../../styles/pages/activity.css';
interface Stats { logins: number; login_users: number; failed: number; failed_users: number; saves: number; save_users: number; denied: number; denied_users: number }

type Category = 'all' | 'login' | 'accounts' | 'data' | 'money' | 'files' | 'denied';
type Period = 'today' | 'week' | 'month' | 'all';

const CATEGORIES: { id: Category; label: string; icon: LucideIcon }[] = [
  { id: 'all', label: 'الكل', icon: Activity },
  { id: 'login', label: 'الدخول', icon: LogIn },
  { id: 'accounts', label: 'الحسابات', icon: UserCog },
  { id: 'data', label: 'البيانات', icon: Database },
  { id: 'money', label: 'المالية', icon: Banknote },
  { id: 'files', label: 'الملفات', icon: FileText },
  { id: 'denied', label: 'المرفوضة', icon: ShieldAlert },
];
const PERIODS: { id: Period; label: string; stat: string }[] = [
  { id: 'today', label: 'اليوم', stat: '24 ساعة' },
  { id: 'week', label: '7 أيام', stat: '7 أيام' },
  { id: 'month', label: '30 يوماً', stat: '30 يوماً' },
  { id: 'all', label: 'الكل', stat: 'الكل' },
];
const sinceOf = (period: Period): string | null => {
  if (period === 'all') return null;
  const days = period === 'today' ? 1 : period === 'week' ? 7 : 30;
  return new Date(Date.now() - days * 86_400_000).toISOString();
};

const countLabel = (n: number) => (n === 1 ? 'عملية واحدة' : n === 2 ? 'عمليتان' : n <= 10 ? `${n} عمليات` : `${n} عملية`);
const usersLabel = (n: number, none: string) => (n === 0 ? none : n === 1 ? 'مستخدم واحد' : n === 2 ? 'مستخدمان' : `${n} مستخدمين`);
const initialOf = (name: string | null) => (name ?? 'ن').trim().charAt(0);

// The user's photo, or their initial when there is none or it fails to load.
function Avatar({ entry }: { entry: Entry }) {
  const [broken, setBroken] = useState(false);
  return entry.user_avatar && !broken
    ? <img className="alog-avatar" src={entry.user_avatar} alt="" loading="lazy" width={22} height={22} onError={() => setBroken(true)} />
    : <span className="alog-avatar is-blank" aria-hidden title={initialOf(entry.user_name)}><UserRound size={14} /></span>;
}

function EntryCard({ entry, currency }: { entry: Entry; currency: string }) {
  const said = describe(entry, currency);
  const Icon = said.icon;
  return (
    <li className={`alog-item tone-${said.tone}`}>
      <span className="alog-icon" aria-hidden><Icon size={17} /></span>
      {/* Phone card: what happened + when · the record and its figures · who did it + section. */}
      <article className="alog-card">
        <header className="alog-card-head">
          <h3>{said.title}</h3>
          <time className="alog-time" dateTime={entry.created_at}>{timeOf(entry.created_at)}</time>
        </header>
        {(said.subject || said.facts.length > 0) && (
          <div className="alog-card-body">
            {said.subject && <b className="alog-subject">{said.subject}</b>}
            {said.facts.length > 0 && (
              <span className="alog-facts">
                {said.facts.map((fact, index) => <bdi key={index} className="alog-fact">{fact}</bdi>)}
              </span>
            )}
          </div>
        )}
        <footer className="alog-card-foot">
          <span className="alog-user"><Avatar entry={entry} /><span>{entry.user_name ?? 'النظام'}</span>{entry.user_role && <small>{ROLE[entry.user_role]}</small>}</span>
          <span className="alog-tag">{said.tag}</span>
        </footer>
      </article>
    </li>
  );
}

// Computer: one table row per operation — العملية · السجل · التفاصيل · القسم · المستخدم · الوقت.
function EntryRow({ entry, currency }: { entry: Entry; currency: string }) {
  const said = describe(entry, currency);
  const Icon = said.icon;
  return (
    <tr className={`tone-${said.tone}`}>
      <td className="alog-t-op">
        <span className="alog-icon" aria-hidden><Icon size={16} /></span>
        <b>{said.title}</b>
      </td>
      <td className="alog-t-rec">{said.subject ? <b>{said.subject}</b> : <span className="alog-t-none">—</span>}</td>
      <td className="alog-t-det">
        {said.facts.length > 0 ? said.facts.map((fact, index) => <bdi key={index}>{fact}</bdi>) : <span className="alog-t-none">—</span>}
      </td>
      <td><span className="alog-tag">{said.tag}</span></td>
      <td className="alog-t-user"><span className="alog-user"><Avatar entry={entry} /><span>{entry.user_name ?? 'النظام'}</span>{entry.user_role && <small>{ROLE[entry.user_role]}</small>}</span></td>
      <td className="alog-t-time"><time dateTime={entry.created_at}>{timeOf(entry.created_at)}</time></td>
    </tr>
  );
}

function StatCard({ icon: Icon, tone, title, value, note }: { icon: LucideIcon; tone: string; title: string; value: number; note: string }) {
  return (
    <article className={`alog-stat tone-${tone}`}>
      <span className="alog-stat-icon" aria-hidden><Icon size={20} /></span>
      <div>
        <h3>{title}</h3>
        <p><bdi>{formatNumber(value)}</bdi></p>
        <small>{note}</small>
      </div>
    </article>
  );
}

// سجل العمليات: who did what, to which record, when — with every changed field.
export function ActivityPage({ me }: { me: Me }) {
  const isPhone = useIsPhone();
  const [category, setCategory] = useState<Category>('all');
  const [period, setPeriod] = useState<Period>('week');
  const [userId, setUserId] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Entry[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<{ id: number; full_name: string; role: string }[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'more' | 'export' | null>(null);

  // Typing settles for a moment before the search is sent.
  useEffect(() => { const t = window.setTimeout(() => setQuery(q.trim()), 350); return () => window.clearTimeout(t); }, [q]);

  const params = useCallback((cursor?: number | null) => {
    const p = new URLSearchParams();
    if (category !== 'all') p.set('category', category);
    if (userId) p.set('user', userId);
    const since = sinceOf(period);
    if (since) p.set('since', since);
    if (query) p.set('q', query);
    if (cursor) p.set('cursor', String(cursor));
    return p;
  }, [category, userId, period, query]);

  const load = useCallback(async () => {
    setError('');
    setItems(null);
    try {
      const since = sinceOf(period);
      const [list, figures] = await Promise.all([
        api<{ items: Entry[]; next: number | null }>(`/audit?${params()}`),
        api<Stats>(`/audit/stats${since ? `?since=${encodeURIComponent(since)}` : ''}`),
      ]);
      setItems(list.items);
      setNext(list.next);
      setStats(figures);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }, [params, period]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { api<{ items: typeof users }>('/audit/users').then((d) => setUsers(d.items)).catch(() => undefined); }, []);

  const more = async () => {
    if (!next) return;
    setBusy('more');
    try {
      const data = await api<{ items: Entry[]; next: number | null }>(`/audit?${params(next)}`);
      setItems((current) => [...(current ?? []), ...data.items]);
      setNext(data.next);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(null);
    }
  };

  // The filtered log as a spreadsheet (CSV, opens in Excel), up to 3000 entries.
  const exportCsv = async () => {
    setBusy('export');
    try {
      const rows: Entry[] = [];
      let cursor: number | null = null;
      do {
        const data: { items: Entry[]; next: number | null } = await api(`/audit?${params(cursor)}`);
        rows.push(...data.items);
        cursor = data.next;
      } while (cursor && rows.length < 3000);
      const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
      const lines = [['التاريخ', 'الوقت', 'المستخدم', 'الدور', 'العملية', 'القسم', 'السجل', 'التفاصيل'].map(cell).join(',')];
      for (const entry of rows) {
        const said = describe(entry, me.currency);
        lines.push([dayKey(entry.created_at), timeOf(entry.created_at), entry.user_name ?? '', ROLE[entry.user_role ?? ''] ?? '',
          said.title, said.tag, said.subject ?? '', said.facts.join(' · ')].map(cell).join(','));
      }
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `سجل-العمليات-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (failure) {
      window.alert((failure as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const days = useMemo(() => {
    const out: { key: string; entries: Entry[] }[] = [];
    for (const entry of items ?? []) {
      const key = dayKey(entry.created_at);
      const last = out[out.length - 1];
      if (last?.key === key) last.entries.push(entry); else out.push({ key, entries: [entry] });
    }
    return out;
  }, [items]);

  const filtered = category !== 'all' || userId || query;

  return (
    <div className="alog">
      <PhonePageTitle icon={<Activity />} title="سجل العمليات" />
      <section className="alog-stats" aria-label="ملخص الفترة">
        <StatCard icon={LogIn} tone="ok" title="دخول ناجح" value={stats?.logins ?? 0} note={usersLabel(stats?.login_users ?? 0, 'لا مستخدمين')} />
        <StatCard icon={ShieldCheck} tone="muted" title="محاولات فاشلة" value={stats?.failed ?? 0} note={stats?.failed ? usersLabel(stats.failed_users, '') : 'لا محاولات'} />
        <StatCard icon={Save} tone="info" title="عمليات حفظ" value={stats?.saves ?? 0} note={usersLabel(stats?.save_users ?? 0, 'لا مستخدمين')} />
        <StatCard icon={Lock} tone="bad" title="تعديلات مرفوضة" value={stats?.denied ?? 0} note="محاولات بلا صلاحية" />
      </section>

      <section className="alog-panel" aria-label="سجل العمليات">
        <div className="alog-search-row">
          <label className="alog-search">
            <Search size={17} aria-hidden />
            <input type="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder="ابحث في التفاصيل أو اسم المستخدم…" aria-label="بحث في السجل" />
          </label>
          <label className="alog-users">
            <UsersRound size={16} aria-hidden />
            <select value={userId} onChange={(event) => setUserId(event.target.value)} aria-label="المستخدم">
              <option value="">كل المستخدمين</option>
              {users.map((user) => <option key={user.id} value={user.id}>{user.full_name}</option>)}
            </select>
          </label>
        </div>
        <div className="alog-tools">
          <div className="alog-cats" role="group" aria-label="القسم">
            {CATEGORIES.map((item) => (
              <button key={item.id} type="button" className={category === item.id ? 'is-on' : undefined} aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>
                <item.icon size={15} aria-hidden /> {item.label}
              </button>
            ))}
          </div>
          <div className="alog-actions">
            <div className="alog-periods" role="group" aria-label="الفترة">
              {PERIODS.map((item) => (
                <button key={item.id} type="button" className={period === item.id ? 'is-on' : undefined} aria-pressed={period === item.id} onClick={() => setPeriod(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <button type="button" className="alog-icon-btn" onClick={() => void load()} aria-label="تحديث" title="تحديث"><RefreshCw size={17} /></button>
            <button type="button" className="alog-export" onClick={() => void exportCsv()} disabled={busy === 'export'}>
              <Download size={16} aria-hidden /> {busy === 'export' ? 'جارٍ التصدير…' : 'تصدير'}
            </button>
          </div>
        </div>

        {error ? <StateMessage kind="error" title="تعذّر تحميل السجل" hint={error} onRetry={load} />
          : !items ? (
            <div className="alog-day" aria-busy="true">{[0, 1, 2, 3].map((k) => <div key={k} className="alog-skeleton" />)}</div>
          ) : items.length === 0 ? (
            <StateMessage kind="empty" title={filtered ? 'لا توجد عمليات تطابق البحث' : 'لا توجد عمليات في هذه الفترة'} />
          ) : (
            <>
              {days.map((day) => (
                <section key={day.key} className="alog-day" aria-label={dayTitle(day.key)}>
                  <h2 className="alog-day-head"><span>{dayTitle(day.key)}</span><small>{countLabel(day.entries.length)}</small></h2>
                  {isPhone ? (
                    <ol className="alog-list">
                      {day.entries.map((entry) => <EntryCard key={entry.id} entry={entry} currency={me.currency} />)}
                    </ol>
                  ) : (
                    <div className="alog-table-wrap">
                      <table className="alog-table">
                        <thead>
                          <tr><th scope="col">العملية</th><th scope="col">السجل</th><th scope="col">التفاصيل</th><th scope="col">القسم</th><th scope="col">المستخدم</th><th scope="col">الوقت</th></tr>
                        </thead>
                        <tbody>
                          {day.entries.map((entry) => <EntryRow key={entry.id} entry={entry} currency={me.currency} />)}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              ))}
              {next && (
                <button type="button" className="btn alog-more" disabled={busy === 'more'} onClick={() => void more()}>
                  {busy === 'more' ? 'جارٍ التحميل…' : 'عرض المزيد'}
                </button>
              )}
            </>
          )}
      </section>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Ban, Check, Crown, KeyRound, Pencil, PencilLine, ScanLine, Search, ShieldCheck, Trophy, UserPlus, Users, X } from 'lucide-react';
import { api, type Me, type Role } from '../../api';
import '../../styles/pages/settings-hub.css';

export interface UserRow { id: number; username: string; full_name: string; role: Role; active: number; can_contests?: number; can_awards?: number; can_edit_ads?: number }

export const ROLE_LABELS: Record<Role, string> = { admin: 'مدير', accountant: 'محاسب', delegate: 'مندوب', health: 'القسم الصحي' };
const ROLE_TONES: Record<Role, string> = { admin: '#6d4ee6', accountant: '#b8862d', delegate: '#1f8a66', health: '#e0457b' };

export async function loadUsers(): Promise<UserRow[]> {
  const out: UserRow[] = [];
  let cursor: number | null = null;
  for (let i = 0; i < 20; i += 1) {
    const page: { items: UserRow[]; next: number | null } = await api(`/users${cursor ? `?cursor=${cursor}` : ''}`);
    out.push(...page.items);
    if (!page.next) break;
    cursor = page.next;
  }
  return out;
}

// What each role reaches in the app, as the menu and the server allow it.
const PERMS: { label: string; cells: ('full' | 'own' | 'view' | 'grant' | 'none')[] }[] = [
  { label: 'الرئيسية والإعلانات والإعدادات', cells: ['full', 'none', 'none', 'none'] },
  { label: 'المندوبون والمشتركون والتحصيل', cells: ['full', 'none', 'own', 'none'] },
  { label: 'العوائل المتعففة', cells: ['full', 'none', 'own', 'none'] },
  { label: 'الحركات المالية والصناديق', cells: ['full', 'full', 'none', 'none'] },
  { label: 'المرضى', cells: ['full', 'none', 'own', 'full'] },
  { label: 'التبرعات والمساعدات', cells: ['full', 'none', 'none', 'none'] },
  { label: 'طلبات المساعدة على الخريطة', cells: ['full', 'none', 'own', 'none'] },
  { label: 'التقارير وسجل العمليات', cells: ['full', 'none', 'none', 'none'] },
  { label: 'إنشاء المسابقات', cells: ['full', 'grant', 'grant', 'grant'] },
  { label: 'تسليم الجوائز', cells: ['full', 'grant', 'grant', 'grant'] },
  { label: 'تعديل الإعلانات (القلم)', cells: ['full', 'grant', 'grant', 'grant'] },
];
const CELL: Record<string, { text: string; title: string }> = {
  full: { text: '✓', title: 'كامل' }, own: { text: 'خاص', title: 'ما يخصّه فقط' }, view: { text: 'عرض', title: 'عرض فقط' }, grant: { text: 'بإذن', title: 'إذا منحه المدير' }, none: { text: '—', title: 'لا يصل' },
};

type Filter = 'all' | 'active' | 'stopped' | 'admins';

export function UsersPanel({ me }: { me: Me }) {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'list' | 'perms' | 'new'>('list');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [notice, setNotice] = useState('');

  const reload = useCallback(async () => {
    setError('');
    try { setUsers(await loadUsers()); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const list = useMemo(() => (users ?? []).filter((u) => {
    if (filter === 'active' && !u.active) return false;
    if (filter === 'stopped' && u.active) return false;
    if (filter === 'admins' && u.role !== 'admin') return false;
    const q = query.trim();
    return !q || u.full_name.includes(q) || u.username.includes(q) || ROLE_LABELS[u.role].includes(q);
  }), [users, filter, query]);

  const all = users ?? [];
  const toggleActive = async (u: UserRow) => {
    if (u.active && !window.confirm(`إيقاف حساب «${u.full_name}»؟ لن يستطيع الدخول حتى تعيد تفعيله.`)) return;
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } });
      setNotice(u.active ? 'أُوقف الحساب' : 'فُعِّل الحساب');
      await reload();
    } catch (e) { setNotice((e as Error).message); }
  };

  return (
    <div className="su">
      <section className="su-head">
        <div className="su-head-t">
          <span className="su-tile violet"><Users size={26} aria-hidden /></span>
          <div><h2>إدارة المستخدمين والصلاحيات</h2><p>الحسابات يُنشئها مدير المؤسسة، ولكل حساب دور يحدّد ما يراه من الأقسام.</p></div>
        </div>
        <dl className="su-kpis">
          <div><dt>كل الحسابات</dt><dd>{all.length}</dd></div>
          <div><dt>نشط</dt><dd className="ok">{all.filter((u) => u.active).length}</dd></div>
          <div><dt>موقوف</dt><dd className="bad">{all.filter((u) => !u.active).length}</dd></div>
          <div><dt>المدراء</dt><dd className="gold">{all.filter((u) => u.role === 'admin').length}</dd></div>
        </dl>
      </section>

      <div className="su-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'list'} onClick={() => setTab('list')}><Users size={18} aria-hidden /> المستخدمون</button>
        <button type="button" role="tab" aria-selected={tab === 'perms'} onClick={() => setTab('perms')}><ShieldCheck size={18} aria-hidden /> الأدوار والصلاحيات</button>
        <button type="button" role="tab" aria-selected={tab === 'new'} onClick={() => setTab('new')}><UserPlus size={18} aria-hidden /> إنشاء حساب</button>
      </div>

      {notice && <p className="su-notice" role="status">{notice}<button type="button" aria-label="إغلاق" onClick={() => setNotice('')}><X size={14} /></button></p>}

      {tab === 'list' && (
        <section className="su-panel">
          <div className="su-tools">
            <label className="su-search"><Search size={17} aria-hidden /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالاسم أو اسم المستخدم أو الدور" /></label>
            <div className="su-seg" role="group" aria-label="التصفية">
              {([['all', 'الكل'], ['active', 'نشط'], ['stopped', 'موقوف'], ['admins', 'مدراء']] as [Filter, string][]).map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
            </div>
          </div>
          {error ? <p className="su-error" role="alert">{error} <button type="button" className="btn" onClick={() => void reload()}>إعادة المحاولة</button></p>
            : !users ? <p className="su-empty">جارٍ التحميل…</p>
            : list.length === 0 ? <p className="su-empty">لا حسابات بهذا البحث.</p> : (
              <div className="su-users">
                {list.map((u) => {
                  const self = u.id === me.id;
                  return (
                    <article key={u.id} className={`su-user${u.active ? '' : ' off'}`}>
                      <span className="su-av" style={{ background: ROLE_TONES[u.role] }}>{u.full_name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('')}</span>
                      <div className="su-user-b">
                        <h4>{u.full_name}{u.role === 'admin' && <Crown size={15} aria-label="مدير" className="su-crown" />}{self && <small>(أنت)</small>}</h4>
                        <p><bdi dir="ltr">@{u.username}</bdi> · {ROLE_LABELS[u.role]}</p>
                        <div className="su-pills">
                          <span className={u.active ? 'ok' : 'bad'}>{u.active ? 'نشط' : 'موقوف'}</span>
                          <span>{ROLE_LABELS[u.role]}</span>
                          {u.role !== 'admin' && u.can_contests ? <span className="gr">إنشاء المسابقات</span> : null}
                          {u.role !== 'admin' && u.can_awards ? <span className="gr">تسليم الجوائز</span> : null}
                          {u.role !== 'admin' && u.can_edit_ads ? <span className="gr">القلم</span> : null}
                        </div>
                      </div>
                      <div className="su-acts">
                        <button type="button" aria-label={`تعديل ${u.full_name}`} title="تعديل" onClick={() => setEditing(u)}><Pencil size={17} aria-hidden /></button>
                        {!self && (
                          <button type="button" className={u.active ? 'r' : 'g'} aria-label={u.active ? 'إيقاف الحساب' : 'تفعيل الحساب'} title={u.active ? 'إيقاف' : 'تفعيل'} onClick={() => void toggleActive(u)}>
                            {u.active ? <Ban size={17} aria-hidden /> : <Check size={17} aria-hidden />}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
        </section>
      )}

      {tab === 'perms' && (
        <section className="su-panel">
          <div className="su-perm">
            <table>
              <thead><tr><th>القسم</th>{(['admin', 'accountant', 'delegate', 'health'] as Role[]).map((r) => <th key={r}>{ROLE_LABELS[r]}<small>{all.filter((u) => u.role === r && u.active).length} حساب</small></th>)}</tr></thead>
              <tbody>
                {PERMS.map((p) => (
                  <tr key={p.label}><td>{p.label}</td>{p.cells.map((c, i) => <td key={i}><span className={`su-ck ${c}`} title={CELL[c].title}>{CELL[c].text}</span></td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="su-hint">✓ كامل · «خاص» ما يخصّه من مشتركين وعوائل وطلبات · «عرض» يرى ولا يعدّل · «بإذن» إذا منحه المدير من تعديل الحساب · — لا يصل. الأقسام المفعّلة لمؤسستك يحدّدها مدير النظام.</p>
        </section>
      )}

      {tab === 'new' && <NewUser onDone={async () => { setNotice('أُنشئ الحساب'); setTab('list'); await reload(); }} />}

      {editing && <EditUser user={editing} self={editing.id === me.id} onClose={() => setEditing(null)} onSaved={async (msg) => { setEditing(null); setNotice(msg); await reload(); }} />}
    </div>
  );
}

function NewUser({ onDone }: { onDone: () => Promise<void> }) {
  const [form, setForm] = useState({ full_name: '', username: '', role: 'delegate' as Role, password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/users', { method: 'POST', body: { ...form, full_name: form.full_name.trim(), username: form.username.trim() } });
      await onDone();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="su-panel su-form" onSubmit={submit}>
      <label className="field"><span>الاسم الكامل</span><input required minLength={3} maxLength={120} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
      <label className="field"><span>اسم المستخدم (أحرف لاتينية)</span><input required dir="ltr" pattern="[a-zA-Z0-9._\-]{3,32}" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label>
      <div className="field"><span>الدور</span>
        <div className="su-roles">{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <button key={r} type="button" aria-pressed={form.role === r} onClick={() => setForm({ ...form, role: r })} style={{ ['--t' as string]: ROLE_TONES[r] }}>{ROLE_LABELS[r]}</button>)}</div>
      </div>
      <label className="field"><span>كلمة المرور الأولى (يغيّرها عند أول دخول)</span><input required type="password" autoComplete="new-password" dir="ltr" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
      {error && <p className="su-error" role="alert">{error}</p>}
      <button type="submit" className="btn primary" disabled={busy}><UserPlus size={17} aria-hidden /> {busy ? 'جارٍ الإنشاء…' : 'إنشاء الحساب'}</button>
    </form>
  );
}

function EditUser({ user, self, onClose, onSaved }: { user: UserRow; self: boolean; onClose: () => void; onSaved: (msg: string) => Promise<void> }) {
  const [name, setName] = useState(user.full_name);
  const [role, setRole] = useState<Role>(user.role);
  const [password, setPassword] = useState('');
  const [canContests, setCanContests] = useState(!!user.can_contests);
  const [canAwards, setCanAwards] = useState(!!user.can_awards);
  const [canEditAds, setCanEditAds] = useState(!!user.can_edit_ads);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const body: Record<string, unknown> = {};
    if (name.trim() !== user.full_name) body.full_name = name.trim();
    if (role !== user.role) body.role = role;
    if (password) body.password = password;
    if (canContests !== !!user.can_contests) body.can_contests = canContests;
    if (canAwards !== !!user.can_awards) body.can_awards = canAwards;
    if (canEditAds !== !!user.can_edit_ads) body.can_edit_ads = canEditAds;
    if (!Object.keys(body).length) { onClose(); return; }
    setBusy(true);
    setError('');
    try {
      await api(`/users/${user.id}`, { method: 'PATCH', body });
      await onSaved(password ? 'حُفظ التعديل وأُعيد تعيين كلمة المرور' : 'حُفظ التعديل');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="su-back" onClick={onClose}>
      <form className="su-dialog" role="dialog" aria-modal="true" aria-label={`تعديل ${user.full_name}`} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <header><h4><Pencil size={17} aria-hidden /> تعديل الحساب</h4><button type="button" className="icon-btn" aria-label="إغلاق" onClick={onClose}><X size={18} /></button></header>
        <label className="field"><span>الاسم الكامل</span><input required minLength={3} value={name} onChange={(e) => setName(e.target.value)} /></label>
        {!self && (
          <div className="field"><span>الدور</span>
            <div className="su-roles">{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)} style={{ ['--t' as string]: ROLE_TONES[r] }}>{ROLE_LABELS[r]}</button>)}</div>
          </div>
        )}
        {role !== 'admin' && (
          <div className="field"><span>صلاحيات إضافية</span>
            <div className="su-grants">
              <label><input type="checkbox" checked={canContests} onChange={(e) => setCanContests(e.target.checked)} /><Trophy size={17} aria-hidden /><span><b>إنشاء المسابقات</b><small>يظهر له زر «مسابقة جديدة» وإضافة صورة المسابقة</small></span></label>
              <label><input type="checkbox" checked={canAwards} onChange={(e) => setCanAwards(e.target.checked)} /><ScanLine size={17} aria-hidden /><span><b>تسليم الجوائز</b><small>يظهر له زر «تسليم جائزة» والكاميرا لقراءة رمز الفائز</small></span></label>
              <label><input type="checkbox" checked={canEditAds} onChange={(e) => setCanEditAds(e.target.checked)} /><PencilLine size={17} aria-hidden /><span><b>القلم: تعديل الإعلانات</b><small>يظهر له القلم لتعديل الإعلان وأرقام المؤسسة</small></span></label>
            </div>
          </div>
        )}
        <label className="field"><span><KeyRound size={14} aria-hidden /> كلمة مرور جديدة (اتركها فارغة لعدم التغيير)</span><input type="password" autoComplete="new-password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="su-error" role="alert">{error}</p>}
        <footer><button type="button" className="btn" onClick={onClose}>إلغاء</button><button type="submit" className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button></footer>
      </form>
    </div>
  );
}

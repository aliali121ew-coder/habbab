import { useEffect, useState, type FormEvent } from 'react';
import { Check, HeartPulse, KeyRound, Lock, Mail, Phone, QrCode, ShieldCheck, UserRound, UsersRound, Wallet, type LucideIcon } from 'lucide-react';
import { DEFAULT_ACCESS, PAGE_FEATURE, topLevel, type Access, type Level, type Page } from '../../access';
import { api, type Me, type Role } from '../../api';
import { CodeSquare } from '../../components/CodeSquare';
import { numDate } from '../../format';
import { Switch } from '../automation/parts';
import { PAGE_GROUPS, ROLE_IDS, ROLES, type Staff } from './accounts';
import { Face } from './Face';
import { PasswordDialog, ResetDialog, type Target } from './dialogs';
import { BlockSwitch } from './tables';
import { Toggle } from './Toggle';

const LEVELS: { id: Level; label: string }[] = [{ id: 'view', label: 'عرض' }, { id: 'edit', label: 'تعديل' }];
const ROLE_ICON: Record<Role, LucideIcon> = { admin: ShieldCheck, accountant: Wallet, delegate: UsersRound, health: HeartPulse };
const DELEGATE_HINT: Partial<Record<Page, string>> = { subscribers: 'مشتركوه فقط، والتسديد الشهري', families: 'عوائله فقط، بملفاتها ومساعداتها', patients: 'مرضى عوائله، قراءة فقط', requests: 'طلباته، وإرسال طلب لعوائله' };
const ALL = PAGE_GROUPS.flatMap((g) => g.pages.map((p) => p.id));
/** An account from before page permissions: what the manager had granted it, as levels. */
const levelsOf = (user: Staff): Access => (user.own ? user.access : { ...user.access, ...(user.can_contests ? { contests: 'edit' as const } : {}), ...(user.can_edit_ads ? { ads: 'edit' as const } : {}) });

/** One staff account on its own page: who it is, and what it may open and do. Without `user`, a new one. */
export function StaffForm({ me, user, reload }: { me: Me; user?: Staff; reload: () => Promise<void> }) {
  const [form, setForm] = useState({ full_name: user?.full_name ?? '', phone: user?.phone ?? '', email: user?.email ?? '' });
  // A new account's serial is held as soon as the page opens, so it and its barcode show before saving.
  const [code, setCode] = useState(user?.code ?? '');
  useEffect(() => { if (!user) void api<{ code: string }>('/subscribers/serial', { method: 'POST', body: { kind: 'd' } }).then((r) => setCode(r.code)).catch(() => {}); }, [user]);
  const [role, setRole] = useState<Role>(user?.role ?? 'delegate');
  const [access, setAccess] = useState<Access>(user && user.role !== 'admin' ? levelsOf(user) : DEFAULT_ACCESS.delegate);
  const [awards, setAwards] = useState(!!user?.can_awards);
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle');
  const [error, setError] = useState('');
  const [made, setMade] = useState<{ target: Target; password: string } | null>(null);
  const [reset, setReset] = useState(false);
  const self = user?.id === me.id;
  const target: Target = { path: `/accounts/staff/${user?.id}`, name: form.full_name, login: user?.username ?? code, phone: form.phone || null, email: form.email || null, photo: user?.photo ?? null, person: user?.role === 'delegate' ? { type: 'd', id: user.id, name: user.full_name } : undefined };
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (e: { target: { value: string } }) => { setForm({ ...form, [key]: e.target.value }); setState('idle'); } });

  // Only the pages the foundation has; a level is kept to what the page and the role can have.
  const shown = (page: Page) => { const f = PAGE_FEATURE[page]; return !f || me.features.includes(f); };
  const canHave = (page: Page, level: Level) => { const top = topLevel(role, page); return level === 'view' ? !!top : top === 'edit'; };
  const has = (page: Page, level: Level) => (level === 'view' ? !!access[page] : access[page] === 'edit');
  // Turning «تعديل» on opens the page too; turning «عرض» off closes it.
  const turn = (pages: Page[], level: Level, on: boolean) => {
    const next = { ...access };
    for (const page of pages) {
      if (!canHave(page, level)) continue;
      if (level === 'edit') { if (on) next[page] = 'edit'; else if (next[page]) next[page] = 'view'; }
      else if (!on) delete next[page];
      else next[page] ??= 'view';
    }
    setAccess(next);
    setState('idle');
  };
  const pick = (id: Role) => { if (id === role) return; setRole(id); if (id !== 'admin') setAccess(user?.role === id ? levelsOf(user) : DEFAULT_ACCESS[id]); setState('idle'); };
  const total = ALL.filter(shown).length;
  const open = ALL.filter((page) => shown(page) && access[page]).length;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setState('busy');
    setError('');
    const body = { full_name: form.full_name.trim(), phone: form.phone, email: form.email, ...(self ? {} : { role, ...(role === 'admin' ? {} : { access, can_contests: access.contests === 'edit', can_awards: awards || access.contests === 'edit', can_edit_ads: access.ads === 'edit' }) }) };
    try {
      if (user) await api(`/users/${user.id}`, { method: 'PATCH', body });
      else {
        const { username, password } = await api<{ username: string; password: string }>('/users', { method: 'POST', body: { ...body, role } });
        setMade({ target: { ...target, login: username }, password });
      }
      await reload();
      setState('saved');
    } catch (e) { setError((e as Error).message); setState('idle'); }
  };

  const groups = PAGE_GROUPS.map((g) => ({ ...g, pages: g.pages.filter((p) => shown(p.id)) })).filter((g) => g.pages.length);
  const order = groups.flatMap((g) => g.pages.map((p) => p.id));
  const save = (
    <div className="us-save">
      {error && <span className="bad" role="alert">{error}</span>}
      {state === 'saved' && user && <span className="ok" role="status">تم الحفظ</span>}
      <button type="submit" className="btn primary" disabled={state === 'busy'}>{state === 'busy' ? 'جارٍ الحفظ…' : user ? 'حفظ' : 'إنشاء الحساب'}</button>
    </div>
  );

  return (
    <form className="us-form" onSubmit={submit}>
      <div className="us-sheet">
        <section>
          <header>
            <span className="us-tile" aria-hidden>{user ? <Face photo={user.photo} /> : <UserRound size={24} />}</span>
            {user
              ? <div><h2>{user.full_name}</h2><p>سُجّل في <bdi>{numDate(user.created_at)}</bdi>{!user.active && <em className="us-tag red">محظور</em>}</p></div>
              : <div><h2>بيانات الحساب</h2><p>الاسم وطريقة الدخول والاتصال</p></div>}
          </header>
          <div className="us-fields">
            <label className="field"><span>الاسم الكامل</span><div><UserRound size={18} aria-hidden /><input required minLength={3} maxLength={120} {...field('full_name')} /></div></label>
            <label className="field"><span>رقم الهاتف</span><div><Phone size={18} aria-hidden /><input dir="ltr" inputMode="tel" maxLength={32} placeholder="07XXXXXXXXX" {...field('phone')} /></div></label>
            <label className="field"><span>البريد الإلكتروني</span><div><Mail size={18} aria-hidden /><input type="email" dir="ltr" maxLength={254} {...field('email')} /></div></label>
            <div className="us-code">
              {code ? <CodeSquare value={code} size={132} /> : <QrCode size={64} aria-hidden />}
              <div>
                <b>التسلسل والباركود</b>
                <small>{!code ? 'يُنشأ عند الحفظ' : user && user.username !== user.code ? <>اسم الدخول: <bdi dir="ltr">{user.username}</bdi></> : 'يدخل به صاحب الحساب إلى التطبيق'}</small>
              </div>
            </div>
          </div>
          {!user && <p className="us-note"><KeyRound size={18} aria-hidden />تظهر لك كلمة مرور مؤقتة بعد الإنشاء، ويختار صاحب الحساب كلمته عند أول دخول.</p>}
          {user && !self && (
            <div className="us-acts">
              <button type="button" className="us-btn" onClick={() => setReset(true)}><KeyRound size={15} aria-hidden />إعادة كلمة المرور</button>
              <BlockSwitch who={{ name: user.full_name, phone: user.phone, email: user.email, photo: user.photo }} active={!!user.active} onDone={reload} save={(active) => api(`/users/${user.id}`, { method: 'PATCH', body: { active } })} />
            </div>
          )}
        </section>

        <section>
          <header><span className="us-tile" aria-hidden><ShieldCheck size={24} /></span><div><h2>الدور</h2><p>يضع الصلاحيات المعتادة لكل صفحة</p></div></header>
          <div className="us-roles" role="radiogroup" aria-label="الدور">
            {ROLE_IDS.map((id) => {
              const Icon = ROLE_ICON[id];
              return <button key={id} type="button" role="radio" className={id} aria-checked={role === id} disabled={self} onClick={() => pick(id)}><em aria-hidden><Icon size={21} /></em><span><b>{ROLES[id].label}</b><small>{ROLES[id].hint}</small></span><i aria-hidden><Check size={14} strokeWidth={3} /></i></button>;
            })}
          </div>
          <p className={`us-note ${role}`}>{role === 'admin' ? 'المدير يصل إلى كل الصفحات والإعدادات، ويدير حسابات غيره.' : role === 'delegate' ? 'المندوب يرى سجلاته هو فقط: مشتركيه وعوائله ومرضاهم وطلباته.' : 'تغيّر صلاحياته لكل صفحة في الأسفل.'}</p>
        </section>

        {role !== 'admin' && (
          <section className="us-access">
            <header>
              <span className="us-tile" aria-hidden><ShieldCheck size={24} /></span>
              <div><h2>صلاحيات الصفحات</h2><p>{open} من {total} صفحة مفتوحة لهذا الحساب</p></div>
            </header>
            {/* A bar for each section with its two buttons for all its pages, then a strip for each page. */}
            <div className="us-perms">
              {groups.map((group) => {
                const ids = group.pages.map((p) => p.id);
                return (
                  <section key={group.title} aria-label={group.title}>
                    <div className="us-bar">
                      <h3>{group.title}</h3>
                      <small>{ids.filter((id) => access[id]).length} من {ids.length} مفتوحة</small>
                      {LEVELS.map(({ id, label }) => {
                        const pool = ids.filter((page) => canHave(page, id));
                        const on = pool.filter((page) => has(page, id)).length;
                        return <div key={id} className="us-sw"><span>{label}</span>{pool.length > 0 && <Toggle on={on === pool.length ? true : on ? 'mixed' : false} label={`${group.title}، الكل: ${label}`} onClick={() => turn(ids, id, on < pool.length)} />}</div>;
                      })}
                    </div>
                    <ul>
                      {group.pages.map((p) => (
                        <li key={p.id} className={access[p.id] ? 'open' : undefined}>
                          <span className="us-n">{order.indexOf(p.id) + 1}</span>
                          <p.icon size={19} aria-hidden />
                          <b>{p.label}</b>
                          <small>{topLevel(role, p.id) ? (role === 'delegate' && DELEGATE_HINT[p.id]) || p.hint : 'لا تُفتح لمندوب'}</small>
                          {LEVELS.map(({ id, label }) => <div key={id} className="us-sw">{canHave(p.id, id) && <Toggle on={has(p.id, id)} label={`${p.label}: ${label}`} onClick={() => turn([p.id], id, !has(p.id, id))} />}</div>)}
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
            <footer>
              {shown('contests') && <div><Switch on={awards || access.contests === 'edit'} label="تسليم الجوائز" onChange={(on) => { setAwards(on); if (on) turn(['contests'], 'view', true); setState('idle'); }} /><p><b>تسليم الجوائز بالكاميرا</b><small>لمن يسلّم الجوائز ولا يعدّل المسابقات</small></p></div>}
              <small className="us-only"><Lock size={16} aria-hidden />المستخدمون والأتمتة والإعدادات للمدير فقط</small>
              {save}
            </footer>
          </section>
        )}
        {role === 'admin' && save}
      </div>
      {reset && <ResetDialog target={target} onClose={() => setReset(false)} />}
      {made && <PasswordDialog {...made} onClose={() => { location.hash = '#/users/staff'; }} />}
    </form>
  );
}

import { useState, type ReactNode } from 'react';
import { KeyRound, PhoneOff, LockOpen, ShieldCheck, UserPlus, UserRound, UsersRound, UserCog } from 'lucide-react';
import { api, type Me, type Role } from '../../api';
import { numDate } from '../../format';
import { DataTable, Who, type Column } from '../automation/DataTable';
import { ROLE_IDS, ROLES, type BlockedPhone, type Member, type Staff } from './accounts';
import { Face } from './Face';
import { BlockDialog, ForgetDialog, ResetDialog, type Target, type Whose } from './dialogs';
import { Toggle } from './Toggle';

type Reload = () => Promise<void>;
interface Row { id: number; full_name: string; phone: string | null; email: string | null; active: number; created_at: string; photo: string | null }
const whose = (r: Row): Whose => ({ name: r.full_name, phone: r.phone, email: r.email, photo: r.photo });

/** Small white cards under the search: each counts its accounts and shows them alone. */
function Filters<T extends string>({ value, onChange, options }: { value: T; onChange: (id: T) => void; options: { id: T; label: string; count: number }[] }) {
  return (
    <div className="us-filters" role="radiogroup" aria-label="تصفية الحسابات">
      {options.map((o) => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className={o.id} onClick={() => onChange(o.id)}><small>{o.label}</small><b>{o.count}</b></button>)}
    </div>
  );
}

/** The account's own switch: green while it is open, grey once blocked. Blocking asks first. */
export function BlockSwitch({ who, active, save, onDone }: { who: Whose; active: boolean; save: (active: boolean) => Promise<unknown>; onDone: Reload }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className={`us-block${active ? '' : ' off'}`}>
      <Toggle on={active} disabled={busy} label={`حساب ${who.name} مفتوح`} onClick={() => {
        if (active) { setAsking(true); return; }
        setBusy(true);
        void save(true).then(onDone).then(() => setError(''), (e: Error) => setError(e.message)).finally(() => setBusy(false));
      }} />
      <span role={error ? 'alert' : undefined}>{error || (active ? 'مفتوح' : 'محظور')}</span>
      {asking && <BlockDialog who={who} onClose={() => setAsking(false)} onBlock={async () => { await save(false); setAsking(false); await onDone(); }} />}
    </div>
  );
}

const common = <T extends Row>(): Column<T>[] => [
  { label: 'رقم الهاتف', cell: (r) => (r.phone ? <bdi dir="ltr">{r.phone}</bdi> : <span className="us-none">—</span>) },
  { label: 'البريد الإلكتروني', cell: (r) => (r.email ? <bdi dir="ltr" className="us-mail" title={r.email}>{r.email}</bdi> : <span className="us-none">—</span>) },
  { label: 'تاريخ التسجيل', cell: (r) => <bdi>{numDate(r.created_at)}</bdi> },
];
const tag = (active: number): ReactNode => (active ? null : <em className="us-tag red">محظور</em>);

export function MembersTable({ kind, rows, phones, reload }: { kind: 'subscribers' | 'visitors'; rows: Member[]; phones: number; reload: Reload }) {
  const [show, setShow] = useState<'all' | 'open' | 'blocked'>('all');
  const [reset, setReset] = useState<Target | null>(null);
  const open = rows.filter((r) => r.active).length;
  return (
    <>
      <DataTable
        title={kind === 'subscribers' ? 'حسابات المشتركين' : 'حسابات الزائرين'} icon={kind === 'subscribers' ? <UsersRound size={22} /> : <UserRound size={22} />}
        rows={rows.filter((r) => show === 'all' || !!r.active === (show === 'open'))} keyOf={(r) => String(r.id)}
        textOf={(r) => `${r.full_name} ${r.subscriber ?? ''} ${r.phone} ${r.email}`}
        action={<a className="am-tb-btn" href="#/users/phones"><PhoneOff size={17} aria-hidden />أرقام محظورة ({phones})</a>}
        below={<Filters value={show} onChange={setShow} options={[{ id: 'all', label: 'كل الحسابات', count: rows.length }, { id: 'open', label: 'مفتوحة', count: open }, { id: 'blocked', label: 'محظورة', count: rows.length - open }]} />}
        empty={rows.length ? { title: 'لا توجد حسابات هنا' } : kind === 'subscribers'
          ? { title: 'لا يوجد حساب لمشترك بعد', text: 'من ينشئ حساباً برقم هاتف مسجّل في سجل المشتركين يظهر هنا.' }
          : { title: 'لا يوجد زائرون بعد', text: 'من ينشئ حساباً ورقمه ليس في سجل المشتركين يظهر هنا.' }}
        columns={[
          { label: 'اسم المستخدم', kind: 'main', cell: (r) => <Who mark={<Face photo={r.photo} />} name={r.full_name} under={<>{r.subscriber && r.subscriber !== r.full_name && <span>في السجل: {r.subscriber}</span>}{!r.verified && <em className="us-tag">لم يؤكد بريده</em>}{tag(r.active)}</>} /> },
          ...common<Member>(),
          { label: 'كلمة المرور', cell: (r) => (r.google
            ? <span className="us-none">يدخل بحساب Google</span>
            : <button type="button" className="us-btn" disabled={!r.verified} onClick={() => setReset({ path: `/accounts/members/${r.id}`, name: r.full_name, login: r.phone, phone: r.phone, email: r.email, photo: r.photo })}><KeyRound size={15} aria-hidden />إعادة</button>) },
          { label: 'حالة الحساب', cell: (r) => <BlockSwitch who={whose(r)} active={!!r.active} onDone={reload} save={(active) => api(`/accounts/members/${r.id}`, { method: 'PATCH', body: { active } })} /> },
        ]}
      />
      {reset && <ResetDialog target={reset} onClose={() => setReset(null)} />}
    </>
  );
}

/** Blocked phones whose owners deleted their accounts. */
export function PhonesTable({ rows, reload }: { rows: BlockedPhone[]; reload: Reload }) {
  const [asked, setAsked] = useState<BlockedPhone | null>(null);
  return (
    <>
      <DataTable
        title="أرقام محظورة حُذف حسابها" icon={<PhoneOff size={22} />} rows={rows} keyOf={(r) => String(r.id)} textOf={(r) => `${r.last2} ${numDate(r.blocked_at)}`}
        empty={{ title: 'لا توجد أرقام هنا', text: 'إذا حذف شخص محظور حسابه، يظهر هنا آخر رقمين من هاتفه، ولا يستطيع التسجيل به من جديد.' }}
        columns={[
          { label: 'رقم الهاتف', kind: 'main', cell: (r) => <Who mark={r.last2} name={`رقم ينتهي بـ ${r.last2}`} under="الرقم الكامل غير محفوظ" /> },
          { label: 'تاريخ الحظر', cell: (r) => <bdi>{numDate(r.blocked_at)}</bdi> },
          { label: 'الحظر', kind: 'acts', cell: (r) => <button type="button" className="us-btn block on" aria-label={`إلغاء حظر رقم ينتهي بـ ${r.last2}`} onClick={() => setAsked(r)}><LockOpen size={15} aria-hidden />إلغاء الحظر</button> },
        ]}
      />
      {asked && <ForgetDialog last2={asked.last2} onClose={() => setAsked(null)} onForget={async () => { await api(`/accounts/phones/${asked.id}`, { method: 'DELETE' }); setAsked(null); await reload(); }} />}
    </>
  );
}

export function StaffTable({ me, rows, reload }: { me: Me; rows: Staff[]; reload: Reload }) {
  const [show, setShow] = useState<'all' | 'blocked' | Role>('all');
  const [reset, setReset] = useState<Target | null>(null);
  return (
    <>
      <DataTable
        title="حسابات الإدارة" icon={<UserCog size={22} />} rows={rows.filter((r) => show === 'all' || (show === 'blocked' ? !r.active : r.role === show))} keyOf={(r) => String(r.id)}
        textOf={(r) => `${r.full_name} ${r.username} ${r.code ?? ''} ${r.phone ?? ''} ${r.email ?? ''} ${ROLES[r.role].label}`}
        action={<a className="am-tb-btn" href="#/users/new"><UserPlus size={17} aria-hidden />إنشاء حساب</a>}
        below={<Filters value={show} onChange={setShow} options={[{ id: 'all', label: 'كل الحسابات', count: rows.length }, ...ROLE_IDS.map((id) => ({ id, label: ROLES[id].label, count: rows.filter((r) => r.role === id).length })), { id: 'blocked', label: 'محظورة', count: rows.filter((r) => !r.active).length }]} />}
        empty={{ title: 'لا توجد حسابات هنا' }}
        columns={[
          { label: 'اسم المستخدم', kind: 'main', cell: (r) => <Who mark={<Face photo={r.photo} />} name={r.full_name} /> },
          ...common<Staff>(),
          { label: 'الصلاحيات', cell: (r) => <a className="us-btn" href={`#/users/staff/${r.id}`} aria-label={`صلاحيات ${r.full_name}`}><ShieldCheck size={15} aria-hidden />{ROLES[r.role].label}</a> },
          { label: 'كلمة المرور', cell: (r) => (r.id === me.id ? <span className="us-none">حسابك</span>
            : <button type="button" className="us-btn" onClick={() => setReset({ path: `/accounts/staff/${r.id}`, name: r.full_name, login: r.username, phone: r.phone, email: r.email, photo: r.photo, person: r.role === 'delegate' ? { type: 'd', id: r.id, name: r.full_name } : undefined })}><KeyRound size={15} aria-hidden />إعادة</button>) },
          { label: 'حالة الحساب', cell: (r) => (r.id === me.id ? <span className="us-none">حسابك</span>
            : <BlockSwitch who={whose(r)} active={!!r.active} onDone={reload} save={(active) => api(`/users/${r.id}`, { method: 'PATCH', body: { active } })} />) },
        ]}
      />
      {reset && <ResetDialog target={reset} onClose={() => setReset(null)} />}
    </>
  );
}

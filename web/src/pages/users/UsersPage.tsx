import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, UserCog, UserPlus, UserRound, UsersRound } from 'lucide-react';
import type { Me } from '../../api';
import { StateMessage } from '../../components/StateMessage';
import { useAccounts, type Accounts } from './accounts';
import { Face } from './Face';
import { StaffForm } from './StaffForm';
import { MembersTable, PhonesTable, StaffTable } from './tables';
import '../automation/automation.css';
import './users.css';

const KINDS: { id: Exclude<keyof Accounts, 'phones'>; title: string; hint: string; icon: ReactNode; none: string }[] = [
  { id: 'subscribers', title: 'حسابات المشتركين', hint: 'أنشؤوا حسابهم ورقمهم في سجل المشتركين', icon: <UsersRound size={24} />, none: 'لا يوجد حساب لمشترك بعد' },
  { id: 'visitors', title: 'حسابات الزائرين', hint: 'أنشؤوا حسابهم ورقمهم ليس في السجل', icon: <UserRound size={24} />, none: 'لا يوجد زائرون بعد' },
  { id: 'staff', title: 'حسابات الإدارة', hint: 'تنشئها أنت، ولكل حساب صفحاته وصلاحياته', icon: <UserCog size={24} />, none: 'لا توجد حسابات' },
];
const LATEST = 6;

// المستخدمون: an overview of the three kinds of account, each with its own page; a staff account has one too.
export function UsersPage({ me }: { me: Me }) {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const read = () => { setHash(location.hash); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const { data, error, reload } = useAccounts();
  if (!data) return error ? <StateMessage kind="error" title={error} onRetry={() => void reload()} /> : <div className="page-loading" aria-busy="true"><span className="boot-star" /></div>;

  const page = hash.split('/')[2] ?? '';
  const id = Number(hash.split('/')[3] ?? 0);
  const user = page === 'staff' && id ? data.staff.find((s) => s.id === id) : undefined;
  if (page === 'subscribers' || page === 'visitors') return <Frame title={KINDS.find((k) => k.id === page)!.title}><MembersTable key={page} kind={page} rows={data[page]} phones={data.phones.length} reload={reload} /></Frame>;
  if (page === 'phones') return <Frame title="أرقام محظورة"><PhonesTable rows={data.phones} reload={reload} /></Frame>;
  if (page === 'new') return <Frame title="إنشاء حساب" under><StaffForm me={me} reload={reload} /></Frame>;
  if (user) return <Frame title="صلاحيات الحساب" under><StaffForm key={user.id} me={me} user={user} reload={reload} /></Frame>;
  if (page === 'staff') return <Frame title="حسابات الإدارة"><StaffTable me={me} rows={data.staff} reload={reload} /></Frame>;
  return <Overview data={data} />;
}

/** A section's page: the way back, its title, and the section. `under`: it sits inside «حسابات الإدارة». */
const Frame = ({ title, under = false, children }: { title: string; under?: boolean; children: ReactNode }) => (
  <div className="am us">
    <header className="am-title">
      <a className="am-back" href={under ? '#/users/staff' : '#/users'} aria-label="رجوع"><ArrowRight size={20} aria-hidden /></a>
      <div>
        <nav aria-label="المسار"><a href="#/users">المستخدمون</a><ChevronLeft size={13} aria-hidden />{under && <><a href="#/users/staff">حسابات الإدارة</a><ChevronLeft size={13} aria-hidden /></>}<span>{title}</span></nav>
        <h1>{title}</h1>
      </div>
    </header>
    {children}
  </div>
);

function Overview({ data }: { data: Accounts }) {
  const all = [...data.subscribers, ...data.visitors, ...data.staff];
  const blocked = all.filter((a) => !a.active).length;
  return (
    <div className="am us">
      <section className="us-hero">
        <a href="#/soon/settings" className="us-hero-back" aria-label="رجوع إلى الإعدادات" title="الإعدادات"><ArrowRight size={20} aria-hidden /></a>
        <h1>المستخدمون</h1>
        <dl>
          <div><dt>كل الحسابات</dt><dd>{all.length}</dd></div>
          <div><dt>مفتوحة</dt><dd>{all.length - blocked}</dd></div>
          <div><dt>محظورة</dt><dd>{blocked}</dd></div>
        </dl>
        <a className="am-tb-btn" href="#/users/new"><UserPlus size={17} aria-hidden />إنشاء حساب</a>
      </section>
      <div className="us-kinds">
        {KINDS.map((kind) => {
          const rows = data[kind.id];
          return (
            <a key={kind.id} className={`us-kind ${kind.id}`} href={`#/users/${kind.id}`}>
              <header><span aria-hidden>{kind.icon}</span><div><h2>{kind.title}</h2><p>{kind.hint}</p></div><b>{rows.length}</b></header>
              {rows.length === 0 ? <p className="us-kind-none">{kind.none}</p> : (
                <ul>{rows.slice(0, LATEST).map((r) => <li key={r.id}><i aria-hidden><Face photo={r.photo} /></i><div><strong>{r.full_name}</strong>{r.phone && <small><bdi dir="ltr">{r.phone}</bdi></small>}</div>{!r.active && <em className="us-tag red">محظور</em>}</li>)}</ul>
              )}
              <footer>فتح الجدول<ChevronLeft size={18} aria-hidden /></footer>
            </a>
          );
        })}
      </div>
    </div>
  );
}

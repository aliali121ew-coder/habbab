import { LogOut } from 'lucide-react';
import { api } from '../api';

export interface MemberMe { kind: 'member'; id: number; full_name: string; phone: string; foundation_id: number }

// What an ordinary person sees after making an account. The pages they may open are chosen later;
// until then this welcomes them and lets them sign out.
export function MemberHome({ me, onSignedOut }: { me: MemberMe; onSignedOut: () => void }) {
  const first = me.full_name.split(' ')[0];
  return (
    <main className="member-home">
      <section className="member-card">
        <img src="/login-emblem.webp" width={96} height={96} alt="" />
        <h1>أهلاً بك يا {first}</h1>
        <p>تم إنشاء حسابك بنجاح. ستظهر لك هنا الصفحات الخاصة بك قريباً بإذن الله.</p>
        <dl>
          <div><dt>الاسم</dt><dd>{me.full_name}</dd></div>
          <div><dt>رقم الهاتف</dt><dd dir="ltr">{me.phone}</dd></div>
        </dl>
        <button type="button" className="btn" onClick={async () => { await api('/auth/logout', { method: 'POST' }).catch(() => undefined); onSignedOut(); }}>
          <LogOut size={18} aria-hidden /> تسجيل الخروج
        </button>
      </section>
    </main>
  );
}

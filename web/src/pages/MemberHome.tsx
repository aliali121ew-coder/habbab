import { useState } from 'react';
import { LogOut, Trash2 } from 'lucide-react';
import { api, ApiError } from '../api';

export interface MemberMe { kind: 'member'; id: number; full_name: string; phone: string; foundation_id: number; must_change_password?: boolean }

// What an ordinary person sees after making an account. The pages they may open are chosen later;
// until then this welcomes them and lets them sign out or delete the account (Google Play requires it).
export function MemberHome({ me, onSignedOut }: { me: MemberMe; onSignedOut: () => void }) {
  const first = me.full_name.split(' ')[0];
  const [deleting, setDeleting] = useState(false);
  return (
    <main className="member-home">
      <section className="member-card">
        <img src="/login-emblem.webp?v=2" width={96} height={96} alt="" />
        <h1>أهلاً بك يا {first}</h1>
        <p>تم إنشاء حسابك بنجاح. ستظهر لك هنا الصفحات الخاصة بك قريباً بإذن الله.</p>
        <dl>
          <div><dt>الاسم</dt><dd>{me.full_name}</dd></div>
          <div><dt>رقم الهاتف</dt><dd dir="ltr">{me.phone}</dd></div>
        </dl>
        <button type="button" className="btn" onClick={async () => { await api('/auth/logout', { method: 'POST' }).catch(() => undefined); onSignedOut(); }}>
          <LogOut size={18} aria-hidden /> تسجيل الخروج
        </button>
        {deleting
          ? <DeleteAccount onCancel={() => setDeleting(false)} onDeleted={onSignedOut} />
          : <button type="button" className="member-delete-link" onClick={() => setDeleting(true)}><Trash2 size={16} aria-hidden /> حذف الحساب</button>}
        <nav className="member-legal">
          <a href="/privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a>
          <a href="/terms.html" target="_blank" rel="noopener">الشروط</a>
        </nav>
      </section>
    </main>
  );
}

function DeleteAccount({ onCancel, onDeleted }: { onCancel: () => void; onDeleted: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className="member-delete"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await api('/auth/delete-account', { method: 'POST', body: { password, confirm: confirm.trim() } });
          onDeleted();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : 'تعذّر حذف الحساب، حاول مرة أخرى');
        } finally {
          setBusy(false);
        }
      }}
    >
      <p><b>حذف الحساب نهائي.</b> يُحذف اسمك ورقم هاتفك وبريدك وكلمة المرور فوراً ولا يمكن استرجاعها.</p>
      <label className="field">
        <span>كلمة المرور <small>(اتركها فارغة إن كان حسابك بـ Google)</small></span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value.slice(0, 128))} autoComplete="current-password" dir="ltr" />
      </label>
      <label className="field">
        <span>اكتب كلمة «حذف» للتأكيد</span>
        <input value={confirm} onChange={(e) => setConfirm(e.target.value.slice(0, 10))} autoComplete="off" />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="member-delete-actions">
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>إلغاء</button>
        <button type="submit" className="btn danger" disabled={busy || confirm.trim() !== 'حذف'}>حذف حسابي نهائياً</button>
      </div>
    </form>
  );
}

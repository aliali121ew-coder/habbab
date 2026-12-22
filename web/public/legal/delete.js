// The public «حذف الحساب» page: sends the phone, password and the word «حذف» to the server, which
// checks them and deletes the account (POST /api/auth/delete-account).
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('del-form');
  const msg = document.getElementById('del-msg');
  const button = form.querySelector('button');
  const show = (text, good) => {
    msg.textContent = text;
    msg.className = `del-msg ${good ? 'good' : 'bad'}`;
    msg.hidden = false;
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const phone = String(data.get('phone') || '').trim();
    const password = String(data.get('password') || '');
    const confirm = String(data.get('confirm') || '').trim();
    if (!phone || !password) return show('اكتب رقم الهاتف وكلمة المرور', false);
    if (confirm !== 'حذف') return show('اكتب كلمة «حذف» للتأكيد', false);
    button.disabled = true;
    try {
      const response = await fetch('/api/auth/delete-account', {
        method: 'POST',
        credentials: 'omit',
        headers: { 'content-type': 'application/json', 'x-app': '1' },
        body: JSON.stringify({ phone, password, confirm }),
      });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(answer.error || answer.message || 'تعذّر حذف الحساب، حاول مرة أخرى');
      form.reset();
      show('تم حذف حسابك وكل بياناته نهائياً.', true);
    } catch (error) {
      show(error instanceof Error ? error.message : 'تعذّر حذف الحساب، حاول مرة أخرى', false);
    } finally {
      button.disabled = false;
    }
  });
});

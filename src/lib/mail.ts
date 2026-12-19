// E-mail through Resend (https://resend.com). Only the sign-up code is sent for now.
import type { Context } from 'hono';
import type { AppEnv } from '../env';

const escape = (text: string) => text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** Sends the six-digit code. Returns false when it could not be sent. On a local copy with no key the
 *  code is written to the worker's log instead, so sign-up can be tried without sending mail. */
export async function sendSignupCode(c: Context<AppEnv>, to: string, name: string, code: string): Promise<boolean> {
  const key = c.env.RESEND_API_KEY;
  if (!key) {
    if (c.env.ENVIRONMENT === 'development') {
      console.log(`[dev] sign-up code for ${to}: ${code}`);
      return true;
    }
    return false;
  }
  const first = escape(name.split(' ')[0] ?? '');
  const html = `<!doctype html><html dir="rtl" lang="ar"><body style="margin:0;padding:24px;background:#f4f1e8;font-family:Tahoma,Arial,sans-serif">
<table role="presentation" width="100%" style="max-width:460px;margin:auto;background:#fff;border:1px solid #e6d7ae;border-radius:16px">
<tr><td style="padding:24px;text-align:center;background:#0f4a39;border-radius:16px 16px 0 0;color:#f0d68f;font-size:20px;font-weight:bold">عطاء الحسين</td></tr>
<tr><td style="padding:24px;text-align:right;color:#173a2f;font-size:15px;line-height:1.9">
<p style="margin:0 0 8px">أهلاً ${first}،</p>
<p style="margin:0 0 16px">رمز تأكيد حسابك:</p>
<p style="margin:0 0 16px;text-align:center;font-size:34px;letter-spacing:10px;font-weight:bold;color:#0f4a39" dir="ltr">${code}</p>
<p style="margin:0;color:#6b7a74;font-size:13px">الرمز صالح 10 دقائق. لا تعطه لأي أحد؛ لن يطلبه منك أحد من المؤسسة. إن لم تنشئ حساباً فتجاهل هذه الرسالة.</p>
</td></tr></table></body></html>`;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: c.env.MAIL_FROM ?? 'عطاء الحسين <onboarding@resend.dev>',
        to: [to],
        subject: `رمز التأكيد: ${code}`,
        html,
        text: `أهلاً ${name.split(' ')[0] ?? ''}، رمز تأكيد حسابك في عطاء الحسين: ${code}\nصالح 10 دقائق. لا تعطه لأي أحد.`,
      }),
    });
    if (!response.ok) console.error('resend failed', response.status, (await response.text()).slice(0, 300));
    return response.ok;
  } catch (error) {
    console.error('resend error', error);
    return false;
  }
}

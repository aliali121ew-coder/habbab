# عطاء الحسين — نسخة iOS (للمطوّر الذي يرفعها على App Store)

التطبيق مبني بـ **Capacitor 9**. يفتح الموقع الحي
`https://ahbab-registry.aliali121ew.workers.dev`
داخل التطبيق، ويعمل دون إنترنت لأن الموقع مسجّل كنطاق خاص بالتطبيق (`WKAppBoundDomains`)،
فيشتغل الـ service worker داخل التطبيق.

| البند | القيمة |
|---|---|
| Bundle ID | `com.ataaalhussain.app` (يمكن تغييره حسب حساب المطوّر) |
| اسم التطبيق | عطاء الحسين |
| أقل إصدار iOS | 16 |
| مدير الحزم | Swift Package Manager (لا يحتاج CocoaPods) |
| التشفير | `ITSAppUsesNonExemptEncryption = false` (HTTPS فقط) |

## خطوات البناء (على Mac فيه Xcode 16 أو أحدث، و Node.js 20 أو أحدث)
```bash
cd ios-app
npm install
npx cap sync ios
npx cap open ios        # يفتح Xcode
```
في Xcode:
1. اختر الهدف **App** ← تبويب **Signing & Capabilities** ← اختر الـ **Team** (حساب المطوّر)، وغيّر الـ Bundle ID إذا لزم.
2. **General** ← Version `1.0.0`، Build `1`.
3. اختر الجهاز **Any iOS Device (arm64)** ← **Product ▸ Archive**.
4. في نافذة Organizer ← **Distribute App** ← **App Store Connect** ← **Upload**.

## App Store Connect — ما يُكتب
- **Privacy Policy URL:** https://ahbab-registry.aliali121ew.workers.dev/privacy
- **حذف الحساب (Guideline 5.1.1(v)):** موجود داخل التطبيق: صفحة الحساب ← «حذف الحساب». ورابط الويب: https://ahbab-registry.aliali121ew.workers.dev/delete-account
- **App Privacy (Nutrition label):** Name, Email, Phone, Physical address, Health, Other financial info, Photos, Coarse/Precise location — كلها **Linked to user**، **Not used for tracking**، الغرض **App Functionality**.
- **Category:** Productivity أو Business.
- **Age rating:** 4+.
- **Sign-in information for review:** حساب تجريبي (مندوب ببيانات وهمية) — يُكتب هنا فقط، لا في المستودع.
- **Review notes (مقترح):**
  > This is the internal records app of Ahbab Al-Hussain Cultural Charity Foundation (Iraq). Staff use it to manage subscribers, families in need, patients, charity boxes and expenses. It works offline (records are saved on the device and sent when the connection returns). No payments are taken in the app; donations are recorded by staff as administrative records only. Account deletion: Account page → «حذف الحساب».

## ملاحظات مهمة لتجنّب الرفض
- **Sign in with Apple (Guideline 4.8):** زر «المتابعة بحساب Google» مخفي داخل تطبيق iOS
  (الموقع يتعرّف على التطبيق من `AtaaAlHussainApp-iOS` في الـ User-Agent)، فلا يلزم Sign in with Apple.
- **Minimum functionality (Guideline 4.2):** التطبيق يعمل دون إنترنت، فيه كاميرا لقراءة رموز QR،
  وموقع لمواقيت الصلاة، وحفظ السجلات على الجهاز. اذكر ذلك في ملاحظات المراجعة.
- **الأذونات:** نصوص الكاميرا والموقع والصور مكتوبة بالعربية في `Info.plist`.
- إذا تغيّر نطاق الموقع لاحقاً: عدّل `server.url` في `capacitor.config.json` و `WKAppBoundDomains`
  في `ios/App/App/Info.plist`، ثم `npx cap sync ios`.

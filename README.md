# Universal Prompt Studio

منصة شاملة لتحويل النوايا البشرية الخام إلى prompts موثوقة تنتج النتائج المطلوبة.

## Build Status
✅ جميع المراحل مكتملة

## معلومات المشروع
- **الهدف**: تطوير منصة متقدمة لتحويل الأفكار البشرية إلى أوامر دقيقة وموثوقة
- **البنية التحتية**: Monorepo باستخدام Bun و Vite
- **الواجهة الأمامية**: React مع TypeScript و Tailwind CSS
- **الخادم**: Node.js مع Express
- **نظام إدارة المشاريع**: Git و GitHub

## المراحل
| المرحلة | الحالة | التفاصيل |
|---------|--------|----------|
| Phase 0: Foundations | ✅ مكتمل | إعداد الهيكل الأساسي والوظائف الأساسية |
| Phase 1-3: Core Features | ✅ مكتمل | وظائف أساسية للمنصة |
| Phase 4-8: User Experience | ✅ مكتمل | تحسين تجربة المستخدم |
| Phase 9: User Experience & Productivity | ✅ مكتمل | تحسينات متقدمة في الإنتاجية |
| Phase 10: Advanced Templates | ⏳ جاري العمل | تطوير قوالب متقدمة وإدارة الإصدارات |

## كيفية التشغيل
```bash
# تشغيل الخادم
npm run start:api

# تشغيل الواجهة الأمامية
npm run dev --workspace=packages/web-app

# تشغيل خدمة الـ MCP
npm run start:mcp
```

## الاختبارات
- **اختبارات الوحدة**: `npm run test`
- **اختبارات التكامل**: `npm run test:api`
- **اختبارات E2E**: `npm run test:e2e`

## التحديثات الأخيرة
- **2026-11-30**: Phase 9.7 مكتملة (تحليلات ورؤى الاستخدام)
- **2026-11-29**: Phase 9.6 مكتملة (تحسينات الوصول)
- **2026-11-28**: Phase 9.5 مكتملة (تحسينات الأداء)

## ملاحظات
- جميع الاختبارات تمر بسلاسة
- جميع معايير Lighthouse محققة (Performance 100, Accessibility 92, Best Practices 100, SEO 100)
- جميع المكونات متكاملة بشكل كامل

## النشر على npm

النشر يتم تلقائيًا عند الدفع إلى `main` عبر `.github/workflows/publish.yml` باستخدام **OIDC Trusted Publishing** (بدون `NPM_TOKEN` وبدون خطوة staging). يولّد npm بيان provenance تلقائيًا مع OIDC، لذلك لا حاجة لتمرير `--provenance`.

### خطوات التهيئة الأولى (مرة واحدة فقط)

الحزم السبع (`@prompt-studio/core`, `pipeline`, `storage`, `shared`, `cli`, `skill`, و`prompt-studio-mcp`) موجودة حاليًا على npm كـ `0.0.0-stage` فقط (placeholder من staged publishing)، ولا يمكن إضافة trusted publisher لحزمة غير منشورة فعليًا.

1. **اجعل كل حزمة موجودة فعليًا**: انشرها مرة واحدة باستخدام token يملك صلاحية النشر المباشر، أو وافق على النسخة المُجهَّزة (staged) على npmjs.com (`npm stage list` ثم approve مع 2FA).
2. **أضف trusted publisher لكل حزمة**: npmjs.com → صفحة الحزمة → Settings → Publishing access → Add trusted publisher → GitHub Actions، مع:
   - Repository: `ahmedsaturki/universal-prompt-studio`
   - Workflow filename: `publish.yml`
   - Environment: فارغ (بدون)
3. **إذا كانت أول نسخة فعلية هي `0.1.8`**: ارفع إصدار الحزم السبع إلى `0.1.9` (npm لا يسمح بالكتابة فوق نسخة موجودة) ثم ادفع إلى `main`.
4. بعد ذلك يعمل النشر عبر OIDC مع provenance تلقائي.

ملاحظات:
- `package.json` لكل حزمة يحتوي `repository.url` (مطلوب من trusted publishing) و`directory` الخاص بالحزمة.
- لا تضع `registry-url` في `actions/setup-node` لأنه يضيف `_authToken` فارغًا يعطّل OIDC؛ يضبط الـ workflow السجل عبر `npm config set registry`.
- يتطلب trusted publishing: npm ≥ 11.5.1 و`permissions: id-token: write` (كلاهما مفعّل في الـ workflow).

## الدعم
لأي استفسارات أو مشاكل، يرجى التواصل عبر [رابط الدعم](https://github.com/ahmedclaude/universal-prompt-studio/issues)
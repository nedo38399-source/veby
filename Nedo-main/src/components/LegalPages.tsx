import React from 'react';
import { useLanguage } from '../context/LanguageContext';

type LegalPageKind = 'terms' | 'privacy';

export const LegalPage: React.FC<{ kind: LegalPageKind; onBack: () => void }> = ({ kind, onBack }) => {
  const { language, t } = useLanguage();
  const ar = language === 'ar';
  const terms = kind === 'terms';
  const sections = terms
    ? (ar ? [
        ['الحسابات', 'يجب تقديم معلومات صحيحة والمحافظة على سرية بيانات الدخول. أنت مسؤول عن النشاط الذي يتم عبر حسابك.'],
        ['محتوى المستخدم', 'تحتفظ بملكية المحتوى الذي تنشره، وتمنح VYBE إذناً محدوداً لاستضافته وعرضه وتشغيل ميزات الخدمة. لا تنشر محتوى ينتهك حقوق الآخرين أو القانون.'],
        ['إعلانات السوق', 'المستخدم مسؤول عن دقة الإعلانات والمنتجات المعروضة والتواصل بشأنها. يجب عدم عرض سلع أو خدمات غير قانونية أو مضللة.'],
        ['المدفوعات', 'لا يدعم هذا الإصدار من VYBE معالجة المدفوعات المباشرة أو إتمام عمليات الشراء داخل التطبيق. أي اتفاق بين المستخدمين يتم خارج VYBE وعلى مسؤوليتهم.'],
        ['الاستخدام المقبول', 'يجوز لنا إزالة المحتوى المخالف أو تقييد الحسابات التي تسيء استخدام الخدمة أو تهدد سلامة الآخرين.'],
        ['التواصل', 'للاستفسارات: لم يتم تحديد بريد تواصل رسمي بعد.']
      ] : [
        ['Accounts', 'Provide accurate information and keep your sign-in credentials secure. You are responsible for activity under your account.'],
        ['User content', 'You retain ownership of content you post and grant VYBE a limited permission to host, display, and operate it as part of the service. Do not post content that violates law or others’ rights.'],
        ['Marketplace listings', 'You are responsible for accurate listings and communications about items or services. Illegal or misleading listings are not allowed.'],
        ['Payments', 'This VYBE release does not process direct payments or complete purchases in the app. Any agreement between users takes place outside VYBE and is their responsibility.'],
        ['Acceptable use', 'We may remove violating content or restrict accounts that misuse the service or threaten others’ safety.'],
        ['Contact', 'For questions: No official contact email has been configured yet.']
      ])
    : (ar ? [
        ['البيانات التي نجمعها', 'قد نجمع بيانات الحساب وملفك الشخصي والمحتوى الذي تنشره والتفاعلات والرسائل وبيانات الاستخدام والجهاز اللازمة لتشغيل الخدمة وحمايتها.'],
        ['كيفية الاستخدام', 'نستخدم البيانات لتشغيل VYBE وتحسينه، وعرض المحتوى، وتوفير التواصل، ومنع الاحتيال والإساءة، والامتثال للالتزامات القانونية.'],
        ['المشاركة', 'قد تتم معالجة البيانات بواسطة مزودي الاستضافة والتحليلات والخدمات التقنية اللازمة لتشغيل التطبيق، أو عند وجود التزام قانوني. لا نبيع بياناتك الشخصية.'],
        ['المحتوى والإعلانات في السوق', 'المعلومات التي تختار نشرها علناً، بما فيها إعلانات السوق، قد تكون مرئية للمستخدمين الآخرين. لا تضع معلومات حساسة في محتوى عام.'],
        ['حذف البيانات', 'يمكنك طلب حذف حسابك وبياناتك عبر إعدادات الحساب أو التواصل معنا. قد نحتفظ ببعض البيانات عند الضرورة القانونية أو الأمنية.'],
        ['التواصل', 'لطلبات الخصوصية: لم يتم تحديد بريد تواصل رسمي بعد.']
      ] : [
        ['Data we collect', 'We may collect account and profile details, content you post, interactions, messages, and usage/device information needed to operate and protect the service.'],
        ['How we use data', 'We use data to operate and improve VYBE, show content, enable communication, prevent fraud and abuse, and meet legal obligations.'],
        ['Sharing', 'Data may be processed by hosting, analytics, and technical providers needed to run the app, or disclosed when legally required. We do not sell personal data.'],
        ['Content and marketplace listings', 'Information you choose to make public, including marketplace listings, may be visible to other users. Do not include sensitive information in public content.'],
        ['Data deletion', 'You may request deletion of your account and data through account settings or by contacting us. Some information may be retained when required for legal or security reasons.'],
        ['Contact', 'For privacy requests: No official contact email has been configured yet.']
      ]);
  return (
    <section className="max-w-3xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 sm:p-7 space-y-5">
      <button type="button" onClick={onBack} className="text-sm font-medium text-violet-600 dark:text-cyan-400 hover:underline">{ar ? 'العودة' : 'Back'}</button>
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{terms ? t('termsOfService') : t('privacyPolicy')}</h1>
        <p className="mt-2 text-xs text-slate-500">{ar ? 'آخر تحديث: 5 ديسمبر 2026' : 'Last updated: December 5, 2026'}</p>
      </div>
      {sections.map(([heading, body]) => (
        <div key={heading} className="space-y-1.5">
          <h2 className="font-semibold text-sm text-slate-900 dark:text-white">{heading}</h2>
          <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">{body}</p>
        </div>
      ))}
      <p className="text-xs text-slate-500">{ar ? 'هذه معلومات عامة مبسطة وليست بديلاً عن مراجعة قانونية متخصصة.' : 'This is plain-language general information and is not a substitute for professional legal review.'}</p>
    </section>
  );
};

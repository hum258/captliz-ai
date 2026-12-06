let gateMode = 'signup';
let billingCycle = 'monthly';
let activeTier = 'pro';

const TIER_PRICES = {
  pro: { monthly: '$2', yearly: '$20' },
  ultra: { monthly: '$20', yearly: '$200' },
  super: { monthly: '$100', yearly: '$1000' }
};

let currentLang = 'ar';
let activeToolId = null;
let activeCategory = 'all';
let recognition = null;
let isRecording = false;
let smartRouterRecognition = null;
let isSmartRouterRecording = false;
let callRecognition = null;
let isCallActive = false;
let attachedFiles = [];
let defaultCurrency = 'USD';
let speakBotReplies = true;
let checklistTasksState = [];
let selectedPlanKey = 'monthly';
let selectedAccountRole = 'freelancer';
let currentCsvRows = [];
let currentCsvFilename = 'clarix-export.csv';
let currentIcsEvents = [];
let currentIcsFilename = 'clarix-schedule.ics';
let showAllToolsExpanded = false;
let quotaTimerInterval = null;

const CLARIX_ACC_KEY = 'clarix_user_profile_v16';
const CLARIX_TASKS_KEY = 'clarix_saved_tasks_v16';
const CLARIX_HISTORY_KEY = 'clarix_saved_history_v16';
const CLARIX_LINKS_KEY = 'clarix_payment_links_v16';
const CLARIX_PRO_KEY = 'clarix_pro_active_v16';
const CLARIX_CRM_KEY = 'clarix_crm_clients_v16';
const CLARIX_METRICS_KEY = 'clarix_monthly_metrics_v16';
const CLARIX_QUOTA_KEY = 'clarix_daily_quota_v1';
const CLARIX_APPT_KEY = 'clarix_appointments_v35';
const ADVISOR_API_URL = 'https://YOUR-WORKER.workers.dev/api/advise';
const CLARIX_ADVISOR_HISTORY_KEY = 'clarix_advisor_history_v1';
let advisorBusy = false;
let advisorRole = 'all';
let lastAdvisorOriginalText = '';

const FOUNDER_PRO_EMAILS = ['genus.humam@gmail.com', 'buldinglsk@gmail.com'];
const FREE_DAILY_LIMIT = 5;
const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000;

function getUserProfile() {
  try { return JSON.parse(localStorage.getItem(CLARIX_ACC_KEY) || 'null'); } catch { return null; }
}
function isFounderAccount() {
  const prof = getUserProfile();
  return FOUNDER_PRO_EMAILS.includes((prof?.email || '').trim().toLowerCase());
}
function isProUser() {
  if (isFounderAccount()) return true;
  return localStorage.getItem(CLARIX_PRO_KEY) === 'true';
}
function getMaxHistoryLimit() { return isProUser() ? 200 : 10; }

function getQuotaState() {
  const now = Date.now();
  try {
    const raw = JSON.parse(localStorage.getItem(CLARIX_QUOTA_KEY) || 'null');
    if (!raw || !raw.windowStart || (now - raw.windowStart) >= QUOTA_WINDOW_MS) {
      const fresh = { windowStart: now, count: 0 };
      localStorage.setItem(CLARIX_QUOTA_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return raw;
  } catch { return { windowStart: now, count: 0 }; }
}

function consumeDailyQuota() {
  if (isProUser()) return { allowed: true, remaining: Infinity, resetInMs: 0 };
  const now = Date.now();
  const state = getQuotaState();
  if (state.count >= FREE_DAILY_LIMIT) {
    return { allowed: false, remaining: 0, resetInMs: Math.max((state.windowStart + QUOTA_WINDOW_MS) - now, 0) };
  }
  state.count += 1;
  if (state.count === 1) state.windowStart = now;
  localStorage.setItem(CLARIX_QUOTA_KEY, JSON.stringify(state));
  return { allowed: true, remaining: Math.max(FREE_DAILY_LIMIT - state.count, 0), resetInMs: Math.max((state.windowStart + QUOTA_WINDOW_MS) - now, 0) };
}

function formatMsCountdown(ms) {
  const totalSec = Math.max(Math.floor(ms / 1000), 0);
  const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

function updateQuotaBannerUI() {
  const banner = document.getElementById('dailyQuotaBanner');
  if (!banner) return;
  if (quotaTimerInterval) { clearInterval(quotaTimerInterval); quotaTimerInterval = null; }
  const isAr = currentLang === 'ar';
  if (isProUser()) {
    banner.classList.remove('locked');
    banner.innerHTML = `<span>${isFounderAccount() ? '👑 حساب المؤسس (وصول كامل مفتوح)' : '⭐ اشتراك Pro مُفعّل — استخدام غير محدود'}</span><span>∞</span>`;
    return;
  }
  const remaining = Math.max(FREE_DAILY_LIMIT - getQuotaState().count, 0);
  if (remaining > 0) {
    banner.classList.remove('locked');
    banner.innerHTML = `
      <span>⚡ ${isAr ? `متبقي لك اليوم ${remaining} من ${FREE_DAILY_LIMIT} استخدامات مجانية` : `Free Plan: ${remaining} of ${FREE_DAILY_LIMIT} daily uses left`}</span>
      <button type="button" class="btn-sample" style="padding:3px 10px; font-size:0.78rem;" onclick="openProSubModal()">${isAr ? 'فتح بلا حدود ⭐' : 'Unlock Unlimited ⭐'}</button>
    `;
  } else {
    banner.classList.add('locked');
    const renderLockText = () => {
      const remMs = Math.max((getQuotaState().windowStart + QUOTA_WINDOW_MS) - Date.now(), 0);
      if (remMs <= 0) { updateQuotaBannerUI(); return; }
      banner.innerHTML = `
        <span>🔒 ${isAr ? `تُفتح المحاولات المجانية بعد: ${formatMsCountdown(remMs)}` : `Resets in: ${formatMsCountdown(remMs)}`}</span>
        <button type="button" class="btn-primary" style="padding:4px 12px; font-size:0.78rem;" onclick="openProSubModal()">${isAr ? 'ترقية إلى Pro ⭐' : 'Upgrade to Pro ⭐'}</button>
      `;
    };
    renderLockText();
    quotaTimerInterval = setInterval(renderLockText, 1000);
  }
}

const UI_TEXT = {
  ar: {
    dashNav: "📊 لوحتي",
    historyNav: "🗂️ السجل المحفوظ",
    historyBadge: "الأرشيف المحلي • محفوظ على جهازك",
    historyTitle: "سجل النتائج والفواتير المحفوظة",
    historySub: "أعد فتح أي موعد أو فاتورة أو خطة تم حفظها بضغطة واحدة.",
    clearHistoryBtn: "مسح السجل",
    monthlyLinkLbl: "رابط الدفع الشهري (Stripe / LemonSqueezy)",
    yearlyLinkLbl: "رابط الدفع السنوي (Stripe / LemonSqueezy)",
    contactNav: "تواصل معنا ↗",
    proNav: "⭐ اشتراك Pro",
    createAccountNav: "إنشاء حساب",
    heroPill: "⚡ 10 أدوات مركّزة وواضحة للشغل والحياة • بدون تعقيد",
    companyBio: "سجّل أهم مواعيدك والتزاماتك فوراً، وزّع راتبك وميزانيتك، احسب أرباحك وفرق الصرف، جهّز فواتيرك وخطط سفرك ودراستك بواجهات مريحة لكل شخص.",
    exploreEnginesBtn: "سجّل موعدك أو ابدأ الآن",
    sectionTitle: "أهم الأدوات (6 أساسيات + 4 إضافية)",
    sectionSub: "واجهة هادئة ومباشرة: اختر ما تحتاجه الآن أو اكتب/سجّل صوتك في المربع الذكي.",
    qsTitle: "💬 سولف معي عادي أو احكِ مشكلتك؛ أردّ عليك وأوجّهك للأداة المناسبة وأجهّزها لك:",
    smartGoBtn: "أرسل للمستشار 💬",
    showAllToolsBtn: "📂 تصفح جميع الأدوات (8) ↓",
    hideExtraToolsBtn: "🔼 عرض الـ 5 أدوات الأساسية فقط",
    catAll: "✨ الكل",
    catWork: "💼 شغل ومال",
    catLife: "📅 مواعيد وبيت ومشاوير",
    catWellness: "🧳 سفر وصحة ودراسة",
    qs1: "📅 سجل أهم المواعيد شو عندي اليوم",
    qs2: "🏠 تقسيم الراتب وميزانية البيت",
    qs3: "🧳 مخطط السفر والحقائب",
    qs4: "🧾 إصدار فاتورة أو حساب الأرباح",
    openTool: "فتح الأداة",
    magicTag: "⚡ جاهز",
    attachBtn: "＋ ملف / صورة",
    voiceStart: "🎙️ صوت",
    voiceStop: "⏹️ إيقاف",
    voiceListening: "🎙️ جاري الاستماع... تحدث الآن",
    voiceUnsupported: "المتصفح لا يدعم الصوت المباشر، يمكنك الكتابة أو استخدام الأزرار.",
    voiceDone: "✅ تم تحويل صوتك إلى نص",
    fillSample: "✨ مثال سريع",
    runBtn: "توليد وحفظ النتيجة الآن ⚡",
    clearBtn: "مسح",
    outputHeader: "النتيجة والجدول الجاهز",
    exportIcsBtn: "📅 تقويم الهاتف (.ics)",
    exportCsvBtn: "📊 تصدير Excel / CSV",
    printBtn: "🧾 طباعة / PDF",
    copyBtn: "📋 نسخ",
    copiedBtn: "✅ تم النسخ",
    emptyOutput: "أدخل بياناتك في الواجهة العلوية واضغط زر التوليد لتحصل على نتيجة مرتبة وجاهزة.",
    aiCallNav: "📞 المساعد الذكي",
    settingsBtn: "⚙️ الإعدادات",
    footerTag: "أدوات عملية مريحة وسهلة لكل يوم",
    footerCompanyCol: "شركة",
    footerLegalCol: "قانوني",
    linkUseCases: "حالات الاستخدام ↗",
    linkContact: "اتصال وتواصل ↗",
    linkSecurity: "حماية وأمان ↗",
    linkRefund: "سياسة الاشتراك والإلغاء ↗",
    linkPrivacy: "سياسة الخصوصية ↗",
    linkTerms: "شروط الخدمة",
    linkCookies: "سياسة ملفات تعريف الارتباط",
    linkSubprocessors: "المعالجات الفرعية",
    accBadge: "مساحة عمل Clarix AI • إعداد الحساب",
    accTitle: "إنشاء حساب وتخصيص مساحة العمل",
    accSub: "خطوات سريعة لتجهيز هويتك التجارية وترويسة فواتيرك وعملتك المفضلة.",
    step1Lbl: "الهوية الأساسية",
    step2Lbl: "تخصيص العملة والنشاط",
    step3Lbl: "لوحة الحساب الجاهزة",
    accNameLbl: "الاسم الكامل",
    accBrandLbl: "اسم الشركة أو المشروع (للفواتير)",
    accEmailLbl: "البريد الإلكتروني الرسمي",
    accPhoneLbl: "رقم الهاتف / واتساب للترويسة",
    accNextBtn: "التالي: تخصيص العملة والنشاط ←",
    accRoleLbl: "طبيعة استخدامك الأساسية",
    roleFreelancer: "💼 مستقل / مقدم خدمات",
    roleBusiness: "🏢 شركة / متجر تجاري",
    roleStartup: "🚀 مشروع ناشئ / تقني",
    rolePersonal: "🏠 حياة شخصية ومواعيد وبيت",
    accCurLbl: "العملة الافتراضية المعتمدة",
    accTaxLbl: "الرقم الضريبي أو السجل (اختياري)",
    accLogoLbl: "⭐ شعار شركتك الخاص للفواتير (ميزة Pro)",
    accColorLbl: "⭐ لون ترويسة الفاتورة الرسمي (ميزة Pro)",
    accBackBtn: "→ رجوع",
    accFinishBtn: "إنشاء الحساب وتفعيل مساحة العمل ✓",
    verifiedBadge: "✓ حساب مُفعّل",
    editProfileBtn: "✏️ تعديل البيانات",
    statPlanLbl: "الباقة الحالية",
    statCurLbl: "العملة المربوطة",
    statHeaderLbl: "ترويسة الفواتير",
    statReadyVal: "جاهزة للطباعة ✓",
    quickLaunchTitle: "ابدأ مباشرة بأحد أدواتك:",
    qlInvoice: "📅 سجل أهم المواعيد",
    qlProfit: "🏠 تقسيم الراتب والبيت",
    qlContract: "🧾 إصدار فاتورة",
    dashUpgradeBtn: "⭐ ترقية الحساب إلى Pro",
    accLogoutBtn: "تسجيل خروج",
    crmBadge: "مساحة أعمال Pro • دفتر العملاء وملخص الأرباح",
    crmTitle: "لوحة الأرباح الشهرية ودفتر العملاء",
    crmSub: "تابع إجمالي فواتيرك وأرباحك المسجلة، واحفظ عملاءك الدائمين لإصدار الفواتير بضغطة واحدة.",
    crmAddClientTitle: "➕ إضافة عميل دائم إلى دفترك",
    crmSaveBtn: "حفظ العميل في الدفتر ✓",
    crmExportBtn: "📊 تصدير تقرير الشهر Excel",
    crmSavedListTitle: "👥 العملاء المحفوظون (اضغط لإصدار فاتورة فورية)",
    contactBadge: "تواصل مباشر",
    contactTitle: "تواصل معنا",
    contactSub: "اختر الوسيلة الأسرع للتواصل المباشر مع فريق Clarix AI:",
    xChannelTitle: "حسابنا الرسمي على منصة X",
    xChannelSub: "@clarix0_ai — مراسلة ومتابعة مباشرة",
    waChannelTitle: "واتساب مباشر",
    callBadge: "المساعد الذكي لأدوات Clarix AI",
    callTitle: "المساعد الذكي",
    callSub: "احكِ مشكلتك أو شو عندك اليوم، ويرشدك المساعد فوراً للأداة المناسبة.",
    callReadyState: "جاهز للمساعدة الصوتية أو النصية",
    startSpeakBtn: "🎙️ ابدأ التحدث الآن",
    stopSpeakBtn: "⏹️ إنهاء التحدث",
    topicProfit: "📅 سجل أهم المواعيد",
    topicSplit: "🏠 تقسيم الراتب وميزانية البيت",
    topicInvoice: "🧳 مخطط السفر والحقائب",
    topicDebt: "💰 حساب الأرباح وفرق الصرف",
    topicContract: "🧾 إصدار فاتورة أو فحص كود",
    initialBotMsg: "أهلاً بك! قل لي شو عندك اليوم أو أي مشكلة تواجهك وسأفتح لك الأداة المناسبة فوراً.",
    sendBtn: "إرسال",
    settingsBadge: "تخصيص التجربة",
    settingsTitle: "إعدادات الموقع البسيطة",
    fontSizeTitle: "حجم الخط المريح للقراءة",
    fontSizeDesc: "تكبير أو تصغير النصوص داخل الموقع والأدوات",
    fontNormal: "عادي",
    fontLarge: "كبير",
    defCurrencyTitle: "العملة الافتراضية في أدوات المال",
    defCurrencyDesc: "تظهر تلقائياً عند فتح أدوات الربح والفواتير والميزانية",
    voiceToggleTitle: "نطق ردود المساعد صوتياً",
    voiceToggleDesc: "قراءة رد المساعد بصوت واضح أثناء الاستخدام",
    gateSub: "مرحباً بك! أنشئ حسابك أو سجّل دخولك للمتابعة",
    gateSkipBtn: "تخطي ↗",
    gateSignupTab: "إنشاء حساب",
    gateLoginTab: "تسجيل دخول",
    gateContinueBtn: "متابعة واختيار الباقة ←",
    gatePlansTitle: "اختر الباقة المناسبة لحسابك",
    gatePlansSub: "يمكنك اختيار الباقة المناسبة أو المتابعة مباشرة",
    cycleMonthly: "شهري",
    cycleYearly: "سنوي (وفر شهرين)",
    tierSuper: "سوبر ألترا",
    chooseSuperTierBtn: "اختيار سوبر ألترا",
    tierPro: "البرو",
    tierUltra: "الألترا",
    chooseProTierBtn: "اختيار البرو",
    chooseUltraTierBtn: "اختيار الألترا",
    shareLinkBtn: "🔗 نسخ رابط النتيجة",
    activeSubNotice: "اشتراكك المدفوع مُفعّل حالياً.",
    cancelSubBtn: "إلغاء الاشتراك",
    activeTrackerTitle: "✅ متابعة المهام والخطط المحفوظة",
    sharedBadge: "بطاقة مشاركة تفاعلية • Clarix AI",
    sharedTitle: "معاينة النتيجة والعرض التفاعلي",
    sharedSub: "نسخة جاهزة للمشاركة مع العميل أو الشريك أو الزميل.",
    closeBtn: "إغلاق",
    heroPromoChip: "🎁 عرض خاص: Pro بـ $2/شهر أو $20/سنة",
    proModalBadge: "اشتراك Clarix AI Pro • جميع الميزات الاحترافية",
    proModalTitle: "الترقية إلى الاشتراك المدفوع",
    proModalSub: "اختر الباقة المناسبة لعملك واطّلع على طرق الدفع الآمنة والمعتمدة.",
    payMethodsTitle: "طرق الدفع المضمونة والآمنة",
    payMethodsNote: "تتم المدفوعات الإلكترونية عبر بوابات دفع عالمية موثوقة ومشفرة (Stripe / Apple Pay / Google Pay / Visa / Mastercard). وللمناطق التي تتطلب تنسيقاً مباشراً، تتوفر قنوات تواصل رسمية موثقة.",
    payOpt1Title: "💳 بطاقات Visa / Mastercard وApple Pay / Google Pay",
    payOpt1Sub: "دفع إلكتروني مشفر عبر بوابة دفع معتمدة مع إيصال فوري",
    payOpt2Title: "🛡️ تأكيد مباشر عبر القنوات الرسمية لـ Clarix AI",
    payOpt2Sub: "تواصل مباشر عبر @clarix0_ai أو الرقم المعتمد لتفعيل الاشتراك",
    confirmProBtn: "تأكيد طلب الاشتراك وحفظ الاختيار",
    verifyOfficialBtn: "التحقق من الحساب الرسمي @clarix0_ai ↗"
  },
  en: {
    dashNav: "📊 My Dashboard",
    historyNav: "🗂️ Saved History",
    historyBadge: "Local Archive • Saved on Device",
    historyTitle: "Saved Results & Invoices",
    historySub: "Reopen any saved appointment, invoice, or schedule in one tap.",
    clearHistoryBtn: "Clear History",
    monthlyLinkLbl: "Monthly Checkout Link (Stripe / LemonSqueezy)",
    yearlyLinkLbl: "Yearly Checkout Link (Stripe / LemonSqueezy)",
    contactNav: "Contact Us ↗",
    proNav: "⭐ Pro Plan",
    createAccountNav: "Create Account",
    heroPill: "⚡ 10 Focused, Clean Tools for Work & Life • Zero Clutter",
    companyBio: "Track key appointments & commitments, plan your salary & household budget, calculate profit & FX guard, issue invoices, and plan trips & study with calm, distinct layouts.",
    exploreEnginesBtn: "Log Appointment or Start Now",
    sectionTitle: "Core Tools (6 Essentials + 4 Extras)",
    sectionSub: "Calm, clear workspace: pick what you need right now or type/speak in the smart bar.",
    qsTitle: "💬 Chat naturally or share your problem—I'll reply, guide you, and pre-fill the right tool:",
    smartGoBtn: "Chat & Guide 💬",
    showAllToolsBtn: "📂 Browse All Tools (8) ↓",
    hideExtraToolsBtn: "🔼 Show Core 5 Tools Only",
    catAll: "✨ All",
    catWork: "💼 Work & Finance",
    catLife: "📅 Appointments, Home & Trips",
    catWellness: "🧳 Travel, Health & Study",
    qs1: "📅 Key Appointments & What's On Today",
    qs2: "🏠 Split Salary & Home Budget",
    qs3: "🧳 Travel Budget & Packing",
    qs4: "🧾 Invoice or Profit Calculator",
    openTool: "Open Tool",
    magicTag: "⚡ Ready",
    attachBtn: "＋ File / Image",
    voiceStart: "🎙️ Voice",
    voiceStop: "⏹️ Stop",
    voiceListening: "🎙️ Listening... speak now",
    voiceUnsupported: "Live voice is unsupported in this browser; use text or quick buttons.",
    voiceDone: "✅ Voice converted to text",
    fillSample: "✨ Quick Sample",
    runBtn: "Generate & Save Result ⚡",
    clearBtn: "Clear",
    outputHeader: "Ready Result & Schedule",
    exportIcsBtn: "📅 Phone Calendar (.ics)",
    exportCsvBtn: "📊 Export Excel / CSV",
    printBtn: "🧾 Print / PDF",
    copyBtn: "📋 Copy",
    copiedBtn: "✅ Copied",
    emptyOutput: "Enter your details above and click generate to get a clean, ready result.",
    aiCallNav: "📞 Smart Assistant",
    settingsBtn: "⚙️ Settings",
    footerTag: "Calm, practical tools for everyday work & life",
    footerCompanyCol: "Company",
    footerLegalCol: "Legal",
    linkUseCases: "Use Cases ↗",
    linkContact: "Contact Us ↗",
    linkSecurity: "Security ↗",
    linkRefund: "Subscription Policy ↗",
    linkPrivacy: "Privacy Policy ↗",
    linkTerms: "Terms of Service",
    linkCookies: "Cookie Policy",
    linkSubprocessors: "Subprocessors",
    accBadge: "Clarix AI Workspace • Account Setup",
    accTitle: "Create Account & Configure Workspace",
    accSub: "Quick setup for your business identity, invoice header, and currency.",
    step1Lbl: "Identity",
    step2Lbl: "Currency & Role",
    step3Lbl: "Dashboard Ready",
    accNameLbl: "Full Name",
    accBrandLbl: "Company / Brand Name",
    accEmailLbl: "Official Email",
    accPhoneLbl: "Phone / WhatsApp",
    accNextBtn: "Next: Currency & Role ←",
    accRoleLbl: "Primary Usage",
    roleFreelancer: "💼 Freelancer",
    roleBusiness: "🏢 Business / Store",
    roleStartup: "🚀 Startup / Founder",
    rolePersonal: "🏠 Personal Life & Appointments",
    accCurLbl: "Default Currency",
    accTaxLbl: "Tax / Registration ID (Optional)",
    accLogoLbl: "⭐ Custom Invoice Logo (Pro)",
    accColorLbl: "⭐ Official Invoice Color (Pro)",
    accBackBtn: "→ Back",
    accFinishBtn: "Save & Activate Workspace ✓",
    verifiedBadge: "✓ Active",
    editProfileBtn: "✏️ Edit",
    statPlanLbl: "Current Plan",
    statCurLbl: "Currency",
    statHeaderLbl: "Invoice Header",
    statReadyVal: "Print-Ready ✓",
    quickLaunchTitle: "Jump straight into a tool:",
    qlInvoice: "📅 Key Appointments",
    qlProfit: "🏠 Salary & Home Budget",
    qlContract: "🧾 Issue Invoice",
    dashUpgradeBtn: "⭐ Upgrade to Pro",
    accLogoutBtn: "Log Out",
    crmBadge: "Pro Workspace • Clients & Profit",
    crmTitle: "Monthly Profit & Client Book",
    crmSub: "Track recorded invoices & profits and save repeat clients.",
    crmAddClientTitle: "➕ Add Client",
    crmSaveBtn: "Save Client ✓",
    crmExportBtn: "📊 Export Monthly Excel",
    crmSavedListTitle: "👥 Saved Clients (Tap to Invoice)",
    contactBadge: "Direct Contact",
    contactTitle: "Contact Us",
    contactSub: "Reach Clarix AI directly:",
    xChannelTitle: "Official X Profile",
    xChannelSub: "@clarix0_ai",
    waChannelTitle: "Direct WhatsApp",
    callBadge: "Clarix Smart Assistant",
    callTitle: "Smart Assistant",
    callSub: "Tell me what's on your plate today and I'll open the best tool.",
    callReadyState: "Ready for voice or text",
    startSpeakBtn: "🎙️ Start Speaking",
    stopSpeakBtn: "⏹️ Stop Speaking",
    topicProfit: "📅 Key Appointments",
    topicSplit: "🏠 Salary & Home Budget",
    topicInvoice: "🧳 Travel Budget & Packing",
    topicDebt: "💰 Profit & FX Guard",
    topicContract: "🧾 Invoice or Code Audit",
    initialBotMsg: "Welcome! Tell me what you have scheduled or what problem you want solved and I'll open the right tool.",
    sendBtn: "Send",
    settingsBadge: "Preferences",
    settingsTitle: "Website Settings",
    fontSizeTitle: "Reading Font Size",
    fontSizeDesc: "Adjust text size across the workspace",
    fontNormal: "Normal",
    fontLarge: "Large",
    defCurrencyTitle: "Default Currency",
    defCurrencyDesc: "Used across budget, profit, and invoice tools",
    voiceToggleTitle: "Speak Assistant Replies",
    voiceToggleDesc: "Read assistant responses aloud",
    gateSub: "Welcome! Create an account or log in to continue",
    gateSkipBtn: "Skip ↗",
    gateSignupTab: "Create Account",
    gateLoginTab: "Log In",
    gateContinueBtn: "Continue to Plans →",
    gatePlansTitle: "Choose a Plan",
    gatePlansSub: "Select a plan or continue directly",
    cycleMonthly: "Monthly",
    cycleYearly: "Yearly (Save 2 Mos)",
    tierSuper: "Super Ultra",
    chooseSuperTierBtn: "Choose Super Ultra",
    tierPro: "Pro",
    tierUltra: "Ultra",
    chooseProTierBtn: "Choose Pro",
    chooseUltraTierBtn: "Choose Ultra",
    shareLinkBtn: "🔗 Copy Result Link",
    activeSubNotice: "Subscription active.",
    cancelSubBtn: "Cancel Subscription",
    activeTrackerTitle: "✅ Saved Tasks & Tracker",
    sharedBadge: "Interactive Share Card • Clarix AI",
    sharedTitle: "Result Preview",
    sharedSub: "Ready to share with client or partner.",
    closeBtn: "Close",
    heroPromoChip: "🎁 Launch Offer: Pro $2/mo or $20/yr",
    proModalBadge: "Clarix AI Pro • Full Suite",
    proModalTitle: "Upgrade Subscription",
    proModalSub: "Choose your plan and payment method.",
    payMethodsTitle: "Secure Payment Methods",
    payMethodsNote: "Processed via encrypted global gateways (Stripe / Apple Pay / Google Pay / Visa / Mastercard) or official verified channels.",
    payOpt1Title: "💳 Visa / Mastercard, Apple Pay & Google Pay",
    payOpt1Sub: "Encrypted online payment with instant receipt",
    payOpt2Title: "🛡️ Direct Verification via Official Clarix AI Channels",
    payOpt2Sub: "Coordinate directly via @clarix0_ai or official phone",
    confirmProBtn: "Confirm Plan Selection",
    verifyOfficialBtn: "Verify Official Handle @clarix0_ai ↗"
  }
};

// 8 Unified, High-Impact Tools (5 Core + 3 Expanded) — Merged Without Redundancy
const TOOLS_DATA = [
  {
    id: 20, num: "01", category: "life", icon: "📅", stageType: "appointments_agenda_engine",
    theme: { main: "#0f766e", secondary: "#0284c7", tint: "#f0fdfa", border: "#99f6e4", badgeBg: "#ccfbf1", shadow: "rgba(15, 118, 110, 0.24)" },
    ar: {
      modeLabel: "الأجندة الذكية والمواعيد (مع كشف الاستعداد المسبق)",
      title: "شو عندي اليوم؟ سجل مواعيدك وأولوياتك واحسب وقت الاستعداد",
      simpleDesc: "يرتّب مواعيدك زمنياً، يميّز المهم منها، ويحسب لك تلقائياً وقت الاستعداد قبل أهم موعد مع تصدير للتقويم (.ics) أو Excel.",
      stageTitle: "📌 أضف مواعيدك والتزاماتك الآن (أو اختر موعداً جاهزاً بنقرة)",
      presets: [
        "اجتماع مهم الساعة 11:00 صباحاً",
        "متابعة عميل أو تسليم ملف اليوم",
        "دفع التزام أو فاتورة مستحقة",
        "مراجعة عائلية أو موعد شخصي مساءً"
      ],
      fields: [{ key: "agendaDayTitle", label: "عنوان جدول اليوم", placeholder: "مواعيد والتزامات اليوم" }, { key: "agendaOwner", label: "الأولوية الأساسية لليوم", placeholder: "إنجاز أهم موعد بتركيز" }],
      inputLabel: "ملاحظة سريعة للمواعيد (اختياري):",
      placeholder: "مثال: جهّز الملف قبل الموعد بربع ساعة...",
      sampleFields: { agendaDayTitle: "جدول مواعيدي اليوم", agendaOwner: "التركيز على أهم موعد" },
      sampleText: "الالتزام بالمواعيد المحددة بدقة."
    },
    en: {
      modeLabel: "Smart Agenda & Prep Buffer Engine",
      title: "What's On Today? Log Appointments & Smart Prep Time",
      simpleDesc: "Sorts your appointments chronologically, flags priority items, calculates prep buffer before your top event, and exports .ics or Excel.",
      stageTitle: "📌 Add Your Appointments & Commitments",
      presets: [
        "Key meeting at 11:00 AM",
        "Client follow-up or deliverable today",
        "Bill or commitment payment due",
        "Personal or family appointment this evening"
      ],
      fields: [{ key: "agendaDayTitle", label: "Agenda Title", placeholder: "Today's Appointments" }, { key: "agendaOwner", label: "Top Daily Focus", placeholder: "Hit top commitment" }],
      inputLabel: "Quick agenda note (optional):",
      placeholder: "e.g. Prep notes 15 mins ahead...",
      sampleFields: { agendaDayTitle: "Today's Key Appointments", agendaOwner: "Top commitment first" },
      sampleText: "Stay on top of today's schedule."
    }
  },
  {
    id: 14, num: "02", category: "life", icon: "🏠", stageType: "home_budget_engine",
    theme: { main: "#059669", secondary: "#0d9488", tint: "#ecfdf5", border: "#a7f3d0", badgeBg: "#d1fae5", shadow: "rgba(5, 150, 105, 0.24)" },
    ar: {
      modeLabel: "الراتب وميزانية البيت وسجل المصاريف والطعام",
      title: "توزيع الدخل والراتب على البيت والادخار وسجل مصاريف اليوم",
      simpleDesc: "يوزّع راتبك على الأسابيع والادخار، ويسجّل مصاريفك اليومية والطعام بالتاريخ، ويحسب مخصص آخر 7 أيام وسيناريو طوارئ +20%.",
      stageTitle: "💵 حدد الدخل الشهري والالتزامات الثابتة ونسبة الادخار",
      fields: [{ key: "monthlyIncome", label: "الراتب أو الدخل الشهري", placeholder: "1000" }, { key: "currency", label: "العملة", placeholder: "USD / SYP / SAR" }],
      inputLabel: "هدف ادخار أو ملاحظة (اختياري):",
      placeholder: "مثال: صندوق طوارئ أو التزام شهري...",
      sampleFields: { monthlyIncome: "1000", currency: "USD" },
      sampleText: "توزيع الراتب الشهري على البيت والادخار."
    },
    en: {
      modeLabel: "Salary Split, Home Budget & Dated Expense Log",
      title: "Monthly Income Split, 4-Week Budget & Dated Spend Log",
      simpleDesc: "Splits monthly income across weeks & savings, logs dated daily/food spend, and shows last-7-day safety & +20% emergency impact.",
      stageTitle: "💵 Set Monthly Income, Fixed Bills & Savings %",
      fields: [{ key: "monthlyIncome", label: "Monthly Income", placeholder: "1000" }, { key: "currency", label: "Currency", placeholder: "USD / EUR / SAR" }],
      inputLabel: "Savings goal or note (optional):",
      placeholder: "e.g. Emergency fund...",
      sampleFields: { monthlyIncome: "1000", currency: "USD" },
      sampleText: "Monthly household budget plan."
    }
  },
  {
    id: 1, num: "03", category: "work", icon: "📊", stageType: "unit_economics_engine",
    theme: { main: "#0284c7", secondary: "#2563eb", tint: "#f0f9ff", border: "#bae6fd", badgeBg: "#e0f2fe", shadow: "rgba(2, 132, 199, 0.24)" },
    ar: {
      modeLabel: "حاسبة صافي الربح والتسعير وحماية الصرف",
      title: "اعرف صافي ربحك الحقيقي ونقطة التعادل والسعر الآمن",
      simpleDesc: "تحسب صافي الربح بعد العمولات والتكاليف ونقطة التعادل، وتعطيك 3 باقات تسعير مع حاسبة فرق الصرف/العمولة وربط مباشر للفاتورة.",
      stageTitle: "📈 اضبط الإيراد والعمولات والتكاليف المباشرة والثابتة",
      fields: [{ key: "revenue", label: "المبلغ أو سعر البيع", placeholder: "2500" }, { key: "currency", label: "العملة", placeholder: "USD / SYP / SAR" }],
      inputLabel: "ملاحظات التسعير أو فرق الصرف (اختياري):",
      placeholder: "مثال: عمولة تحويل أو فرق صرف...",
      sampleFields: { revenue: "2500", currency: "USD" },
      sampleText: "حساب صافي الربح والباقات."
    },
    en: {
      modeLabel: "Net Profit, Pricing Tiers & FX Guard",
      title: "True Net Profit, Break-Even, Tiers & FX Safety Guard",
      simpleDesc: "Computes net profit after fees & costs, break-even, 3 pricing tiers, FX/fee safety check, and 1-click invoice handoff.",
      stageTitle: "📈 Adjust Revenue, Fees, Direct & Fixed Costs",
      fields: [{ key: "revenue", label: "Gross Revenue / Price", placeholder: "2500" }, { key: "currency", label: "Currency", placeholder: "USD / EUR / SAR" }],
      inputLabel: "Pricing or FX notes (optional):",
      placeholder: "e.g. Transfer fee or FX rate...",
      sampleFields: { revenue: "2500", currency: "USD" },
      sampleText: "Net profit and pricing tiers."
    }
  },
  {
    id: 4, num: "04", category: "work", icon: "🧾", stageType: "invoice_receipt_pro",
    theme: { main: "#0369a1", secondary: "#0d9488", tint: "#f0f9ff", border: "#7dd3fc", badgeBg: "#e0f2fe", shadow: "rgba(3, 105, 161, 0.24)" },
    ar: {
      modeLabel: "صانع الفواتير وعروض الأسعار (PDF / واتساب)",
      title: "إصدار فاتورة أو عرض سعر مرتب للطباعة والإرسال",
      simpleDesc: "أضف البنود والكميات والأسعار والدفعة المستلمة ليحسب لك الإجمالي والمتبقي فوراً مع رسالة إرسال جاهزة وطباعة PDF.",
      stageTitle: "🧾 أضف بنود الفاتورة أو عرض السعر واختر نوع المستند",
      fields: [{ key: "clientName", label: "اسم العميل / الجهة", placeholder: "مثال: مؤسسة الأفق" }, { key: "firstDeposit", label: "الدفعة المستلمة", placeholder: "500" }],
      inputLabel: "ملاحظة أو شرط دفع أسفل الفاتورة:",
      placeholder: "مثال: المتبقي عند التسليم...",
      sampleFields: { clientName: "مؤسسة الأفق", firstDeposit: "500" },
      sampleText: "شكراً لتعاملكم معنا."
    },
    en: {
      modeLabel: "Invoice & Quote Maker (PDF / WhatsApp)",
      title: "Clean Printable Invoice & Quote Generator",
      simpleDesc: "Add line items, quantities, prices, and deposit to calculate total & balance due with ready client message and PDF print.",
      stageTitle: "🧾 Add Line Items & Choose Document Type",
      fields: [{ key: "clientName", label: "Client Name", placeholder: "e.g. Horizon Co." }, { key: "firstDeposit", label: "Deposit Paid", placeholder: "500" }],
      inputLabel: "Payment terms / note:",
      placeholder: "e.g. Balance due on delivery...",
      sampleFields: { clientName: "Horizon Co.", firstDeposit: "500" },
      sampleText: "Thank you for your business."
    }
  },
  {
    id: 12, num: "05", category: "wellness", icon: "🧳", stageType: "travel_planner_engine",
    theme: { main: "#2563eb", secondary: "#4f46e5", tint: "#eff6ff", border: "#bfdbfe", badgeBg: "#dbeafe", shadow: "rgba(37, 99, 235, 0.24)" },
    ar: {
      modeLabel: "مخطط السفر اليومي والميزانية والحقائب",
      title: "جدول أيام الرحلة اليومي وحاسبة الميزانية وقائمة الحقائب",
      simpleDesc: "يقسّم ميزانية السفر مع احتياطي طوارئ على أيام الرحلة والمسافرين مع قائمة حقائب تفاعلية وتصدير للتقويم.",
      stageTitle: "✈️ حدد عدد الأيام والميزانية الكلية وعدد المسافرين",
      fields: [{ key: "destination", label: "الوجهة أو نوع السفر", placeholder: "مثال: دبي / إسطنبول / عمل" }, { key: "tripType", label: "النوع (صيفي / شتوي / عمل)", placeholder: "صيفي" }],
      inputLabel: "أغراض إضافية للحقيبة (اختياري):",
      placeholder: "مثال: شاحن متنقل، نظارة...",
      sampleFields: { destination: "رحلة 5 أيام", tripType: "صيفي" },
      sampleText: "شاحن متنقل، مستندات السفر"
    },
    en: {
      modeLabel: "Day-by-Day Travel Budget & Packing",
      title: "Daily Trip Plan, Budget Split & Packing Checklist",
      simpleDesc: "Divides travel budget with emergency buffer across trip days & travelers with interactive packing list and calendar export.",
      stageTitle: "✈️ Set Trip Days, Total Budget & Travelers",
      fields: [{ key: "destination", label: "Destination / Trip", placeholder: "e.g. Dubai / Istanbul" }, { key: "tripType", label: "Type (summer / winter / business)", placeholder: "summer" }],
      inputLabel: "Extra items to pack (optional):",
      placeholder: "e.g. Power bank, adapter...",
      sampleFields: { destination: "5-Day Trip", tripType: "summer" },
      sampleText: "Power bank, travel docs"
    }
  },
  // --- 3 Expanded Unified Tools ---
  {
    id: 2, num: "06", category: "work", icon: "🛡️", stageType: "contract_audit_engine",
    theme: { main: "#b45309", secondary: "#d97706", tint: "#fffbeb", border: "#fcd34d", badgeBg: "#fef3c7", shadow: "rgba(180, 83, 9, 0.24)" },
    ar: {
      modeLabel: "فاحص العقود وكاشف الفخاخ والبديل الآمن",
      title: "افحص بنود الاتفاق أو العقد واكشف الفخاخ فوراً",
      simpleDesc: "اضغط على البنود الجاهزة أو الصق نص العقد ليحدّد لك البنود الخطرة مع شرح واقعي وصياغة بديلة متوازنة جاهزة للنسخ.",
      stageTitle: "🔍 اضغط على بند شائع للفحص أو الصق نص الاتفاق بالأسفل",
      presets: [
        "يتجدد تلقائياً لمدة سنة ما لم يتم الإشعار بـ 60 يوماً",
        "تأجيل الدفعة النهائية دون سقف زمني",
        "غرامة تأخير 15% أسبوعياً وشرط جزائي",
        "تنتقل الملكية قبل السداد مع تعديلات مفتوحة"
      ],
      fields: [{ key: "contractType", label: "نوع العقد", placeholder: "عمل / توريد / شراكة" }, { key: "partyRole", label: "صفتك في العقد", placeholder: "مقدّم خدمة / عميل" }],
      inputLabel: "نص العقد أو البنود:",
      placeholder: "الصق بنود العقد هنا...",
      sampleFields: { contractType: "عقد عمل", partyRole: "مقدّم خدمة" },
      sampleText: "يتجدد تلقائياً لمدة سنة، ويحق تأجيل الدفعة النهائية دون سقف زمني، مع غرامة تأخير 15% أسبوعياً."
    },
    en: {
      modeLabel: "Contract Risk Scanner & Safe Rewriter",
      title: "Spot Contract Traps & Copy Balanced Clauses",
      simpleDesc: "Tap common clauses or paste contract text to highlight risky terms with practical impact and balanced replacements.",
      stageTitle: "🔍 Tap a Sample Clause or Paste Contract Text Below",
      presets: [
        "Auto-renews for 12 months unless noticed 60 days ahead",
        "Final payment held indefinitely",
        "15% weekly late penalty",
        "IP transfers upon creation with unlimited revisions"
      ],
      fields: [{ key: "contractType", label: "Contract Type", placeholder: "Service / Supply" }, { key: "partyRole", label: "Your Role", placeholder: "Provider / Client" }],
      inputLabel: "Contract text:",
      placeholder: "Paste contract clauses here...",
      sampleFields: { contractType: "Service Agreement", partyRole: "Provider" },
      sampleText: "Auto-renews for 12 months; final payment held indefinitely, with a 15% weekly late penalty."
    }
  },
  {
    id: 13, num: "07", category: "wellness", icon: "🥗", stageType: "health_calories_engine",
    theme: { main: "#16a34a", secondary: "#059669", tint: "#f0fdf4", border: "#86efac", badgeBg: "#dcfce7", shadow: "rgba(22, 163, 74, 0.24)" },
    ar: {
      modeLabel: "السعرات والماء وجدول الوجبات والأطعمة",
      title: "حاسبة السعرات والبروتين والماء وسجل الوجبات بالتاريخ",
      simpleDesc: "تحسب احتياجك اليومي من السعرات والبروتين والماء وتتيح تسجيل الوجبات والأطعمة بالتاريخ مع ملخص تلقائي.",
      stageTitle: "⚖️ أدخل الوزن والطول والعمر والهدف الصحي",
      fields: [{ key: "goalType", label: "الهدف (تنحيف / تثبيت / عضل)", placeholder: "تنحيف" }, { key: "mealsCount", label: "عدد الوجبات يومياً", placeholder: "3" }],
      inputLabel: "ملاحظات صحية (اختياري):",
      placeholder: "مثال: مشي يومي 30 دقيقة...",
      sampleFields: { goalType: "تنحيف", mealsCount: "3" },
      sampleText: "جدول وجبات وماء يومي."
    },
    en: {
      modeLabel: "Calories, Water & Dated Meal Tracker",
      title: "Daily Calories, Protein, Hydration & Dated Meal Log",
      simpleDesc: "Calculates daily calories, protein, and hydration plus a dated meal & food log with automatic summary.",
      stageTitle: "⚖️ Enter Weight, Height, Age & Goal",
      fields: [{ key: "goalType", label: "Goal (lose / maintain / muscle)", placeholder: "lose" }, { key: "mealsCount", label: "Meals / Day", placeholder: "3" }],
      inputLabel: "Health notes (optional):",
      placeholder: "e.g. 30 min daily walk...",
      sampleFields: { goalType: "lose", mealsCount: "3" },
      sampleText: "Daily meal and water plan."
    }
  },
  {
    id: 15, num: "08", category: "wellness", icon: "⏳", stageType: "study_planner_engine",
    theme: { main: "#7c3aed", secondary: "#6366f1", tint: "#f5f3ff", border: "#ddd6fe", badgeBg: "#ede9fe", shadow: "rgba(124, 58, 237, 0.24)" },
    ar: {
      modeLabel: "جدول الدراسة والمراجعة العكسية (.ics)",
      title: "قسّم المنهج أو المشروع على الأيام المتبقية بدقة",
      simpleDesc: "يحسب الكمية المطلوبة يومياً قبل الموعد أو الامتحان ويخصّص أياماً للمراجعة النهائية مع تصدير للتقويم.",
      stageTitle: "📚 أدخل إجمالي الصفحات/الدروس والأيام المتبقية",
      fields: [{ key: "subjectName", label: "اسم المادة أو المشروع", placeholder: "مثال: مادة الاقتصاد" }, { key: "unitType", label: "الوحدة (صفحة / درس)", placeholder: "صفحة" }],
      inputLabel: "ملاحظة (اختياري):",
      placeholder: "مثال: مراجعة سريعة آخر يومين...",
      sampleFields: { subjectName: "خطة الدراسة", unitType: "صفحة" },
      sampleText: "جدول دراسة يومي."
    },
    en: {
      modeLabel: "Reverse Study & Exam Schedule (.ics)",
      title: "Daily Study Target & Revision Schedule",
      simpleDesc: "Breaks total pages or lessons across remaining days with dedicated final review days and calendar export.",
      stageTitle: "📚 Enter Total Units, Days Left & Review Days",
      fields: [{ key: "subjectName", label: "Subject / Project", placeholder: "e.g. Economics" }, { key: "unitType", label: "Unit (Pages / Lessons)", placeholder: "Pages" }],
      inputLabel: "Note (optional):",
      placeholder: "e.g. Final 2 days for review...",
      sampleFields: { subjectName: "Study Plan", unitType: "Pages" },
      sampleText: "Daily study schedule."
    }
  }
];

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function copyDirectText(encodedText, btnEl) {
  const decoded = decodeURIComponent(encodedText);
  navigator.clipboard?.writeText(decoded).catch(() => {});
  if (btnEl) {
    const oldText = btnEl.textContent;
    btnEl.textContent = currentLang === 'ar' ? '✅ تم النسخ' : '✅ Copied';
    setTimeout(() => { btnEl.textContent = oldText; }, 1600);
  }
}

function buildDirectWhatsAppHtml(messageText) {
  const isAr = currentLang === 'ar';
  const encoded = encodeURIComponent(messageText);
  return `
    <div class="engine-action-bar">
      <a href="https://wa.me/?text=${encoded}" target="_blank" rel="noopener" class="btn-wa-direct">
        ${isAr ? '📲 إرسال عبر واتساب ↗' : '📲 Send on WhatsApp ↗'}
      </a>
      <button type="button" class="btn-whatsapp" onclick="copyDirectText('${encoded}', this)">
        ${isAr ? '📋 نسخ الملخص' : '📋 Copy Summary'}
      </button>
    </div>
  `;
}

function exportCurrentResultCsv() {
  if (!currentCsvRows || !currentCsvRows.length) return;
  const csvContent = "\uFEFF" + currentCsvRows.map(row =>
    row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
  ).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = currentCsvFilename || 'clarix-export.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadCalendarIcs() {
  if (!currentIcsEvents || !currentIcsEvents.length) return;
  const pad = (n) => String(n).padStart(2, '0');
  const formatIcsDate = (dateObj) => `${dateObj.getFullYear()}${pad(dateObj.getMonth() + 1)}${pad(dateObj.getDate())}`;
  const escIcs = (s) => String(s || '').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\r?\n/g, '\\n');

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Clarix AI//Agenda//EN', 'CALSCALE:GREGORIAN'];
  const baseDate = new Date();
  currentIcsEvents.forEach((ev, idx) => {
    const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + (ev.dayOffset || 0));
    const end = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + (ev.dayOffset || 0) + 1);
    lines.push(
      'BEGIN:VEVENT',
      `UID:clarix-${Date.now()}-${idx}@clarix.ai`,
      `DTSTAMP:${formatIcsDate(baseDate)}T080000Z`,
      `DTSTART;VALUE=DATE:${formatIcsDate(start)}`,
      `DTEND;VALUE=DATE:${formatIcsDate(end)}`,
      `SUMMARY:${escIcs(ev.summary)}`,
      `DESCRIPTION:${escIcs(ev.description)}`,
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = currentIcsFilename || 'clarix-appointments.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function getMonthlyMetrics() {
  try { return JSON.parse(localStorage.getItem(CLARIX_METRICS_KEY) || '{"invoiced":0,"profit":0,"count":0}'); }
  catch { return { invoiced: 0, profit: 0, count: 0 }; }
}

function recordMonthlyMetric(invoicedDelta = 0, profitDelta = 0) {
  const m = getMonthlyMetrics();
  m.invoiced = +(Number(m.invoiced || 0) + Number(invoicedDelta || 0)).toFixed(2);
  m.profit = +(Number(m.profit || 0) + Number(profitDelta || 0)).toFixed(2);
  m.count = (Number(m.count || 0) + 1);
  localStorage.setItem(CLARIX_METRICS_KEY, JSON.stringify(m));
}

function getSavedClients() {
  try {
    const arr = JSON.parse(localStorage.getItem(CLARIX_CRM_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function saveCrmClient(name, phone = '') {
  if (!name || !name.trim()) return;
  const list = getSavedClients();
  const cleanName = name.trim();
  const idx = list.findIndex(c => c.name.toLowerCase() === cleanName.toLowerCase());
  const item = { name: cleanName, phone: phone.trim(), updatedAt: new Date().toISOString().slice(0, 10) };
  if (idx >= 0) list[idx] = { ...list[idx], ...item };
  else list.unshift(item);
  localStorage.setItem(CLARIX_CRM_KEY, JSON.stringify(list.slice(0, 50)));
}

function openProWorkspaceModal() {
  const m = getMonthlyMetrics();
  const clients = getSavedClients();
  const appts = getSavedAppointments();
  const isAr = currentLang === 'ar';

  const stripEl = document.getElementById('monthlySummaryStrip');
  if (stripEl) {
    stripEl.innerHTML = `
      <div class="acc-stat-box">
        <span>${isAr ? 'مواعيد محفوظة' : 'Saved Appointments'}</span>
        <strong style="color:#0f766e;">${appts.length}</strong>
      </div>
      <div class="acc-stat-box">
        <span>${isAr ? 'إجمالي الفواتير' : 'Total Invoiced'}</span>
        <strong>${m.invoiced} ${defaultCurrency}</strong>
      </div>
      <div class="acc-stat-box">
        <span>${isAr ? 'صافي الأرباح' : 'Net Profit'}</span>
        <strong style="color:#059669;">${m.profit} ${defaultCurrency}</strong>
      </div>
    `;
  }

  const listEl = document.getElementById('crmClientsList');
  if (listEl) {
    if (!clients.length) {
      listEl.innerHTML = `<div class="empty-state" style="padding:18px;">${isAr ? 'لا يوجد عملاء محفوظون بعد.' : 'No saved clients yet.'}</div>`;
    } else {
      listEl.innerHTML = clients.map(c => `
        <div class="history-record-card">
          <div>
            <strong>${escapeHtml(c.name)}</strong>
            <div class="history-record-meta" dir="ltr">${escapeHtml(c.phone || '')}</div>
          </div>
          <div class="history-record-actions">
            <button type="button" class="btn-primary" style="padding:6px 12px; font-size:0.82rem;" onclick="launchInvoiceForClient('${encodeURIComponent(c.name)}')">
              ${isAr ? '🧾 فاتورة' : '🧾 Invoice'}
            </button>
          </div>
        </div>
      `).join('');
    }
  }

  const activeTasksEl = document.getElementById('dashboardActiveTasks');
  if (activeTasksEl) {
    if (!appts.length) {
      activeTasksEl.innerHTML = `<div class="empty-state" style="padding:16px;">${isAr ? 'لا توجد مواعيد محفوظة حالياً — افتح أداة «سجل أهم المواعيد» لإضافة مواعيدك.' : 'No appointments saved yet.'}</div>`;
    } else {
      activeTasksEl.innerHTML = appts.map((ap, i) => `
        <div class="task-item-card ${ap.done ? 'done' : ''}" onclick="toggleSavedAppointment(${i})">
          <div class="task-left">
            <span class="task-check">${ap.done ? '✓' : ''}</span>
            <span class="task-text"><strong>${escapeHtml(ap.time || '')}</strong> — ${escapeHtml(ap.title)}</span>
          </div>
          <span class="task-priority-tag">${ap.urgent ? (isAr ? 'مهم ⚡' : 'Urgent ⚡') : (isAr ? 'موعد' : 'Event')}</span>
        </div>
      `).join('');
    }
  }

  document.getElementById('proWorkspaceModal')?.classList.add('open');
}

function getSavedAppointments() {
  try {
    const arr = JSON.parse(localStorage.getItem(CLARIX_APPT_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function saveAppointmentsList(list) {
  localStorage.setItem(CLARIX_APPT_KEY, JSON.stringify(list.slice(0, 100)));
}

function toggleSavedAppointment(idx) {
  const list = getSavedAppointments();
  if (!list[idx]) return;
  list[idx].done = !list[idx].done;
  saveAppointmentsList(list);
  openProWorkspaceModal();
}

function switchDashboardTab(tabName, btnEl) {
  document.querySelectorAll('.dash-tab-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  document.getElementById('dashTabClients')?.classList.toggle('hidden-btn', tabName !== 'clients');
  document.getElementById('dashTabTasks')?.classList.toggle('hidden-btn', tabName !== 'tasks');
  document.getElementById('dashTabTeam')?.classList.toggle('hidden-btn', tabName !== 'team');
}

function launchInvoiceForClient(encodedName) {
  const clientName = decodeURIComponent(encodedName);
  document.getElementById('proWorkspaceModal')?.classList.remove('open');
  openTool(4, false);
  const inp = document.getElementById('qf_clientName');
  if (inp) inp.value = clientName;
}

function transferProfitToInvoice(amount, currency) {
  const isAr = currentLang === 'ar';
  defaultCurrency = currency || defaultCurrency;
  openTool(4, false);
  const rowsList = document.getElementById('invoiceRowsList');
  if (rowsList) {
    rowsList.innerHTML = '';
    addInvoiceLineRow(isAr ? 'الخدمة / المشروع المعتمد' : 'Approved Service / Project', '1', String(amount));
  }
  const depInp = document.getElementById('qf_firstDeposit');
  if (depInp) depInp.value = String(Math.round(amount * 0.5));
  generateSmartDecision();
}

function detectToolFromProblem(rawText) {
  const q = rawText.toLowerCase();
  if (q.includes('موعد') || q.includes('مواعيد') || q.includes('شو عندي') || q.includes('التزام') || q.includes('اجتماع') || q.includes('appointment') || q.includes('agenda')) return 20;
  if (q.includes('راتب') || q.includes('بيت') || q.includes('ميزانية') || q.includes('ادخار') || q.includes('مصروف') || q.includes('salary') || q.includes('budget')) return 14;
  if (q.includes('سفر') || q.includes('رحلة') || q.includes('حقيبة') || q.includes('شنطة') || q.includes('مسافر') || q.includes('travel') || q.includes('trip')) return 12;
  if (q.includes('فاتورة') || q.includes('إيصال') || q.includes('عرض سعر') || q.includes('invoice') || q.includes('quote')) return 4;
  if (q.includes('عقد') || q.includes('فخ') || q.includes('بند') || q.includes('contract')) return 2;
  if (q.includes('سعرات') || q.includes('وزن') || q.includes('بروتين') || q.includes('ماء') || q.includes('calorie')) return 13;
  if (q.includes('دراسة') || q.includes('امتحان') || q.includes('صفحة') || q.includes('منهج') || q.includes('study')) return 15;
  if (q.includes('صرف') || q.includes('عملة') || q.includes('دولار') || q.includes('fx')) return 9;
  if (q.includes('كود') || q.includes('برمجي') || q.includes('خطأ') || q.includes('code')) return 19;
  return 1;
}

function selectRouterRole(role, btnEl) {
  advisorRole = ['all', 'store', 'freelancer', 'student'].includes(role) ? role : 'all';
  document.querySelectorAll('#inlineRolePills .mini-role-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
}

function getAdvisorHistory() {
  try {
    const arr = JSON.parse(localStorage.getItem(CLARIX_ADVISOR_HISTORY_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function saveAdvisorHistory(q, result) {
  const list = getAdvisorHistory();
  list.push({
    q: String(q || '').slice(0, 400),
    reply: String(result.chatReply || result.understood || '').slice(0, 400),
    toolId: result.toolId,
    ts: Date.now()
  });
  localStorage.setItem(CLARIX_ADVISOR_HISTORY_KEY, JSON.stringify(list.slice(-10)));
}

function isPureGreeting(cleanText) {
  const q = String(cleanText || '').trim().toLowerCase()
    .replace(/[؟?!.,،…]+$/g, '')
    .replace(/\s+/g, ' ');
  // Exclude tool/work/finance/health/study/code/travel/invoice/appointment keywords
  if (/(أداة|اداة|أدوات|ادوات|موعد|مواعيد|راتب|ميزانية|ربح|فاتورة|سفر|رحلة|دراسة|امتحان|عقد|كود|سعرات|وزن|صرف)/.test(q)) {
    return false;
  }
  const tokens = q.split(' ');
  if (tokens.length > 5) return false;
  const greetingWords = [
    'مرحبا', 'مرحباً', 'اهلا', 'أهلاً', 'هلا', 'هلو', 'السلام', 'عليكم',
    'كيفك', 'كيف حالك', 'شو أخبارك', 'شو اخبارك', 'كيف امورك', 'كيف أمورك',
    'صباح الخير', 'مساء الخير', 'يسعد مساك', 'يسعد صباحك', 'تمام',
    'شكراً', 'شكرا', 'يعطيك العافية', 'تسلم', 'سولف', 'احكي', 'يحبيبي', 'يا غالي',
    'hi', 'hello', 'hey', 'how are you', 'thanks', 'thank you'
  ];
  return tokens.every(tok => greetingWords.some(gw => tok === gw || q.startsWith(gw)));
}

function isAskingAboutTools(cleanText) {
  const q = String(cleanText || '').trim().toLowerCase();
  return /(شو الأدوات|شو الادوات|ما هي الأدوات|ما هي الادوات|أدوات الموقع|ادوات الموقع|كيف تشتغل الأدوات|كيف تستخدم|قائمة الأدوات|what tools|which tools|how do tools)/.test(q);
}

function extractNumbersAndCurrency(text, fallbackCur) {
  const nums = (String(text || '').match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(',', ''));
  let cur = fallbackCur || 'USD';
  if (/دولار|\$|usd/i.test(text)) cur = 'USD';
  else if (/ليرة|سوري|syp/i.test(text)) cur = 'SYP';
  else if (/ريال|سعودي|sar/i.test(text)) cur = 'SAR';
  else if (/درهم|إماراتي|aed/i.test(text)) cur = 'AED';
  else if (/يورو|€|eur/i.test(text)) cur = 'EUR';
  return { nums, cur };
}

function buildSmartConversationalResponse(cleanText, lang, cur) {
  const isAr = lang === 'ar';
  const { nums, cur: detectedCur } = extractNumbersAndCurrency(cleanText, cur);

  if (isPureGreeting(cleanText)) {
    return {
      understood: isAr ? 'تحية وسوالف ودّية معك' : 'Friendly greeting & chat',
      chatReply: isAr
        ? 'أهلاً وسهلاً فيك يا غالي! أنا تمام الحمد لله، سولف معي عادي بأي موضوع، أو قل لي شو عندك اليوم أو أي أداة حابب تعرف عنها أو تفتحها.'
        : 'Hey there! Doing great, thanks for asking. Chat with me freely or tell me what you need or which tool you want to open.',
      toolId: null,
      alsoSuggest: [20, 14, 1, 4],
      confidence: 0.98,
      toolInput: '',
      fields: {},
      advice: isAr
        ? 'تقدر تسولف معي عادي، أو تطلب فتح أداة محددة مثل المواعيد، الراتب، الفواتير، السفر، الدراسة، العقود، أو الكود.'
        : 'You can chat naturally or ask for any tool like appointments, salary budget, invoices, travel, study, contracts, or code.',
      followUpQuestions: isAr ? ['شو حابب نسولف فيه أو أي شغلة نرتّبها اليوم؟'] : ['What would you like to chat about or organize today?'],
      needsDisclaimer: false
    };
  }

  if (isAskingAboutTools(cleanText)) {
    const toolNamesAr = TOOLS_DATA.map(t => `${t.icon} ${t.ar.modeLabel}`).join(' • ');
    const toolNamesEn = TOOLS_DATA.map(t => `${t.icon} ${t.en.modeLabel}`).join(' • ');
    return {
      understood: isAr ? 'سؤالك عن الأدوات الموجودة وكيف تشتغل' : 'Your question about available tools and how they work',
      chatReply: isAr
        ? `عندنا 10 أدوات جاهزة ومرتبة: ${toolNamesAr}. كل أداة تفتح بواجهة مخصصة تحسب لك وتصدّر النتائج (تقويم .ics، Excel/CSV، طباعة، أو واتساب).`
        : `We have 10 ready tools: ${toolNamesEn}. Each tool opens a dedicated stage that calculates and exports results (.ics, Excel/CSV, print, or WhatsApp).`,
      toolId: null,
      alsoSuggest: [20, 14, 4, 1],
      confidence: 0.95,
      toolInput: '',
      fields: {},
      advice: isAr
        ? 'قل لي شو بدك تعمل تحديداً (مثلاً: مواعيدي، تقسيم راتبي، فاتورة، سفر، دراسة، أو عقد) وسأرشّح لك الأداة المناسبة وأجهّزها.'
        : 'Tell me what you want to do (appointments, salary split, invoice, travel, study, or contract) and I will prepare the right tool.',
      followUpQuestions: isAr ? ['أي أداة لفتتك أو شو المهمة يلي بدك تنجزها الآن؟'] : ['Which tool catches your eye or what task do you want to do now?'],
      needsDisclaimer: false
    };
  }

  const targetId = detectToolFromProblem(cleanText);
  const foundTool = TOOLS_DATA.find(t => t.id === targetId) || TOOLS_DATA[0];
  const fields = {};
  const followUpQuestions = [];
  let needsDisclaimer = false;

  if (targetId === 14) {
    needsDisclaimer = true;
    if (nums[0]) fields.monthlyIncome = nums[0];
    fields.currency = detectedCur;
    if (!nums[0]) followUpQuestions.push(isAr ? 'كم راتبك أو دخلك الشهري تقريباً؟' : 'What is your approximate monthly income?');
  } else if (targetId === 1) {
    needsDisclaimer = true;
    if (nums[0]) fields.revenue = nums[0];
    fields.currency = detectedCur;
    if (!nums[0]) followUpQuestions.push(isAr ? 'ما هو إجمالي المبلغ أو سعر البيع؟' : 'What is the gross revenue or price?');
  } else if (targetId === 4) {
    if (nums[0] && nums[1]) {
      fields.firstDeposit = nums[1];
    } else if (nums[0]) {
      fields.firstDeposit = nums[0];
    }
    if (!nums[0]) followUpQuestions.push(isAr ? 'ما اسم العميل وكم قيمة البند أو العربون؟' : 'What is the client name and item amount or deposit?');
  } else if (targetId === 12) {
    fields.destination = cleanText.slice(0, 60);
    fields.tripType = /شت|winter/i.test(cleanText) ? (isAr ? 'شتوي' : 'winter') : /عمل|business/i.test(cleanText) ? (isAr ? 'عمل' : 'business') : (isAr ? 'صيفي' : 'summer');
    if (!nums[0]) followUpQuestions.push(isAr ? 'كم عدد أيام الرحلة والميزانية التقريبية؟' : 'How many trip days and what is your budget?');
  } else if (targetId === 20) {
    fields.agendaDayTitle = isAr ? 'مواعيد والتزامات اليوم' : 'Today\'s Appointments';
    fields.agendaOwner = cleanText.slice(0, 70);
  } else if (targetId === 2) {
    needsDisclaimer = true;
    fields.contractType = isAr ? 'عقد / اتفاق' : 'Agreement';
    fields.partyRole = isAr ? 'طرف متعاقد' : 'Party';
  } else if (targetId === 13) {
    needsDisclaimer = true;
    fields.goalType = /عضل|muscle/i.test(cleanText) ? (isAr ? 'عضل' : 'muscle') : /تثبيت|maintain/i.test(cleanText) ? (isAr ? 'تثبيت' : 'maintain') : (isAr ? 'تنحيف' : 'lose');
    fields.mealsCount = nums[0] || '3';
  } else if (targetId === 15) {
    fields.subjectName = cleanText.slice(0, 60);
    fields.unitType = /درس|lesson/i.test(cleanText) ? (isAr ? 'درس' : 'Lesson') : (isAr ? 'صفحة' : 'Page');
  } else if (targetId === 9) {
    needsDisclaimer = true;
    if (nums[0]) fields.fxRate = nums[0];
    if (nums[1]) fields.targetMargin = nums[1];
  } else if (targetId === 19) {
    fields.codeLang = 'JavaScript';
    fields.strictMode = isAr ? 'صارم' : 'Strict';
  }

  return {
    understood: isAr ? `فهمت قصدك حول «${cleanText.slice(0, 90)}»` : `Understood your request about "${cleanText.slice(0, 90)}"`,
    chatReply: isAr
      ? `حياك الله! فهمت عليك، وللموضوع يلي حكيته الأنسب هو أداة «${foundTool.ar.modeLabel}» — جهّزت لك بياناتها لتفتحها وتصدر النتيجة الدقيقة.`
      : `Got it! For what you mentioned, "${foundTool.en.modeLabel}" is the best fit—pre-filled and ready to open.`,
    toolId: targetId,
    alsoSuggest: [20, 14].filter(id => id !== targetId).slice(0, 2),
    confidence: 0.88,
    toolInput: cleanText,
    fields,
    advice: isAr
      ? 'اضغط «افتح الأداة ⚡» لتفتحها معبّأة بالمعطيات التي ذكرتها، ثم اضغط زر التوليد داخل الأداة لإخراج الجدول أو النتيجة النهائية.'
      : 'Click "Open Tool ⚡" to open it pre-filled with your details, then click Generate inside the tool for the exact output.',
    followUpQuestions: followUpQuestions.slice(0, 3),
    needsDisclaimer
  };
}

function validateAdvisorResult(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.understood !== 'string' || typeof raw.advice !== 'string') return null;

  let validToolId = null;
  let allowedFieldKeys = [];
  if (raw.toolId !== null && raw.toolId !== undefined) {
    const numId = Number(raw.toolId);
    const foundTool = TOOLS_DATA.find(t => t.id === numId);
    if (!foundTool) return null;
    validToolId = numId;
    allowedFieldKeys = (foundTool.ar?.fields || []).map(f => f.key);
  }

  const cleanFields = {};
  if (validToolId !== null && raw.fields && typeof raw.fields === 'object') {
    for (const [k, v] of Object.entries(raw.fields)) {
      if (allowedFieldKeys.includes(k) && (typeof v === 'string' || typeof v === 'number')) {
        const strVal = String(v).trim();
        if (strVal) cleanFields[k] = strVal;
      }
    }
  }

  const alsoSuggest = Array.isArray(raw.alsoSuggest)
    ? raw.alsoSuggest.map(Number).filter(id => id !== validToolId && TOOLS_DATA.some(t => t.id === id)).slice(0, 2)
    : [];

  return {
    understood: raw.understood.trim(),
    chatReply: typeof raw.chatReply === 'string' ? raw.chatReply.trim() : '',
    toolId: validToolId,
    alsoSuggest,
    confidence: typeof raw.confidence === 'number' ? Math.min(Math.max(raw.confidence, 0), 1) : 0.85,
    toolInput: typeof raw.toolInput === 'string' ? raw.toolInput.trim() : '',
    fields: cleanFields,
    advice: raw.advice.trim(),
    followUpQuestions: Array.isArray(raw.followUpQuestions)
      ? raw.followUpQuestions.filter(q => typeof q === 'string' && q.trim()).map(q => q.trim()).slice(0, 3)
      : [],
    needsDisclaimer: Boolean(raw.needsDisclaimer)
  };
}

function fallbackToLocalRouter(cleanText) {
  const localBuilt = buildSmartConversationalResponse(cleanText, currentLang, defaultCurrency);
  const validated = validateAdvisorResult(localBuilt);
  if (validated) {
    saveAdvisorHistory(cleanText, validated);
    window.__lastAdvisorResult = validated;
    renderAdvisorCard(validated, cleanText);
    return;
  }
  const targetId = detectToolFromProblem(cleanText);
  openTool(targetId, false);
  const ta = document.getElementById('toolInput');
  if (ta && cleanText) ta.value = cleanText;
}

async function askAIAdvisor(rawText) {
  const clean = String(rawText || '').trim();
  if (advisorBusy || !clean) return;

  const isAr = currentLang === 'ar';
  const goBtn = document.getElementById('smartRouterGoBtn');
  const resultBox = document.getElementById('aiAdvisorResult');
  const oldBtnText = goBtn ? goBtn.textContent : '';

  advisorBusy = true;
  lastAdvisorOriginalText = clean;

  if (goBtn) {
    goBtn.disabled = true;
    goBtn.textContent = isAr ? 'جاري الرد...' : 'Replying...';
  }
  if (resultBox) {
    resultBox.classList.remove('hidden');
    resultBox.innerHTML = `
      <div class="advisor-skeleton">
        <div class="skel-line short"></div>
        <div class="skel-line"></div>
        <div class="skel-line medium"></div>
      </div>
    `;
  }

  try {
    if (clean.length > 1500) {
      fallbackToLocalRouter(clean.slice(0, 1500));
      return;
    }

    if (!ADVISOR_API_URL || ADVISOR_API_URL.includes('YOUR-WORKER.workers.dev')) {
      fallbackToLocalRouter(clean);
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const recentHistory = getAdvisorHistory().slice(-3).map(item => ({
        q: item.q,
        toolId: item.toolId
      }));

      const res = await fetch(ADVISOR_API_URL, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          role: advisorRole,
          lang: currentLang,
          currency: defaultCurrency,
          history: recentHistory
        })
      });
      clearTimeout(timeoutId);

      if (!res.ok) throw new Error('HTTP_' + res.status);
      const json = await res.json();
      const validated = validateAdvisorResult(json);
      if (!validated) throw new Error('INVALID_SCHEMA');

      saveAdvisorHistory(clean, validated);
      window.__lastAdvisorResult = validated;
      renderAdvisorCard(validated, clean);
    } catch (netErr) {
      clearTimeout(timeoutId);
      fallbackToLocalRouter(clean);
    }
  } finally {
    advisorBusy = false;
    if (goBtn) {
      goBtn.disabled = false;
      goBtn.textContent = oldBtnText || UI_TEXT[currentLang].smartGoBtn;
    }
  }
}

function renderAdvisorCard(result, originalText) {
  const box = document.getElementById('aiAdvisorResult');
  if (!box) return;
  const isAr = currentLang === 'ar';
  const tool = result.toolId !== null ? TOOLS_DATA.find(t => t.id === result.toolId) : null;
  const confLabel = result.confidence >= 0.75
    ? (isAr ? 'عالية' : 'High')
    : (isAr ? 'متوسطة' : 'Medium');

  const chatReplyHtml = result.chatReply
    ? `<div class="advisor-chat-bubble">💬 ${escapeHtml(result.chatReply)}</div>`
    : '';

  const toolBadgeHtml = tool
    ? `<div class="advisor-tool-pill">
         <span>${escapeHtml(tool.icon)} <strong>${escapeHtml(tool[currentLang].modeLabel)}</strong></span>
         <span class="advisor-conf-tag">${isAr ? 'دقة التوجيه:' : 'Match:'} ${escapeHtml(confLabel)}</span>
       </div>`
    : '';

  const alsoHtml = (result.alsoSuggest || []).length
    ? `<div class="advisor-also-row">
         <span>${isAr ? 'أدوات مفيدة:' : 'Helpful tools:'}</span>
         ${result.alsoSuggest.map(id => {
           const t = TOOLS_DATA.find(item => item.id === id);
           if (!t) return '';
           return `<button type="button" class="btn-sample" style="padding:4px 10px; font-size:0.8rem;" onclick="openTool(${t.id}, false)">${escapeHtml(t.icon)} ${escapeHtml(t[currentLang].modeLabel)}</button>`;
         }).join('')}
       </div>`
    : '';

  const followUpHtml = (result.followUpQuestions || []).length
    ? `<div class="advisor-followup-box">
         <div class="advisor-fq-title">❓ ${isAr ? 'أسئلة توضيحية:' : 'Quick questions:'}</div>
         <ul class="advisor-fq-list">
           ${result.followUpQuestions.map(q => `<li>${escapeHtml(q)}</li>`).join('')}
         </ul>
         <div class="advisor-fq-form">
           <input id="advisorFollowUpInput" type="text" placeholder="${isAr ? 'ردّ أو كمل كلامك هنا...' : 'Reply or continue here...'}" />
           <button type="button" class="btn-sample" onclick="submitAdvisorFollowUp()">${isAr ? 'أكمل ←' : 'Continue →'}</button>
         </div>
       </div>`
    : '';

  const disclaimerHtml = result.needsDisclaimer
    ? `<div class="advisor-disclaimer">ℹ️ ${isAr ? 'هذه إرشادات عامة وليست بديلاً عن مختص.' : 'General guidance only, not a substitute for a specialist.'}</div>`
    : '';

  const primaryActionHtml = tool
    ? `<button type="button" class="btn-primary" style="padding:10px 18px;" onclick="applyAdvisorToTool(window.__lastAdvisorResult)">${isAr ? 'افتح الأداة ⚡' : 'Open Tool ⚡'}</button>`
    : '';

  box.classList.remove('hidden');
  box.innerHTML = `
    ${chatReplyHtml}
    <div class="advisor-understood">💡 <strong>${isAr ? 'فهمت أنّك:' : 'Understood:'}</strong> ${escapeHtml(result.understood)}</div>
    ${toolBadgeHtml}
    <p class="advisor-advice">${escapeHtml(result.advice)}</p>
    ${followUpHtml}
    <div class="advisor-actions-row">
      ${primaryActionHtml}
      ${alsoHtml}
    </div>
    ${disclaimerHtml}
  `;
}

function submitAdvisorFollowUp() {
  const ansInp = document.getElementById('advisorFollowUpInput');
  const ans = ansInp ? ansInp.value.trim() : '';
  if (!ans) return;
  const combined = `${lastAdvisorOriginalText}\n(${ans})`;
  askAIAdvisor(combined);
}

function applyAdvisorToTool(result) {
  if (!result || result.toolId === null) return;
  openTool(result.toolId, false);

  const ta = document.getElementById('toolInput');
  if (ta && result.toolInput) {
    ta.value = result.toolInput;
  }

  if (result.fields && typeof result.fields === 'object') {
    for (const [key, val] of Object.entries(result.fields)) {
      const fieldEl = document.getElementById(`qf_${key}`);
      if (fieldEl && val !== undefined && val !== null) {
        fieldEl.value = String(val);
      }
    }
  }

  if (result.toolId === 20 && result.toolInput) {
    const list = document.getElementById('apptRowsList');
    if (list) {
      const lines = result.toolInput.split(/\r?\n|،/).map(s => s.trim()).filter(Boolean);
      if (lines.length) {
        list.innerHTML = '';
        lines.slice(0, 6).forEach(line => {
          const timeMatch = line.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
          const tVal = timeMatch ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}` : '11:00';
          const cleanTitle = line.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/, '').replace(/^[-•:\s]+/, '').trim() || line;
          addAppointmentRow(cleanTitle, tVal, true);
        });
      }
    }
  }

  const runBtn = document.getElementById('runToolBtn');
  if (runBtn) {
    runBtn.focus();
  }
}

function routeProblemText(rawText) {
  const clean = (rawText || '').replace(/^[📅🏠🧳🧾🤝🛡️💱⏱️⚖️💰🧮🔍✅🚗⏳📊🛠️💬\s]+/, '').trim();
  if (!clean) {
    openTool(20, false);
    return;
  }
  askAIAdvisor(clean);
}

function auditContractLocally(rawText) {
  const rules = [
    {
      regex: /يتجدد تلقائياً|تجديد تلقائي|auto-?renew/i,
      titleAr: "فخ التجديد التلقائي الصامت",
      titleEn: "Silent Auto-Renewal Trap",
      whyAr: "قد يُلزمك بدفع سنة جديدة تلقائياً دون إشعار واضح.",
      whyEn: "Locks you into another full term automatically.",
      fixAr: "لا يتجدد العقد تلقائياً إلا بموافقة خطية صريحة من الطرفين.",
      fixEn: "Does not auto-renew without written consent from both parties."
    },
    {
      regex: /تأجيل الدفعة|حجز الدفعة|دون سقف زمني|held indefinitely/i,
      titleAr: "فخ تعليق الدفعة النهائية بدون سقف",
      titleEn: "Indefinite Payment Hold",
      whyAr: "يسمح بتأخير مستحقاتك لفترات طويلة بلا حد أقصى.",
      whyEn: "Allows delaying your final payment indefinitely.",
      fixAr: "يُعتبر التسليم معتمداً خلال 7 أيام عمل ما لم ترد ملاحظات مكتوبة، وتُسدد المستحقات خلال 14 يوماً.",
      fixEn: "Accepted within 7 business days unless written feedback is sent; due within 14 days."
    },
    {
      regex: /غرامة تأخير|شرط جزائي|late penalty/i,
      titleAr: "فخ الغرامة أو الشرط الجزائي",
      titleEn: "Asymmetric Late Penalty",
      whyAr: "قد يلتهم أرباحك حتى لو كان التأخير بسبب الطرف الآخر.",
      whyEn: "Can wipe out your margin even if delays come from the other party.",
      fixAr: "تُطبّق فترة سماح 5 أيام عمل، ولا تُفرض أي غرامة عند تأخر العميل في الاعتماد أو تزويد البيانات.",
      fixEn: "5-business-day grace period applies; no penalty for client-caused delays."
    },
    {
      regex: /ملكية فكرية.*قبل الدفع|تنتقل الملكية قبل/i,
      titleAr: "فخ نقل الملكية قبل السداد",
      titleEn: "Pre-Payment IP Transfer",
      whyAr: "ينقل ملكية العمل قبل استلام كامل المبلغ المتفق عليه.",
      whyEn: "Transfers ownership before full payment is received.",
      fixAr: "تنتقل حقوق الملكية الفكرية فور سداد كامل المستحقات المالية.",
      fixEn: "IP rights transfer strictly upon full payment."
    }
  ];
  let safeHtml = escapeHtml(rawText);
  const findings = [];
  rules.forEach(rule => {
    if (rule.regex.test(rawText)) {
      findings.push(rule);
      safeHtml = safeHtml.replace(new RegExp(rule.regex.source, 'gi'), m => `<mark class="orange-flag">${m}</mark>`);
    }
  });
  return { safeHtml, findings };
}

function runDeterministicCodeAudit(rawCode) {
  const lines = String(rawCode || '').split('\n');
  const issues = [];
  const fixedLines = [];
  let braceDepth = 0, parenDepth = 0, bracketDepth = 0;

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    let cur = line;
    const ifAssignMatch = cur.match(/\bif\s*\(\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*([^=][^)]*)\)/);
    if (ifAssignMatch) {
      issues.push({
        line: lineNo, severity: 'err',
        msgAr: `السطر ${lineNo}: استخدام (=) داخل شرط if بدل (===) على «${ifAssignMatch[1]}».`,
        msgEn: `Line ${lineNo}: Assignment (=) inside if() instead of (===) on "${ifAssignMatch[1]}".`
      });
      cur = cur.replace(ifAssignMatch[0], `if (${ifAssignMatch[1]} === ${ifAssignMatch[2].trim()})`);
    }
    if (/(^|[^=!<>])==([^=])/.test(cur)) {
      issues.push({
        line: lineNo, severity: 'warn',
        msgAr: `السطر ${lineNo}: مقارنة (==) — يُفضّل (===).`,
        msgEn: `Line ${lineNo}: Loose equality (==) — prefer (===).`
      });
      cur = cur.replace(/(^|[^=!<>])==([^=])/g, '$1===$2');
    }
    for (let i = 0; i < cur.length; i++) {
      const ch = cur[i];
      if (ch === '{') braceDepth++; else if (ch === '}') braceDepth--;
      else if (ch === '(') parenDepth++; else if (ch === ')') parenDepth--;
      else if (ch === '[') bracketDepth++; else if (ch === ']') bracketDepth--;
    }
    fixedLines.push(cur);
  });

  if (parenDepth > 0) fixedLines.push(')'.repeat(parenDepth));
  if (bracketDepth > 0) fixedLines.push(']'.repeat(bracketDepth));
  if (braceDepth > 0) {
    for (let b = 0; b < braceDepth; b++) fixedLines.push('}');
    issues.push({ line: lines.length, severity: 'err', msgAr: `تم إغلاق ${braceDepth} قوس '{' ناقص في نهاية الكود.`, msgEn: `Closed ${braceDepth} unclosed '{' brace(s).` });
  }
  return { issues, fixedCode: fixedLines.join('\n') };
}

function applyCardTheme(el, theme) {
  el.style.setProperty('--card-main', theme.main);
  el.style.setProperty('--card-secondary', theme.secondary);
  el.style.setProperty('--card-tint', theme.tint);
  el.style.setProperty('--card-border', theme.border);
  el.style.setProperty('--card-badge-bg', theme.badgeBg);
  el.style.setProperty('--card-shadow', theme.shadow);

  el.style.setProperty('--tool-main', theme.main);
  el.style.setProperty('--tool-secondary', theme.secondary);
  el.style.setProperty('--tool-tint', theme.tint);
  el.style.setProperty('--tool-border', theme.border);
  el.style.setProperty('--tool-badge-bg', theme.badgeBg);
  el.style.setProperty('--tool-shadow', theme.shadow);
}

function renderGrid(filterText = '') {
  const grid = document.getElementById('toolsGrid');
  const expandWrap = document.getElementById('toolsExpandWrap');
  const expandBtn = document.getElementById('toggleAllToolsBtn');
  const t = UI_TEXT[currentLang];
  const q = filterText.trim().toLowerCase();

  let filtered = TOOLS_DATA.filter(tool => {
    const matchesCat = activeCategory === 'all' || tool.category === activeCategory;
    if (!matchesCat) return false;
    if (!q) return true;
    const c = tool[currentLang];
    return c.title.toLowerCase().includes(q) || c.simpleDesc.toLowerCase().includes(q);
  });

  if (!q && activeCategory === 'all' && !showAllToolsExpanded && filtered.length > 5) {
    filtered = filtered.slice(0, 5);
  }

  if (expandWrap && expandBtn) {
    if (q || activeCategory !== 'all') {
      expandWrap.style.display = 'none';
    } else {
      expandWrap.style.display = 'flex';
      expandBtn.textContent = showAllToolsExpanded ? t.hideExtraToolsBtn : t.showAllToolsBtn;
    }
  }

  const arrowDir = currentLang === 'ar' ? '←' : '→';
  grid.innerHTML = filtered.map(tool => {
    const content = tool[currentLang];
    return `
      <article class="tool-card" data-tool-id="${tool.id}" onclick="openTool(${tool.id})">
        <div>
          <div class="card-top-row">
            <span class="tool-number">#${tool.num}</span>
            <span class="tool-icon">${tool.icon}</span>
          </div>
          <h3 class="tool-title">${content.title}</h3>
          <p class="tool-simple-desc">${content.simpleDesc}</p>
        </div>
        <div class="card-cta">
          <span>${t.openTool} ${arrowDir}</span>
          <span class="magic-sparkle">${t.magicTag}</span>
        </div>
      </article>
    `;
  }).join('');

  document.querySelectorAll('.tool-card').forEach(card => {
    const tool = TOOLS_DATA.find(item => item.id === Number(card.getAttribute('data-tool-id')));
    if (tool) applyCardTheme(card, tool.theme);
  });
}

// Distinct, Clean, Purpose-Built Stage per Tool
function addAppointmentRow(title = '', timeVal = '11:00', urgent = false) {
  const list = document.getElementById('apptRowsList');
  if (!list) return;
  const isAr = currentLang === 'ar';
  const row = document.createElement('div');
  row.className = 'appt-row-card';
  row.innerHTML = `
    <input type="time" class="ap-time" value="${escapeHtml(timeVal || '11:00')}" />
    <input type="text" class="ap-title" placeholder="${isAr ? 'اكتب الموعد أو الالتزام...' : 'Appointment or commitment...'}" value="${escapeHtml(title)}" />
    <label class="ap-urgent-toggle" title="${isAr ? 'موعد مهم' : 'Important'}">
      <input type="checkbox" class="ap-urgent" ${urgent ? 'checked' : ''} />
      <span>${isAr ? 'مهم ⚡' : 'Key ⚡'}</span>
    </label>
    <button type="button" class="btn-remove-row" onclick="this.parentElement.remove()">✕</button>
  `;
  list.appendChild(row);
}

function addExpenseSplitRow(name = '', paid = '') {
  const list = document.getElementById('splitRowsList');
  if (!list) return;
  const isAr = currentLang === 'ar';
  const row = document.createElement('div');
  row.className = 'dyn-row';
  row.innerHTML = `
    <input type="text" class="sp-name" placeholder="${isAr ? 'الاسم' : 'Name'}" value="${escapeHtml(name)}" />
    <input type="number" class="sp-paid" placeholder="${isAr ? 'المبلغ المدفوع' : 'Amount Paid'}" value="${escapeHtml(paid)}" />
    <button type="button" class="btn-remove-row" onclick="this.parentElement.remove()">✕</button>
  `;
  list.appendChild(row);
}

function addInvoiceLineRow(desc = '', qty = '1', price = '') {
  const list = document.getElementById('invoiceRowsList');
  if (!list) return;
  const isAr = currentLang === 'ar';
  const row = document.createElement('div');
  row.className = 'dyn-row three-cols';
  row.innerHTML = `
    <input type="text" class="inv-desc" placeholder="${isAr ? 'وصف البند' : 'Item'}" value="${escapeHtml(desc)}" />
    <input type="number" class="inv-qty" placeholder="${isAr ? 'الكمية' : 'Qty'}" value="${escapeHtml(qty)}" />
    <input type="number" class="inv-price" placeholder="${isAr ? 'السعر' : 'Price'}" value="${escapeHtml(price)}" />
    <button type="button" class="btn-remove-row" onclick="this.parentElement.remove()">✕</button>
  `;
  list.appendChild(row);
}

function setQuickNumber(targetId, val, btn) {
  const inp = document.getElementById(targetId);
  if (inp) inp.value = val;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.num-pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
}

function applyPreset(btnEl, presetText) {
  document.querySelectorAll('#customToolStage .preset-chip').forEach(c => c.classList.remove('active'));
  btnEl.classList.add('active');
  const ta = document.getElementById('toolInput');
  ta.value = ta.value.trim() ? `${ta.value.trim()}\n${presetText}` : presetText;
}

function renderCustomToolStage(tool, content) {
  const stage = document.getElementById('customToolStage');
  const isAr = currentLang === 'ar';

  if (tool.stageType === 'appointments_agenda_engine') {
    const existingAppts = getSavedAppointments();
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="preset-chips-row" style="margin-bottom:12px;">
        ${(content.presets || []).map(p => `<button type="button" class="preset-chip" onclick="addAppointmentRow('${escapeHtml(p).replace(/'/g, "&#39;")}', '11:30', true)">＋ ${escapeHtml(p)}</button>`).join('')}
      </div>
      <div id="apptRowsList" class="dynamic-rows-list"></div>
      <button type="button" class="btn-add-row" onclick="addAppointmentRow('', '14:00', false)">＋ ${isAr ? 'إضافة موعد جديد' : 'Add Appointment'}</button>
    `;
    if (existingAppts.length) {
      existingAppts.slice(0, 5).forEach(a => addAppointmentRow(a.title, a.time || '10:00', Boolean(a.urgent)));
    } else {
      addAppointmentRow(isAr ? 'مراجعة المواعيد والالتزامات الرئيسية' : 'Review key appointments', '10:00', true);
      addAppointmentRow(isAr ? 'متابعة التواصل والتسليمات' : 'Follow up & deliverables', '15:00', false);
    }
  } else if (tool.stageType === 'home_budget_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'الدخل الشهري' : 'Monthly Income'}</label>
          <input id="hbIncomeInput" type="number" value="1000" oninput="setQuickNumber('qf_monthlyIncome', this.value)" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'التزامات ثابتة (إيجار/فواتير)' : 'Fixed Bills'}</label>
          <input id="hbFixedInput" type="number" value="350" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'نسبة الادخار %' : 'Savings %'}</label>
          <div class="quick-num-btns">
            ${[10, 20, 30].map(n => `<button type="button" class="num-pill-btn ${n === 20 ? 'active' : ''}" onclick="setQuickNumber('hbSavePctInput', ${n}, this)">${n}%</button>`).join('')}
          </div>
          <input id="hbSavePctInput" type="number" value="20" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'unit_economics_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'الإيراد أو سعر البيع' : 'Gross Revenue'}</label>
          <div class="quick-num-btns">
            ${[1000, 2500, 5000].map(n => `<button type="button" class="num-pill-btn ${n === 2500 ? 'active' : ''}" onclick="setQuickNumber('qf_revenue', ${n}, this); document.getElementById('ueGrossInput').value=${n};">${n}</button>`).join('')}
          </div>
          <input id="ueGrossInput" type="number" value="2500" oninput="setQuickNumber('qf_revenue', this.value)" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'العمولات %' : 'Fees %'}</label>
          <input id="ueFeeInput" type="number" step="0.5" value="3.5" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'التكاليف المباشرة' : 'Direct Costs'}</label>
          <input id="ueVarInput" type="number" value="900" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'المصاريف الثابتة' : 'Fixed Costs'}</label>
          <input id="ueFixedInput" type="number" value="600" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'invoice_receipt_pro') {
    const savedClients = getSavedClients();
    const clientSelectHtml = savedClients.length
      ? `<select class="form-select" style="padding:6px 10px; max-width:190px;" onchange="if(this.value) document.getElementById('qf_clientName').value=this.value;">
           <option value="">${isAr ? '-- عميل محفوظ --' : '-- Saved Client --'}</option>
           ${savedClients.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('')}
         </select>`
      : '';
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div id="invoiceRowsList" class="dynamic-rows-list"></div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <button type="button" class="btn-add-row" onclick="addInvoiceLineRow('', '1', '')">＋ ${isAr ? 'إضافة بند' : 'Add Item'}</button>
        <select id="invDocMode" class="form-select" style="padding:6px 10px; max-width:210px;">
          <option value="invoice">${isAr ? 'فاتورة رسمية + إيصال' : 'Official Invoice'}</option>
          <option value="quote">${isAr ? 'عرض سعر مالي' : 'Financial Quote'}</option>
        </select>
        ${clientSelectHtml}
      </div>
    `;
    addInvoiceLineRow(isAr ? 'الخدمة الأساسية' : 'Core Service', '1', '1000');
    addInvoiceLineRow(isAr ? 'تجهيز وإطلاق' : 'Setup & Delivery', '1', '500');
  } else if (tool.stageType === 'travel_planner_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'عدد الأيام' : 'Trip Days'}</label>
          <div class="quick-num-btns">
            ${[3, 5, 7, 10].map(n => `<button type="button" class="num-pill-btn ${n === 5 ? 'active' : ''}" onclick="setQuickNumber('trDaysInput', ${n}, this)">${n}</button>`).join('')}
          </div>
          <input id="trDaysInput" type="number" value="5" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'الميزانية الكلية' : 'Total Budget'}</label>
          <input id="trBudgetInput" type="number" value="600" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'عدد المسافرين' : 'Travelers'}</label>
          <input id="trPeopleInput" type="number" value="1" min="1" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'health_calories_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card"><label>${isAr ? 'الوزن (كجم)' : 'Weight (kg)'}</label><input id="hlWeightInput" type="number" value="80" /></div>
        <div class="fin-control-card"><label>${isAr ? 'الطول (سم)' : 'Height (cm)'}</label><input id="hlHeightInput" type="number" value="175" /></div>
        <div class="fin-control-card"><label>${isAr ? 'العمر' : 'Age'}</label><input id="hlAgeInput" type="number" value="28" /></div>
      </div>
    `;
  } else if (tool.stageType === 'study_planner_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card"><label>${isAr ? 'إجمالي الصفحات/الدروس' : 'Total Units'}</label><input id="stTotalUnitsInput" type="number" value="200" /></div>
        <div class="fin-control-card"><label>${isAr ? 'الأيام المتبقية' : 'Days Left'}</label><input id="stDaysLeftInput" type="number" value="10" /></div>
        <div class="fin-control-card"><label>${isAr ? 'أيام المراجعة' : 'Review Days'}</label><input id="stReviewDaysInput" type="number" value="2" /></div>
      </div>
    `;
  } else if (tool.stageType === 'fx_erosion_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card"><label>${isAr ? 'مصاريف محلية' : 'Local Cost'}</label><input id="fxLocalCostInput" type="number" value="5750000" /></div>
        <div class="fin-control-card"><label>${isAr ? 'مصاريف USD' : 'USD Cost'}</label><input id="fxUsdCostInput" type="number" value="300" /></div>
        <div class="fin-control-card"><label>${isAr ? 'عمولة التحويل %' : 'Fee %'}</label><input id="fxFeePctInput" type="number" value="5" /></div>
        <div class="fin-control-card"><label>${isAr ? 'احتياطي الصرف %' : 'FX Buffer %'}</label><input id="fxBufferInput" type="number" value="3" /></div>
      </div>
    `;
  } else if (content.presets && content.presets.length) {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="preset-chips-row">
        ${content.presets.map(p => `<button type="button" class="preset-chip" onclick="applyPreset(this, '${escapeHtml(p).replace(/'/g, "&#39;")}')">${escapeHtml(p)}</button>`).join('')}
      </div>
    `;
  } else {
    stage.innerHTML = '';
  }
}

function openTool(id, preserveInput = false) {
  stopVoiceIfActive();
  activeToolId = id;
  const tool = TOOLS_DATA.find(item => item.id === id);
  if (!tool) return;
  const content = tool[currentLang];
  const t = UI_TEXT[currentLang];
  const modalCard = document.getElementById('modalCard');
  applyCardTheme(modalCard, tool.theme);

  document.getElementById('modalNum').textContent = `#${tool.num}`;
  document.getElementById('modalModeTag').textContent = content.modeLabel;
  document.getElementById('modalTitle').textContent = content.title;
  document.getElementById('modalDesc').textContent = content.simpleDesc;
  document.getElementById('voiceStatus').textContent = '';

  updateQuotaBannerUI();

  document.getElementById('printReceiptBtn')?.classList.remove('hidden-btn');
  document.getElementById('exportCsvBtn')?.classList.remove('hidden-btn');
  const icsBtn = document.getElementById('exportIcsBtn');
  if (icsBtn) {
    if ([20, 14, 12, 15].includes(tool.id)) icsBtn.classList.remove('hidden-btn');
    else icsBtn.classList.add('hidden-btn');
  }

  renderCustomToolStage(tool, content);

  document.getElementById('inputLabel').textContent = content.inputLabel;
  const textarea = document.getElementById('toolInput');
  textarea.placeholder = content.placeholder;

  const fieldsContainer = document.getElementById('quickFields');
  fieldsContainer.innerHTML = content.fields.map(f => `
    <div class="field-group">
      <label for="qf_${f.key}">${f.label}</label>
      <input id="qf_${f.key}" type="text" placeholder="${f.placeholder}" value="${f.key === 'currency' ? defaultCurrency : ''}" />
    </div>
  `).join('');

  if (!preserveInput) {
    textarea.value = '';
    attachedFiles = [];
    currentCsvRows = [];
    currentIcsEvents = [];
    renderAttachedFiles();
    document.getElementById('outputContent').innerHTML = `<div class="empty-state">${t.emptyOutput}</div>`;
  }

  const modal = document.getElementById('workspaceModal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

function fillSampleData() {
  if (activeToolId === null) return;
  const tool = TOOLS_DATA.find(item => item.id === activeToolId);
  const content = tool[currentLang];
  content.fields.forEach(f => {
    const inp = document.getElementById(`qf_${f.key}`);
    if (inp && content.sampleFields[f.key]) {
      inp.value = f.key === 'currency' ? defaultCurrency : content.sampleFields[f.key];
    }
  });
  document.getElementById('toolInput').value = content.sampleText;
}

function toggleChecklistTask(idx) {
  if (!checklistTasksState[idx]) return;
  checklistTasksState[idx].done = !checklistTasksState[idx].done;
  localStorage.setItem(CLARIX_TASKS_KEY, JSON.stringify(checklistTasksState));
  renderTravelChecklistSection();
}

function renderTravelChecklistSection() {
  const wrap = document.getElementById('travelChecklistWrap');
  if (!wrap) return;
  const isAr = currentLang === 'ar';
  const total = checklistTasksState.length;
  const doneCount = checklistTasksState.filter(t => t.done).length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  wrap.innerHTML = `
    <h4>${isAr ? `قائمة الحقائب والمتابعة (${doneCount}/${total})` : `Checklist (${doneCount}/${total})`}</h4>
    <div class="checklist-progress-bar"><div class="checklist-progress-fill" style="width: ${pct}%;"></div></div>
    <div>
      ${checklistTasksState.map((task, idx) => `
        <div class="task-item-card ${task.done ? 'done' : ''}" onclick="toggleChecklistTask(${idx})">
          <div class="task-left">
            <span class="task-check">${task.done ? '✓' : ''}</span>
            <span class="task-text">${escapeHtml(task.text)}</span>
          </div>
          <span class="task-priority-tag">#${idx + 1}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function getSavedHistory() {
  try {
    const arr = JSON.parse(localStorage.getItem(CLARIX_HISTORY_KEY) || '[]');
    return Array.isArray(arr) ? arr.slice(0, getMaxHistoryLimit()) : [];
  } catch { return []; }
}

function saveToHistory(entry) {
  const existing = getSavedHistory();
  const record = {
    id: 'hist-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    createdAt: new Date().toLocaleString(currentLang === 'ar' ? 'ar-EG' : 'en-US'),
    ...entry
  };
  localStorage.setItem(CLARIX_HISTORY_KEY, JSON.stringify([record, ...existing].slice(0, getMaxHistoryLimit())));
  updateHistoryNavCount();
}

function updateHistoryNavCount() {
  const count = getSavedHistory().length;
  const btn = document.getElementById('navHistoryBtn');
  if (btn) btn.textContent = currentLang === 'ar' ? `🗂️ السجل المحفوظ (${count})` : `🗂️ Saved History (${count})`;
}

function renderHistoryModal() {
  const listEl = document.getElementById('historyArchiveList');
  if (!listEl) return;
  const items = getSavedHistory();
  const isAr = currentLang === 'ar';
  if (!items.length) {
    listEl.innerHTML = `<div class="empty-state">${isAr ? 'لا توجد نتائج محفوظة في السجل بعد.' : 'No saved results yet.'}</div>`;
    return;
  }
  listEl.innerHTML = items.map(item => `
    <div class="history-record-card">
      <div>
        <strong>${escapeHtml(item.title || '')}</strong>
        <div class="history-record-meta">${escapeHtml(item.engineLabel || '')} • ${escapeHtml(item.createdAt || '')}</div>
      </div>
      <div class="history-record-actions">
        <button type="button" class="btn-sample" onclick="reopenHistoryRecord('${escapeHtml(item.id)}', false)">${isAr ? 'فتح' : 'Open'}</button>
        <button type="button" class="btn-primary" style="padding:7px 12px; font-size:0.82rem;" onclick="reopenHistoryRecord('${escapeHtml(item.id)}', true)">${isAr ? 'طباعة' : 'Print'}</button>
      </div>
    </div>
  `).join('');
}

function reopenHistoryRecord(id, triggerPrint) {
  const rec = getSavedHistory().find(x => x.id === id);
  if (!rec) return;
  document.getElementById('historyArchiveModal')?.classList.remove('open');
  openTool(rec.toolId || 20, true);
  const outEl = document.getElementById('outputContent');
  if (outEl && rec.html) outEl.innerHTML = rec.html;
  if (triggerPrint) setTimeout(() => window.print(), 200);
}

function generateSmartDecision() {
  if (activeToolId === null) return;
  const isAr = currentLang === 'ar';
  const output = document.getElementById('outputContent');

  const quotaCheck = consumeDailyQuota();
  updateQuotaBannerUI();
  if (!quotaCheck.allowed) {
    output.innerHTML = `
      <div class="quota-lock-card">
        <h4>🔒 ${isAr ? 'وصلت للحد اليومي المجاني' : 'Daily Free Limit Reached'}</h4>
        <div class="quota-timer-pill">${formatMsCountdown(quotaCheck.resetInMs)}</div>
        <button type="button" class="btn-primary" onclick="openProSubModal()">${isAr ? '⭐ فتح بلا حدود' : '⭐ Unlock Unlimited'}</button>
      </div>
    `;
    return;
  }

  const tool = TOOLS_DATA.find(item => item.id === activeToolId);
  const profile = getUserProfile();
  const proActive = isProUser();
  const issuerName = profile?.brand || profile?.name || 'Clarix AI';
  const brandAccent = (proActive && profile?.invoiceColor) ? profile.invoiceColor : '#0f172a';
  const finalInput = (document.getElementById('toolInput')?.value || '').trim();

  if (tool.id === 20) {
    const dayTitle = escapeHtml(document.getElementById('qf_agendaDayTitle')?.value || (isAr ? 'مواعيد والتزامات اليوم' : 'Today Appointments'));
    const rawDayTitle = document.getElementById('qf_agendaDayTitle')?.value || (isAr ? 'مواعيد والتزامات اليوم' : 'Today Appointments');
    const topFocus = escapeHtml(document.getElementById('qf_agendaOwner')?.value || '');
    const rowEls = Array.from(document.querySelectorAll('#apptRowsList .appt-row-card'));
    const appts = rowEls.map(r => ({
      time: r.querySelector('.ap-time')?.value || '10:00',
      title: r.querySelector('.ap-title')?.value.trim() || '',
      urgent: Boolean(r.querySelector('.ap-urgent')?.checked),
      done: false
    })).filter(x => x.title).sort((a, b) => a.time.localeCompare(b.time));

    if (!appts.length) appts.push({ time: '10:00', title: isAr ? 'موعد مهم' : 'Key Appointment', urgent: true, done: false });
    saveAppointmentsList(appts);
    const urgentCount = appts.filter(a => a.urgent).length;
    const prepNote = isAr
      ? `⏱️ نصيحة ذكية: خصّص 15–20 دقيقة قبل أهم موعد (${appts[0]?.time || '10:00'}) لمراجعة النقاط الأساسية؛ عدد المواعيد المهمة اليوم: <strong>${urgentCount}</strong> من ${appts.length}.`
      : `⏱️ Smart tip: Set aside 15–20 mins before <strong>${appts[0]?.time || '10:00'}</strong> to prep (${urgentCount}/${appts.length} key items).`;

    currentCsvFilename = 'clarix-appointments.csv';
    currentCsvRows = [['Time', 'Appointment', 'Urgent'], ...appts.map(a => [a.time, a.title, a.urgent ? 'Yes' : 'No'])];
    currentIcsFilename = 'clarix-appointments.ics';
    currentIcsEvents = appts.map(a => ({ dayOffset: 0, summary: `${a.urgent ? '⚡ ' : ''}${a.time} — ${a.title}`, description: rawDayTitle }));

    const waMsg = isAr
      ? `📅 *${rawDayTitle}*\n` + appts.map(a => `${a.urgent ? '⚡' : '•'} *${a.time}* — ${a.title}`).join('\n')
      : `📅 *${rawDayTitle}*\n` + appts.map(a => `${a.urgent ? '⚡' : '•'} *${a.time}* — ${a.title}`).join('\n');

    output.innerHTML = `
      <span class="result-badge badge-safe">${isAr ? `تم حفظ ${appts.length} مواعيد ومزامنتها في لوحتك` : `${appts.length} Appointments Saved`}</span>
      <div class="result-block">
        <h4>${dayTitle}${topFocus ? ` — ${topFocus}` : ''}</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead><tr><th>${isAr ? 'الوقت' : 'Time'}</th><th>${isAr ? 'الموعد / الالتزام' : 'Appointment'}</th><th>${isAr ? 'الحالة' : 'Priority'}</th></tr></thead>
            <tbody>
              ${appts.map(a => `
                <tr class="${a.urgent ? 'urgent-row' : ''}">
                  <td><strong>${escapeHtml(a.time)}</strong></td>
                  <td>${escapeHtml(a.title)}</td>
                  <td>${a.urgent ? `<span class="urgent-pill">${isAr ? 'مهم ⚡' : 'Key ⚡'}</span>` : `<span class="normal-pill">${isAr ? 'عادي' : 'Normal'}</span>`}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="solution-tip-box">${prepNote}</div>${finalInput ? `<p style="margin-top:8px; font-size:0.85rem; color:#334155;">📝 ${escapeHtml(finalInput)}</p>` : ''}
      </div>
      ${buildDirectWhatsAppHtml(waMsg)}
    `;
  } else if (tool.id === 14) {
    const income = Math.max(Number(document.getElementById('qf_monthlyIncome')?.value) || Number(document.getElementById('hbIncomeInput')?.value) || 1000, 1);
    const cur = escapeHtml(document.getElementById('qf_currency')?.value || defaultCurrency);
    const fixedRent = Math.max(Number(document.getElementById('hbFixedInput')?.value) || 0, 0);
    const savePct = Math.min(Math.max(Number(document.getElementById('hbSavePctInput')?.value) || 20, 0), 70);

    const savingsAmt = +(income * (savePct / 100)).toFixed(2);
    const essentialsBudget = +(income * 0.50).toFixed(2);
    const remainingEssentials = Math.max(+(essentialsBudget - fixedRent).toFixed(2), 0);
    const personalAmt = Math.max(+(income - essentialsBudget - savingsAmt).toFixed(2), 0);
    const weeklySpend = +((remainingEssentials + personalAmt) / 4).toFixed(2);
    const extraSaveIdea = Math.round((remainingEssentials + personalAmt) * 0.15);
    const last7DaysSafe = +((remainingEssentials + personalAmt) * 0.25).toFixed(2);
    const shock20Pct = Math.round((remainingEssentials + personalAmt) * 0.20);

    const weeks = [1, 2, 3, 4].map(w => ({
      week: isAr ? `الأسبوع ${w}` : `Week ${w}`,
      groceries: +(remainingEssentials / 4).toFixed(2),
      personal: +(personalAmt / 4).toFixed(2),
      total: weeklySpend
    }));

    currentCsvFilename = 'clarix-salary-budget.csv';
    currentCsvRows = [['Week', 'Home', 'Personal', 'Total', 'Currency'], ...weeks.map(w => [w.week, w.groceries, w.personal, w.total, cur])];
    currentIcsFilename = 'clarix-budget-weeks.ics';
    currentIcsEvents = weeks.map((w, i) => ({ dayOffset: i * 7, summary: `${w.week}: ${w.total} ${cur}`, description: `Savings: ${savingsAmt} ${cur}` }));

    output.innerHTML = `
      <span class="result-badge badge-safe">${isAr ? `ادخار: ${savingsAmt} ${cur} • ميزانية الأسبوع: ${weeklySpend} ${cur}` : `Savings: ${savingsAmt} ${cur} • Weekly: ${weeklySpend} ${cur}`}</span>
      <div class="result-block">
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead><tr><th>${isAr ? 'الأسبوع' : 'Week'}</th><th>${isAr ? 'البيت' : 'Home'}</th><th>${isAr ? 'شخصي' : 'Personal'}</th><th>${isAr ? 'الإجمالي' : 'Total'}</th></tr></thead>
            <tbody>
              ${weeks.map(w => `<tr><td><strong>${w.week}</strong></td><td>${w.groceries} ${cur}</td><td>${w.personal} ${cur}</td><td><strong>${w.total} ${cur}</strong></td></tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div class="solution-tip-box">
          💡 ${isAr ? `توفير إضافي محتمل (15%): <strong>+${extraSaveIdea} ${cur}/شهر</strong> • مخصص آخر 7 أيام: <strong>${last7DaysSafe} ${cur}</strong> • لو زادت المصاريف 20% الفارق: <strong>${shock20Pct} ${cur}</strong>.` : `Extra 15% savings: <strong>+${extraSaveIdea} ${cur}/mo</strong> • Last-7-days reserve: <strong>${last7DaysSafe} ${cur}</strong> • +20% expense shock: <strong>${shock20Pct} ${cur}</strong>.`}
        </div>
      </div>
      ${buildDirectWhatsAppHtml(`${isAr ? 'ميزانية الشهر' : 'Monthly Budget'}: ${income} ${cur} | ${isAr ? 'الادخار' : 'Savings'}: ${savingsAmt} ${cur}`)}
    `;
  } else if (tool.id === 1) {
    const gross = Number(document.getElementById('qf_revenue')?.value) || Number(document.getElementById('ueGrossInput')?.value) || 2500;
    const cur = escapeHtml(document.getElementById('qf_currency')?.value || defaultCurrency);
    const feePct = Number(document.getElementById('ueFeeInput')?.value) || 0;
    const varCost = Number(document.getElementById('ueVarInput')?.value) || 0;
    const fixedCost = Number(document.getElementById('ueFixedInput')?.value) || 0;

    const feeVal = +(gross * (feePct / 100)).toFixed(2);
    const contribution = +(gross - varCost - feeVal).toFixed(2);
    const netProfit = +(contribution - fixedCost).toFixed(2);
    const breakEvenRevenue = contribution > 0 ? Math.ceil((fixedCost / contribution) * gross) : 0;
    if (netProfit > 0) recordMonthlyMetric(0, netProfit);

    currentCsvFilename = 'clarix-profit.csv';
    currentCsvRows = [['Metric', 'Amount', 'Currency'], ['Net Profit', netProfit, cur], ['Break-Even', breakEvenRevenue, cur]];

    output.innerHTML = `
      <span class="result-badge ${netProfit >= 0 ? 'badge-safe' : 'badge-danger'}">${isAr ? `صافي الربح: ${netProfit} ${cur} • التعادل: ${breakEvenRevenue} ${cur}` : `Net Profit: ${netProfit} ${cur} • Break-Even: ${breakEvenRevenue} ${cur}`}</span>
      <div class="result-block">
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead><tr><th>${isAr ? 'الباقة' : 'Tier'}</th><th>${isAr ? 'السعر' : 'Price'}</th></tr></thead>
            <tbody>
              <tr><td>${isAr ? 'سريعة (-10%)' : 'Fast (-10%)'}</td><td><strong>${Math.round(gross * 0.9)} ${cur}</strong></td></tr>
              <tr><td>${isAr ? 'متوازنة' : 'Balanced'}</td><td><strong>${gross} ${cur}</strong></td></tr>
              <tr><td>${isAr ? 'مميزة (+25%)' : 'Premium (+25%)'}</td><td><strong>${Math.round(gross * 1.25)} ${cur}</strong></td></tr>
            </tbody>
          </table>
        </div>
        <div class="engine-action-bar">
          <button type="button" class="btn-chain" onclick="transferProfitToInvoice(${gross}, '${cur}')">${isAr ? `🧾 إصدار فاتورة (${gross} ${cur}) ←` : `🧾 Create Invoice (${gross} ${cur}) →`}</button>
        </div>
      </div>
    `;
  } else if (tool.id === 4) {
    const client = escapeHtml(document.getElementById('qf_clientName')?.value || (isAr ? 'العميل' : 'Client'));
    const rawClient = document.getElementById('qf_clientName')?.value.trim() || (isAr ? 'العميل' : 'Client');
    const deposit = Number(document.getElementById('qf_firstDeposit')?.value) || 0;
    const docNo = "CLX-" + String(Date.now()).slice(-6);
    const rowEls = Array.from(document.querySelectorAll('#invoiceRowsList .dyn-row'));
    const items = rowEls.map(r => {
      const desc = r.querySelector('.inv-desc')?.value.trim() || (isAr ? 'بند' : 'Item');
      const qty = Math.max(Number(r.querySelector('.inv-qty')?.value) || 1, 1);
      const price = Math.max(Number(r.querySelector('.inv-price')?.value) || 0, 0);
      return { desc, qty, price, subtotal: +(qty * price).toFixed(2) };
    });
    const grandTotal = +(items.reduce((s, it) => s + it.subtotal, 0)).toFixed(2);
    const balanceDue = Math.max(+(grandTotal - deposit).toFixed(2), 0);
    if (grandTotal > 0) recordMonthlyMetric(grandTotal, 0);

    currentCsvFilename = `invoice-${docNo}.csv`;
    currentCsvRows = [['Item', 'Qty', 'Price', 'Subtotal'], ...items.map(it => [it.desc, it.qty, it.price, it.subtotal]), ['Total', '', '', grandTotal], ['Balance', '', '', balanceDue]];

    output.innerHTML = `
      <div class="invoice-doc-box" style="border-top:5px solid ${brandAccent};">
        <div class="invoice-doc-top">
          <div><strong style="color:${brandAccent};">${escapeHtml(issuerName)}</strong><div style="font-size:0.82rem;">#${docNo}</div></div>
          <div style="text-align:end; font-size:0.84rem;"><strong>${isAr ? 'العميل:' : 'To:'}</strong> ${client}</div>
        </div>
        <table class="invoice-table">
          <thead><tr><th>${isAr ? 'البند' : 'Item'}</th><th>${isAr ? 'الكمية' : 'Qty'}</th><th>${isAr ? 'المجموع' : 'Total'}</th></tr></thead>
          <tbody>${items.map(it => `<tr><td>${escapeHtml(it.desc)}</td><td>${it.qty}</td><td><strong>${it.subtotal} ${defaultCurrency}</strong></td></tr>`).join('')}</tbody>
        </table>
        <div class="receipt-row"><span>${isAr ? 'الإجمالي:' : 'Total:'}</span><strong>${grandTotal} ${defaultCurrency}</strong></div>
        <div class="receipt-total" style="color:${brandAccent};"><span>${isAr ? 'المتبقي:' : 'Balance Due:'}</span><span>${balanceDue} ${defaultCurrency}</span></div>
      </div>
      ${buildDirectWhatsAppHtml(`${isAr ? 'فاتورة' : 'Invoice'} #${docNo} — ${rawClient}: ${grandTotal} ${defaultCurrency} (${isAr ? 'متبقي' : 'Due'}: ${balanceDue})`)}
    `;
  } else if (tool.id === 12) {
    const dest = escapeHtml(document.getElementById('qf_destination')?.value || (isAr ? 'رحلة سفر' : 'Trip'));
    const days = Math.min(Math.max(Number(document.getElementById('trDaysInput')?.value) || 5, 1), 30);
    const budget = Math.max(Number(document.getElementById('trBudgetInput')?.value) || 600, 1);
    const people = Math.max(Number(document.getElementById('trPeopleInput')?.value) || 1, 1);
    const dailyPerPerson = +((budget * 0.9) / days / people).toFixed(2);
    const itemsList = (isAr ? ['جواز السفر / الهوية', 'شاحن الهاتف', 'أدوية وأغراض شخصية'] : ['ID / Passport', 'Charger', 'Personal essentials']);
    if (finalInput) finalInput.split(/\r?\n|،|,/).map(s => s.trim()).filter(Boolean).forEach(x => itemsList.push(x));
    checklistTasksState = itemsList.map(txt => ({ text: txt, done: false }));

    currentCsvFilename = 'clarix-trip.csv';
    currentCsvRows = [['Destination', 'Days', 'Daily / Person'], [dest, days, dailyPerPerson]];
    currentIcsFilename = 'clarix-trip.ics';
    currentIcsEvents = Array.from({ length: days }, (_, i) => ({ dayOffset: i, summary: `${dest} — ${isAr ? 'اليوم' : 'Day'} ${i + 1}`, description: `${dailyPerPerson} ${defaultCurrency}` }));

    output.innerHTML = `
      <span class="result-badge badge-safe">${isAr ? `يومي للفرد: ${dailyPerPerson} ${defaultCurrency} (${days} أيام)` : `Daily/Person: ${dailyPerPerson} ${defaultCurrency} (${days}d)`}</span>
      <div id="travelChecklistWrap" class="result-block"></div>
    `;
    renderTravelChecklistSection();
  } else if (tool.id === 2) {
    const audit = auditContractLocally(finalInput || tool[currentLang].sampleText);
    output.innerHTML = `
      <span class="result-badge ${audit.findings.length ? 'badge-warn' : 'badge-safe'}">${audit.findings.length ? (isAr ? `تم رصد ${audit.findings.length} ملاحظة` : `${audit.findings.length} Note(s)`) : (isAr ? 'لا توجد ملاحظات خطرة ظاهرة' : 'No Obvious Traps')}</span>
      <div class="result-block"><div class="contract-preview">${audit.safeHtml}</div></div>
      ${audit.findings.map(f => `<div class="trap-card"><div class="trap-card-title">${isAr ? f.titleAr : f.titleEn}</div><div class="trap-fix-box">${escapeHtml(isAr ? f.fixAr : f.fixEn)}</div></div>`).join('')}
    `;
  } else if (tool.id === 13) {
    const w = Math.max(Number(document.getElementById('hlWeightInput')?.value) || 80, 30);
    const h = Math.max(Number(document.getElementById('hlHeightInput')?.value) || 175, 120);
    const a = Math.max(Number(document.getElementById('hlAgeInput')?.value) || 28, 12);
    const cals = Math.round(((10 * w) + (6.25 * h) - (5 * a) + 5) * 1.375) - 350;
    const water = +(w * 0.035).toFixed(1);
    output.innerHTML = `<span class="result-badge badge-safe">${cals} kcal • ${water}L ${isAr ? 'ماء يومياً' : 'Water'}</span>`;
  } else if (tool.id === 15) {
    const tot = Math.max(Number(document.getElementById('stTotalUnitsInput')?.value) || 200, 1);
    const days = Math.max(Number(document.getElementById('stDaysLeftInput')?.value) || 10, 1);
    const rev = Math.min(Math.max(Number(document.getElementById('stReviewDaysInput')?.value) || 2, 0), Math.max(days - 1, 0));
    const perDay = Math.ceil(tot / Math.max(days - rev, 1));
    currentIcsFilename = 'clarix-study.ics';
    currentIcsEvents = Array.from({ length: days }, (_, i) => ({ dayOffset: i, summary: `${isAr ? 'دراسة اليوم' : 'Study Day'} ${i + 1}`, description: `${perDay}` }));
    output.innerHTML = `<span class="result-badge badge-safe">${isAr ? `${perDay} يومياً لـ ${days - rev} أيام + ${rev} مراجعة` : `${perDay}/day for ${days - rev}d + ${rev} review`}</span>`;
  } else if (tool.id === 9) {
    const rate = Math.max(Number(document.getElementById('qf_fxRate')?.value) || 11500, 1);
    const margin = Math.min(Math.max(Number(document.getElementById('qf_targetMargin')?.value) || 25, 0), 85);
    const loc = Math.max(Number(document.getElementById('fxLocalCostInput')?.value) || 0, 0);
    const usd = Math.max(Number(document.getElementById('fxUsdCostInput')?.value) || 0, 0);
    const fee = Math.max(Number(document.getElementById('fxFeePctInput')?.value) || 0, 0);
    const buf = Math.max(Number(document.getElementById('fxBufferInput')?.value) || 0, 0);
    const costUsd = ((loc / rate) + usd * (1 + fee / 100)) * (1 + buf / 100);
    const safeUsd = +(costUsd / (1 - margin / 100)).toFixed(2);
    output.innerHTML = `<span class="result-badge badge-safe">${isAr ? `السعر الآمن: $${safeUsd}` : `Safe Price: $${safeUsd}`}</span>`;
  } else if (tool.id === 19) {
    const res = runDeterministicCodeAudit(finalInput || tool[currentLang].sampleText);
    output.innerHTML = `
      <span class="result-badge ${res.issues.length ? 'badge-warn' : 'badge-safe'}">${res.issues.length ? (isAr ? `${res.issues.length} ملاحظة وتم التصحيح` : `${res.issues.length} Issue(s) Fixed`) : (isAr ? 'الكود سليم' : 'Clean Code')}</span>
      <div class="copy-box" style="white-space:pre-wrap; font-family:monospace; direction:ltr; text-align:left;">${escapeHtml(res.fixedCode)}</div>
    `;
  }

  const outHtml = output.innerHTML;
  if (outHtml && !outHtml.includes('empty-state') && !outHtml.includes('quota-lock-card')) {
    saveToHistory({ toolId: tool.id, engineLabel: tool[currentLang].title, title: tool[currentLang].modeLabel, html: outHtml });
  }
}

function stopVoiceIfActive() {
  if (isRecording && recognition) { try { recognition.stop(); } catch {} }
  isRecording = false;
  const vBtn = document.getElementById('voiceBtn');
  if (vBtn) { vBtn.classList.remove('recording'); vBtn.textContent = UI_TEXT[currentLang].voiceStart; }
}

function toggleVoiceInput() {
  const t = UI_TEXT[currentLang];
  const statusEl = document.getElementById('voiceStatus');
  const vBtn = document.getElementById('voiceBtn');
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { statusEl.textContent = t.voiceUnsupported; return; }
  if (isRecording) { stopVoiceIfActive(); return; }
  recognition = new SpeechRecognition();
  recognition.lang = currentLang === 'ar' ? 'ar-SA' : 'en-US';
  recognition.interimResults = false;
  isRecording = true;
  vBtn.classList.add('recording');
  vBtn.textContent = t.voiceStop;
  statusEl.textContent = t.voiceListening;
  recognition.onresult = (e) => {
    const spoken = e.results[0][0].transcript;
    const ta = document.getElementById('toolInput');
    ta.value = ta.value.trim() ? `${ta.value.trim()}\n${spoken}` : spoken;
  };
  recognition.onend = () => { stopVoiceIfActive(); statusEl.textContent = t.voiceDone; };
  recognition.start();
}

function renderAttachedFiles() {
  const bar = document.getElementById('attachedFilesBar');
  if (!attachedFiles.length) { bar.innerHTML = ''; return; }
  bar.innerHTML = attachedFiles.map((f, idx) => `<span class="file-chip">📎 ${escapeHtml(f.name)} <button type="button" onclick="attachedFiles.splice(${idx},1);renderAttachedFiles();">✕</button></span>`).join('');
}

function applyLanguage() {
  const html = document.documentElement;
  html.lang = currentLang;
  html.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  document.getElementById('langToggle').textContent = currentLang === 'ar' ? 'English' : 'العربية';
  const t = UI_TEXT[currentLang];
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (t[key]) el.textContent = t[key];
  });
  updateHistoryNavCount();
  renderGrid(document.getElementById('toolSearch')?.value || '');
  if (activeToolId !== null) openTool(activeToolId, true);
}

function enterMainApp() {
  const gate = document.getElementById('entryGateModal');
  if (gate) { gate.classList.remove('open'); gate.setAttribute('aria-hidden', 'true'); }
}

function openEntryGateModal(showPlansDirectly = false) {
  const gate = document.getElementById('entryGateModal');
  if (!gate) return;
  document.getElementById('gateAuthPane')?.classList.toggle('hidden-btn', showPlansDirectly);
  document.getElementById('gatePlansPane')?.classList.toggle('hidden-btn', !showPlansDirectly);
  gate.classList.add('open');
}

function setBillingCycle(cycle) {
  billingCycle = cycle === 'yearly' ? 'yearly' : 'monthly';
  const suffix = billingCycle === 'yearly' ? '/سنة' : '/شهر';
  document.querySelectorAll('[id$="CycleMonthly"]').forEach(el => el.classList.toggle('active', billingCycle === 'monthly'));
  document.querySelectorAll('[id$="CycleYearly"]').forEach(el => el.classList.toggle('active', billingCycle === 'yearly'));
  document.querySelectorAll('[id$="PricePro"]').forEach(el => { el.innerHTML = `${TIER_PRICES.pro[billingCycle]}<span>${suffix}</span>`; });
  document.querySelectorAll('[id$="PriceUltra"]').forEach(el => { el.innerHTML = `${TIER_PRICES.ultra[billingCycle]}<span>${suffix}</span>`; });
  document.querySelectorAll('[id$="PriceSuper"]').forEach(el => { el.innerHTML = `${TIER_PRICES.super[billingCycle]}<span>${suffix}</span>`; });
}

function selectGatePlanAndEnter(tier) {
  activeTier = ['pro', 'ultra', 'super'].includes(tier) ? tier : 'pro';
  localStorage.setItem(CLARIX_PRO_KEY, 'true');
  localStorage.setItem('clarix_tier_v10', activeTier);
  enterMainApp();
}

function openProSubModal() { document.getElementById('proSubModal')?.classList.add('open'); }
function openContactChannelsModal() { document.getElementById('contactModal')?.classList.add('open'); }

function handleAdvisorReply(userQuery) {
  const box = document.getElementById('callTranscriptBox');
  box.innerHTML += `<div class="user-msg">${escapeHtml(userQuery)}</div>`;
  const suggestedToolId = detectToolFromProblem(userQuery.toLowerCase());
  const targetTool = TOOLS_DATA.find(t => t.id === suggestedToolId) || TOOLS_DATA[0];
  const reply = currentLang === 'ar' ? `الأنسب لك الآن: «${targetTool.ar.title}».` : `Best match: "${targetTool.en.title}".`;
  box.innerHTML += `<div class="bot-msg"><div>${reply}</div><button type="button" class="btn-sample" style="margin-top:6px;" onclick="document.getElementById('aiCallModal').classList.remove('open'); openTool(${suggestedToolId});">${currentLang === 'ar' ? 'فتح الأداة ←' : 'Open Tool →'}</button></div>`;
  box.scrollTop = box.scrollHeight;
}

let activePolicyKey = 'user_policy';
let activePolicyLang = 'en';

const ALL_POLICY_DOCS = {
  user_policy: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "User Policy & Terms of Use — Clarix AI",
      sub: "Welcome to Clarix AI. This User Policy governs your access to and use of our website, tools, features, and services.",
      html: `
        <p>Welcome to Clarix AI. This User Policy governs your access to and use of our website, tools, features, and services. By accessing the platform or creating an account, you agree to comply with these terms.</p>
        <h4>1. Scope of Service & AI Tools</h4>
        <ul>
          <li>Clarix AI provides curated AI utility tools and digital resources designed to support productivity, learning, and creative workflows.</li>
          <li>Certain tools or external integrations rely on third-party providers and may be updated, modified, or temporarily unavailable without prior notice.</li>
          <li>Outputs generated through AI tools are provided for informational and assistive purposes only. You are solely responsible for reviewing and verifying accuracy before relying on or publishing any output.</li>
        </ul>
        <h4>2. User Accounts & Security</h4>
        <ul>
          <li>Accessing certain features requires registering an account. You agree to provide accurate information and keep it up to date.</li>
          <li>You are responsible for safeguarding your login credentials and for all activities occurring under your account.</li>
          <li>You must notify us immediately if you suspect any unauthorized access or security breach involving your account.</li>
          <li>We reserve the right to suspend or terminate accounts that violate this policy or compromise platform integrity.</li>
        </ul>
        <h4>3. Acceptable Use & Prohibited Conduct</h4>
        <p>You agree to use Clarix AI strictly for lawful purposes. You must not:</p>
        <ul>
          <li>Use the platform or its tools for illegal, harmful, fraudulent, or abusive activities.</li>
          <li>Attempt to breach site security, bypass usage limits, reverse-engineer platform components, or overload servers through automated scraping or excessive requests.</li>
          <li>Upload, transmit, or generate malware, infringing materials, or content that violates third-party privacy or intellectual property rights.</li>
          <li>Sell, transfer, or sublicense access to your account without authorization.</li>
        </ul>
        <h4>4. Intellectual Property & Data Privacy</h4>
        <ul>
          <li>All branding, logos, UI designs, graphics, and source code of Clarix AI remain the exclusive property of the platform and are protected by applicable intellectual property laws.</li>
          <li>You retain ownership of the inputs and content you submit, while granting Clarix AI the limited technical right to process them solely to deliver the requested services.</li>
          <li>We respect user privacy and do not sell personal account information to third parties; collected data is used strictly for authentication, functionality, and security.</li>
        </ul>
        <h4>5. Disclaimer & Limitation of Liability</h4>
        <ul>
          <li>The platform and all tools are provided "As Is" and "As Available" without warranties of any kind, express or implied, regarding accuracy, reliability, or uninterrupted availability.</li>
          <li>To the fullest extent permitted by law, Clarix AI shall not be liable for any direct, indirect, incidental, or consequential damages resulting from your use of the platform or reliance on AI-generated outputs.</li>
        </ul>
        <h4>6. Policy Updates & Contact</h4>
        <ul>
          <li>We may revise this policy periodically. Continued use of the platform after changes are posted constitutes acceptance of the updated terms.</li>
          <li>For questions, feedback, or abuse reports, contact us at: [support@clarix-ai.com] (replace with your actual contact email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "سياسة المستخدم وشروط الاستخدام — Clarix AI",
      sub: "مرحباً بك في Clarix AI. تحكم سياسة المستخدم هذه وصولك إلى موقعنا وأدواتنا وميزاتنا وخدماتنا واستخدامك لها.",
      html: `
        <p>مرحباً بك في Clarix AI. تحكم سياسة المستخدم هذه وصولك إلى موقعنا وأدواتنا وميزاتنا وخدماتنا واستخدامك لها. بدخولك إلى المنصة أو إنشاء حساب، فإنك توافق على الالتزام بهذه الشروط.</p>
        <h4>1. نطاق الخدمة وأدوات الذكاء الاصطناعي</h4>
        <ul>
          <li>توفّر Clarix AI أدوات عملية ذكية وموارد رقمية مصممة لدعم الإنتاجية والتعلم وسير العمل الإبداعي.</li>
          <li>تعتمد بعض الأدوات أو التكاملات الخارجية على مزوّدين خارجيين وقد يتم تحديثها أو تعديلها أو إتاحتها بشكل مؤقت دون إشعار مسبق.</li>
          <li>تُقدَّم المخرجات الناتجة عن الأدوات لأغراض معلوماتية ومساعدة فقط، وتتحمّل وحدك مسؤولية مراجعتها والتحقق من دقتها قبل الاعتماد عليها أو نشرها.</li>
        </ul>
        <h4>2. حسابات المستخدمين والأمان</h4>
        <ul>
          <li>يتطلب الوصول إلى بعض الميزات تسجيل حساب، وتوافق على تقديم معلومات دقيقة وتحديثها باستمرار.</li>
          <li>أنت مسؤول عن حماية بيانات الدخول الخاصة بك وعن جميع الأنشطة التي تتم عبر حسابك.</li>
          <li>يجب إخطارنا فوراً إذا اشتبهت بوجود أي وصول غير مصرح به أو خرق أمني يتعلق بحسابك.</li>
          <li>نحتفظ بالحق في تعليق أو إنهاء الحسابات التي تنتهك هذه السياسة أو تضر بسلامة المنصة.</li>
        </ul>
        <h4>3. الاستخدام المقبول والسلوك المحظور</h4>
        <p>توافق على استخدام Clarix AI للأغراض المشروعة فقط، ويُحظر عليك:</p>
        <ul>
          <li>استخدام المنصة أو أدواتها في أنشطة غير قانونية أو ضارة أو احتيالية أو مسيئة.</li>
          <li>محاولة اختراق أمان الموقع أو تجاوز حدود الاستخدام أو إجراء هندسة عكسية لمكونات المنصة أو إرهاق الخوادم عبر الجمع الآلي أو الطلبات المفرطة.</li>
          <li>رفع أو إرسال أو توليد برمجيات خبيثة أو مواد منتهكة للحقوق أو محتوى ينتهك خصوصية الآخرين أو حقوق الملكية الفكرية.</li>
          <li>بيع الحساب أو نقله أو منحه للغير دون تفويض.</li>
        </ul>
        <h4>4. الملكية الفكرية وخصوصية البيانات</h4>
        <ul>
          <li>تظل جميع العلامات التجارية والشعارات وتصاميم الواجهة والرسومات والشفرة المصدرية لـ Clarix AI ملكاً حصرياً للمنصة ومحمية بموجب قوانين الملكية الفكرية المعمول بها.</li>
          <li>تحتفظ بملكية المدخلات والمحتوى الذي تقدّمه، مع منح Clarix AI حقاً تقنياً محدوداً لمعالجتها فقط لتقديم الخدمات المطلوبة.</li>
          <li>نحترم خصوصية المستخدم ولا نبيع بيانات الحساب الشخصية لأطراف ثالثة؛ وتُستخدم البيانات المجمّعة حصراً للمصادقة والوظائف والأمان.</li>
        </ul>
        <h4>5. إخلاء المسؤولية وحدودها</h4>
        <ul>
          <li>تُقدَّم المنصة وجميع الأدوات «كما هي» و«حسب التوفر» دون أي ضمانات صريحة أو ضمنية تتعلق بالدقة أو الموثوقية أو التوفر المتواصل.</li>
          <li>إلى أقصى حد يسمح به القانون، لا تتحمّل Clarix AI أي مسؤولية عن أضرار مباشرة أو غير مباشرة أو عرضية أو تبعية ناتجة عن استخدام المنصة أو الاعتماد على مخرجاتها.</li>
        </ul>
        <h4>6. تحديثات السياسة والتواصل</h4>
        <ul>
          <li>قد نراجع هذه السياسة دورياً، ويُعدّ استمرارك في استخدام المنصة بعد نشر التعديلات قبولاً بالشروط المحدّثة.</li>
          <li>للاستفسارات أو الملاحظات أو الإبلاغ عن إساءة استخدام، تواصل معنا عبر: [support@clarix-ai.com] (استبدله ببريد التواصل الفعلي الخاص بك).</li>
        </ul>
      `
    }
  },
  terms: {
    en: {
      badge: "Clarix AI • Effective Date: December 2026",
      title: "Terms of Service — Clarix AI",
      sub: "These Terms of Service constitute a binding agreement between you and Clarix AI governing your access to and use of our platform and tools.",
      html: `
        <p>Welcome to Clarix AI. These Terms of Service ("Terms") constitute a binding agreement between you and Clarix AI governing your access to and use of our platform, tools, and related services. By accessing the website or creating an account, you agree to be bound by these Terms.</p>
        <h4>1. Eligibility & Account Registration</h4>
        <ul>
          <li>You must have the legal capacity to enter into these Terms under applicable law, or use the platform with the consent and supervision of a parent or legal guardian.</li>
          <li>When registering an account, you agree to provide accurate details and remain solely responsible for securing your credentials and all activities under your account.</li>
        </ul>
        <h4>2. License Grant & Usage Limits</h4>
        <ul>
          <li>Clarix AI grants you a personal, limited, non-exclusive, non-transferable license to access and use the platform's tools in accordance with your account tier and these Terms.</li>
          <li>We reserve the right to set or modify usage quotas, rate limits, and feature availability at any time to ensure fair access and system stability.</li>
        </ul>
        <h4>3. Free & Paid Services (If Applicable)</h4>
        <ul>
          <li>Certain tools are offered free of charge within defined limits, while advanced features may be offered under paid plans or future subscriptions.</li>
          <li>Where paid features apply, pricing, billing cycles, and cancellation terms will be clearly disclosed prior to purchase and processed through authorized payment providers.</li>
        </ul>
        <h4>4. Third-Party Services & External Links</h4>
        <ul>
          <li>Clarix AI may integrate third-party APIs or include links to external websites and AI resources.</li>
          <li>We do not control and are not responsible for the availability, content, accuracy, or practices of any third-party services.</li>
        </ul>
        <h4>5. Intellectual Property Rights</h4>
        <ul>
          <li>All copyrights, trademarks, logos, UI designs, source code, and platform compilations belonging to Clarix AI are the exclusive property of the platform.</li>
          <li>You may not duplicate, resell, white-label, or commercially exploit any part of the platform without prior written authorization.</li>
        </ul>
        <h4>6. Suspension & Termination</h4>
        <ul>
          <li>We may suspend or terminate your access or account, with or without prior notice, if you breach these Terms or our User Policy, or where required for security or operational reasons.</li>
          <li>You may stop using the platform and request account deletion at any time by contacting support.</li>
        </ul>
        <h4>7. Disclaimer of Warranties & Indemnification</h4>
        <ul>
          <li>All services and AI outputs are provided "As Is" without warranties of any kind, whether express or implied, including fitness for professional, legal, financial, or medical decisions.</li>
          <li>You agree to indemnify and hold Clarix AI harmless from any claims, liabilities, or expenses arising out of your violation of these Terms or infringement of third-party rights.</li>
        </ul>
        <h4>8. Changes to Terms & Contact</h4>
        <ul>
          <li>We may update these Terms from time to time. Updated Terms take effect upon posting on this page, and continued use constitutes acceptance.</li>
          <li>For inquiries regarding these Terms, contact us at: [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • تاريخ السريان: ديسمبر 2026",
      title: "شروط الخدمة — Clarix AI",
      sub: "تشكّل شروط الخدمة هذه اتفاقية ملزمة بينك وبين Clarix AI وتنظّم وصولك إلى المنصة والأدوات والخدمات المرتبطة بها.",
      html: `
        <p>مرحباً بك في Clarix AI. تشكّل شروط الخدمة هذه اتفاقية ملزمة بينك وبين Clarix AI وتنظّم وصولك إلى المنصة والأدوات والخدمات المرتبطة بها. بدخولك إلى الموقع أو إنشاء حساب، فإنك توافق على الالتزام بهذه الشروط.</p>
        <h4>1. الأهلية وتسجيل الحساب</h4>
        <ul>
          <li>يجب أن تتمتع بالأهلية القانونية لإبرام هذه الشروط بموجب القانون المعمول به، أو استخدام المنصة بموافقة وإشراف ولي الأمر أو الوصي القانوني.</li>
          <li>عند تسجيل الحساب، توافق على تقديم بيانات دقيقة وتظل مسؤولاً وحدك عن حماية بيانات اعتمادك وجميع الأنشطة التي تتم تحت حسابك.</li>
        </ul>
        <h4>2. منح الترخيص وحدود الاستخدام</h4>
        <ul>
          <li>تمنحك Clarix AI ترخيصاً شخصياً ومحدوداً وغير حصري وغير قابل للتحويل للوصول إلى أدوات المنصة واستخدامها وفق فئة حسابك وهذه الشروط.</li>
          <li>نحتفظ بالحق في تحديد أو تعديل حصص الاستخدام ومعدلات الطلبات وتوافر الميزات في أي وقت لضمان عدالة الوصول واستقرار النظام.</li>
        </ul>
        <h4>3. الخدمات المجانية والمدفوعة</h4>
        <ul>
          <li>تُقدَّم بعض الأدوات ضمن حدود محددة، بينما تتوفر الميزات المتقدمة ضمن الباقات المدفوعة أو الاشتراكات.</li>
          <li>عند تطبيق الميزات المدفوعة، يتم توضيح الأسعار ودورات الفوترة وشروط الإلغاء بوضوح قبل الشراء ومعالجتها عبر مزوّدي الدفع المعتمدين.</li>
        </ul>
        <h4>4. خدمات الطرف الثالث والروابط الخارجية</h4>
        <ul>
          <li>قد تدمج Clarix AI واجهات برمجية خارجية أو تتضمن روابط لمواقع وموارد ذكاء اصطناعي خارجية.</li>
          <li>نحن لا نتحكم في توافر أو محتوى أو دقة أو ممارسات أي خدمات تابعة لطرف ثالث ولا نتحمّل مسؤوليتها.</li>
        </ul>
        <h4>5. حقوق الملكية الفكرية</h4>
        <ul>
          <li>تُعدّ جميع حقوق النشر والعلامات التجارية والشعارات وتصاميم الواجهة والشفرة المصدرية وتجميعات المنصة ملكاً حصرياً لـ Clarix AI.</li>
          <li>لا يجوز نسخ أو إعادة بيع أو إعادة تسمية أو استغلال أي جزء من المنصة تجارياً دون إذن كتابي مسبق.</li>
        </ul>
        <h4>6. التعليق والإنهاء</h4>
        <ul>
          <li>يجوز تعليق أو إنهاء وصولك أو حسابك، بإشعار مسبق أو بدونه، في حال مخالفة هذه الشروط أو سياسة المستخدم أو لأسباب أمنية أو تشغيلية.</li>
          <li>يمكنك التوقف عن استخدام المنصة وطلب حذف الحساب في أي وقت عبر التواصل مع الدعم.</li>
        </ul>
        <h4>7. إخلاء المسؤولية والتعويض</h4>
        <ul>
          <li>تُقدَّم جميع الخدمات ومخرجات الذكاء الاصطناعي «كما هي» دون أي ضمانات صريحة أو ضمنية، بما في ذلك ملاءمتها للقرارات المهنية أو القانونية أو المالية أو الطبية.</li>
          <li>توافق على تعويض Clarix AI وإبراء ذمتها من أي مطالبات أو التزامات أو نفقات تنشأ عن مخالفتك لهذه الشروط أو انتهاك حقوق الغير.</li>
        </ul>
        <h4>8. التعديلات على الشروط والتواصل</h4>
        <ul>
          <li>قد نحدّث هذه الشروط من وقت لآخر، وتسري الشروط المحدّثة فور نشرها على هذه الصفحة، ويُعدّ استمرار الاستخدام قبولاً بها.</li>
          <li>للاستفسارات المتعلقة بهذه الشروط، تواصل معنا عبر: [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  },
  cookies: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "Cookie Policy — Clarix AI",
      sub: "This Cookie Policy explains how Clarix AI uses cookies and similar browser storage technologies when you visit or use our platform.",
      html: `
        <p>This Cookie Policy explains how Clarix AI uses cookies and similar browser storage technologies (such as LocalStorage and SessionStorage) when you visit or use our platform.</p>
        <h4>1. What Are Cookies?</h4>
        <ul>
          <li>Cookies are small text files stored on your device (computer or mobile phone) by your web browser when you visit a website.</li>
          <li>They help websites remember your preferences, keep you signed in, and deliver a smoother, more reliable browsing experience.</li>
        </ul>
        <h4>2. Types of Cookies & Storage We Use</h4>
        <ul>
          <li><strong>Strictly Necessary Cookies:</strong> Required for core platform operations, including user authentication, session management, and security protections. Disabling them may prevent parts of the site from functioning properly.</li>
          <li><strong>Preference & Functional Storage:</strong> Used to remember your settings in Clarix AI, such as your preferred language (Arabic or English), interface options, and recent tool configurations.</li>
          <li><strong>Performance & Analytics Cookies (If Applicable):</strong> Help us understand aggregate usage patterns, page performance, and popular tools so we can improve reliability and user experience.</li>
          <li><strong>Third-Party Cookies:</strong> When using integrated third-party tools or external links, those providers may set their own cookies governed by their respective privacy policies.</li>
        </ul>
        <h4>3. Managing or Disabling Cookies</h4>
        <ul>
          <li>You can view, manage, block, or delete cookies at any time through your web browser settings (such as Google Chrome, Firefox, Safari, or Edge).</li>
          <li>Please note that disabling essential cookies or clearing local browser storage may log you out of your account or reset saved language and interface preferences.</li>
        </ul>
        <h4>4. Updates & Contact</h4>
        <ul>
          <li>We may update this Cookie Policy periodically to reflect technical or operational changes. Continued use of the platform after updates are posted constitutes acceptance of the revised policy.</li>
          <li>For questions regarding our use of cookies, contact us at: [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "سياسة ملفات تعريف الارتباط — Clarix AI",
      sub: "توضح هذه السياسة كيفية استخدام Clarix AI لملفات تعريف الارتباط وتقنيات التخزين المحلية في المتصفح.",
      html: `
        <p>توضح هذه السياسة كيفية استخدام Clarix AI لملفات تعريف الارتباط وتقنيات التخزين المشابهة في المتصفح (مثل LocalStorage وSessionStorage) عند زيارتك أو استخدامك لمنصتنا.</p>
        <h4>1. ما هي ملفات تعريف الارتباط؟</h4>
        <ul>
          <li>ملفات تعريف الارتباط هي ملفات نصية صغيرة تُحفظ على جهازك (الحاسوب أو الهاتف المحمول) بواسطة متصفح الويب عند زيارة موقع إلكتروني.</li>
          <li>تساعد المواقع على تذكّر تفضيلاتك وإبقاء جلسة دخولك وتقديم تجربة تصفح أكثر سلاسة وموثوقية.</li>
        </ul>
        <h4>2. أنواع ملفات تعريف الارتباط والتخزين التي نستخدمها</h4>
        <ul>
          <li><strong>ملفات ضرورية للغاية:</strong> مطلوبة لتشغيل وظائف المنصة الأساسية، بما في ذلك المصادقة وإدارة الجلسات وحماية الأمان، وقد يؤدي تعطيلها إلى عدم عمل بعض أجزاء الموقع بالشكل المطلوب.</li>
          <li><strong>تخزين التفضيلات والوظائف:</strong> يُستخدم لتذكّر إعداداتك في Clarix AI مثل اللغة المفضلة (العربية أو الإنجليزية) وخيارات الواجهة وإعدادات الأدوات الأخيرة.</li>
          <li><strong>ملفات الأداء والتحليلات:</strong> تساعدنا على فهم أنماط الاستخدام الإجمالية وأداء الصفحات والأدوات الأكثر استخداماً لتحسين الموثوقية وتجربة المستخدم.</li>
          <li><strong>ملفات أطراف ثالثة:</strong> عند استخدام أدوات مدمجة أو روابط خارجية، قد يضبط مزوّدوها ملفات تعريف ارتباط خاصة بهم تخضع لسياسات الخصوصية الخاصة بكل منهم.</li>
        </ul>
        <h4>3. إدارة أو تعطيل ملفات تعريف الارتباط</h4>
        <ul>
          <li>يمكنك عرض أو إدارة أو حظر أو حذف ملفات تعريف الارتباط في أي وقت عبر إعدادات المتصفح (مثل Google Chrome أو Firefox أو Safari أو Edge).</li>
          <li>يرجى ملاحظة أن تعطيل الملفات الأساسية أو مسح التخزين المحلي قد يؤدي إلى تسجيل خروجك من الحساب أو إعادة ضبط اللغة وتفضيلات الواجهة.</li>
        </ul>
        <h4>4. التحديثات والتواصل</h4>
        <ul>
          <li>قد نحدّث سياسة ملفات تعريف الارتباط بشكل دوري لتعكس التغييرات التقنية أو التشغيلية، ويُعدّ استمرارك في استخدام المنصة بعد نشر التحديثات قبولاً بالسياسة المعدّلة.</li>
          <li>للاستفسارات حول استخدام ملفات تعريف الارتباط، تواصل معنا عبر: [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  },
  subprocessors: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "Sub-processors List — Clarix AI",
      sub: "Clarix AI engages select third-party service providers to support hosting, authentication, AI processing, and security.",
      html: `
        <p>Clarix AI engages select third-party service providers ("Sub-processors") to support platform hosting, user authentication, AI tool processing, and system security. We share only the minimum data necessary for each provider to perform its designated function.</p>
        <h4>1. Authorized Sub-processors</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Purpose of Processing</th>
                <th>Data Processed (As Applicable)</th>
                <th>Processing Location</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>[e.g., Vercel / Netlify / Cloudflare]</td><td>Web hosting, CDN delivery, and DDoS/network security</td><td>IP address, technical request logs, browser metadata</td><td>Global / US &amp; EU</td></tr>
              <tr><td>[e.g., Supabase / Firebase / MongoDB]</td><td>Database infrastructure and user authentication</td><td>Name, email address, user ID, account preferences</td><td>US / EU</td></tr>
              <tr><td>[e.g., OpenAI / Google Gemini / Anthropic]</td><td>AI tool inference and prompt processing</td><td>User-submitted prompts and tool inputs</td><td>United States</td></tr>
              <tr><td>[e.g., Resend / SendGrid]</td><td>Transactional emails (verification, password resets)</td><td>User email address and notification metadata</td><td>US / Global</td></tr>
              <tr><td>[e.g., Google Analytics / Plausible]</td><td>Platform performance and traffic analytics (if enabled)</td><td>Aggregated, anonymized usage statistics</td><td>Global</td></tr>
            </tbody>
          </table>
        </div>
        <h4>2. Security &amp; Data Protection Standards</h4>
        <ul>
          <li>All Sub-processors are selected based on their ability to maintain appropriate technical and organizational safeguards for data security.</li>
          <li>Sub-processors are prohibited from selling user data or using it for independent marketing purposes.</li>
        </ul>
        <h4>3. Updates &amp; Contact</h4>
        <ul>
          <li>We may update this list from time to time as our platform evolves and new integrations are introduced. Any updates will be published directly on this page.</li>
          <li>For questions regarding our Sub-processors or data protection practices, contact us at: [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "قائمة المعالجات الفرعية — Clarix AI",
      sub: "تستعين Clarix AI بمزوّدي خدمات خارجيين مختارين لدعم الاستضافة والمصادقة ومعالجة الذكاء الاصطناعي والأمان.",
      html: `
        <p>تستعين Clarix AI بمزوّدي خدمات خارجيين مختارين («المعالجات الفرعية») لدعم استضافة المنصة ومصادقة المستخدمين ومعالجة أدوات الذكاء الاصطناعي وأمن النظام، ونشارك الحد الأدنى من البيانات اللازمة لأداء كل خدمة لوظيفتها المحددة.</p>
        <h4>1. المعالجات الفرعية المعتمدة</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>المزوّد</th>
                <th>غرض المعالجة</th>
                <th>البيانات المعالجة</th>
                <th>موقع المعالجة</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>[مثل Vercel / Netlify / Cloudflare]</td><td>استضافة الويب وتوزيع CDN وحماية الشبكة وDDoS</td><td>عنوان IP وسجلات الطلبات التقنية وبيانات المتصفح</td><td>عالمي / أمريكا وأوروبا</td></tr>
              <tr><td>[مثل Supabase / Firebase / MongoDB]</td><td>البنية لقاعدة البيانات ومصادقة المستخدمين</td><td>الاسم والبريد الإلكتروني ومعرف المستخدم وتفضيلات الحساب</td><td>أمريكا / أوروبا</td></tr>
              <tr><td>[مثل OpenAI / Google Gemini / Anthropic]</td><td>تشغيل أدوات الذكاء الاصطناعي ومعالجة المدخلات</td><td>المدخلات والنصوص المقدمة من المستخدم</td><td>الولايات المتحدة</td></tr>
              <tr><td>[مثل Resend / SendGrid]</td><td>الرسائل البريدية المعاملاتية (التحقق واستعادة الحساب)</td><td>البريد الإلكتروني وبيانات الإشعارات</td><td>أمريكا / عالمي</td></tr>
              <tr><td>[مثل Google Analytics / Plausible]</td><td>تحليلات الأداء وحركة الزيارات (عند التفعيل)</td><td>إحصاءات استخدام مجمّعة ومجهولة الهوية</td><td>عالمي</td></tr>
            </tbody>
          </table>
        </div>
        <h4>2. معايير الأمان وحماية البيانات</h4>
        <ul>
          <li>يتم اختيار جميع المعالجات الفرعية بناءً على قدرتها على الحفاظ على ضمانات تقنية وتنظيمية مناسبة لأمن البيانات.</li>
          <li>يُحظر على المعالجات الفرعية بيع بيانات المستخدم أو استخدامها لأغراض تسويقية مستقلة.</li>
        </ul>
        <h4>3. التحديثات والتواصل</h4>
        <ul>
          <li>قد نحدّث هذه القائمة من وقت لآخر مع تطور المنصة وإضافة تكاملات جديدة، وتُنشر أي تحديثات مباشرة على هذه الصفحة.</li>
          <li>للاستفسارات حول المعالجات الفرعية أو ممارسات حماية البيانات، تواصل معنا عبر: [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  },
  use_cases: {
    en: {
      badge: "Clarix AI • Use Cases",
      title: "Use Cases — Clarix AI",
      sub: "Discover how Clarix AI streamlines your daily workflow and boosts productivity—whether you are a student, content creator, developer, or business professional.",
      html: `
        <p>Discover how Clarix AI streamlines your daily workflow and boosts productivity—whether you are a student, content creator, developer, or business professional:</p>
        <h4>1. Content Creation &amp; Digital Marketing</h4>
        <ul>
          <li><strong>The Challenge:</strong> Spending hours brainstorming topics, drafting copy, and tailoring posts for different audiences.</li>
          <li><strong>How Clarix AI Helps:</strong> Generate fresh content angles, craft high-converting marketing copy in both Arabic and English, and refine your tone in seconds.</li>
        </ul>
        <h4>2. Studying, Research &amp; Summarization</h4>
        <ul>
          <li><strong>The Challenge:</strong> Navigating lengthy articles, dense study notes, or unfamiliar technical concepts.</li>
          <li><strong>How Clarix AI Helps:</strong> Condense long texts into clear, actionable takeaways, simplify complex topics, and organize structured notes for faster learning.</li>
        </ul>
        <h4>3. Coding &amp; Technical Development</h4>
        <ul>
          <li><strong>The Challenge:</strong> Repetitive boilerplate code, tricky bugs, and time-consuming documentation.</li>
          <li><strong>How Clarix AI Helps:</strong> Generate clean code snippets, break down complex logic, troubleshoot errors faster, and draft clear technical documentation.</li>
        </ul>
        <h4>4. Daily Productivity &amp; Business Workflows</h4>
        <ul>
          <li><strong>The Challenge:</strong> Juggling emails, reports, and planning across scattered tools.</li>
          <li><strong>How Clarix AI Helps:</strong> Draft professional emails, structure project plans, and access curated AI utility tools from one clean, centralized workspace.</li>
        </ul>
        <h4>5. Bilingual Translation &amp; Localization</h4>
        <ul>
          <li><strong>The Challenge:</strong> Literal translations that miss cultural nuance or professional tone.</li>
          <li><strong>How Clarix AI Helps:</strong> Translate and adapt content naturally between Arabic and English while preserving context across formal, technical, and creative formats.</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • حالات الاستخدام",
      title: "حالات الاستخدام — Clarix AI",
      sub: "اكتشف كيف تبسّط Clarix AI سير عملك اليومي وتعزز إنتاجيتك سواء كنت طالباً أو صانع محتوى أو مطوراً أو صاحب عمل.",
      html: `
        <p>اكتشف كيف تبسّط Clarix AI سير عملك اليومي وتعزز إنتاجيتك سواء كنت طالباً أو صانع محتوى أو مطوراً أو صاحب عمل:</p>
        <h4>1. صناعة المحتوى والتسويق الرقمي</h4>
        <ul>
          <li><strong>التحدي:</strong> قضاء ساعات في توليد الأفكار وصياغة النصوص وتكييف المنشورات للجماهير المختلفة.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> توليد زوايا محتوى جديدة وصياغة نصوص تسويقية عالية التحويل بالعربية والإنجليزية وضبط النبرة خلال ثوانٍ.</li>
        </ul>
        <h4>2. الدراسة والبحث والتلخيص</h4>
        <ul>
          <li><strong>التحدي:</strong> التعامل مع المقالات الطويلة أو الملاحظات الدراسية الكثيفة أو المفاهيم التقنية غير المألوفة.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> تكثيف النصوص الطويلة إلى خلاصات واضحة وعملية وتبسيط المواضيع المعقدة وتنظيم الملاحظات لتعلّم أسرع.</li>
        </ul>
        <h4>3. البرمجة والتطوير التقني</h4>
        <ul>
          <li><strong>التحدي:</strong> تكرار الأكواد التأسيسية والأخطاء البرمجية المعقدة وتوثيق المشاريع المستغرق للوقت.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> توليد مقاطع برمجية نظيفة وتفكيك المنطق المعقد وتسريع تشخيص الأخطاء وصياغة وثائق تقنية واضحة.</li>
        </ul>
        <h4>4. الإنتاجية اليومية وسير عمل الأعمال</h4>
        <ul>
          <li><strong>التحدي:</strong> تشتت الرسائل والتقارير والتخطيط عبر أدوات متعددة ومتفرقة.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> صياغة رسائل احترافية وهيكلة خطط المشاريع والوصول إلى الأدوات الذكية من مساحة عمل مركزية منظمة.</li>
        </ul>
        <h4>5. الترجمة والتعريب ثنائي اللغة</h4>
        <ul>
          <li><strong>التحدي:</strong> الترجمة الحرفية التي تفقد الدلالات الثقافية أو النبرة المهنية.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> ترجمة وتكييف المحتوى بسلاسة بين العربية والإنجليزية مع الحفاظ على السياق في الصيغ الرسمية والتقنية والإبداعية.</li>
        </ul>
      `
    }
  },
  security: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "Security & Data Protection — Clarix AI",
      sub: "At Clarix AI, protecting your account and safeguarding your data are core priorities built with modern security practices.",
      html: `
        <p>At Clarix AI, protecting your account and safeguarding your data are core priorities. Our platform is built with modern security practices to ensure confidentiality, integrity, and reliable access across all tools and workflows.</p>
        <h4>1. Encryption in Transit &amp; Credential Protection</h4>
        <ul>
          <li><strong>Encrypted Connections (HTTPS / TLS):</strong> All communications between your browser and Clarix AI are encrypted using industry-standard SSL/TLS protocols to prevent interception.</li>
          <li><strong>Password Security:</strong> User passwords are protected using strong cryptographic hashing and are never stored or accessible in plain text.</li>
        </ul>
        <h4>2. Account Security &amp; Access Controls</h4>
        <ul>
          <li><strong>Secure Authentication:</strong> Session tokens and authentication workflows are designed to prevent unauthorized account access.</li>
          <li><strong>Least-Privilege Principle:</strong> Administrative and system access is strictly restricted to essential operational functions.</li>
          <li><strong>Abuse &amp; Rate Limiting:</strong> Automated protections help block brute-force login attempts, excessive requests, and malicious traffic.</li>
        </ul>
        <h4>3. Infrastructure &amp; AI Processing Safeguards</h4>
        <ul>
          <li><strong>Network &amp; DDoS Protection:</strong> Our hosting and edge layers include firewall rules and traffic filtering to maintain service availability.</li>
          <li><strong>Responsible Data Handling:</strong> Tool inputs are transmitted over secure channels, and we never sell your personal data or prompts to third parties.</li>
        </ul>
        <h4>4. Best Practices for Users</h4>
        <ul>
          <li>Use a strong, unique password for your Clarix AI account and keep your credentials confidential.</li>
          <li>Log out after using shared devices and keep your browser updated to the latest security release.</li>
        </ul>
        <h4>5. Vulnerability Reporting &amp; Contact</h4>
        <ul>
          <li>If you identify a potential security issue or vulnerability on Clarix AI, please report it to us promptly so we can investigate and resolve it responsibly.</li>
          <li>Contact our security and support team at: [security@clarix-ai.com] or [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "الأمان وحماية البيانات — Clarix AI",
      sub: "في Clarix AI، تُعدّ حماية حسابك وصون بياناتك أولوية أساسية مبنية على ممارسات أمنية حديثة.",
      html: `
        <p>في Clarix AI، تُعدّ حماية حسابك وصون بياناتك أولوية أساسية. تم بناء منصتنا وفق ممارسات أمنية حديثة لضمان السرية والسلامة والوصول الموثوق عبر جميع الأدوات ومسارات العمل.</p>
        <h4>1. التشفير أثناء النقل وحماية بيانات الدخول</h4>
        <ul>
          <li><strong>الاتصالات المشفرة (HTTPS / TLS):</strong> تُشفَّر جميع الاتصالات بين متصفحك وClarix AI باستخدام بروتوكولات SSL/TLS المعتمدة لمنع الاعتراض.</li>
          <li><strong>أمان كلمات المرور:</strong> تُحمى كلمات مرور المستخدمين باستخدام تجزئة تشفيرية قوية ولا تُخزَّن أو تُتاح كنص واضح مطلقاً.</li>
        </ul>
        <h4>2. أمان الحساب وضوابط الوصول</h4>
        <ul>
          <li><strong>المصادقة الآمنة:</strong> صُممت رموز الجلسات ومسارات المصادقة لمنع الوصول غير المصرح به إلى الحسابات.</li>
          <li><strong>مبدأ أقل صلاحية:</strong> يُقتصر الوصول الإداري والنظامي بدقة على الوظائف التشغيلية الضرورية.</li>
          <li><strong>منع الإساءة وتحديد المعدل:</strong> تساعد الحماية الآلية على حظر محاولات الدخول المتكررة والطلبات المفرطة والمرور الضار.</li>
        </ul>
        <h4>3. ضمانات البنية التحتية ومعالجة الذكاء الاصطناعي</h4>
        <ul>
          <li><strong>حماية الشبكة وDDoS:</strong> تتضمن طبقات الاستضافة والحافة قواعد جدار حماية وتصفية للمرور للحفاظ على استمرارية الخدمة.</li>
          <li><strong>التعامل المسؤول مع البيانات:</strong> تُنقل مدخلات الأدوات عبر قنوات آمنة، ولا نبيع بياناتك الشخصية أو مدخلاتك لأي طرف ثالث.</li>
        </ul>
        <h4>4. أفضل الممارسات للمستخدمين</h4>
        <ul>
          <li>استخدم كلمة مرور قوية وفريدة لحسابك في Clarix AI وحافظ على سرية بيانات دخولك.</li>
          <li>سجّل الخروج بعد استخدام الأجهزة المشتركة واحرص على تحديث متصفحك إلى أحدث إصدار أمني.</li>
        </ul>
        <h4>5. الإبلاغ عن الثغرات والتواصل</h4>
        <ul>
          <li>إذا اكتشفت مشكلة أمنية أو ثغرة محتملة في Clarix AI، يُرجى الإبلاغ عنها فوراً لنتمكن من فحصها ومعالجتها بمسؤولية.</li>
          <li>تواصل مع فريق الأمان والدعم عبر: [security@clarix-ai.com] أو [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  },
  refund_policy: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "Subscription & Cancellation Policy — Clarix AI",
      sub: "This policy outlines the terms governing free and paid plans, billing, subscription renewals, cancellations, and refunds on Clarix AI.",
      html: `
        <p>This policy outlines the terms governing free and paid plans, billing, subscription renewals, cancellations, and refunds on Clarix AI.</p>
        <h4>1. Subscription Plans</h4>
        <ul>
          <li><strong>Free Plan:</strong> Provides access to selected AI tools within defined daily or monthly usage limits at no cost.</li>
          <li><strong>Paid Plans (When Applicable):</strong> Unlock expanded usage quotas, priority access, and advanced features as detailed on our Pricing page at the time of purchase.</li>
        </ul>
        <h4>2. Billing &amp; Automatic Renewal</h4>
        <ul>
          <li>Subscription fees are billed in advance on a recurring basis (monthly or annually) according to the plan selected during checkout.</li>
          <li>Paid subscriptions automatically renew at the end of each billing cycle unless canceled prior to the renewal date.</li>
          <li>If we update subscription pricing in the future, you will be notified in advance before the new rate applies to your next renewal cycle.</li>
        </ul>
        <h4>3. How to Cancel Your Subscription</h4>
        <ul>
          <li>You may cancel your subscription at any time through your Account Settings or by contacting support at least 24 hours before your next scheduled billing date.</li>
          <li>Upon cancellation, you will not be charged again, and you will retain access to your paid features until the end of your current paid billing period, after which your account will revert to the Free Plan.</li>
        </ul>
        <h4>4. Refund Policy</h4>
        <ul>
          <li>Due to the immediate digital nature of AI services and compute resource consumption, subscription fees are generally non-refundable once a billing cycle has started and paid features have been accessed, except where required by applicable law.</li>
          <li><strong>Refund Exceptions:</strong> You may request a full refund within 7 days of purchase if you experienced a verified duplicate charge or a critical technical failure on our end that prevented you from using the paid service.</li>
        </ul>
        <h4>5. Termination for Policy Violations</h4>
        <ul>
          <li>We reserve the right to suspend or terminate any subscription without refund if the account is found to violate our Terms of Service, abuse platform limits, or engage in fraudulent activity.</li>
        </ul>
        <h4>6. Billing Support &amp; Contact</h4>
        <ul>
          <li>For questions regarding subscriptions, invoices, or cancellations, contact us at: [billing@clarix-ai.com] or [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "سياسة الاشتراك والإلغاء — Clarix AI",
      sub: "توضح هذه السياسة الشروط المنظّمة للباقات والفوترة وتجديد الاشتراكات والإلغاء والاسترداد في Clarix AI.",
      html: `
        <p>توضح هذه السياسة الشروط المنظّمة للباقات المجانية والمدفوعة، والفوترة، وتجديد الاشتراكات، والإلغاء، والاسترداد في Clarix AI.</p>
        <h4>1. باقات الاشتراك</h4>
        <ul>
          <li><strong>الباقة المجانية:</strong> تتيح الوصول إلى أدوات مختارة ضمن حدود استخدام يومية أو شهرية محددة دون تكلفة.</li>
          <li><strong>الباقات المدفوعة (عند التفعيل):</strong> تفتح حصص استخدام موسّعة، وأولوية في الوصول، وميزات متقدمة كما هو موضح في صفحة الأسعار وقت الشراء.</li>
        </ul>
        <h4>2. الفوترة والتجديد التلقائي</h4>
        <ul>
          <li>تُحصّل رسوم الاشتراك مسبقاً بشكل دوري (شهري أو سنوي) وفق الباقة المختارة أثناء الدفع.</li>
          <li>تتجدد الاشتراكات المدفوعة تلقائياً في نهاية كل دورة فوترة ما لم يتم إلغاؤها قبل تاريخ التجديد.</li>
          <li>في حال تحديث أسعار الاشتراك مستقبلاً، سيتم إشعارك مسبقاً قبل تطبيق السعر الجديد على دورة التجديد التالية.</li>
        </ul>
        <h4>3. كيفية إلغاء اشتراكك</h4>
        <ul>
          <li>يمكنك إلغاء اشتراكك في أي وقت من خلال إعدادات الحساب أو عبر التواصل مع الدعم قبل 24 ساعة على الأقل من موعد الفوترة القادم.</li>
          <li>عند الإلغاء، لن يتم خصم أي مبالغ إضافية، وستحتفظ بالوصول إلى الميزات المدفوعة حتى نهاية فترة الفوترة الحالية المدفوعة، وبعدها يعود الحساب إلى الوضع الأساسي.</li>
        </ul>
        <h4>4. سياسة الاسترداد</h4>
        <ul>
          <li>نظراً للطبيعة الرقمية الفورية لخدمات الذكاء الاصطناعي واستهلاك الموارد الحاسوبية، تكون رسوم الاشتراك غير قابلة للاسترداد عموماً بمجرد بدء دورة الفوترة واستخدام الميزات المدفوعة، باستثناء ما يفرضه القانون المعمول به.</li>
          <li><strong>استثناءات الاسترداد:</strong> يمكنك طلب استرداد كامل المبلغ خلال 7 أيام من الشراء في حال وجود خصم مكرر مُثبت أو عطل تقني جوهري من طرفنا منعك من استخدام الخدمة المدفوعة.</li>
        </ul>
        <h4>5. إنهاء الاشتراك لمخالفة السياسات</h4>
        <ul>
          <li>نحتفظ بالحق في تعليق أو إنهاء أي اشتراك دون استرداد إذا ثبت انتهاك الحساب لشروط الخدمة أو إساءة استخدام حدود المنصة أو القيام بنشاط احتيالي.</li>
        </ul>
        <h4>6. دعم الفوترة والتواصل</h4>
        <ul>
          <li>للاستفسارات المتعلقة بالاشتراكات أو الفواتير أو الإلغاء، تواصل معنا عبر: [billing@clarix-ai.com] أو [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  }
};

function renderPolicyDocModal() {
  const docGroup = ALL_POLICY_DOCS[activePolicyKey] || ALL_POLICY_DOCS.user_policy;
  const entry = docGroup[activePolicyLang] || docGroup.en;
  const badgeEl = document.getElementById('policyModalBadge');
  const titleEl = document.getElementById('policyModalTitle');
  const subEl = document.getElementById('policyModalSub');
  const bodyEl = document.getElementById('userPolicyContent');
  const toggleBtn = document.getElementById('policyLangToggleBtn');

  if (badgeEl) badgeEl.textContent = entry.badge;
  if (titleEl) titleEl.textContent = entry.title;
  if (subEl) subEl.textContent = entry.sub;
  if (bodyEl) {
    bodyEl.innerHTML = entry.html;
    bodyEl.dir = activePolicyLang === 'ar' ? 'rtl' : 'ltr';
  }
  if (toggleBtn) {
    toggleBtn.textContent = activePolicyLang === 'en' ? 'العربية' : 'English';
  }
}

function openPolicyDocModal(docKey) {
  activePolicyKey = ALL_POLICY_DOCS[docKey] ? docKey : 'user_policy';
  activePolicyLang = currentLang === 'ar' ? 'ar' : 'en';
  renderPolicyDocModal();
  const upm = document.getElementById('userPolicyModal'); if (upm) { upm.style.removeProperty('display'); upm.classList.add('open'); upm.setAttribute('aria-hidden', 'false'); }
}

function openContactChannelsModal() {
  const cm = document.getElementById('contactModal'); if (cm) { cm.style.removeProperty('display'); cm.classList.add('open'); cm.setAttribute('aria-hidden', 'false'); }
}

function togglePolicyModalLang() {
  activePolicyLang = (activePolicyLang === 'en') ? 'ar' : 'en';
  renderPolicyDocModal();
}

function openUserPolicyModal() {
  openPolicyDocModal('user_policy');
}


// Wire buttons cleanly
document.getElementById('langToggle')?.addEventListener('click', () => { currentLang = currentLang === 'ar' ? 'en' : 'ar'; applyLanguage(); });
document.getElementById('toolSearch')?.addEventListener('input', (e) => renderGrid(e.target.value));
document.getElementById('toggleAllToolsBtn')?.addEventListener('click', () => { showAllToolsExpanded = !showAllToolsExpanded; renderGrid(document.getElementById('toolSearch')?.value || ''); });
document.querySelectorAll('.cat-tab').forEach(tab => tab.addEventListener('click', () => {
  document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
  tab.classList.add('active');
  activeCategory = tab.getAttribute('data-cat') || 'all';
  renderGrid(document.getElementById('toolSearch')?.value || '');
}));

document.getElementById('smartRouterGoBtn')?.addEventListener('click', () => {
  const val = document.getElementById('smartRouterInput')?.value.trim() || '';
  if (!val) { openTool(20, false); return; }
  routeProblemText(val);
});

document.getElementById('smartRouterVoiceBtn')?.addEventListener('click', () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return;
  if (isSmartRouterRecording && smartRouterRecognition) { try { smartRouterRecognition.stop(); } catch {} isSmartRouterRecording = false; return; }
  smartRouterRecognition = new SpeechRecognition();
  smartRouterRecognition.lang = currentLang === 'ar' ? 'ar-SA' : 'en-US';
  isSmartRouterRecording = true;
  smartRouterRecognition.onresult = (e) => {
    const spoken = e.results[0][0].transcript;
    document.getElementById('smartRouterInput').value = spoken;
    routeProblemText(spoken);
  };
  smartRouterRecognition.onend = () => { isSmartRouterRecording = false; };
  smartRouterRecognition.start();
});

document.getElementById('navDashboardBtn')?.addEventListener('click', openProWorkspaceModal);
document.getElementById('navProBtn')?.addEventListener('click', openProSubModal);
document.getElementById('navAccountBtn')?.addEventListener('click', () => document.getElementById('accountModal')?.classList.add('open'));
document.getElementById('navContactBtn')?.addEventListener('click', openContactChannelsModal);
document.getElementById('openAiCallBtn')?.addEventListener('click', () => document.getElementById('aiCallModal')?.classList.add('open'));
document.getElementById('settingsBtn')?.addEventListener('click', () => document.getElementById('settingsModal')?.classList.add('open'));
document.getElementById('navHistoryBtn')?.addEventListener('click', () => { renderHistoryModal(); document.getElementById('historyArchiveModal')?.classList.add('open'); });
document.getElementById('clearHistoryArchiveBtn')?.addEventListener('click', () => { localStorage.removeItem(CLARIX_HISTORY_KEY); renderHistoryModal(); updateHistoryNavCount(); });

document.getElementById('voiceBtn')?.addEventListener('click', toggleVoiceInput);
document.getElementById('fillSampleBtn')?.addEventListener('click', fillSampleData);
document.getElementById('runToolBtn')?.addEventListener('click', generateSmartDecision);
document.getElementById('clearInputBtn')?.addEventListener('click', () => {
  document.getElementById('toolInput').value = '';
  document.getElementById('outputContent').innerHTML = `<div class="empty-state">${UI_TEXT[currentLang].emptyOutput}</div>`;
});
document.getElementById('copyResultBtn')?.addEventListener('click', () => {
  navigator.clipboard?.writeText(document.getElementById('outputContent').innerText).catch(() => {});
});
document.getElementById('attachFileBtn')?.addEventListener('click', () => document.getElementById('fileUploadInput').click());
document.getElementById('fileUploadInput')?.addEventListener('change', (e) => {
  Array.from(e.target.files || []).forEach(f => attachedFiles.push({ name: f.name, mimeType: f.type }));
  renderAttachedFiles();
});

document.getElementById('sendCallTextBtn')?.addEventListener('click', () => {
  const inp = document.getElementById('callTextInput');
  if (inp && inp.value.trim()) { handleAdvisorReply(inp.value.trim()); inp.value = ''; }
});
document.querySelectorAll('[data-call-topic]').forEach(btn => btn.addEventListener('click', () => handleAdvisorReply(btn.textContent)));

document.querySelectorAll('[data-font-size]').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('[data-font-size]').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.documentElement.classList.toggle('font-large', btn.dataset.fontSize === 'large');
}));
document.querySelectorAll('[data-currency]').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('[data-currency]').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  defaultCurrency = btn.dataset.currency;
}));

document.getElementById('gateSkipBtn')?.addEventListener('click', enterMainApp);
document.getElementById('gateTabSignup')?.addEventListener('click', () => {
  document.getElementById('gateTabSignup')?.classList.add('active');
  document.getElementById('gateTabLogin')?.classList.remove('active');
  document.getElementById('gateSignupFields')?.classList.remove('hidden-btn');
});
document.getElementById('gateTabLogin')?.addEventListener('click', () => {
  document.getElementById('gateTabLogin')?.classList.add('active');
  document.getElementById('gateTabSignup')?.classList.remove('active');
  document.getElementById('gateSignupFields')?.classList.add('hidden-btn');
});
document.getElementById('gateAuthForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const emailVal = (document.getElementById('gateEmail')?.value || '').trim();
  if (!emailVal) return;
  localStorage.setItem(CLARIX_ACC_KEY, JSON.stringify({ name: (document.getElementById('gateName')?.value || '').trim() || emailVal.split('@')[0], brand: (document.getElementById('gateBrand')?.value || '').trim(), email: emailVal, currency: document.getElementById('gateCurrency')?.value || 'USD' }));
  if (FOUNDER_PRO_EMAILS.includes(emailVal.toLowerCase())) { localStorage.setItem(CLARIX_PRO_KEY, 'true'); enterMainApp(); }
  else openEntryGateModal(true);
});

document.getElementById('saveCrmClientBtn')?.addEventListener('click', () => {
  const n = document.getElementById('crmClientName');
  const p = document.getElementById('crmClientPhone');
  if (n && n.value.trim()) { saveCrmClient(n.value, p?.value || ''); n.value = ''; if (p) p.value = ''; openProWorkspaceModal(); }
});
document.getElementById('exportMonthlyReportBtn')?.addEventListener('click', () => {
  const m = getMonthlyMetrics();
  currentCsvFilename = 'clarix-monthly-report.csv';
  currentCsvRows = [['Invoiced', 'Profit'], [m.invoiced, m.profit]];
  exportCurrentResultCsv();
});

function copyShareableResultLink(btnEl) {
  const url = `${window.location.origin}${window.location.pathname}?tool=${activeToolId || 20}`;
  navigator.clipboard?.writeText(url).catch(() => {});
  const body = document.getElementById('sharedPreviewBody');
  const mod = document.getElementById('sharedPreviewModal');
  if (body && mod) { body.innerHTML = document.getElementById('outputContent')?.innerHTML || ''; mod.classList.add('open'); }
  if (btnEl) { const old = btnEl.textContent; btnEl.textContent = '✅'; setTimeout(() => { btnEl.textContent = old; }, 1200); }
}

document.addEventListener('click', (e) => {
  const closeBtn = e.target.closest('.btn-close');
  if (closeBtn) {
    const backdrop = closeBtn.closest('.modal-backdrop');
    if (backdrop) { backdrop.classList.remove('open'); backdrop.setAttribute('aria-hidden', 'true'); }
  }
});

function getEffectiveTier() {
  if (isFounderAccount()) return 'super';
  const storedTier = localStorage.getItem('clarix_tier_v10');
  if (storedTier && ['pro', 'ultra', 'super'].includes(storedTier) && isProUser()) {
    return storedTier;
  }
  return isProUser() ? 'pro' : 'pro';
}

function getTierDisplayLabel(tierKey, isAr = true) {
  if (tierKey === 'super') return isAr ? '👑 سوبر ألترا (Super Ultra)' : '👑 Super Ultra';
  if (tierKey === 'ultra') return isAr ? '🚀 الألترا (Ultra)' : '🚀 Ultra';
  return isAr ? '⭐ البرو (Pro)' : '⭐ Pro';
}

function updatePlanButtonTexts() {
  const t = UI_TEXT[currentLang];
  document.querySelectorAll('.select-plan-btn').forEach(btn => {
    const key = btn.getAttribute('data-plan-key');
    if (key === selectedPlanKey) {
      btn.textContent = t.planSelectedLabel;
    } else if (key === 'yearly') {
      btn.textContent = t.chooseUltraTierBtn || t.chooseYearlyBtn;
    } else if (key === 'free') {
      btn.textContent = t.chooseFreeBtn || 'اختيار المجاني';
    } else {
      btn.textContent = t.chooseProTierBtn || t.chooseMonthlyBtn;
    }
  });
  syncCancelSubscriptionVisibility();
}

function syncCancelSubscriptionVisibility() {
  const box = document.getElementById('cancelSubBox');
  if (!box) return;
  if (isProUser() && !isFounderAccount()) {
    box.classList.remove('hidden-btn');
  } else {
    box.classList.add('hidden-btn');
  }
}

function setAccountModalView(mode) {
  const form = document.getElementById('simpleAccountForm');
  const step1 = document.getElementById('accStep1Pane');
  const step2 = document.getElementById('accStep2Pane');
  const dash = document.getElementById('accCompletedDashboard');
  const s1Badge = document.querySelector('[data-step-badge="1"]');
  const s2Badge = document.querySelector('[data-step-badge="2"]');
  const s3Badge = document.querySelector('[data-step-badge="3"]');

  [s1Badge, s2Badge, s3Badge].forEach(el => el?.classList.remove('active', 'done'));

  if (mode === 'step1') {
    form.classList.remove('hidden-btn');
    step1.classList.remove('hidden-btn');
    step2.classList.add('hidden-btn');
    dash.classList.add('hidden-btn');
    s1Badge?.classList.add('active');
  } else if (mode === 'step2') {
    form.classList.remove('hidden-btn');
    step1.classList.add('hidden-btn');
    step2.classList.remove('hidden-btn');
    dash.classList.add('hidden-btn');
    s1Badge?.classList.add('done');
    s2Badge?.classList.add('active');
  } else if (mode === 'dashboard') {
    form.classList.add('hidden-btn');
    dash.classList.remove('hidden-btn');
    s1Badge?.classList.add('done');
    s2Badge?.classList.add('done');
    s3Badge?.classList.add('active', 'done');

    const acc = getUserProfile();
    if (acc) {
      const initials = (acc.brand || acc.name || 'CA').trim().slice(0, 2).toUpperCase();
      document.getElementById('accAvatarInitials').textContent = initials;
      document.getElementById('dashUserName').textContent = acc.brand ? `${acc.name} (${acc.brand})` : acc.name;
      document.getElementById('dashBrandMeta').textContent = `${acc.email} • ${acc.currency || defaultCurrency}`;
      document.getElementById('dashCurrencyVal').textContent = acc.currency || defaultCurrency;
      const planEl = document.getElementById('dashPlanName');
      const upgBtn = document.getElementById('dashUpgradeProBtn');
      if (isFounderAccount()) {
        if (planEl) planEl.innerHTML = '<span class="dev-pro-pill">👑 سوبر ألترا (دائم للمؤسس)</span>';
        if (upgBtn) upgBtn.classList.add('hidden-btn');
      } else if (isProUser()) {
        if (planEl) planEl.textContent = 'Clarix AI Pro ✓ (Unlimited)';
        if (upgBtn) upgBtn.classList.add('hidden-btn');
      } else {
        if (planEl) planEl.textContent = 'Free Plan (3 / 24h)';
        if (upgBtn) upgBtn.classList.remove('hidden-btn');
      }
    }
  }
}

function refreshAccountUI() {
  const profile = getUserProfile();
  const navBtn = document.getElementById('navAccountBtn');
  const greetingPill = document.getElementById('userGreetingPill');
  const curTier = getEffectiveTier();
  const proBadgeTag = isFounderAccount() ? ' 👑 سوبر ألترا' : (isProUser() ? ` (${getTierDisplayLabel(curTier, currentLang === 'ar')})` : '');

  if (profile && profile.name) {
    if (profile.currency) defaultCurrency = profile.currency;
    if (navBtn) navBtn.innerHTML = `<span>👤 ${escapeHtml(profile.brand || profile.name)}${proBadgeTag}</span>`;
    if (greetingPill) {
      greetingPill.textContent = currentLang === 'ar'
        ? `👋 أهلاً ${profile.name} — مساحة عملك (${defaultCurrency}${proBadgeTag}) جاهزة`
        : `👋 Welcome ${profile.name} — Workspace (${defaultCurrency}${proBadgeTag}) ready`;
    }
  } else {
    if (navBtn) navBtn.innerHTML = `<span>${UI_TEXT[currentLang].createAccountNav}</span>`;
    if (greetingPill) greetingPill.textContent = UI_TEXT[currentLang].heroPill;
  }
  updateHistoryNavCount();
}

function applySelectedPaidTier(tierKey) {
  const validTier = ['pro', 'ultra', 'super'].includes(tierKey) ? tierKey : 'pro';
  activeTier = validTier;
  selectedPlanKey = validTier;
  localStorage.setItem(CLARIX_PRO_KEY, 'true');
  localStorage.setItem('clarix_tier_v10', validTier);
  updatePlanButtonTexts();
  refreshAccountUI();
}

document.getElementById('navAccountBtn')?.addEventListener('click', () => {
  const acc = getUserProfile();
  if (acc && acc.name) setAccountModalView('dashboard');
  else {
    document.getElementById('simpleAccountForm').reset();
    document.getElementById('accCurrency').value = defaultCurrency;
    setAccountModalView('step1');
  }
  document.getElementById('accountModal').classList.add('open');
});

document.getElementById('accNextToStep2Btn')?.addEventListener('click', () => {
  const nameInp = document.getElementById('accName');
  const emailInp = document.getElementById('accEmail');
  if (!nameInp.value.trim()) { nameInp.focus(); return; }
  if (!emailInp.value.trim() || !emailInp.checkValidity()) { emailInp.reportValidity(); return; }
  setAccountModalView('step2');
});

document.getElementById('accBackToStep1Btn')?.addEventListener('click', () => setAccountModalView('step1'));

document.querySelectorAll('.role-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.role-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    selectedAccountRole = pill.getAttribute('data-role') || 'freelancer';
  });
});

document.getElementById('simpleAccountForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const existing = getUserProfile() || {};
  const logoInput = document.getElementById('accCustomLogo');
  const emailVal = document.getElementById('accEmail').value.trim();

  if (FOUNDER_PRO_EMAILS.includes(emailVal.toLowerCase())) {
    localStorage.setItem(CLARIX_PRO_KEY, 'true');
  }

  const finishSave = (logoDataUrl) => {
    const accData = {
      name: document.getElementById('accName').value.trim(),
      brand: document.getElementById('accBrand').value.trim(),
      email: emailVal,
      phone: document.getElementById('accPhone').value.trim(),
      currency: document.getElementById('accCurrency').value,
      taxId: document.getElementById('accTaxId').value.trim(),
      invoiceColor: document.getElementById('accInvoiceColor')?.value || '#050508',
      role: selectedAccountRole,
      customLogo: logoDataUrl || existing.customLogo || ''
    };
    localStorage.setItem(CLARIX_ACC_KEY, JSON.stringify(accData));
    defaultCurrency = accData.currency;
    refreshAccountUI();
    setAccountModalView('dashboard');
  };

  if (logoInput && logoInput.files && logoInput.files[0]) {
    const reader = new FileReader();
    reader.onload = () => finishSave(String(reader.result || ''));
    reader.onerror = () => finishSave('');
    reader.readAsDataURL(logoInput.files[0]);
  } else {
    finishSave('');
  }
});

document.getElementById('editAccProfileBtn')?.addEventListener('click', () => {
  const acc = getUserProfile();
  if (acc) {
    document.getElementById('accName').value = acc.name || '';
    document.getElementById('accBrand').value = acc.brand || '';
    document.getElementById('accEmail').value = acc.email || '';
    document.getElementById('accPhone').value = acc.phone || '';
    document.getElementById('accCurrency').value = acc.currency || defaultCurrency;
    document.getElementById('accTaxId').value = acc.taxId || '';
    const colSel = document.getElementById('accInvoiceColor');
    if (colSel && acc.invoiceColor) colSel.value = acc.invoiceColor;
  }
  setAccountModalView('step1');
});

document.getElementById('dashUpgradeProBtn')?.addEventListener('click', () => {
  document.getElementById('accountModal').classList.remove('open');
  openProSubModal();
});

document.getElementById('closeAccountModal')?.addEventListener('click', () => document.getElementById('accountModal').classList.remove('open'));

document.getElementById('logoutAccBtn')?.addEventListener('click', () => {
  localStorage.removeItem(CLARIX_ACC_KEY);
  refreshAccountUI();
  document.getElementById('simpleAccountForm').reset();
  setAccountModalView('step1');
});




document.addEventListener('click', (e) => {
  const nextBtn = e.target.closest('#accNextToStep2Btn');
  if (nextBtn) {
    const nameInp = document.getElementById('accName');
    const emailInp = document.getElementById('accEmail');
    if (nameInp && !nameInp.value.trim()) { nameInp.focus(); return; }
    if (emailInp && (!emailInp.value.trim() || !emailInp.checkValidity())) { emailInp.reportValidity(); return; }
    setAccountModalView('step2');
    return;
  }
  const backBtn = e.target.closest('#accBackToStep1Btn');
  if (backBtn) {
    setAccountModalView('step1');
    return;
  }
  const rolePill = e.target.closest('#accRoleGrid .role-pill, .role-pills-grid .role-pill');
  if (rolePill) {
    document.querySelectorAll('#accRoleGrid .role-pill, .role-pills-grid .role-pill').forEach(p => p.classList.remove('active'));
    rolePill.classList.add('active');
    selectedAccountRole = rolePill.getAttribute('data-role') || 'freelancer';
    return;
  }
  const editBtn = e.target.closest('#editAccProfileBtn');
  if (editBtn) {
    const acc = getUserProfile();
    if (acc) {
      if (document.getElementById('accName')) document.getElementById('accName').value = acc.name || '';
      if (document.getElementById('accBrand')) document.getElementById('accBrand').value = acc.brand || '';
      if (document.getElementById('accEmail')) document.getElementById('accEmail').value = acc.email || '';
      if (document.getElementById('accPhone')) document.getElementById('accPhone').value = acc.phone || '';
      if (document.getElementById('accCurrency')) document.getElementById('accCurrency').value = acc.currency || defaultCurrency;
      if (document.getElementById('accTaxId')) document.getElementById('accTaxId').value = acc.taxId || '';
      const colSel = document.getElementById('accInvoiceColor');
      if (colSel && acc.invoiceColor) colSel.value = acc.invoiceColor;
    }
    setAccountModalView('step1');
    return;
  }
  const logoutBtn = e.target.closest('#logoutAccBtn');
  if (logoutBtn) {
    localStorage.removeItem(CLARIX_ACC_KEY);
    refreshAccountUI();
    document.getElementById('simpleAccountForm')?.reset();
    setAccountModalView('step1');
  }
});

// Start directly into main app cleanly unless user explicitly opens Account/Gate
applyLanguage();
setBillingCycle('monthly');


(function initClarixScrollDepth() {
  const glow = document.querySelector('.hero-tech-glow');
  if (!glow) return;
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(() => {
        const y = Math.min(window.scrollY || 0, 320);
        glow.style.transform = `translate(-50%, ${y * 0.16}px) scale(${1 + y * 0.0004})`;
        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });
})();


(function initScrollWorldScrubPolish() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCoarsePointer = window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  let fillEl = document.getElementById('swScrollProgressFill');
  if (!fillEl) {
    const bar = document.createElement('div');
    bar.className = 'sw-scroll-progress-bar';
    bar.setAttribute('aria-hidden', 'true');
    fillEl = document.createElement('div');
    fillEl.id = 'swScrollProgressFill';
    fillEl.className = 'sw-scroll-progress-fill';
    bar.appendChild(fillEl);
    document.body.appendChild(bar);
  }

  const heroInner = document.querySelector('.hero-inner');
  const heroGlow = document.querySelector('.hero-tech-glow');
  let rafScheduled = false;
  let lastWidth = window.innerWidth;

  function updateScrubFrame() {
    rafScheduled = false;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    const progress = Math.min(Math.max(scrollY / maxScroll, 0), 1);

    if (fillEl) {
      fillEl.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    if (!reduceMotion && heroInner) {
      const heroShift = Math.min(scrollY * 0.14, 42);
      const heroFade = Math.max(1 - scrollY / Math.max(window.innerHeight * 0.9, 500), 0.72);
      heroInner.style.transform = `translate3d(0, ${heroShift.toFixed(1)}px, 0)`;
      heroInner.style.opacity = heroFade.toFixed(3);
    }

    if (!reduceMotion && heroGlow) {
      const glowY = Math.min(scrollY * 0.22, 120);
      heroGlow.style.transform = `translate(-50%, ${glowY.toFixed(1)}px)`;
    }
  }

  function onScroll() {
    if (!rafScheduled) {
      rafScheduled = true;
      window.requestAnimationFrame(updateScrubFrame);
    }
  }

  function onResize() {
    if (isCoarsePointer && window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    onScroll();
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize);
  updateScrubFrame();
})();


(function initTasteSkillHeroEntrance() {
  const heroInner = document.querySelector('.hero-inner');
  if (!heroInner) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced) {
    heroInner.setAttribute('data-enter', 'ready');
  }
})();


(function initFlagshipSpotlight() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;

  let rafId = null;
  let nextX = '50%';
  let nextY = '18%';

  function applySpot() {
    rafId = null;
    document.documentElement.style.setProperty('--bt-spot-x', nextX);
    document.documentElement.style.setProperty('--bt-spot-y', nextY);
  }

  window.addEventListener('pointermove', (e) => {
    const w = Math.max(window.innerWidth || 1, 1);
    const h = Math.max(window.innerHeight || 1, 1);
    nextX = `${Math.round((e.clientX / w) * 100)}%`;
    nextY = `${Math.round((e.clientY / h) * 100)}%`;
    if (!rafId) {
      rafId = window.requestAnimationFrame(applySpot);
    }
  }, { passive: true });
})();


(function initFlagshipInteractiveCards() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;

  function bindCardEffects() {
    document.querySelectorAll('.tool-card').forEach((card) => {
      if (card.dataset.fbBound === '1') return;
      card.dataset.fbBound = '1';

      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const px = (x / Math.max(rect.width, 1)) * 100;
        const py = (y / Math.max(rect.height, 1)) * 100;
        const tiltX = ((y / Math.max(rect.height, 1)) - 0.5) * -6;
        const tiltY = ((x / Math.max(rect.width, 1)) - 0.5) * 6;

        card.style.setProperty('--mx', `${px.toFixed(1)}%`);
        card.style.setProperty('--my', `${py.toFixed(1)}%`);
        card.style.transform = `perspective(900px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) translateY(-6px)`;
      });

      card.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });
  }

  bindCardEffects();
  const grid = document.getElementById('toolsGrid');
  if (grid && window.MutationObserver) {
    new MutationObserver(bindCardEffects).observe(grid, { childList: true });
  }
})();


const CLARIX_SITE_THEME_KEY = 'clarix_site_theme_v52';

function applySavedSiteTheme() {
  const saved = localStorage.getItem(CLARIX_SITE_THEME_KEY) || 'pearl';
  if (saved && saved !== 'pearl') {
    document.documentElement.setAttribute('data-cx-theme', saved);
  } else {
    document.documentElement.removeAttribute('data-cx-theme');
  }
  document.querySelectorAll('[data-cx-theme-pick]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-cx-theme-pick') === saved);
  });
  const tag = document.getElementById('premiumThemeStatusTag');
  if (tag) {
    if (isProUser()) {
      tag.textContent = currentLang === 'ar' ? '✓ مُفعّل لحسابك' : '✓ Unlocked';
      tag.style.background = '#dcfce7';
      tag.style.color = '#166534';
      tag.style.borderColor = '#86efac';
    } else {
      tag.textContent = currentLang === 'ar' ? '🔒 ميزة Pro / بريميوم' : '🔒 Pro Feature';
    }
  }
}

function selectPremiumSiteTheme(themeName, btnEl) {
  const valid = ['pearl', 'champagne', 'emerald', 'obsidian'].includes(themeName) ? themeName : 'pearl';
  if (valid !== 'pearl' && !isProUser()) {
    document.getElementById('settingsModal')?.classList.remove('open');
    openProSubModal();
    return;
  }
  localStorage.setItem(CLARIX_SITE_THEME_KEY, valid);
  applySavedSiteTheme();
}

applySavedSiteTheme();


// 1. Click-to-Typewriter effect exclusively on the center Hero Brand Title ("Clarix AI")
(function initHeroBrandClickTypewriter() {
  const heroTitle = document.querySelector('.hero-company-title');
  if (!heroTitle) return;
  let typingTimer = null;

  heroTitle.setAttribute('title', 'اضغط لإعادة كتابة الاسم');
  heroTitle.addEventListener('click', () => {
    if (typingTimer) {
      clearInterval(typingTimer);
      typingTimer = null;
    }
    const prefix = 'Clarix ';
    const accent = 'AI';
    const full = prefix + accent;
    let idx = 0;
    heroTitle.classList.add('is-typing');
    heroTitle.innerHTML = '';

    typingTimer = setInterval(() => {
      idx += 1;
      if (idx <= prefix.length) {
        heroTitle.textContent = full.slice(0, idx);
      } else {
        const accPart = full.slice(prefix.length, idx);
        heroTitle.innerHTML = `${prefix}<span class="hero-title-accent">${accPart}</span>`;
      }
      if (idx >= full.length) {
        clearInterval(typingTimer);
        typingTimer = null;
        setTimeout(() => heroTitle.classList.remove('is-typing'), 350);
      }
    }, 65);
  });
})();

// 2. Live Interactive Preview switcher in Hero
function switchHeroPreviewTab(tabKey, btnEl) {
  document.querySelectorAll('.v53-ptab').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  const body = document.getElementById('v53PreviewBody');
  if (!body) return;
  const isAr = currentLang === 'ar';

  const slides = {
    agenda: {
      tag: isAr ? '⚡ جاهز خلال ثوانٍ' : '⚡ Ready in Seconds',
      title: isAr ? 'سجل أهم المواعيد والتزامات اليوم' : 'Key Appointments & Daily Agenda Log',
      desc: isAr
        ? 'رتّب مواعيدك حسب الأولوية وصدّرها مباشرة لتقويم الهاتف (.ics) أو شاركها بضغطة واحدة.'
        : 'Organize key appointments by priority and export directly to Phone Calendar (.ics).',
      m1Label: isAr ? 'الموعد القادم' : 'Next Event',
      m1Val: '11:00 AM ⚡',
      m2Label: isAr ? 'التصدير' : 'Export',
      m2Val: '.ics + Excel',
      cta: isAr ? 'جرّبها الآن ←' : 'Try Now →',
      toolId: 20
    },
    budget: {
      tag: isAr ? '🏠 توازن مالي ذكي' : '🏠 Smart Budget Split',
      title: isAr ? 'تقسيم الراتب وميزانية البيت (4 أسابيع)' : 'Salary Split & 4-Week Home Budget',
      desc: isAr
        ? 'وزّع دخلك الشهري على الأساسيات والادخار والمصروف الأسبوعي بدقة ووضوح.'
        : 'Allocate monthly income across essentials, savings, and weekly allowances cleanly.',
      m1Label: isAr ? 'الادخار المقترح' : 'Target Savings',
      m1Val: '20% ✓',
      m2Label: isAr ? 'التقسيم' : 'Breakdown',
      m2Val: isAr ? '4 أسابيع' : '4 Weeks',
      cta: isAr ? 'احسب ميزانيتك ←' : 'Plan Budget →',
      toolId: 14
    },
    invoice: {
      tag: isAr ? '🧾 جاهز للطباعة والإرسال' : '🧾 Print & Share Ready',
      title: isAr ? 'إصدار فاتورة أو عرض سعر احترافي' : 'Instant Clean Invoice & Quote Maker',
      desc: isAr
        ? 'أضف البنود والدفعة المستلمة واحصل على المجموع والمتبقي مع طباعة PDF وواتساب.'
        : 'Add line items and deposits to compute totals and balance due with PDF & WhatsApp.',
      m1Label: isAr ? 'الحساب الفوري' : 'Live Math',
      m1Val: '100% ✓',
      m2Label: isAr ? 'المشاركة' : 'Share',
      m2Val: 'PDF + WhatsApp',
      cta: isAr ? 'أصدر فاتورة ←' : 'Create Invoice →',
      toolId: 4
    }
  };

  const s = slides[tabKey] || slides.agenda;
  body.style.animation = 'none';
  void body.offsetWidth;
  body.style.animation = '';
  body.innerHTML = `
    <div class="v53-preview-info">
      <span class="v53-preview-tag">${s.tag}</span>
      <h4>${s.title}</h4>
      <p>${s.desc}</p>
    </div>
    <div class="v53-preview-metrics">
      <div class="v53-metric-pill"><span>${s.m1Label}</span><strong>${s.m1Val}</strong></div>
      <div class="v53-metric-pill"><span>${s.m2Label}</span><strong>${s.m2Val}</strong></div>
      <button type="button" class="btn-primary" style="padding:9px 16px; font-size:0.84rem;" onclick="openTool(${s.toolId})">${s.cta}</button>
    </div>
  `;
}

// 3. Ambient Cursor Spotlight (Soft wide halo following pointer)
(function initAmbientCursorSpotlight() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;

  let spot = document.getElementById('v53AmbientSpotlight');
  if (!spot) {
    spot = document.createElement('div');
    spot.id = 'v53AmbientSpotlight';
    spot.className = 'v53-ambient-spotlight';
    spot.setAttribute('aria-hidden', 'true');
    document.body.appendChild(spot);
  }

  let rafPending = false;
  let cx = '50%';
  let cy = '25%';

  window.addEventListener('pointermove', (e) => {
    cx = `${e.clientX}px`;
    cy = `${e.clientY}px`;
    if (!rafPending) {
      rafPending = true;
      window.requestAnimationFrame(() => {
        rafPending = false;
        spot.style.setProperty('--amb-x', cx);
        spot.style.setProperty('--amb-y', cy);
      });
    }
  }, { passive: true });
})();


// Typewriter on hover (and click) exclusively on the center Hero Brand Title ("Clarix AI")
(function initHeroBrandSmoothTypewriter() {
  const heroTitle = document.querySelector('.hero-company-title');
  if (!heroTitle) return;
  let typingTimer = null;
  let isTypingNow = false;

  function runTitleTypewriter() {
    if (isTypingNow) return;
    isTypingNow = true;
    const prefix = 'Clarix ';
    const accent = 'AI';
    const full = prefix + accent;
    let idx = 0;
    heroTitle.classList.add('is-typing');
    heroTitle.innerHTML = '';

    typingTimer = setInterval(() => {
      idx += 1;
      if (idx <= prefix.length) {
        heroTitle.textContent = full.slice(0, idx);
      } else {
        const accPart = full.slice(prefix.length, idx);
        heroTitle.innerHTML = `${prefix}<span class="hero-title-accent">${accPart}</span>`;
      }
      if (idx >= full.length) {
        clearInterval(typingTimer);
        typingTimer = null;
        setTimeout(() => {
          heroTitle.classList.remove('is-typing');
          isTypingNow = false;
        }, 300);
      }
    }, 48);
  }

  heroTitle.addEventListener('mouseenter', runTitleTypewriter);
  heroTitle.addEventListener('click', runTitleTypewriter);
})();

// Account-aware Theme Storage & UI Sync
function getThemeStorageKey() {
  const prof = typeof getUserProfile === 'function' ? getUserProfile() : null;
  const email = (prof?.email || '').trim().toLowerCase();
  return email ? `clarix_site_theme_user_${email}` : 'clarix_site_theme_v52';
}

function applySavedSiteTheme() {
  const userKey = getThemeStorageKey();
  const saved = localStorage.getItem(userKey) || localStorage.getItem('clarix_site_theme_v52') || 'pearl';
  if (saved && saved !== 'pearl') {
    document.documentElement.setAttribute('data-cx-theme', saved);
  } else {
    document.documentElement.removeAttribute('data-cx-theme');
  }
  document.querySelectorAll('[data-cx-theme-pick]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-cx-theme-pick') === saved);
  });

  const badge = document.getElementById('v56ActiveThemeBadge');
  if (badge) {
    const names = {
      pearl: '☀️ لؤلؤي',
      champagne: '🥂 ذهبي',
      emerald: '🌿 زمردي',
      obsidian: '🌌 ليلي'
    };
    badge.textContent = names[saved] || '☀️ لؤلؤي';
  }

  const tag = document.getElementById('premiumThemeStatusTag');
  if (tag) {
    if (typeof isProUser === 'function' && isProUser()) {
      tag.textContent = currentLang === 'ar' ? '✓ مُفعّل لحسابك' : '✓ Unlocked';
      tag.style.background = '#dcfce7';
      tag.style.color = '#166534';
      tag.style.borderColor = '#86efac';
    } else {
      tag.textContent = currentLang === 'ar' ? '🔒 ميزة Pro / بريميوم' : '🔒 Pro Feature';
    }
  }
}

function selectPremiumSiteTheme(themeName, btnEl) {
  const valid = ['pearl', 'champagne', 'emerald', 'obsidian'].includes(themeName) ? themeName : 'pearl';
  if (valid !== 'pearl' && typeof isProUser === 'function' && !isProUser()) {
    document.getElementById('settingsModal')?.classList.remove('open');
    document.getElementById('accountModal')?.classList.remove('open');
    openProSubModal();
    return;
  }
  localStorage.setItem(getThemeStorageKey(), valid);
  localStorage.setItem('clarix_site_theme_v52', valid);
  applySavedSiteTheme();
}

// Sync header account button to display logged-in user name instead of "إنشاء حساب"
function syncHeaderAccountDisplay() {
  const navBtn = document.getElementById('navAccountBtn');
  if (!navBtn) return;
  const prof = typeof getUserProfile === 'function' ? getUserProfile() : null;
  if (prof && (prof.name || prof.email)) {
    const displayName = prof.name || prof.brand || prof.email.split('@')[0];
    navBtn.innerHTML = `<span>👤 ${escapeHtml(displayName)}</span>`;
  } else {
    navBtn.innerHTML = `<span>${UI_TEXT[currentLang]?.createAccountNav || 'إنشاء حساب'}</span>`;
  }
}

// Hook into gate & account submission so login/signup immediately updates header & loads user theme
document.getElementById('gateAuthForm')?.addEventListener('submit', () => {
  setTimeout(() => {
    syncHeaderAccountDisplay();
    applySavedSiteTheme();
  }, 50);
});

document.getElementById('simpleAccountForm')?.addEventListener('submit', () => {
  setTimeout(() => {
    syncHeaderAccountDisplay();
    applySavedSiteTheme();
  }, 80);
});

document.getElementById('logoutAccBtn')?.addEventListener('click', () => {
  setTimeout(() => {
    syncHeaderAccountDisplay();
    applySavedSiteTheme();
  }, 50);
});

syncHeaderAccountDisplay();
applySavedSiteTheme();


// v57: Play-Store-Grade Tool Frame Header & Focused Premium Features per Tool
let v57ExtraTaxOrBufferPct = 0;
let v57AutoRemindDays = 1;

function syncToolAppFrameHeader(tool, content) {
  const titleEl = document.getElementById('v57ToolAppBarTitle');
  const badgeEl = document.getElementById('v57ToolAppBarBadge');
  if (titleEl) titleEl.textContent = `${tool.icon} ${content.modeLabel}`;
  if (badgeEl) {
    badgeEl.textContent = (typeof isProUser === 'function' && isProUser())
      ? '👑 Pro Studio'
      : '⚡ Smart App';
  }
}

function handlePremiumFeatureAction(actionKey, btnEl) {
  if (typeof isProUser === 'function' && !isProUser()) {
    document.getElementById('workspaceModal')?.classList.remove('open');
    openProSubModal();
    return;
  }
  if (actionKey === 'buffer5') {
    v57ExtraTaxOrBufferPct = v57ExtraTaxOrBufferPct === 5 ? 0 : 5;
    if (btnEl) btnEl.classList.toggle('active', v57ExtraTaxOrBufferPct === 5);
  } else if (actionKey === 'buffer10') {
    v57ExtraTaxOrBufferPct = v57ExtraTaxOrBufferPct === 10 ? 0 : 10;
    if (btnEl) btnEl.classList.toggle('active', v57ExtraTaxOrBufferPct === 10);
  } else if (actionKey === 'remind3d') {
    v57AutoRemindDays = v57AutoRemindDays === 3 ? 1 : 3;
    if (btnEl) btnEl.classList.toggle('active', v57AutoRemindDays === 3);
  }
  if (activeToolId !== null) {
    generateSmartDecision();
  }
}

function renderToolPremiumBar(toolId) {
  const bar = document.getElementById('v57PremiumControlsBar');
  if (!bar) return;
  const isAr = currentLang === 'ar';
  const isPro = typeof isProUser === 'function' && isProUser();

  let controlsHtml = '';
  if ([14, 1, 4, 9].includes(toolId)) {
    controlsHtml = `
      <button type="button" class="v57-prem-chip ${v57ExtraTaxOrBufferPct === 5 ? 'active' : ''}" onclick="handlePremiumFeatureAction('buffer5', this)">
        ${isAr ? '🛡️ احتياطي / ضريبة +5%' : '🛡️ +5% Buffer/Tax'}
      </button>
      <button type="button" class="v57-prem-chip ${v57ExtraTaxOrBufferPct === 10 ? 'active' : ''}" onclick="handlePremiumFeatureAction('buffer10', this)">
        ${isAr ? '📈 هامش أمان +10%' : '📈 +10% Safety'}
      </button>
    `;
  } else if ([20, 12, 15].includes(toolId)) {
    controlsHtml = `
      <button type="button" class="v57-prem-chip ${v57AutoRemindDays === 3 ? 'active' : ''}" onclick="handlePremiumFeatureAction('remind3d', this)">
        ${isAr ? '🔔 تنبيه مسبق 3 أيام' : '🔔 3-Day Early Alert'}
      </button>
    `;
  } else {
    controlsHtml = `
      <button type="button" class="v57-prem-chip" onclick="handlePremiumFeatureAction('buffer5', this)">
        ${isAr ? '✨ تدقيق إضافي Pro' : '✨ Pro Deep Check'}
      </button>
    `;
  }

  bar.innerHTML = `
    <span class="v57-premium-badge">
      ${isPro ? (isAr ? '👑 مزايا Pro مفعّلة' : '👑 Pro Unlocked') : (isAr ? '⭐ مزايا بريميوم ذكية' : '⭐ Smart Premium')}
    </span>
    <div class="v57-premium-controls">${controlsHtml}</div>
  `;
}

const origOpenToolV57 = window.openTool;
window.openTool = function(id, preserveInput = false) {
  v57ExtraTaxOrBufferPct = 0;
  v57AutoRemindDays = 1;
  if (typeof origOpenToolV57 === 'function') {
    origOpenToolV57(id, preserveInput);
  }
  const tool = TOOLS_DATA.find(item => item.id === id);
  if (tool) {
    syncToolAppFrameHeader(tool, tool[currentLang]);
    renderToolPremiumBar(tool.id);
  }
};


// v58: Rich, Practical Independent App Inputs & Premium Reports Across All 10 Tools

function addBudgetExpenseRow(dateVal = '', catVal = 'طعام', detailVal = '', amtVal = '') {
  const list = document.getElementById('v58BudgetLogsList');
  if (!list) return;
  const isAr = currentLang === 'ar';
  const todayIso = new Date().toISOString().slice(0, 10);
  const row = document.createElement('div');
  row.className = 'v58-log-row';
  row.innerHTML = `
    <input type="date" class="bx-date" value="${escapeHtml(dateVal || todayIso)}" />
    <select class="bx-cat">
      <option value="طعام" ${catVal === 'طعام' ? 'selected' : ''}>${isAr ? '🍽️ طعام' : '🍽️ Food'}</option>
      <option value="مقاضي البيت" ${catVal === 'مقاضي البيت' ? 'selected' : ''}>${isAr ? '🛒 مقاضي البيت' : '🛒 Groceries'}</option>
      <option value="مواصلات" ${catVal === 'مواصلات' ? 'selected' : ''}>${isAr ? '🚕 مواصلات' : '🚕 Transport'}</option>
      <option value="صحة" ${catVal === 'صحة' ? 'selected' : ''}>${isAr ? '💊 صحة' : '💊 Health'}</option>
      <option value="متنوع" ${catVal === 'متنوع' ? 'selected' : ''}>${isAr ? '📦 متنوع' : '📦 Other'}</option>
    </select>
    <input type="text" class="bx-detail" placeholder="${isAr ? 'شو هو الطعام أو البند؟ (مثال: غداء، فواكه...)' : 'Food or item detail...'}" value="${escapeHtml(detailVal)}" />
    <input type="number" class="bx-amt" placeholder="${isAr ? 'المبلغ' : 'Amount'}" value="${escapeHtml(amtVal)}" />
    <button type="button" class="btn-remove-row" onclick="this.parentElement.remove()">✕</button>
  `;
  list.appendChild(row);
}

function addHealthMealRow(dateVal = '', slotVal = 'فطور', foodVal = '', kcalVal = '') {
  const list = document.getElementById('v58MealLogsList');
  if (!list) return;
  const isAr = currentLang === 'ar';
  const todayIso = new Date().toISOString().slice(0, 10);
  const row = document.createElement('div');
  row.className = 'v58-log-row';
  row.innerHTML = `
    <input type="date" class="mx-date" value="${escapeHtml(dateVal || todayIso)}" />
    <select class="mx-slot">
      <option value="فطور" ${slotVal === 'فطور' ? 'selected' : ''}>${isAr ? '🌅 فطور' : '🌅 Breakfast'}</option>
      <option value="غداء" ${slotVal === 'غداء' ? 'selected' : ''}>${isAr ? '☀️ غداء' : '☀️ Lunch'}</option>
      <option value="عشاء" ${slotVal === 'عشاء' ? 'selected' : ''}>${isAr ? '🌙 عشاء' : '🌙 Dinner'}</option>
      <option value="سناك" ${slotVal === 'سناك' ? 'selected' : ''}>${isAr ? '🍎 سناك' : '🍎 Snack'}</option>
    </select>
    <input type="text" class="mx-food" placeholder="${isAr ? 'نوع الطعام (مثال: صدر دجاج وأرز)' : 'Food item...'}" value="${escapeHtml(foodVal)}" />
    <input type="number" class="mx-kcal" placeholder="${isAr ? 'سعرات' : 'kcal'}" value="${escapeHtml(kcalVal)}" />
    <button type="button" class="btn-remove-row" onclick="this.parentElement.remove()">✕</button>
  `;
  list.appendChild(row);
}

const origRenderCustomStageV58 = window.renderCustomToolStage;
window.renderCustomToolStage = function(tool, content) {
  if (typeof origRenderCustomStageV58 === 'function') {
    origRenderCustomStageV58(tool, content);
  }
  const stage = document.getElementById('customToolStage');
  if (!stage) return;
  const isAr = currentLang === 'ar';

  if (tool.stageType === 'home_budget_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'الدخل أو الراتب الشهري' : 'Monthly Income'}</label>
          <input id="hbIncomeInput" type="number" value="1000" oninput="setQuickNumber('qf_monthlyIncome', this.value)" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'الالتزامات الثابتة (إيجار/فواتير)' : 'Fixed Bills'}</label>
          <input id="hbFixedInput" type="number" value="350" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'العملة' : 'Currency'}</label>
          <input id="hbCurInput" type="text" value="${escapeHtml(defaultCurrency)}" oninput="setQuickNumber('qf_currency', this.value)" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'نسبة الادخار %' : 'Savings %'}</label>
          <div class="quick-num-btns">
            ${[10, 20, 30].map(n => `<button type="button" class="num-pill-btn ${n === 20 ? 'active' : ''}" onclick="setQuickNumber('hbSavePctInput', ${n}, this)">${n}%</button>`).join('')}
          </div>
          <input id="hbSavePctInput" type="number" value="20" />
        </div>
      </div>

      <div style="margin-top:16px; padding-top:14px; border-top:1px dashed #cbd5e1;">
        <div class="stage-heading">${isAr ? '🗓️ سجل مصاريف اليوم والطعام بالتاريخ (اختياري لمتابعة أدق)' : '🗓️ Log Daily Expenses & Food by Date'}</div>
        <div id="v58BudgetLogsList" class="v58-log-list"></div>
        <button type="button" class="btn-add-row" style="margin-top:8px;" onclick="addBudgetExpenseRow('', 'طعام', '', '')">
          ＋ ${isAr ? 'إضافة سطر صرف / طعام بتاريخ' : 'Add Dated Expense / Food'}
        </button>
      </div>
    `;
    addBudgetExpenseRow('', 'طعام', isAr ? 'غداء اليوم (لحمة/أرز/سلطة)' : 'Today lunch', '18');
    addBudgetExpenseRow('', 'مقاضي البيت', isAr ? 'خبز وحليب وخضار' : 'Bread, milk & veg', '12');
  } else if (tool.stageType === 'health_calories_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card"><label>${isAr ? 'الوزن (كجم)' : 'Weight (kg)'}</label><input id="hlWeightInput" type="number" value="80" /></div>
        <div class="fin-control-card"><label>${isAr ? 'الطول (سم)' : 'Height (cm)'}</label><input id="hlHeightInput" type="number" value="175" /></div>
        <div class="fin-control-card"><label>${isAr ? 'العمر' : 'Age'}</label><input id="hlAgeInput" type="number" value="28" /></div>
      </div>
      <div style="margin-top:16px; padding-top:14px; border-top:1px dashed #cbd5e1;">
        <div class="stage-heading">${isAr ? '🍽️ سجل الوجبات ونوع الطعام بالتاريخ' : '🍽️ Log Meals & Food by Date'}</div>
        <div id="v58MealLogsList" class="v58-log-list"></div>
        <button type="button" class="btn-add-row" style="margin-top:8px;" onclick="addHealthMealRow('', 'غداء', '', '')">
          ＋ ${isAr ? 'إضافة وجبة وطعام' : 'Add Meal & Food'}
        </button>
      </div>
    `;
    addHealthMealRow('', 'فطور', isAr ? 'بيض مسلوق + شوفان + حليب' : 'Boiled eggs & oats', '420');
    addHealthMealRow('', 'غداء', isAr ? 'صدر دجاج مشوي + أرز + سلطة' : 'Grilled chicken & rice', '620');
  }
};

const origGenerateDecisionV58 = window.generateSmartDecision;
window.generateSmartDecision = function() {
  if (typeof origGenerateDecisionV58 === 'function') {
    origGenerateDecisionV58();
  }
  const output = document.getElementById('outputContent');
  if (!output || activeToolId === null) return;
  const isAr = currentLang === 'ar';
  const extraPct = Number(v57ExtraTaxOrBufferPct || 0);

  if (activeToolId === 14) {
    const income = Math.max(Number(document.getElementById('hbIncomeInput')?.value) || Number(document.getElementById('qf_monthlyIncome')?.value) || 1000, 1);
    const fixedRent = Math.max(Number(document.getElementById('hbFixedInput')?.value) || 0, 0);
    const savePct = Math.min(Math.max(Number(document.getElementById('hbSavePctInput')?.value) || 20, 0), 70);
    const cur = escapeHtml(document.getElementById('hbCurInput')?.value || document.getElementById('qf_currency')?.value || defaultCurrency);

    const logRows = Array.from(document.querySelectorAll('#v58BudgetLogsList .v58-log-row')).map(r => ({
      date: r.querySelector('.bx-date')?.value || new Date().toISOString().slice(0, 10),
      cat: r.querySelector('.bx-cat')?.value || 'طعام',
      detail: r.querySelector('.bx-detail')?.value.trim() || (isAr ? 'بند يومي' : 'Daily item'),
      amt: Math.max(Number(r.querySelector('.bx-amt')?.value) || 0, 0)
    })).filter(x => x.amt > 0 || x.detail);

    const loggedSpend = +logRows.reduce((s, r) => s + r.amt, 0).toFixed(2);
    const bufferVal = +(loggedSpend * (extraPct / 100)).toFixed(2);
    const totalLoggedWithBuffer = +(loggedSpend + bufferVal).toFixed(2);
    const savingsAmt = +(income * (savePct / 100)).toFixed(2);
    const remainingMonthly = Math.max(+(income - fixedRent - savingsAmt - totalLoggedWithBuffer).toFixed(2), 0);

    if (logRows.length) {
      currentCsvFilename = 'clarix-daily-expenses.csv';
      currentCsvRows = [['Date', 'Category', 'Item / Food', 'Amount', 'Currency'], ...logRows.map(r => [r.date, r.cat, r.detail, r.amt, cur])];
    }

    const logTableHtml = logRows.length ? `
      <div class="result-block">
        <h4>${isAr ? '📋 سجل المصاريف والطعام حسب التاريخ' : '📋 Dated Expense & Food Log'}</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>${isAr ? 'التاريخ' : 'Date'}</th>
                <th>${isAr ? 'النوع' : 'Type'}</th>
                <th>${isAr ? 'التفصيل / الطعام' : 'Detail / Food'}</th>
                <th>${isAr ? 'المبلغ' : 'Amount'}</th>
              </tr>
            </thead>
            <tbody>
              ${logRows.map(r => `
                <tr>
                  <td>${escapeHtml(r.date)}</td>
                  <td>${escapeHtml(r.cat)}</td>
                  <td>${escapeHtml(r.detail)}</td>
                  <td><strong>${r.amt} ${cur}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : '';

    const premiumReportHtml = `
      <div class="v58-premium-report-box">
        <h5>${isAr ? '👑 تقرير بريميوم الذكي للميزانية والمصاريف' : '👑 Smart Premium Budget Report'}</h5>
        <div>• ${isAr ? `إجمالي المسجل في السجل اليومي: <strong>${loggedSpend} ${cur}</strong>${extraPct ? ` (+${extraPct}% احتياطي = <strong>${totalLoggedWithBuffer} ${cur}</strong>)` : ''}` : `Logged daily total: <strong>${loggedSpend} ${cur}</strong>`}</div>
        <div>• ${isAr ? `الادخار الشهري المستهدف (${savePct}%): <strong>${savingsAmt} ${cur}</strong>` : `Monthly savings (${savePct}%): <strong>${savingsAmt} ${cur}</strong>`}</div>
        <div>• ${isAr ? `المتبقي التقديري بعد الالتزامات والادخار والسجل: <strong>${remainingMonthly} ${cur}</strong>` : `Estimated remaining: <strong>${remainingMonthly} ${cur}</strong>`}</div>
      </div>
    `;

    output.innerHTML = `
      <div class="v57-summary-kpi-row">
        <div class="v57-kpi-card"><span>${isAr ? 'الادخار الشهري' : 'Monthly Savings'}</span><strong>${savingsAmt} ${cur}</strong></div>
        <div class="v57-kpi-card"><span>${isAr ? 'المسجل بالسجل' : 'Logged Spend'}</span><strong>${totalLoggedWithBuffer} ${cur}</strong></div>
        <div class="v57-kpi-card"><span>${isAr ? 'المتبقي التقديري' : 'Est. Remaining'}</span><strong>${remainingMonthly} ${cur}</strong></div>
      </div>
      ${logTableHtml}
      ${output.innerHTML}
      ${premiumReportHtml}
    `;
  } else if (activeToolId === 13) {
    const mealRows = Array.from(document.querySelectorAll('#v58MealLogsList .v58-log-row')).map(r => ({
      date: r.querySelector('.mx-date')?.value || new Date().toISOString().slice(0, 10),
      slot: r.querySelector('.mx-slot')?.value || 'وجبة',
      food: r.querySelector('.mx-food')?.value.trim() || (isAr ? 'طعام' : 'Meal'),
      kcal: Math.max(Number(r.querySelector('.mx-kcal')?.value) || 0, 0)
    })).filter(x => x.kcal > 0 || x.food);

    const totalMealKcal = mealRows.reduce((s, m) => s + m.kcal, 0);
    if (mealRows.length) {
      output.innerHTML += `
        <div class="result-block">
          <h4>${isAr ? '🍽️ جدول الوجبات والأطعمة بالتاريخ' : '🍽️ Dated Meals & Food Table'}</h4>
          <div class="schedule-table-wrap">
            <table class="schedule-table">
              <thead><tr><th>${isAr ? 'التاريخ' : 'Date'}</th><th>${isAr ? 'الوجبة' : 'Meal'}</th><th>${isAr ? 'الطعام' : 'Food'}</th><th>${isAr ? 'السعرات' : 'kcal'}</th></tr></thead>
              <tbody>${mealRows.map(m => `<tr><td>${escapeHtml(m.date)}</td><td>${escapeHtml(m.slot)}</td><td>${escapeHtml(m.food)}</td><td><strong>${m.kcal} kcal</strong></td></tr>`).join('')}</tbody>
            </table>
          </div>
          <div class="v58-premium-report-box">
            <h5>${isAr ? '👑 تقرير بريميوم الغذائي' : '👑 Premium Nutrition Report'}</h5>
            <div>• ${isAr ? `مجموع سعرات الوجبات المسجلة: <strong>${totalMealKcal} kcal</strong> عبر ${mealRows.length} وجبة/بند.` : `Total logged meals: <strong>${totalMealKcal} kcal</strong> across ${mealRows.length} item(s).`}</div>
          </div>
        </div>
      `;
    }
  } else if ([20, 1, 4, 12, 2, 15, 9, 19].includes(activeToolId)) {
    const noteText = (document.getElementById('toolInput')?.value || '').trim();
    output.innerHTML += `
      <div class="v58-premium-report-box">
        <h5>${isAr ? '👑 تقرير بريميوم وتوصية تنفيذ سريعة' : '👑 Premium Summary & Next Step'}</h5>
        <div>• ${isAr ? 'النتيجة جاهزة للتصدير أو الطباعة أو النسخ المباشر.' : 'Result is ready for export, print, or copy.'}</div>
        ${extraPct ? `<div>• ${isAr ? `تم تطبيق تعديل بريميوم بنسبة <strong>+${extraPct}%</strong>.` : `Applied <strong>+${extraPct}%</strong> premium adjustment.`}</div>` : ''}
        ${noteText ? `<div>• ${isAr ? `ملاحظتك المضمّنة: <strong>${escapeHtml(noteText)}</strong>` : `Included note: <strong>${escapeHtml(noteText)}</strong>`}</div>` : ''}
      </div>
    `;
  }
};

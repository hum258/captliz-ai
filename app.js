let currentLang = 'ar';
let activeToolId = null;
let recognition = null;
let isRecording = false;

const UI_TEXT = {
  ar: {
    xFollow: "حساب X الرسمي",
    companyDesc: "منصة ذكية تبسّط لك الأرقام والعقود والاتفاقات، وتمنحك قراراً عملياً واضحاً في ثوانٍ بدون تعقيد.",
    openTool: "فتح الأداة",
    magicTag: "✨ ذكي",
    voiceStart: "🎙️ تسجيل صوتي",
    voiceStop: "⏹️ إيقاف التسجيل",
    voiceListening: "🎙️ جاري الاستماع... تحدث بوضوح الآن",
    voiceUnsupported: "المتصفح لا يدعم التسجيل الصوتي المباشر، يمكنك الكتابة أو لصق النص مباشرة.",
    voiceDone: "✅ تم تحويل صوتك إلى نص بنجاح",
    fillSample: "✨ تعبئة مثال",
    runBtn: "إصدار القرار الواضح ⚡",
    clearBtn: "مسح",
    outputHeader: "بطاقة القرار والوضوح",
    copyBtn: "📋 نسخ النتيجة",
    copiedBtn: "✅ تم النسخ",
    emptyOutput: "اكتب حالتك أو سجّلها بصوتك أو جرّب مثالاً جاهزاً لتحصل على قرار واضح ومباشر.",
    footerTag: "قرارات واضحة بلا تعقيد"
  },
  en: {
    xFollow: "Official X Profile",
    companyDesc: "A smart platform that simplifies numbers, contracts, and agreements into clear practical decisions in seconds.",
    openTool: "Open Tool",
    magicTag: "✨ Smart",
    voiceStart: "🎙️ Voice Input",
    voiceStop: "⏹️ Stop Recording",
    voiceListening: "🎙️ Listening... speak clearly now",
    voiceUnsupported: "Live voice input is not supported in this browser; please type or paste your text.",
    voiceDone: "✅ Voice converted to text",
    fillSample: "✨ Fill Example",
    runBtn: "Generate Clear Decision ⚡",
    clearBtn: "Clear",
    outputHeader: "Decision & Clarity Card",
    copyBtn: "📋 Copy Result",
    copiedBtn: "✅ Copied",
    emptyOutput: "Type your situation, record by voice, or load an example to get a clear decision.",
    footerTag: "Clear decisions without complexity"
  }
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function highlightRiskyContractTerms(rawText) {
  let safe = escapeHtml(rawText);
  const patterns = [
    /يتجدد تلقائياً[^،.\n]*/g,
    /تأجيل الدفعة[^،.\n]*/g,
    /غرامة تأخير[^،.\n]*/g,
    /شرط جزائي[^،.\n]*/g,
    /دون سقف زمني[^،.\n]*/g,
    /auto-renews[^,.\n]*/gi,
    /final payment held[^,.\n]*/gi,
    /late penalty[^,.\n]*/gi,
    /indefinitely[^,.\n]*/gi
  ];

  let matchedCount = 0;
  patterns.forEach(regex => {
    safe = safe.replace(regex, match => {
      matchedCount++;
      return `<mark class="orange-flag">${match}</mark>`;
    });
  });

  if (matchedCount === 0) {
    safe = safe.replace(/(\d+\s*(%|يوم|أيام|شهر|أشهر|سنة|days|months|weeks|percent))/gi, match => {
      matchedCount++;
      return `<mark class="orange-flag">${match}</mark>`;
    });
  }

  return { html: safe, matchedCount };
}

const TOOLS_DATA = [
  {
    id: 1,
    num: "01",
    icon: "💱",
    stageType: "fx_bar",
    theme: {
      main: "#0284c7",
      secondary: "#2563eb",
      tint: "#f0f9ff",
      border: "#bae6fd",
      badgeBg: "#e0f2fe",
      shadow: "rgba(2, 132, 199, 0.22)"
    },
    ar: {
      modeLabel: "غرفة حساب المال والعملات",
      title: "حاسبة المصاريف والعملات وصافي الربح",
      simpleDesc: "تحسب لك كم يبقى بيدك فعلاً بعد فرق العملة والعمولات والمصاريف.",
      stageTitle: "شريط الأرقام السريع",
      fields: [
        { key: "amount", label: "المبلغ الإجمالي", placeholder: "مثال: 2500" },
        { key: "currency", label: "العملة", placeholder: "يورو / دولار / محلي" }
      ],
      inputLabel: "اشرح المبلغ، العملة، العمولات، أو المصاريف (كتابة أو صوت):",
      placeholder: "مثال: استلمت 2500، عمولة التحويل 3.5%، ومصاريف الشغل 1150...",
      sampleFields: { amount: "2500", currency: "EUR → USD" },
      sampleText: "دخل المشروع 2500، خصم التحويل والبنك 3.5%، ومصاريف التشغيل والبرنامج 1150."
    },
    en: {
      modeLabel: "Money & FX Clarity Studio",
      title: "Expenses, Multi-Currency & Net Profit Hub",
      simpleDesc: "Shows how much real money stays in your pocket after FX, fees, and costs.",
      stageTitle: "Quick Numbers Bar",
      fields: [
        { key: "amount", label: "Total Amount", placeholder: "e.g. 2500" },
        { key: "currency", label: "Currency Flow", placeholder: "EUR / USD / Local" }
      ],
      inputLabel: "Describe amount, currency, fees, or expenses (type or speak):",
      placeholder: "e.g. Received 2500, 3.5% transfer fee, operating costs 1150...",
      sampleFields: { amount: "2500", currency: "EUR → USD" },
      sampleText: "Project revenue 2500, transfer & payment fee 3.5%, operating costs 1150."
    }
  },
  {
    id: 2,
    num: "02",
    icon: "🛡️",
    stageType: "contract_clauses",
    theme: {
      main: "#059669",
      secondary: "#0d9488",
      tint: "#ecfdf5",
      border: "#a7f3d0",
      badgeBg: "#d1fae5",
      shadow: "rgba(5, 150, 105, 0.22)"
    },
    ar: {
      modeLabel: "غرفة حماية العقود والبنود",
      title: "كاشف فخاخ العقود وتأشير الأخطاء",
      simpleDesc: "يؤشّر لك باللون البرتقالي على الكلمات والبنود الخطرة في العقد ويعطيك الصياغة الآمنة.",
      stageTitle: "إدراج بنود شائعة للفحص الفوري",
      presets: [
        "يتجدد تلقائياً لمدة سنة ما لم يتم الإشعار بـ 60 يوماً",
        "تأجيل الدفعة النهائية دون سقف زمني",
        "غرامة تأخير 15% أسبوعياً وشرط جزائي"
      ],
      fields: [
        { key: "contractType", label: "نوع الاتفاق", placeholder: "عمل / توريد / إيجار" },
        { key: "partyRole", label: "دورك أنت", placeholder: "مقدّم خدمة / عميل" }
      ],
      inputLabel: "الصق بنود العقد أو اقرأها بصوتك لتأشير الأخطاء:",
      placeholder: "الصق نص العقد هنا...",
      sampleFields: { contractType: "اتفاقية عمل وخدمات", partyRole: "مقدّم الخدمة" },
      sampleText: "يتجدد تلقائياً لمدة سنة ما لم يتم الإشعار بـ 60 يوماً، ويحق تأجيل الدفعة النهائية دون سقف زمني، مع غرامة تأخير 15% أسبوعياً."
    },
    en: {
      modeLabel: "Contract Protection Studio",
      title: "Contract Risk Scanner & Orange Clause Highlighter",
      simpleDesc: "Highlights risky words and clauses in orange inside the contract and gives safer wording.",
      stageTitle: "Insert Common Clauses for Instant Scan",
      presets: [
        "Auto-renews for 12 months unless noticed 60 days ahead",
        "Final payment held indefinitely",
        "15% weekly late penalty"
      ],
      fields: [
        { key: "contractType", label: "Agreement Type", placeholder: "Service / Supply / Lease" },
        { key: "partyRole", label: "Your Role", placeholder: "Provider / Client" }
      ],
      inputLabel: "Paste contract clauses or speak them aloud to highlight risks:",
      placeholder: "Paste contract clause here...",
      sampleFields: { contractType: "Service Agreement", partyRole: "Service Provider" },
      sampleText: "Auto-renews for 12 months unless noticed 60 days ahead; final payment held indefinitely, with a 15% weekly late penalty."
    }
  },
  {
    id: 4,
    num: "03",
    icon: "🧾",
    stageType: "tone_selector",
    theme: {
      main: "#d97706",
      secondary: "#ea580c",
      tint: "#fffbeb",
      border: "#fde68a",
      badgeBg: "#fef3c7",
      shadow: "rgba(217, 119, 6, 0.22)"
    },
    ar: {
      modeLabel: "غرفة الفواتير وتحصيل المستحقات",
      title: "منظّم الفواتير ورسائل المطالبة بالدفع",
      simpleDesc: "يرتّب حساب المتبقي ويكتب لك رسالة لطيفة أو رسمية لتحصيل حقك بوضوح.",
      stageTitle: "اختر أسلوب المطالبة",
      presets: ["ودّية لطيفة", "رسمية مهذبة", "حازمة واضحة"],
      fields: [
        { key: "clientName", label: "اسم العميل أو الشركة", placeholder: "مثال: شركة النور" },
        { key: "tone", label: "النبرة المختارة", placeholder: "رسمية مهذبة" }
      ],
      inputLabel: "اكتب تفاصيل الفاتورة أو المتبقي أو سجّلها صوتياً:",
      placeholder: "مثال: المبلغ 1200، اندفع 400، والباقي متأخر 10 أيام...",
      sampleFields: { clientName: "شركة النور", tone: "رسمية مهذبة" },
      sampleText: "فاتورة بقيمة 1200، تم استلام 400 دفعة أولى، والمتبقي 800 متأخر منذ 10 أيام."
    },
    en: {
      modeLabel: "Invoices & Follow-Up Studio",
      title: "Invoice Balance & Payment Reminder Hub",
      simpleDesc: "Calculates remaining balances and writes a clear follow-up message to collect payment.",
      stageTitle: "Choose Reminder Tone",
      presets: ["Friendly", "Polite Formal", "Firm & Clear"],
      fields: [
        { key: "clientName", label: "Client / Company", placeholder: "e.g. North Co." },
        { key: "tone", label: "Selected Tone", placeholder: "Polite Formal" }
      ],
      inputLabel: "Enter invoice details or speak your follow-up note:",
      placeholder: "e.g. Total 1200, 400 paid, 800 overdue by 10 days...",
      sampleFields: { clientName: "North Co.", tone: "Polite Formal" },
      sampleText: "Invoice total 1200, 400 deposit received, 800 remaining overdue for 10 days."
    }
  },
  {
    id: 5,
    num: "04",
    icon: "🗂️",
    stageType: "scope_guard",
    theme: {
      main: "#7c3aed",
      secondary: "#6366f1",
      tint: "#f5f3ff",
      border: "#ddd6fe",
      badgeBg: "#ede9fe",
      shadow: "rgba(124, 58, 237, 0.22)"
    },
    ar: {
      modeLabel: "غرفة تنظيم المشاريع والتسليم",
      title: "مقسّم المشاريع وتحديد متى ينتهي العمل",
      simpleDesc: "يقسّم العمل لمراحل واضحة ويحدد متى ينتهي حتى لا تتراكم التعديلات بلا نهاية.",
      stageTitle: "قاعدة إغلاق التسليم",
      presets: ["جولتا تعديل بحد أقصى", "إغلاق بعد 5 أيام اعتماد", "مراحل بدفعات مرتبطة"],
      fields: [
        { key: "projectName", label: "اسم المشروع", placeholder: "مثال: موقع أو حملة" },
        { key: "deadline", label: "المدة المتوقعة", placeholder: "مثال: أسبوعان" }
      ],
      inputLabel: "احكِ شو المطلوب بالمشروع وشو تخاف يطول أو يتشعب:",
      placeholder: "مثال: تجهيز صفحة عرض وتسليمها خلال أسبوعين...",
      sampleFields: { projectName: "إطلاق صفحة عرض", deadline: "14 يوماً" },
      sampleText: "تجهيز صفحة عرض واضحة للخدمات وتسليمها خلال أسبوعين دون فتح تعديلات إضافية بعد الاعتماد."
    },
    en: {
      modeLabel: "Project & Handover Studio",
      title: "Project Step Planner & Scope Boundary Tool",
      simpleDesc: "Breaks work into clear stages and sets a firm finish line against endless revisions.",
      stageTitle: "Handover Closure Rule",
      presets: ["Max 2 revision rounds", "Auto-close after 5 days", "Milestone-linked payouts"],
      fields: [
        { key: "projectName", label: "Project Name", placeholder: "e.g. Landing Page" },
        { key: "deadline", label: "Target Time", placeholder: "e.g. 2 Weeks" }
      ],
      inputLabel: "Describe the project and what might cause delays:",
      placeholder: "e.g. Build service page with clear handover...",
      sampleFields: { projectName: "Service Landing Page", deadline: "14 Days" },
      sampleText: "Build a clear service landing page and hand over in 14 days with defined revision boundaries."
    }
  },
  {
    id: 6,
    num: "05",
    icon: "🤝",
    stageType: "negotiation_tactics",
    theme: {
      main: "#0d9488",
      secondary: "#0284c7",
      tint: "#f0fdfa",
      border: "#99f6e4",
      badgeBg: "#ccfbf1",
      shadow: "rgba(13, 148, 136, 0.24)"
    },
    ar: {
      modeLabel: "غرفة التفاوض الذكي",
      title: "مساعد التفاوض والرد على طلبات الخصم",
      simpleDesc: "يكشف إذا كان طلب الخصم يضرك ويعطيك رداً ذكياً يحفظ سعرك وقوتك.",
      stageTitle: "موقف التفاوض السريع",
      presets: ["خصم مقابل وعود مستقبلية", "ضغط لتقليل السعر بدون تقليل النطاق", "طلب دفعة مؤجلة"],
      fields: [
        { key: "goal", label: "هدفك الأساسي", placeholder: "تثبيت السعر / تحسين الشرط" },
        { key: "market", label: "الطرف الآخر", placeholder: "عميل عربي / شركة أوروبية" }
      ],
      inputLabel: "اكتب أو سجّل صوتياً شو قال الطرف الآخر وشو بدك توصل له:",
      placeholder: "مثال: يطلب خصم 25% مقابل وعود بأعمال مستقبلية...",
      sampleFields: { goal: "حماية السعر", market: "عميل تجاري" },
      sampleText: "العميل يقول سعركم مرتفع ويطلب خصم 25% الآن مقابل وعود بمشاريع إضافية في المستقبل."
    },
    en: {
      modeLabel: "Smart Negotiation Studio",
      title: "Deal Negotiator & Discount Defense",
      simpleDesc: "Spots whether a discount ask hurts you and gives a smart reply that protects your rate.",
      stageTitle: "Quick Negotiation Scenario",
      presets: ["Discount for future promises", "Price cut without scope cut", "Deferred payment ask"],
      fields: [
        { key: "goal", label: "Primary Goal", placeholder: "Hold price / Improve term" },
        { key: "market", label: "Counterparty", placeholder: "Arab Client / European B2B" }
      ],
      inputLabel: "Type or speak what the other party asked and your goal:",
      placeholder: "e.g. Asking for 25% off in exchange for future promises...",
      sampleFields: { goal: "Hold rate", market: "B2B Client" },
      sampleText: "Client says our rate is high and asks for 25% off today in exchange for promised future work."
    }
  },
  {
    id: 8,
    num: "06",
    icon: "🚀",
    stageType: "pitch_angle",
    theme: {
      main: "#4f46e5",
      secondary: "#9333ea",
      tint: "#eef2ff",
      border: "#c7d2fe",
      badgeBg: "#e0e7ff",
      shadow: "rgba(79, 70, 229, 0.22)"
    },
    ar: {
      modeLabel: "غرفة تقديم المشروع والهوية",
      title: "صانع التعريف السريع وعرض القيمة",
      simpleDesc: "يلخّص فكرتك أو خدمتك بجملة واضحة تخلي الناس تفهم شو تقدم وليه تختارك.",
      stageTitle: "زاوية العرض السريعة",
      presets: ["توفير الوقت والجهد", "وضوح الأرقام والحماية", "تنفيذ سريع ومباشر"],
      fields: [
        { key: "startupName", label: "الاسم التجاري", placeholder: "مثال: Clarix AI" },
        { key: "audience", label: "لمن تقدّم خدمتك؟", placeholder: "أصحاب أعمال / مستقلون" }
      ],
      inputLabel: "اشرح فكرتك ببساطة أو سجّلها بصوتك:",
      placeholder: "مثال: منصة تسهل القرارات المالية والعقود بوضوح...",
      sampleFields: { startupName: "Clarix AI", audience: "أصحاب المشاريع والمستقلون" },
      sampleText: "نساعد الناس وأصحاب المشاريع في العالم العربي وأوروبا على فهم أرقامهم وعقودهم واتخاذ قرار واضح بسرعة."
    },
    en: {
      modeLabel: "Pitch & Value Clarity Studio",
      title: "Instant Business Pitch & Value Builder",
      simpleDesc: "Turns your idea or service into a clear line so people see what you do and why it matters.",
      stageTitle: "Quick Pitch Angle",
      presets: ["Save time & effort", "Clear numbers & protection", "Fast direct delivery"],
      fields: [
        { key: "startupName", label: "Brand / Project Name", placeholder: "e.g. Clarix AI" },
        { key: "audience", label: "Who Is It For?", placeholder: "Business owners / Freelancers" }
      ],
      inputLabel: "Describe your idea simply or speak your pitch:",
      placeholder: "e.g. Platform making money and contract decisions clear...",
      sampleFields: { startupName: "Clarix AI", audience: "Business Owners & Freelancers" },
      sampleText: "Helping Arab and European businesses and freelancers make clear financial and contract decisions fast."
    }
  },
  {
    id: 10,
    num: "07",
    icon: "🔍",
    stageType: "pre_send_checks",
    theme: {
      main: "#e11d48",
      secondary: "#f97316",
      tint: "#fff1f2",
      border: "#fecdd3",
      badgeBg: "#ffe4e6",
      shadow: "rgba(225, 29, 72, 0.22)"
    },
    ar: {
      modeLabel: "غرفة الفحص قبل الإرسال",
      title: "مدقق الأخطاء والنواقص قبل الإرسال",
      simpleDesc: "يراجع رسالتك أو عرضك قبل الإرسال ليكشف أي رقم غلط أو معلومة ناقصة.",
      stageTitle: "نقاط فحص سريعة",
      presets: ["تطابق الأرقام والدفعات", "وضوح الموعد النهائي", "عدم وجود التباس في الشروط"],
      fields: [
        { key: "docType", label: "نوع النص", placeholder: "عرض سعر / رسالة" },
        { key: "channel", label: "لمن سيُرسل؟", placeholder: "عميل / فريق" }
      ],
      inputLabel: "الصق النص قبل الإرسال أو اقرأه بصوتك لفحصه:",
      placeholder: "الصق العرض أو الرسالة هنا قبل الإرسال...",
      sampleFields: { docType: "عرض سعر", channel: "رسالة لعميل" },
      sampleText: "إجمالي التكلفة 1500، الدفعة الأولى 800 والدفعة الثانية 800 عند التسليم خلال أسبوعين."
    },
    en: {
      modeLabel: "Pre-Send Check Studio",
      title: "Pre-Send Error & Missing Info Checker",
      simpleDesc: "Reviews your quote or message before sending to catch wrong math or missing details.",
      stageTitle: "Quick Check Focus",
      presets: ["Math & payment totals", "Clear deadline", "Unambiguous terms"],
      fields: [
        { key: "docType", label: "Text Type", placeholder: "Quote / Email" },
        { key: "channel", label: "Recipient", placeholder: "Client / Team" }
      ],
      inputLabel: "Paste your text before sending or speak it aloud to check:",
      placeholder: "Paste your quote or message draft here...",
      sampleFields: { docType: "Price Quote", channel: "Client Message" },
      sampleText: "Total cost is 1500, first payment is 800 and second payment is 800 on delivery in two weeks."
    }
  },
  {
    id: 11,
    num: "08",
    icon: "⚖️",
    stageType: "breakeven_bar",
    theme: {
      main: "#0369a1",
      secondary: "#14b8a6",
      tint: "#f0f9ff",
      border: "#99f6e4",
      badgeBg: "#e0f2fe",
      shadow: "rgba(3, 105, 161, 0.22)"
    },
    ar: {
      modeLabel: "حاسبة نقطة التعادل المطوّرة",
      title: "حاسبة نقطة التعادل والربح الحقيقي",
      simpleDesc: "تحسب لك متى تبدأ تكسب فعلاً بعد التكاليف الثابتة والمتغيرة وهل السعر مربح.",
      stageTitle: "إدخال التكاليف والربح المتوقع",
      fields: [
        { key: "fixedCost", label: "تكاليف ثابتة", placeholder: "مثال: 600" },
        { key: "unitPrice", label: "سعر الوحدة أو الخدمة", placeholder: "مثال: 300" }
      ],
      inputLabel: "اشرح تكاليفك الثابتة والمتغيرة وسعر البيع أو سجّلها صوتياً:",
      placeholder: "مثال: تكاليف ثابتة 600، تكلفة كل وحدة 120، وسعر البيع 300...",
      sampleFields: { fixedCost: "600", unitPrice: "300" },
      sampleText: "تكاليف ثابتة 600، تكلفة متغيرة لكل طلب 120، وسعر الطلب 300."
    },
    en: {
      modeLabel: "Upgraded Break-Even Studio",
      title: "Break-Even & Real Profit Calculator",
      simpleDesc: "Shows when you start making real profit after fixed and variable costs.",
      stageTitle: "Cost & Pricing Inputs",
      fields: [
        { key: "fixedCost", label: "Fixed Costs", placeholder: "e.g. 600" },
        { key: "unitPrice", label: "Price per Unit / Deal", placeholder: "e.g. 300" }
      ],
      inputLabel: "Describe fixed costs, variable cost, and price (type or speak):",
      placeholder: "e.g. Fixed cost 600, variable cost 120, price 300...",
      sampleFields: { fixedCost: "600", unitPrice: "300" },
      sampleText: "Fixed costs 600, variable cost per order 120, order price 300."
    }
  },
  {
    id: 12,
    num: "09",
    icon: "✋",
    stageType: "refusal_mode",
    theme: {
      main: "#9333ea",
      secondary: "#ec4899",
      tint: "#fdf4ff",
      border: "#f5d0fe",
      badgeBg: "#fae8ff",
      shadow: "rgba(147, 51, 234, 0.22)"
    },
    ar: {
      modeLabel: "غرفة الرفض والتأجيل الحديث",
      title: "صانع رد الرفض أو التأجيل الذكي (محدّث)",
      simpleDesc: "يصيغ لك اعتذاراً واضحاً أو تأجيلاً مضبوطاً يحفظ علاقتك ولا يربطك بالتزام غير مناسب.",
      stageTitle: "اختر نوع الموقف",
      presets: ["رفض عرض غير مناسب بأدب", "تأجيل للربع القادم بشروط واضحة", "رفض بسبب ضغط الجدول الزمني"],
      fields: [
        { key: "party", label: "الطرف الآخر", placeholder: "عميل / شريك" },
        { key: "nextWindow", label: "موعد تواصل لاحق (اختياري)", placeholder: "مثال: الشهر القادم" }
      ],
      inputLabel: "اكتب سبب الرفض أو التأجيل أو سجّله بصوتك:",
      placeholder: "مثال: العرض أقل من التكلفة الحالية ولا يناسب جدولنا هذا الشهر...",
      sampleFields: { party: "العميل", nextWindow: "الشهر القادم" },
      sampleText: "العرض أقل من الميزانية المطلوبة لهذا النطاق ولا يناسب جدول التسليم الحالي."
    },
    en: {
      modeLabel: "Modern Refusal & Deferral Studio",
      title: "Smart Refusal & Deferral Builder (Updated)",
      simpleDesc: "Crafts a clear decline or structured deferral that preserves goodwill without lock-in.",
      stageTitle: "Choose Response Type",
      presets: ["Polite decline of unfit offer", "Defer to next window with terms", "Decline due to schedule load"],
      fields: [
        { key: "party", label: "Counterparty", placeholder: "Client / Partner" },
        { key: "nextWindow", label: "Later Check-In (Optional)", placeholder: "e.g. Next month" }
      ],
      inputLabel: "Describe why you are declining or deferring (type or speak):",
      placeholder: "e.g. Offer is below scope cost and doesn't fit current schedule...",
      sampleFields: { party: "Client", nextWindow: "Next month" },
      sampleText: "Offer is below required budget for this scope and doesn't fit current delivery schedule."
    }
  },
  {
    id: 13,
    num: "10",
    icon: "🧾",
    stageType: "receipt_builder",
    theme: {
      main: "#0284c7",
      secondary: "#10b981",
      tint: "#f0f9ff",
      border: "#bae6fd",
      badgeBg: "#e0f2fe",
      shadow: "rgba(2, 132, 199, 0.24)"
    },
    ar: {
      modeLabel: "غرفة التعاقد والإيصالات الإلكترونية",
      title: "مُصدِر إيصال الدفع الإلكتروني للتعاقد والدفعات",
      simpleDesc: "عند التعاقد يحدّد الدفعة الأولى والمتبقي ويصدر لك إيصال دفع إلكتروني مرتب وجاهز للنسخ أو الطباعة.",
      stageTitle: "بيانات التعاقد والدفعة الأولى",
      fields: [
        { key: "clientName", label: "اسم المتعاقد / العميل", placeholder: "مثال: مؤسسة الأفق" },
        { key: "firstDeposit", label: "الدفعة الأولى المستلمة", placeholder: "مثال: 500" }
      ],
      inputLabel: "اكتب قيمة التعاقد والدفعة الأولى والباقي أو سجّلها صوتياً:",
      placeholder: "مثال: قيمة التعاقد 1500، الدفعة الأولى 500، والباقي 1000 عند التسليم...",
      sampleFields: { clientName: "مؤسسة الأفق", firstDeposit: "500" },
      sampleText: "تم التعاقد بقيمة إجمالية 1500، استلام الدفعة الأولى 500، والمتبقي 1000 عند التسليم."
    },
    en: {
      modeLabel: "Contracting & E-Receipt Studio",
      title: "Electronic Payment Receipt Generator",
      simpleDesc: "Sets the first deposit and balance upon contracting and generates a clean electronic receipt.",
      stageTitle: "Contract & First Deposit Details",
      fields: [
        { key: "clientName", label: "Client / Counterparty", placeholder: "e.g. Horizon Co." },
        { key: "firstDeposit", label: "First Deposit Paid", placeholder: "e.g. 500" }
      ],
      inputLabel: "Enter total contract value, first deposit, and balance (type or speak):",
      placeholder: "e.g. Contract total 1500, first deposit 500, remaining 1000 on delivery...",
      sampleFields: { clientName: "Horizon Co.", firstDeposit: "500" },
      sampleText: "Contract signed for 1500 total, first deposit 500 received, 1000 balance due on delivery."
    }
  }
];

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

function renderGrid() {
  const grid = document.getElementById('toolsGrid');
  const t = UI_TEXT[currentLang];
  grid.innerHTML = TOOLS_DATA.map(tool => {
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
          <span>${t.openTool} ←</span>
          <span class="magic-sparkle">${t.magicTag}</span>
        </div>
      </article>
    `;
  }).join('');

  document.querySelectorAll('.tool-card').forEach(card => {
    const id = Number(card.getAttribute('data-tool-id'));
    const tool = TOOLS_DATA.find(item => item.id === id);
    if (tool) applyCardTheme(card, tool.theme);
  });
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

  renderGrid();
  if (activeToolId !== null) {
    openTool(activeToolId, true);
  }
}

function stopVoiceIfActive() {
  if (isRecording && recognition) {
    try { recognition.stop(); } catch (e) {}
  }
  isRecording = false;
  const vBtn = document.getElementById('voiceBtn');
  if (vBtn) {
    vBtn.classList.remove('recording');
    vBtn.textContent = UI_TEXT[currentLang].voiceStart;
  }
}

function toggleVoiceInput() {
  const t = UI_TEXT[currentLang];
  const statusEl = document.getElementById('voiceStatus');
  const vBtn = document.getElementById('voiceBtn');
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    statusEl.textContent = t.voiceUnsupported;
    return;
  }

  if (isRecording) {
    stopVoiceIfActive();
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = currentLang === 'ar' ? 'ar-SA' : 'en-US';
  recognition.interimResults = true;
  recognition.continuous = false;

  const textarea = document.getElementById('toolInput');
  const baseText = textarea.value.trim();

  isRecording = true;
  vBtn.classList.add('recording');
  vBtn.textContent = t.voiceStop;
  statusEl.textContent = t.voiceListening;

  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = 0; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }
    textarea.value = baseText ? `${baseText} ${transcript}` : transcript;
  };

  recognition.onerror = () => {
    stopVoiceIfActive();
    statusEl.textContent = t.voiceUnsupported;
  };

  recognition.onend = () => {
    const hadText = Boolean(textarea.value.trim());
    stopVoiceIfActive();
    if (hadText) statusEl.textContent = t.voiceDone;
  };

  recognition.start();
}

function renderCustomToolStage(tool, content) {
  const stage = document.getElementById('customToolStage');
  const isAr = currentLang === 'ar';

  if (content.presets && content.presets.length) {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="preset-chips-row">
        ${content.presets.map(p => `
          <button type="button" class="preset-chip" onclick="applyPreset(this, '${escapeHtml(p).replace(/'/g, "&#39;")}')">${escapeHtml(p)}</button>
        `).join('')}
      </div>
    `;
  } else if (tool.stageType === 'fx_bar') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="calc-bar-grid">
        <div class="mini-box">
          <label>${isAr ? 'نسبة العمولة %' : 'Fee %'}</label>
          <input id="fxFeeInput" type="number" step="0.1" value="3.5" />
        </div>
        <div class="mini-box">
          <label>${isAr ? 'مصاريف إضافية' : 'Extra Costs'}</label>
          <input id="fxCostInput" type="number" value="1150" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'breakeven_bar') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="calc-bar-grid">
        <div class="mini-box">
          <label>${isAr ? 'التكلفة المتغيرة للوحدة' : 'Variable Cost / Unit'}</label>
          <input id="beVarInput" type="number" value="120" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'receipt_builder') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="calc-bar-grid">
        <div class="mini-box">
          <label>${isAr ? 'إجمالي قيمة التعاقد' : 'Total Contract'}</label>
          <input id="rcTotalInput" type="number" value="1500" />
        </div>
        <div class="mini-box">
          <label>${isAr ? 'طريقة الدفع' : 'Payment Method'}</label>
          <input id="rcMethodInput" type="text" value="${isAr ? 'تحويل إلكتروني' : 'Electronic Transfer'}" />
        </div>
      </div>
    `;
  } else {
    stage.innerHTML = '';
  }
}

function applyPreset(btnEl, presetText) {
  document.querySelectorAll('#customToolStage .preset-chip').forEach(c => c.classList.remove('active'));
  btnEl.classList.add('active');
  const ta = document.getElementById('toolInput');
  ta.value = ta.value.trim() ? `${ta.value.trim()} — ${presetText}` : presetText;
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

  const printBtn = document.getElementById('printReceiptBtn');
  if (tool.id === 13) {
    printBtn.classList.remove('hidden-btn');
  } else {
    printBtn.classList.add('hidden-btn');
  }

  renderCustomToolStage(tool, content);

  document.getElementById('inputLabel').textContent = content.inputLabel;
  const textarea = document.getElementById('toolInput');
  textarea.placeholder = content.placeholder;

  const fieldsContainer = document.getElementById('quickFields');
  fieldsContainer.innerHTML = content.fields.map(f => `
    <div class="field-group">
      <label for="qf_${f.key}">${f.label}</label>
      <input id="qf_${f.key}" type="text" placeholder="${f.placeholder}" />
    </div>
  `).join('');

  if (!preserveInput) {
    textarea.value = '';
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
      inp.value = content.sampleFields[f.key];
    }
  });
  document.getElementById('toolInput').value = content.sampleText;
}

function generateSmartDecision() {
  if (activeToolId === null) return;
  const tool = TOOLS_DATA.find(item => item.id === activeToolId);
  const text = document.getElementById('toolInput').value.trim();
  const isAr = currentLang === 'ar';

  if (!text) {
    fillSampleData();
  }

  const finalInput = document.getElementById('toolInput').value.trim();
  const output = document.getElementById('outputContent');

  if (tool.id === 1) {
    const fieldAmt = Number(document.getElementById('qf_amount')?.value);
    const nums = (finalInput.match(/\d+(\.\d+)?/g) || []).map(Number);
    const gross = fieldAmt || nums[0] || 2500;
    const feePct = Number(document.getElementById('fxFeeInput')?.value) || 3.5;
    const cost = Number(document.getElementById('fxCostInput')?.value) || 1150;
    const feeVal = +(gross * (feePct / 100)).toFixed(2);
    const net = +(gross - cost - feeVal).toFixed(2);
    const margin = Math.round((net / gross) * 100);

    output.innerHTML = isAr ? `
      <span class="result-badge ${margin >= 35 ? 'badge-safe' : 'badge-warn'}">الصافي الحقيقي: ${net} (${margin}% هامش)</span>
      <div class="result-block">
        <h4>تفصيل المبلغ</h4>
        <ul>
          <li><strong>المبلغ الإجمالي:</strong> ${gross}</li>
          <li><strong>العمولة (${feePct}%):</strong> -${feeVal}</li>
          <li><strong>المصاريف:</strong> -${cost}</li>
          <li><strong>الباقي بيدك فعلاً:</strong> ${net}</li>
        </ul>
      </div>
    ` : `
      <span class="result-badge ${margin >= 35 ? 'badge-safe' : 'badge-warn'}">True Net Left: ${net} (${margin}% margin)</span>
      <div class="result-block">
        <h4>Breakdown</h4>
        <ul>
          <li><strong>Gross Amount:</strong> ${gross}</li>
          <li><strong>Fee (${feePct}%):</strong> -${feeVal}</li>
          <li><strong>Expenses:</strong> -${cost}</li>
          <li><strong>Net Kept:</strong> ${net}</li>
        </ul>
      </div>
    `;
  } else if (tool.id === 2) {
    const highlighted = highlightRiskyContractTerms(finalInput);
    output.innerHTML = isAr ? `
      <span class="result-badge badge-danger">تم تأشير ${highlighted.matchedCount || 1} موضع خطر باللون البرتقالي</span>
      <div class="result-block">
        <h4>النص مع التأشير البرتقالي على مواضع الخطر</h4>
        <div class="contract-preview">${highlighted.html}</div>
      </div>
      <div class="result-block">
        <h4>صياغة بديلة آمنة</h4>
        <div class="copy-box">"يُعدّ التسليم مقبولاً ما لم ترد ملاحظات مكتوبة خلال 7 أيام عمل، وتُدفع المستحقات خلال 14 يوماً كحد أقصى."</div>
      </div>
    ` : `
      <span class="result-badge badge-danger">${highlighted.matchedCount || 1} Risky Spot(s) Highlighted in Orange</span>
      <div class="result-block">
        <h4>Contract Text With Orange Risk Highlights</h4>
        <div class="contract-preview">${highlighted.html}</div>
      </div>
      <div class="result-block">
        <h4>Safer Wording</h4>
        <div class="copy-box">"Deliverables count as approved unless written notes are sent within 7 business days, with balance due within 14 days."</div>
      </div>
    `;
  } else if (tool.id === 4) {
    const client = escapeHtml(document.getElementById('qf_clientName')?.value || (isAr ? 'العميل' : 'Client'));
    const tone = escapeHtml(document.getElementById('qf_tone')?.value || (isAr ? 'رسمية مهذبة' : 'Polite Formal'));
    output.innerHTML = isAr ? `
      <span class="result-badge badge-safe">جاهزة للإرسال • ${tone}</span>
      <div class="result-block">
        <h4>رسالة المطالبة لـ ${client}</h4>
        <div class="copy-box">"مرحباً ${client}، نذكّركم بلطف بالرصيد المتبقي من الفاتورة المستحقة، ويسعدنا تأكيدكم فور إتمام التحويل. شكراً لتعاونكم."</div>
      </div>
    ` : `
      <span class="result-badge badge-safe">Ready to Send • ${tone}</span>
      <div class="result-block">
        <h4>Reminder for ${client}</h4>
        <div class="copy-box">"Hi ${client}, quick reminder regarding the remaining balance due on the invoice—please let us know once sent. Thank you!"</div>
      </div>
    `;
  } else if (tool.id === 5) {
    const proj = escapeHtml(document.getElementById('qf_projectName')?.value || (isAr ? 'المشروع' : 'Project'));
    output.innerHTML = isAr ? `
      <span class="result-badge badge-safe">مراحل واضحة وقاعدة إغلاق محددة</span>
      <div class="result-block">
        <h4>خطة "${proj}"</h4>
        <ul>
          <li><strong>المرحلة 1:</strong> تثبيت النطاق والمخطط الأولي.</li>
          <li><strong>المرحلة 2:</strong> تنفيذ النسخة الأساسية وعرضها.</li>
          <li><strong>المرحلة 3:</strong> التعديلات المحددة ثم التسليم والإغلاق.</li>
        </ul>
      </div>
    ` : `
      <span class="result-badge badge-safe">Clear Phases & Closure Rule</span>
      <div class="result-block">
        <h4>Plan for "${proj}"</h4>
        <ul>
          <li><strong>Stage 1:</strong> Lock scope and initial structure.</li>
          <li><strong>Stage 2:</strong> Build core version and review.</li>
          <li><strong>Stage 3:</strong> Defined revisions, handover, and close.</li>
        </ul>
      </div>
    `;
  } else if (tool.id === 6) {
    output.innerHTML = isAr ? `
      <span class="result-badge badge-warn">قرار التفاوض: احفظ السعر ولا تمنح خصماً مقابل وعود</span>
      <div class="result-block">
        <h4>رد مقترح للنسخ</h4>
        <div class="copy-box">"نلتزم بالسعر الحالي لهذه المرحلة لضمان الجودة، ومع تأكيد حزمة الأعمال القادمة يسعدنا منحكم ميزة تفضيلية واضحة."</div>
      </div>
    ` : `
      <span class="result-badge badge-warn">Negotiation Call: Hold Rate, Do Not Trade on Promises</span>
      <div class="result-block">
        <h4>Suggested Reply</h4>
        <div class="copy-box">"We hold our current rate for this scope to protect quality, and once next month's bundle is confirmed we can offer a clear volume perk."</div>
      </div>
    `;
  } else if (tool.id === 8) {
    const brand = escapeHtml(document.getElementById('qf_startupName')?.value || 'Clarix AI');
    const aud = escapeHtml(document.getElementById('qf_audience')?.value || (isAr ? 'العملاء' : 'Clients'));
    output.innerHTML = isAr ? `
      <span class="result-badge badge-safe">جملة تعريف واضحة</span>
      <div class="result-block">
        <div class="copy-box">"<strong>${brand}</strong> يساعد ${aud} على تحويل الأرقام والاتفاقات إلى قرارات واضحة وسريعة."</div>
      </div>
    ` : `
      <span class="result-badge badge-safe">Clear Pitch Line</span>
      <div class="result-block">
        <div class="copy-box">"<strong>${brand}</strong> helps ${aud} turn numbers and agreements into clear decisions fast."</div>
      </div>
    `;
  } else if (tool.id === 10) {
    const nums = (finalInput.match(/\d+(\.\d+)?/g) || []).map(Number);
    const hasMismatch = nums.length >= 3 && nums[0] !== (nums[1] + nums[2]);
    output.innerHTML = isAr ? `
      <span class="result-badge ${hasMismatch ? 'badge-danger' : 'badge-safe'}">${hasMismatch ? 'تنبيه: يوجد فرق في مجموع الأرقام' : 'الأرقام والبيانات متماسكة'}</span>
      <div class="result-block">
        <p>${hasMismatch ? `المجموع (${nums[0]}) لا يساوي مجموع الدفعات (${nums[1]} + ${nums[2]} = ${nums[1] + nums[2]}).` : 'لم يظهر تعارض حسابي واضح؛ تأكد من وضوح الموعد النهائي قبل الإرسال.'}</p>
      </div>
    ` : `
      <span class="result-badge ${hasMismatch ? 'badge-danger' : 'badge-safe'}">${hasMismatch ? 'Alert: Math Mismatch Found' : 'Numbers Look Consistent'}</span>
      <div class="result-block">
        <p>${hasMismatch ? `Total (${nums[0]}) does not equal parts (${nums[1]} + ${nums[2]} = ${nums[1] + nums[2]}).` : 'No obvious math mismatch; verify deadline clarity before sending.'}</p>
      </div>
    `;
  } else if (tool.id === 11) {
    const fixed = Number(document.getElementById('qf_fixedCost')?.value) || 600;
    const price = Number(document.getElementById('qf_unitPrice')?.value) || 300;
    const varCost = Number(document.getElementById('beVarInput')?.value) || 120;
    const contrib = Math.max(price - varCost, 1);
    const unitsNeeded = Math.ceil(fixed / contrib);

    output.innerHTML = isAr ? `
      <span class="result-badge badge-safe">نقطة التعادل: ${unitsNeeded} وحدة/طلب</span>
      <div class="result-block">
        <h4>نتيجة الحساب</h4>
        <ul>
          <li><strong>التكاليف الثابتة:</strong> ${fixed}</li>
          <li><strong>فائض كل وحدة بعد التكلفة المتغيرة (${varCost}):</strong> ${contrib}</li>
          <li><strong>تبدأ الربح الفعلي بعد تجاوز:</strong> ${unitsNeeded} وحدة/طلب</li>
        </ul>
      </div>
    ` : `
      <span class="result-badge badge-safe">Break-Even Point: ${unitsNeeded} units/deals</span>
      <div class="result-block">
        <h4>Calculation Summary</h4>
        <ul>
          <li><strong>Fixed Costs:</strong> ${fixed}</li>
          <li><strong>Net Margin per Unit (after ${varCost} variable):</strong> ${contrib}</li>
          <li><strong>Real Profit Starts After:</strong> ${unitsNeeded} units/deals</li>
        </ul>
      </div>
    `;
  } else if (tool.id === 12) {
    const party = escapeHtml(document.getElementById('qf_party')?.value || (isAr ? 'الطرف الآخر' : 'Counterparty'));
    const nextWin = escapeHtml(document.getElementById('qf_nextWindow')?.value || (isAr ? 'الفترة القادمة' : 'next window'));
    output.innerHTML = isAr ? `
      <span class="result-badge badge-warn">رد مهني محدث لـ ${party}</span>
      <div class="result-block">
        <div class="copy-box">"أهلاً ${party}، نشكركم على تواصلكم. نظراً لمتطلبات النطاق والجدول الحالي لا يمكننا إتمام هذا الاتفاق الآن، ويسعدنا إعادة التقييم في ${nextWin} وفق شروط واضحة."</div>
      </div>
    ` : `
      <span class="result-badge badge-warn">Updated Reply for ${party}</span>
      <div class="result-block">
        <div class="copy-box">"Hi ${party}, thank you for reaching out. Given current scope requirements and schedule load, we cannot take this on right now, and can revisit in ${nextWin} under clear terms."</div>
      </div>
    `;
  } else if (tool.id === 13) {
    const client = escapeHtml(document.getElementById('qf_clientName')?.value || (isAr ? 'العميل' : 'Client'));
    const deposit = Number(document.getElementById('qf_firstDeposit')?.value) || 500;
    const total = Number(document.getElementById('rcTotalInput')?.value) || 1500;
    const remaining = Math.max(total - deposit, 0);
    const method = escapeHtml(document.getElementById('rcMethodInput')?.value || (isAr ? 'تحويل إلكتروني' : 'Electronic Transfer'));
    const receiptNo = "CLX-" + String(Date.now()).slice(-6);
    const dateStr = new Date().toISOString().slice(0, 10);

    output.innerHTML = isAr ? `
      <span class="result-badge badge-safe">تم إصدار إيصال الدفع الإلكتروني #${receiptNo}</span>
      <div class="receipt-card">
        <div class="receipt-head">
          <span>Clarix AI — إيصال دفع إلكتروني</span>
          <span>${dateStr}</span>
        </div>
        <div class="receipt-row"><span>المتعاقد / العميل:</span><strong>${client}</strong></div>
        <div class="receipt-row"><span>طريقة الدفع:</span><span>${method}</span></div>
        <div class="receipt-row"><span>إجمالي قيمة التعاقد:</span><span>${total}</span></div>
        <div class="receipt-row"><span>الدفعة الأولى المستلمة:</span><strong>${deposit}</strong></div>
        <div class="receipt-total"><span>المتبقي المستحق لاحقاً:</span><span>${remaining}</span></div>
      </div>
    ` : `
      <span class="result-badge badge-safe">Electronic Receipt #${receiptNo} Issued</span>
      <div class="receipt-card">
        <div class="receipt-head">
          <span>Clarix AI — Electronic Receipt</span>
          <span>${dateStr}</span>
        </div>
        <div class="receipt-row"><span>Client / Counterparty:</span><strong>${client}</strong></div>
        <div class="receipt-row"><span>Payment Method:</span><span>${method}</span></div>
        <div class="receipt-row"><span>Total Contract:</span><span>${total}</span></div>
        <div class="receipt-row"><span>First Deposit Paid:</span><strong>${deposit}</strong></div>
        <div class="receipt-total"><span>Remaining Balance Due:</span><span>${remaining}</span></div>
      </div>
    `;
  }
}

document.getElementById('langToggle').addEventListener('click', () => {
  currentLang = currentLang === 'ar' ? 'en' : 'ar';
  applyLanguage();
});

document.getElementById('closeModal').addEventListener('click', () => {
  stopVoiceIfActive();
  activeToolId = null;
  const modal = document.getElementById('workspaceModal');
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
});

document.getElementById('workspaceModal').addEventListener('click', (e) => {
  if (e.target.id === 'workspaceModal') {
    document.getElementById('closeModal').click();
  }
});

document.getElementById('voiceBtn').addEventListener('click', toggleVoiceInput);
document.getElementById('fillSampleBtn').addEventListener('click', fillSampleData);
document.getElementById('runToolBtn').addEventListener('click', generateSmartDecision);
document.getElementById('clearInputBtn').addEventListener('click', () => {
  stopVoiceIfActive();
  document.getElementById('toolInput').value = '';
  document.querySelectorAll('#quickFields input').forEach(i => i.value = '');
  document.getElementById('voiceStatus').textContent = '';
  document.getElementById('outputContent').innerHTML = `<div class="empty-state">${UI_TEXT[currentLang].emptyOutput}</div>`;
});

document.getElementById('copyResultBtn').addEventListener('click', () => {
  const text = document.getElementById('outputContent').innerText;
  navigator.clipboard.writeText(text);
  const btn = document.getElementById('copyResultBtn');
  btn.textContent = UI_TEXT[currentLang].copiedBtn;
  setTimeout(() => {
    btn.textContent = UI_TEXT[currentLang].copyBtn;
  }, 1800);
});

applyLanguage();

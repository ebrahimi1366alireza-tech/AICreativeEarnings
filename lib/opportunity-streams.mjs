export const OPPORTUNITY_SEARCH_TAGS = [
  "ai video", "video editing", "graphic design", "image editing", "product photography", "sticker design", "avatar design", "logo design", "illustration", "virtual assistant", "administrative assistant", "admin assistant", "customer support", "customer service", "support specialist", "chat support", "email support", "data entry", "operations assistant", "project coordinator", "qa tester", "software tester", "manual tester", "transcriptionist", "transcription", "appointment setter", "lead generation", "research assistant", "technical support",
  "paid surveys", "music evaluation", "website testing", "data annotation", "crypto bug bounty", "smart contract audit", "web3 security", "blockchain security",
  "paid to watch ads", "watch videos for rewards", "paid video tasks",
  "paid to listen to music", "music listening rewards", "PTC ads",
  "social media tasks", "paid likes", "paid follows", "paid comments", "paid subscriptions", "follow instagram", "like instagram post", "comment on post", "subscribe youtube", "join telegram", "join discord", "share post", "repost", "community engagement", "ambassador program", "marketing bounty",
  "paid social media promotion", "rate images", "image rating", "image evaluation", "photo annotation", "game testing", "browser game testing", "playtest", "product review task", "طراحی گرافیک", "طراحی بنر", "ویرایش عکس",
  "تدوین ویدئو", "ساخت ویدئو", "ساخت کلیپ", "نویسندگی", "تولید محتوا",
  "ترجمه", "مقاله نویسی", "تولید موسیقی", "ساخت آهنگ", "داوری موسیقی",
  "نظرسنجی پولی", "تحقیقات بازار", "تست وبسایت", "برچسب گذاری داده",
  "تماشای تبلیغات", "تماشای ویدئو با درآمد", "گوش دادن به موسیقی با درآمد",
  "تسک شبکه اجتماعی", "عضویت در تلگرام", "عضویت در دیسکورد", "کمپین سفیر برند"
];

const STREAM_TERMS = {
  "ارزیابی عکس و رسانه": ["image rating", "rate images", "image evaluation", "photo evaluation", "photo annotation", "picture labeling", "image annotation", "video rating", "media evaluation", "content rating", "product review task", "ارزیابی عکس", "امتیازدهی عکس", "برچسب گذاری تصویر", "برچسب‌گذاری تصویر", "ارزیابی تصویر", "ارزیابی ویدئو", "امتیازدهی رسانه", "بررسی محصول"],
  "بازی و تست بازی مرورگری": ["browser game testing", "game testing", "game playtest", "playtest", "usability test game", "تست بازی", "آزمایش بازی", "تست بازی مرورگری", "ارزیابی بازی"],
  "دورکاری عمومی": ["virtual assistant", "administrative assistant", "admin assistant", "customer support", "customer service", "support specialist", "chat support", "email support", "data entry", "operations assistant", "project coordinator", "qa tester", "software tester", "manual tester", "transcriptionist", "transcription", "appointment setter", "lead generation", "research assistant", "technical support", "project manager", "project management", "account manager", "account management", "customer success", "client success", "recruiter", "recruiting", "talent acquisition", "human resources", "hr coordinator", "sales representative", "sales manager", "business development", "lead generation", "marketing manager", "digital marketing", "seo specialist", "operations manager", "operations coordinator", "product manager", "product operations", "software engineer", "software developer", "frontend developer", "backend developer", "data analyst", "business analyst", "financial analyst", "accountant", "bookkeeper", "it support", "technical support", "دستیار مجازی", "پشتیبانی مشتری", "پشتیبانی آنلاین", "ورود اطلاعات", "دستیار اداری", "هماهنگ‌کننده پروژه", "تست نرم‌افزار", "تست دستی نرم‌افزار", "رونویسی صوت", "تولید سرنخ", "تحقیق آنلاین"],
  "ویدئو": ["video editor", "video editing", "video producer", "video loop", "3d animation", "3d animator", "short-form video", "promotional video", "promo video", "video campaign", "motion graphics", "motion designer", "ai video", "reels editor", "tiktok video", "تدوین ویدئو", "ادیت ویدئو", "ساخت ویدئو", "ساخت کلیپ", "کلیپ تبلیغاتی", "ویدئوی کوتاه", "ویدیو کوتاه", "موشن گرافیک"],
  "عکس و طراحی": ["graphic design", "graphic designer", "image editing", "photo editing", "product photography", "illustrator", "thumbnail design", "visual designer", "ai image", "ai art", "social media design", "banner design", "poster design", "sticker design", "sticker", "avatar design", "logo design", "illustration", "طراحی گرافیک", "طراحی بنر", "طراحی پوستر", "طراحی کاور", "ویرایش عکس", "ادیت عکس", "عکاسی محصول", "تصویرسازی"],
  "نوشتن و مقاله": ["article writing", "write an article", "write articles", "article writer", "content writer", "content writing", "blog writing", "copywriting", "technical writing", "seo writing", "proofreading", "editing", "translation", "research writing", "نویسندگی", "مقاله نویسی", "مقاله‌نویسی", "تولید محتوا", "کپی رایتینگ", "ترجمه", "ویراستاری", "نگارش مقاله"],
  "تولید آهنگ با هوش مصنوعی": ["music production", "song production", "ai music", "music composition", "soundtrack", "jingle", "audio production", "songwriting", "music generation", "تولید موسیقی", "ساخت آهنگ", "آهنگسازی", "ساخت موسیقی", "موسیقی تبلیغاتی", "تولید صوت"],
  "رأی‌گیری و داوری موسیقی": ["music voting", "song voting", "music judging", "song judging", "music rating panel", "audio evaluation", "track evaluation", "judge music contest", "داوری موسیقی", "ارزیابی موسیقی", "امتیازدهی آهنگ", "رأی‌گیری موسیقی", "داوری آهنگ"],
  "نظرسنجی و تحقیقات بازار": ["paid survey", "market research", "user research", "research study", "survey respondent", "focus group", "product research", "participant study", "نظرسنجی پولی", "نظرسنجی با درآمد", "تحقیقات بازار", "تحقیق کاربری", "گروه کانونی", "شرکت در نظرسنجی"],
  "میکروتسک و ارزیابی وب": ["microtask", "website testing", "usability testing", "data labeling", "data annotation", "content evaluation", "ai evaluation", "web research task", "تست وبسایت", "تست وب‌سایت", "آزمایش کاربردپذیری", "برچسب گذاری داده", "برچسب‌گذاری داده", "ارزیابی محتوا", "میکروتسک", "تسک مرورگری"],
  "تبلیغات، تماشای ویدئو و گوش دادن به موسیقی": ["paid to watch ads", "watch ads for money", "ad viewing rewards", "paid ad viewing", "watch videos for rewards", "paid video tasks", "video rewards", "paid to listen to music", "music listening rewards", "listen to music and earn", "paid music listening", "PTC ads", "paid to click", "reward videos", "تماشای تبلیغات", "تماشای آگهی", "تماشای ویدئو با درآمد", "تماشای ویدیو با درآمد", "گوش دادن به موسیقی با درآمد", "شنیدن موسیقی با پاداش", "کلیک تبلیغاتی پولی"],
  "امنیت سایبری و باگ‌بانتی": ["bug bounty", "crypto bug bounty", "cybersecurity", "cyber security", "application security", "product security", "security software engineer", "security engineer", "security analyst", "penetration tester", "vulnerability researcher", "web3 security", "blockchain security", "smart contract audit", "smart contract security", "solidity audit", "defi security", "wallet security", "vulnerability disclosure", "security researcher", "penetration testing bounty", "باگ‌بانتی", "باگ بانتی", "امنیت قرارداد هوشمند", "ممیزی قرارداد هوشمند", "امنیت بلاکچین", "امنیت کیف پول", "آسیب‌پذیری وب۳"],
  "وظایف شبکه‌های اجتماعی و کامیونیتی": ["social media tasks", "follow and join task", "follow instagram", "follow instagram account", "like instagram post", "like a post", "paid like", "paid likes", "comment on post", "comment on a youtube post", "comment on youtube post", "paid comment", "comment task", "subscribe youtube", "subscribe to a channel", "paid subscribe", "subscribe channel", "join telegram", "join telegram channel", "join discord", "join discord server", "share a post", "repost", "social engagement task", "community engagement", "ambassador program", "brand ambassador", "marketing bounty", "creator campaign", "share a post", "repost campaign", "ugc campaign", "paid social media promotion", "content promotion bounty", "community moderator", "تسک شبکه اجتماعی", "وظایف شبکه اجتماعی", "لایک", "پسندیدن پست", "کامنت", "نظر گذاشتن", "سابسکرایب", "اشتراک کانال", "بازنشر", "اشتراک‌گذاری پست", "عضویت در تلگرام", "عضویت در دیسکورد", "دنبال کردن صفحه", "کمپین سفیر برند", "مدیریت کامیونیتی", "تولید محتوای تبلیغاتی"]
};

const NON_CREATIVE_EXCLUSIONS = [
  /\b(?:restaurant|food|table)\s+ordering\s+(?:platform|system|app)\s+development\b/i,
  /\b(?:crm|customer relationship management)\s+(?:saas\s+)?platform\s+development\b/i,
  /\b(?:saas|software|web application|backend|frontend|full[- ]stack)\s+(?:platform|application|system|development)\b/i,
  /\b(?:software engineer|software developer|backend developer|frontend developer|full[- ]stack developer|programmer|programming task|api development)\b/i,
  /\b(?:update|develop|build|maintain)\s+(?:a\s+)?wordpress\s+(?:site|website)\b|\bwordpress\s+(?:site|website)\s+(?:update|development|build|maintenance)\b/i,
  /\b(?:seller|client|customer)\s+outreach\b|\bappointment setter\b|\bsales assistant\b|\bsales representative\b|\blead generation\b/i,
  /\b(?:foia|legal filing|court filing|legal research|submit.{0,30}legal request)\b/i,
  /\b(?:licensed|certified)\s+(?:civil|structural|mechanical|electrical)\s+engineer\b/i
];

export function inferOpportunityStream(value = "") {
  const text = String(value).toLowerCase();
  const securityTerms = STREAM_TERMS["امنیت سایبری و باگ‌بانتی"];
  if (securityTerms.some((term) => text.includes(term))) return "امنیت سایبری و باگ‌بانتی";
  if (NON_CREATIVE_EXCLUSIONS.some((pattern) => pattern.test(text))) return null;
  for (const [stream, terms] of Object.entries(STREAM_TERMS)) {
    if (stream === "امنیت سایبری و باگ‌بانتی") continue;
    if (terms.some((term) => text.includes(term))) return stream;
  }
  return null;
}

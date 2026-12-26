"use client";

import { useCallback, useEffect, useState } from "react";
import Menu3DIcon from "./components/menu-3d-icon";
import AccountConnections from "./components/account-connections";
import ProfileEditor from "./components/profile-editor";
import SocialAccountConnections from "./components/social-account-connections";
import WindsorSocialBridge from "./components/windsor-social-bridge";
import SocialTaskPermissions from "./components/social-task-permissions";
import CloudWorkspaceSync from "./components/cloud-workspace-sync";
import OpportunityDiscovery from "./components/opportunity-discovery";
import OpportunityBatchReview from "./components/opportunity-batch-review";
import CreativeProducer from "./components/creative-producer";
import QualityReviewer from "./components/quality-reviewer";
import DeliveryAssistant from "./components/delivery-assistant";
import EarningsAuditor from "./components/earnings-auditor";
import OrchestrationManager from "./components/orchestration-manager";
import AssistantPipeline from "./components/assistant-pipeline";
import KycPaymentIntelligence from "./components/kyc-payment-intelligence";
import PlatformReviewCatalog from "./components/platform-review-catalog";
import RegistrationActionCenter from "./components/registration-action-center";
import HumanVerificationCenter from "./components/human-verification-center";
import { mapAssistantRunToOpportunity } from "../lib/assistant-opportunity-map.mjs";

const OPPORTUNITY_WORKFLOW_PAUSED = true;

const workflow = [
  { number: "۰۱", title: "کشف فرصت‌ها", detail: "جست‌وجو و افزودن فرصت جدید تا تکمیل اپلیکیشن متوقف است؛ داده‌های ذخیره‌شده حفظ می‌شوند.", state: "متوقف موقت" },
  { number: "۰۲", title: "غربالگری و تطبیق شرایط", detail: "ارزیابی، فیلتر دسته‌ای و بررسی پلتفرم‌ها تا اطلاع بعدی اجرا نمی‌شود.", state: "متوقف موقت" },
  { number: "۰۳", title: "تولید محتوای خلاق", detail: "تکمیل ابزارها، اتصال امن ارائه‌دهندگان و آزمون زیرساخت تولید محتوا", state: "در حال تکمیل زیرساخت" },
  { number: "۰۴", title: "کنترل کیفیت", detail: "آزمون فنی اپ، امنیت، مالکیت فایل‌ها و کنترل کیفیت خروجی‌ها", state: "در حال تکمیل زیرساخت" },
  { number: "۰۵", title: "تحویل و درآمد", detail: "قابلیت‌های تحویل و ثبت درآمد حفظ می‌شوند؛ اقدام واقعی تا تکمیل اپ متوقف است", state: "غیرفعال تا اطلاع بعدی" }
];

const tools = [
  { name: "Dreamina", note: "ساخت تصویر و ویدئو از طریق وب‌سایت مستقل؛ سهمیه، مدل‌های قابل استفاده، دسترسی منطقه‌ای و حقوق تجاری باید داخل حساب و برای همان قابلیت بررسی شود.", status: "ابزار خارجی · اتصال API به اپ تأیید نشده", mark: "DREAMINA", url: "https://dreamina.capcut.com/" },
  { name: "Krea", note: "کاتالوگ API عمومی برای تصویر، ویدئو و صدا دارد؛ اما پیش‌آزمون بدون هزینه برای مدل‌های نمونه تصویر Nano Banana 2، ویدئوی Kling 4 و صدای ElevenLabs TTS در فضای کاری متصل، هر سه نیاز به پلن Basic را برگرداند. اتصال به این اپ نیز برقرار نیست و به کلید API سمت سرور، کنترل اعتبار/هزینه، آپلود امن و ثبت نتیجه نیاز دارد.", status: "API موجود · مدل‌های نمونه نیازمند Basic؛ اتصال اپ برقرار نیست", mark: "KREA", url: "https://www.krea.ai/" },
  { name: "Runway", note: "اتصال فضای کاری Runway در ابزارهای ChatGPT فعال است و مدل‌های تصویر در دسترس‌اند؛ در بررسی فعلی مدل تولید ویدئو برای این فضای کاری موجود نبود. این اتصال ChatGPT به معنی اتصال Runway به خود اپ نیست.", status: "ابزار خارجی · تصویر در فضای ChatGPT؛ ویدئو فعلاً در دسترس نیست", mark: "RUNWAY", url: "https://runwayml.com/" },
  { name: "Canva", note: "طراحی پوستر، تبلیغات، تصاویر محصول و محتوای شبکه‌های اجتماعی؛ امکانات و مجوزهای خروجی به طرح و دارایی انتخابی وابسته‌اند.", status: "ابزار خارجی · اتصال حساب/API داخل اپ فعال نیست", mark: "CANVA", url: "https://www.canva.com/" },
  { name: "CapCut", note: "تدوین ویدئو، زیرنویس و صداگذاری؛ برخی قابلیت‌ها و دارایی‌ها پولی یا منطقه‌ای هستند.", status: "ابزار خارجی · مسیر تدوین و خروجی نهایی هنوز یکپارچه نشده", mark: "CAPCUT", url: "https://www.capcut.com/" },
  { name: "ChatGPT", note: "کمک در ایده‌پردازی، نوشتن پرامپت، طراحی بریف، کنترل کیفیت و آماده‌سازی اصلاحات.", status: "دستیار متنی و بازبینی · تولید رسانه در اپ جداگانه و مشروط به تأیید", mark: "CHATGPT", url: "https://chatgpt.com/" },
  { name: "ComfyUI + Wan", note: "مسیر متن‌باز برای تولید ویدئو؛ نرم‌افزار و مدل می‌توانند رایگان باشند، اما اجرای مدل به GPU و حافظه کافی نیاز دارد و GPU ابری ممکن است پولی باشد. اتصال ابری/محلی به اپ هنوز برقرار نیست.", status: "متن‌باز · نیازمند میزبان GPU و اتصال امن", mark: "WAN / OPEN", url: "https://github.com/comfyanonymous/ComfyUI" },
  { name: "ElevenLabs", note: "API و ابزارهای متصل برای گفتار، گویندگی، رونویسی، موسیقی و افکت صوتی وجود دارند؛ اتصال API به اپ و ذخیره امن کلید/خروجی هنوز راه‌اندازی و آزمون نشده است.", status: "API قابل پیاده‌سازی · نیازمند کلید و آزمون یکپارچه", mark: "ELEVENLABS", url: "https://elevenlabs.io/" },
  { name: "Adobe Express", note: "طراحی پوستر، بنر و محتوای شبکه‌های اجتماعی. در نسخه فعلی از طریق وب‌سایت مستقل باز می‌شود و اتصال حساب/API داخل اپ فعال نیست.", status: "ابزار خارجی · اتصال مستقیم فعال نیست", mark: "ADOBE", url: "https://www.adobe.com/express/" }
];

type Opportunity = { id: string; title: string; platform: string; pay: string; status: string; stream?: string; country?: string; payout?: string; payoutProvider?: string; withdrawalRoute?: string; network?: string; minimum?: string; fee?: string; kyc?: string; proofUrl?: string; deposit?: string; countryCheck?: string; paymentAsset?: string; phoneVerification?: string; citizenshipAcceptance?: string; evidenceByField?: Record<string, string>; triageStatus?: "ineligible" | "review_required" | "ready_for_user_approval"; missingEvidence?: string[]; decision?: string; score?: number; writingType?: string; contentLanguage?: string; wordCount?: string; deadline?: string; seoRequired?: string; commercialRights?: string };
type Delivery = { id: string; title: string; client: string; due: string; status: string };
const UNVERIFIED_OPPORTUNITY_VALUES = new Set(["", "نامشخص", "هنوز بررسی نشده", "بررسی نشده", "نامعلوم", "نیازمند بررسی", "نامشخص · نیازمند بررسی", "روش پرداخت و مسیر برداشت هنوز تأیید نشده", "روش پرداخت و مسیر برداشت هنوز برای این حساب تأیید نشده"]);
function isUnverifiedOpportunityValue(value: unknown): boolean {
  return value == null || (typeof value === "string" && UNVERIFIED_OPPORTUNITY_VALUES.has(value.trim()));
}

function upsertDiscoveredOpportunity(current: Opportunity[], incoming: Opportunity): Opportunity[] {
  const existingIndex = current.findIndex(item =>
    item.id === incoming.id || Boolean(item.proofUrl && incoming.proofUrl && item.proofUrl === incoming.proofUrl)
  );
  if (existingIndex < 0) return [{ ...incoming }, ...current];
  return current.map((item, index) => {
    if (index !== existingIndex) return item;
    const merged = { ...item } as Opportunity;
    for (const [key, value] of Object.entries(incoming)) {
      if (key === "evidenceByField" || key === "missingEvidence" || key === "decision") continue;
      if (isUnverifiedOpportunityValue((item as unknown as Record<string, unknown>)[key]) && !isUnverifiedOpportunityValue(value)) {
        (merged as unknown as Record<string, unknown>)[key] = value;
      }
    }
    merged.evidenceByField = { ...(incoming.evidenceByField || {}), ...(item.evidenceByField || {}) };
    if (incoming.missingEvidence && (!item.missingEvidence || incoming.missingEvidence.length < item.missingEvidence.length)) {
      merged.missingEvidence = incoming.missingEvidence;
    }
    if (incoming.decision) merged.decision = incoming.decision;
    return merged;
  });
}

type Income = { id: string; source: string; amount: number; currency: string; received: boolean; date: string };

type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  providers?: Eip1193Provider[];
  isMetaMask?: boolean;
  isOkxWallet?: boolean;
};

function getInjectedWalletProvider(): Eip1193Provider | null {
  const walletWindow = window as Window & { ethereum?: Eip1193Provider; okxwallet?: Eip1193Provider };
  const ethereum = walletWindow.ethereum;
  const candidates = [walletWindow.okxwallet, ...(ethereum?.providers || []), ethereum].filter(
    (provider): provider is Eip1193Provider => Boolean(provider)
  );
  return candidates.find(provider => provider.isOkxWallet) ||
    candidates.find(provider => provider.isMetaMask) ||
    candidates[0] ||
    null;
}

function describeEvmNetwork(chainId: string): string {
  const networks: Record<string, string> = {
    "0x1": "Ethereum Mainnet",
    "0x38": "BNB Smart Chain",
    "0x89": "Polygon",
    "0xa4b1": "Arbitrum One",
    "0xa": "Optimism",
    "0x2105": "Base",
    "0xa86a": "Avalanche C-Chain"
  };
  return networks[chainId.toLowerCase()] || `EVM chain ${chainId}`;
}

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

const DEFAULT_WALLET_ADDRESS = "";
const LEGACY_PLACEHOLDER_WALLET_ADDRESS = "0x9f53b26aec605212f239c33e1017c5d2d188eb4c";
const ROLLERCOIN_REVIEW_OPPORTUNITY: Opportunity = {
  id: "rollercoin-review-2026",
  title: "بررسی بازی رایگان و امکان برداشت در RollerCoin",
  platform: "RollerCoin",
  pay: "پاداش متغیر بازی؛ درآمد یا برداشت تضمین‌شده نیست",
  status: "نیازمند بررسی",
  stream: "بازی مرورگری / پاداش رمزارزی",
  country: "ایران در محدودیت استفاده/بازیکنان پلتفرم ذکر شده است؛ کاربر اکنون ارمنستان است اما قبلاً محدودیت IP گزارش کرده. کشور محل استفاده، IP و تابعیت باید جدا بررسی شوند.",
  payout: "برداشت رمزارز به کیف پول خارجی فقط برای دارایی‌هایی که گزینه Withdraw فعال دارند",
  payoutProvider: "کیف پول خارجی؛ دارایی و شبکه وابسته به گزینه فعال حساب",
  withdrawalRoute: "Wallet → Withdraw؛ پیش از هر اقدام حداقل و شبکه باید در حساب بررسی شود",
  network: "وابسته به دارایی انتخابی؛ حداقل رسمی BTC برابر 0.00085 BTC روی Bitcoin است",
  minimum: "برای BTC: 0.00085 BTC؛ سایر دارایی‌ها و شبکه‌ها نیازمند بررسی داخل حساب",
  fee: "کارمزد پلتفرم طبق FAQ صفر اعلام شده؛ کارمزد شبکه برقرار است",
  kyc: "شرایط حق درخواست مدرک هویتی دارد؛ پذیرش پاسپورت ایرانی صراحتاً مشخص نشده",
  proofUrl: "https://rollercoin.com/terms",
  deposit: "فقط بازی رایگان؛ خرید ماینر، پاس، بوست، سپرده یا پرداخت برای آزادسازی برداشت ممنوع",
  triageStatus: "review_required",
  missingEvidence: ["تأیید دسترسی رسمی از IP ارمنستان", "پذیرش پاسپورت ایرانی", "نمایش گزینه Withdraw در حساب", "حداقل و کارمزد دارایی/شبکه انتخابی", "تأیید مستقل TXID برای گزارش‌های پرداخت"],
  decision: "گزارش‌های کاربران از برداشت وجود دارد، اما TXID مستقل در بررسی فعلی تأیید نشده است. ایران در محدودیت کشورِ استفاده آمده، نه رد صریح پاسپورت ایرانی. هیچ VPN یا دورزدن محدودیت انجام نشود. بررسی کامل: docs/platform-reviews/rollercoin.md."
};

const CAPSGAME_REVIEW_OPPORTUNITY: Opportunity = {
  id: "capsgame-creator-bounty-2026",
  title: "بررسی بازی CapsGame و ساخت ویدئوی کوتاه",
  platform: "Superteam Earn · CapsGame",
  pay: "مجموع 500 USDC برای 5 برنده: 200، 125، 75، 50 و 50 USDC؛ جایزه تضمینی نیست",
  status: "نیازمند بررسی",
  stream: "ویدئوی UGC / نقد بازی / گیم‌پلی",
  country: "جایزه در Superteam Earn به‌صورت Global درج شده است. شرایط بازی CapsGame استفاده افراد مشمول تحریم و افراد حاضر/مقیم در قلمروهای مشمول تحریم جامع را منع می‌کند؛ حضور فعلی در ارمنستان و تابعیت ایرانی باید جداگانه با قوانین قابل‌اعمال و فهرست‌های تحریم بررسی شود. پذیرش حساب تأیید نشده است.",
  payout: "جایزه رقابت برای برندگان USDC است؛ شبکه پرداخت، KYC جایزه و حداقل برداشت در آگهی مشخص نشده. موجودی درون‌بازی جداست و طبق شرایط بازی به TON یا SOL مربوط می‌شود.",
  payoutProvider: "جایزه از مسیر Superteam Earn و اسپانسر CapsGame؛ قرارداد و روش پرداخت نهایی باید پیش از تولید بررسی شود",
  withdrawalRoute: "پس از انتخاب به‌عنوان برنده و تأیید اسپانسر؛ آدرس و شبکه مقصد هنوز مشخص نیست",
  network: "شبکه جایزه USDC در آگهی مشخص نشده؛ موجودی و برداشت درون‌بازی CapsGame مربوط به TON یا SOL است و نباید با جایزه Superteam یکی فرض شود",
  minimum: "حداقل برداشت مشخص نشده؛ مبلغ جایزه وابسته به رتبه 50 تا 200 USDC",
  fee: "هزینه ورود یا سپرده در آگهی ذکر نشده؛ شرایط عمومی پلتفرم حق تعیین کارمزد خدمات را محفوظ می‌دارد",
  kyc: "شرایط CapsGame حداقل سن 18 سال و رعایت تحریم‌ها را الزامی می‌کند؛ برای top-up و withdrawal ممکن است بررسی‌های قانونی/ضدتقلب اعمال شود. KYC دریافت جایزه Superteam در آگهی مشخص نشده",
  proofUrl: "https://superteam.fun/earn/listing/publish-capsgame-review-for-solana-audience-video-or-x-thread/",
  deposit: "آگهی می‌گوید خرید یا مینت NFT لازم نیست؛ هیچ خرید، سپرده، پرداخت برای ورود یا خرید آیتم درون‌بازی انجام نشود",
  deadline: "14 دسامبر 2026؛ صفحه در 10 دسامبر حدود 3 روز و 19 ساعت زمان باقی‌مانده نشان می‌داد",
  contentLanguage: "ویدئو با روایت یا زیرنویس انگلیسی؛ ویدئو 45 تا 120 ثانیه",
  triageStatus: "review_required",
  missingEvidence: ["تأیید انطباق با شرط 18+ و تحریم‌های CapsGame و Superteam Earn", "تأیید قانونی بودن استفاده با حضور در ارمنستان و تابعیت ایرانی؛ بدون VPN یا اطلاعات اقامت نادرست", "تأیید KYC و مدارک لازم برای دریافت جایزه", "تأیید شبکه و حداقل پرداخت USDC", "تأیید اینکه بازی از مرورگر بدون خرید، top-up یا اتصال کیف پول قابل اجراست", "ساخت حساب از مسیر Telegram، ثبت شناسه بازیکن و لینک دعوت شخصی", "بررسی امکان انتشار عمومی ویدئو در یکی از شبکه‌های پذیرفته‌شده"],
  decision: "آگهی رسمی جهانی است و بازی در مرورگر قابل اجراست؛ حساب از مسیر Telegram ایجاد می‌شود و اتصال کیف پول در شرایط بازی اختیاری است. شرایط بازی حداقل سن 18 سال و رعایت تحریم‌ها را الزامی می‌کند. برای ورود به رقابت باید گیم‌پلی واقعی خود کاربر، تیم و حداقل یک نبرد نمایش داده شود؛ ویدئو باید 45 تا 120 ثانیه و دارای روایت یا زیرنویس انگلیسی باشد. پنج جایزه رقابتی‌اند و پرداخت تضمین نیست. خرید یا مینت NFT لازم نیست؛ هیچ top-up یا خرید درون‌بازی انجام نشود. از تعامل مصنوعی، تبلیغ پولی یا دورزدن محدودیت‌ها استفاده نشود."
};

const INITIAL_OPPORTUNITIES: Opportunity[] = [
  { id: "laborx-2026", title: "سفارش‌های فریلنسری نوشتن و طراحی با پرداخت رمزارزی", platform: "LaborX", pay: "مبلغ توافقی در قرارداد و سفارش", status: "نیازمند بررسی", stream: "نوشتن و مقاله / عکس و ویدئو", country: "پذیرش کشور محل اقامت و محدودیت‌های قانونی باید پیش از ثبت‌نام بررسی شود؛ ادعای جهانی بودن جای بررسی حساب را نمی‌گیرد", payout: "پرداخت رمزارزی از مسیر قرارداد و امانت‌داری پلتفرم؛ مقصد و شرایط برداشت داخل حساب تأیید شود", network: "Ethereum و BNB Chain؛ از جمله USDT و USDC", minimum: "در منبع رسمی بررسی‌شده مشخص نشده", fee: "۱۰٪ کارمزد فریلنسر برای هر سفارش؛ Premium برای نرخ پایه اجباری نیست", kyc: "در منبع رسمی بررسی‌شده مشخص نشده", proofUrl: "https://laborx.com/vacancies/crypto" },
  { id: "subnano-2026", title: "فروش مقاله و محتوای دیجیتال", platform: "Subnano", pay: "فروش تکی؛ درآمد فقط با خرید واقعی محتوا یا انعام", status: "نیازمند بررسی", stream: "نوشتن و مقاله / فایل و محتوای دیجیتال", country: "دسترسی و شرایط پذیرش کشور محل اقامت هنوز باید در زمان ساخت حساب بررسی شود", payout: "سهم سازنده پس از تأیید هر پرداخت به‌صورت خودکار ارسال می‌شود؛ موجودی برای برداشت تجمیع نمی‌شود", network: "Nano (XNO) یا USDC بومی روی Base", minimum: "حداقل موجودی/نوبت برداشت ندارد؛ فروش به‌ازای هر پرداخت", fee: "۷.۵٪ فروش Nano؛ ۱۵٪ فروش USDC", kyc: "ورود با ایمیل یا کیف پول؛ الزام KYC در FAQ مشخص نشده", proofUrl: "https://subnano.ai/faq" }
];


import { encryptBackupPayload, decryptBackupPayload } from "../lib/backup-crypto.mjs";


export default function Home() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [cloudSyncReady, setCloudSyncReady] = useState(false);
  const handleCloudSyncReady = useCallback(() => setCloudSyncReady(true), []);
  const handleCloudSyncPending = useCallback(() => setCloudSyncReady(false), []);
  const [todayLabel, setTodayLabel] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [profileName, setProfileName] = useState("ورود به حساب");
  const [profileEmail, setProfileEmail] = useState("");
  const profileInitials = profileName === "ورود به حساب" ? "AI" : profileName.trim().split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "AI";
  const [adminMode, setAdminMode] = useState(false);
  const [activeTab, setActiveTab] = useState<"home" | "opportunities" | "production" | "assistants" | "account">("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [income, setIncome] = useState<Income[]>([]);
  const [walletAddress, setWalletAddress] = useState(DEFAULT_WALLET_ADDRESS);
  const [walletNetwork, setWalletNetwork] = useState("شبکه را مطابق دارایی دیجیتال و پلتفرم وارد کن");
  const [walletNotice, setWalletNotice] = useState("");
  const [walletConnected, setWalletConnected] = useState(false);
  useEffect(() => {
    if (!menuOpen && !messagesOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMenuOpen(false); setMessagesOpen(false); }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen, messagesOpen]);

  useEffect(() => {
    const targets: Record<typeof activeTab, string | null> = {
      home: null,
      opportunities: "opportunities",
      production: "production",
      assistants: "assistants",
      account: "income-log",
    };
    const frame = window.requestAnimationFrame(() => {
      const target = targets[activeTab];
      if (target) document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
      else window.scrollTo({ top: 0, behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeTab]);

  const receivedByAsset = income.filter(item => item.received).reduce<Record<string, number>>((totals, item) => { const asset = item.currency.toUpperCase(); totals[asset] = (totals[asset] || 0) + item.amount; return totals; }, {});
  const receivedSummary = Object.entries(receivedByAsset).map(([asset, amount]) => `${amount.toFixed(4)} ${asset}`).join(" · ") || "هنوز دریافتی ثبت نشده";
  useEffect(() => {
    let active = true;
    fetch("/api/auth/status", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) return;
        const data = await response.json().catch(() => ({}));
        if (!active || data.connected !== true || !data.profile) return;
        const email = typeof data.profile.email === "string" ? data.profile.email : "";
        const name = typeof data.profile.name === "string" && data.profile.name.trim()
          ? data.profile.name.trim()
          : email.split("@")[0] || "حساب کاربری";
        setProfileName(name);
        setProfileEmail(email);
      })
      .catch(() => { /* keep a neutral profile label when no session is available */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/job-intelligence/status", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) return;
        const data = await response.json().catch(() => ({}));
        if (active && data.enabled === true) setIsOwner(true);
      })
      .catch(() => { /* keep the private module hidden if status cannot be verified */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    setTodayLabel(new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long", year: "numeric" }).format(new Date()));
    try {
      const saved = localStorage.getItem("creativeops-opportunities-v1");
      const seededMarker = localStorage.getItem("creativeops-initial-leads-seeded-v1");
      if (saved) {
        const existing = JSON.parse(saved) as Opportunity[];
        if (!seededMarker) {
          const existingIds = new Set(existing.map(item => item.id));
          setOpportunities([...existing, ...INITIAL_OPPORTUNITIES.filter(item => !existingIds.has(item.id))]);
          localStorage.setItem("creativeops-initial-leads-seeded-v1", "1");
        } else {
          setOpportunities(existing);
        }
      } else {
        setOpportunities(INITIAL_OPPORTUNITIES);
        localStorage.setItem("creativeops-initial-leads-seeded-v1", "1");
      }
      const savedDeliveries = localStorage.getItem("creativeops-deliveries-v1");
      if (savedDeliveries) setDeliveries(JSON.parse(savedDeliveries) as Delivery[]);
      const savedIncome = localStorage.getItem("creativeops-income-v1");
      if (savedIncome) setIncome(JSON.parse(savedIncome) as Income[]);
    } catch { /* ignore invalid local data */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (OPPORTUNITY_WORKFLOW_PAUSED || !loaded || !cloudSyncReady) return;
    try {
      const marker = "creativeops-rollercoin-review-seeded-v1";
      if (localStorage.getItem(marker) === "1") return;
      setOpportunities(current => current.some(item =>
        item.id === ROLLERCOIN_REVIEW_OPPORTUNITY.id || item.platform.trim().toLowerCase() === "rollercoin"
      ) ? current : [ROLLERCOIN_REVIEW_OPPORTUNITY, ...current]);
      localStorage.setItem(marker, "1");
    } catch {
      // Keep the workspace usable if local storage is unavailable.
    }
  }, [loaded, cloudSyncReady]);

  useEffect(() => {
    if (OPPORTUNITY_WORKFLOW_PAUSED || !loaded || !cloudSyncReady) return;
    try {
      const marker = "creativeops-capsgame-review-seeded-v1";
      if (localStorage.getItem(marker) === "1") return;
      setOpportunities(current => current.some(item =>
        item.id === CAPSGAME_REVIEW_OPPORTUNITY.id || item.proofUrl === CAPSGAME_REVIEW_OPPORTUNITY.proofUrl
      ) ? current : [CAPSGAME_REVIEW_OPPORTUNITY, ...current]);
      localStorage.setItem(marker, "1");
    } catch {
      // Keep the workspace usable if local storage is unavailable.
    }
  }, [loaded, cloudSyncReady]);

  useEffect(() => {
    if (OPPORTUNITY_WORKFLOW_PAUSED || !loaded || !isOwner || !cloudSyncReady) return;
    let active = true;
    let busy = false;
    async function refreshAssistantOpportunities() {
      if (busy) return;
      busy = true;
      try {
        const response = await fetch("/api/assistants/run", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json().catch(() => ({}));
        if (!active || !Array.isArray(data.runs)) return;
        const discovered: Opportunity[] = [];
        for (const run of data.runs as unknown[]) {
          const item = mapAssistantRunToOpportunity(run) as Opportunity | null;
          if (item) discovered.push(item);
        }
        if (discovered.length > 0) {
          setOpportunities(current => {
            let next: Opportunity[] = current;
            for (const item of discovered) next = upsertDiscoveredOpportunity(next, item);
            return JSON.stringify(next) === JSON.stringify(current) ? current : next;
          });
        }
      } catch {
        // Keep the current workspace intact if the private assistant queue is temporarily unavailable.
      } finally {
        busy = false;
      }
    }
    void refreshAssistantOpportunities();
    const timer = window.setInterval(() => { void refreshAssistantOpportunities(); }, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loaded, isOwner, cloudSyncReady]);
  useEffect(() => {
    if (loaded) { localStorage.setItem("creativeops-opportunities-v1", JSON.stringify(opportunities)); window.dispatchEvent(new Event("creativeops-workspace-changed")); }
  }, [opportunities, loaded]);
  useEffect(() => { if (loaded) { localStorage.setItem("creativeops-deliveries-v1", JSON.stringify(deliveries)); localStorage.setItem("creativeops-income-v1", JSON.stringify(income)); window.dispatchEvent(new Event("creativeops-workspace-changed")); } }, [deliveries, income, loaded]);
  useEffect(() => {
    if (!loaded) return;
    const savedWallet = localStorage.getItem("creativeops-wallet-v1");
    if (savedWallet) {
      try {
        const parsed = JSON.parse(savedWallet) as { address?: unknown; network?: unknown };
        const storedAddress = typeof parsed.address === "string" ? parsed.address : "";
        if (storedAddress === LEGACY_PLACEHOLDER_WALLET_ADDRESS) {
          setWalletAddress("");
          localStorage.setItem("creativeops-wallet-v1", JSON.stringify({ address: "", network: typeof parsed.network === "string" ? parsed.network : "شبکه را مطابق توکن و پلتفرم وارد کن" }));
        } else {
          setWalletAddress(storedAddress);
        }
        if (typeof parsed.network === "string") setWalletNetwork(parsed.network);
      } catch { /* ignore invalid wallet data */ }
    } else {
      localStorage.setItem("creativeops-wallet-v1", JSON.stringify({ address: DEFAULT_WALLET_ADDRESS, network: "شبکه را مطابق توکن و پلتفرم وارد کن" }));
    }
  }, [loaded]);
  useEffect(() => {
    if (!loaded || !walletAddress) return;
    const provider = getInjectedWalletProvider();
    if (!provider) { setWalletConnected(false); return; }
    let active = true;
    void provider.request({ method: "eth_accounts" }).then((result) => {
      if (!active) return;
      const accounts = Array.isArray(result) ? result : [];
      setWalletConnected(accounts.some(account => typeof account === "string" && account.toLowerCase() === walletAddress.toLowerCase()));
    }).catch(() => { if (active) setWalletConnected(false); });
    return () => { active = false; };
  }, [loaded, walletAddress]);

  async function connectWallet() {
    const provider = getInjectedWalletProvider();
    if (!provider) {
      setWalletConnected(false);
      setWalletNotice("کیف پولی در این مرورگر شناسایی نشد. برنامه را از داخل مرورگر DApp متامسک یا OKX باز کن و دوباره اتصال را بزن. هیچ عبارت بازیابی یا کلید خصوصی لازم نیست.");
      return;
    }
    try {
      const result = await provider.request({ method: "eth_requestAccounts" });
      const accounts = Array.isArray(result) ? result : [];
      const address = typeof accounts[0] === "string" ? accounts[0] : "";
      if (!/^0x[a-fA-F0-9]{40}$/.test(address)) throw new Error("کیف پول آدرس عمومی معتبر برنگرداند.");
      const chainIdResult = await provider.request({ method: "eth_chainId" });
      const chainId = typeof chainIdResult === "string" ? chainIdResult : "unknown";
      const network = describeEvmNetwork(chainId);
      localStorage.setItem("creativeops-wallet-v1", JSON.stringify({ address, network }));
      setWalletAddress(address);
      setWalletNetwork(network);
      setWalletConnected(true);
      setWalletNotice("کیف پول متصل شد. فقط آدرس عمومی و شبکه ذخیره شدند؛ هیچ تراکنش یا امضایی انجام نشد.");
      window.dispatchEvent(new Event("creativeops-workspace-changed"));
    } catch (error) {
      setWalletConnected(false);
      setWalletNotice(error instanceof Error ? error.message : "اتصال کیف پول انجام نشد.");
    }
  }

  function saveWallet(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = walletAddress.trim();
    if (address && /\\s/.test(address)) {
      setWalletNotice("آدرس کیف پول نباید فاصله یا خط جدید داشته باشد.");
      return;
    }
    localStorage.setItem("creativeops-wallet-v1", JSON.stringify({ address, network: walletNetwork }));
    window.dispatchEvent(new Event("creativeops-workspace-changed"));
    setWalletAddress(address);
    setWalletConnected(false);
    setWalletNotice(address ? "آدرس عمومی در همین مرورگر ذخیره شد. این کار به معنی تأیید AML یا انجام تراکنش نیست." : "آدرس کیف پول از این دستگاه پاک شد.");
  }
    async function copyWallet() {
    if (!walletAddress) return;
    try {
      await navigator.clipboard.writeText(walletAddress);
      setWalletNotice("آدرس کیف پول کپی شد.");
    } catch {
      setWalletNotice("کپی خودکار در این مرورگر در دسترس نیست؛ آدرس را دستی انتخاب و کپی کن.");
    }
  }
  function addDelivery(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const title = String(form.get("deliveryTitle") || "").trim(); if (!title) return;
    setDeliveries(rows => [{ id: crypto.randomUUID(), title, client: String(form.get("client") || "نامشخص"), due: String(form.get("due") || ""), status: "در حال آماده‌سازی" }, ...rows]); event.currentTarget.reset();
  }
  function addIncome(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const source = String(form.get("incomeSource") || "").trim(); const amount = Number(form.get("amount")); const currency = String(form.get("currency") || "").trim().toUpperCase(); if (!source || !Number.isFinite(amount) || amount <= 0 || !/^[A-Z0-9._-]{2,20}$/.test(currency)) return;
    setIncome(rows => [{ id: crypto.randomUUID(), source, amount, currency, received: form.get("received") === "on", date: new Date().toISOString().slice(0,10) }, ...rows]); event.currentTarget.reset();
  }
  function addOpportunity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (OPPORTUNITY_WORKFLOW_PAUSED) return;
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") || "").trim();
    if (!title) return;
    const payout = String(form.get("payout") || "نامشخص");
    setOpportunities(current => [{ id: crypto.randomUUID(), title, platform: String(form.get("platform") || "نامشخص"), pay: String(form.get("pay") || "نامشخص"), status: "نیازمند بررسی", stream: String(form.get("stream") || "نامشخص"), country: String(form.get("country") || "نامشخص"), payout, payoutProvider: String(form.get("payoutProvider") || "نامشخص"), withdrawalRoute: String(form.get("withdrawalRoute") || "نامشخص"), network: String(form.get("network") || "نامشخص"), minimum: String(form.get("minimum") || "نامشخص"), fee: String(form.get("fee") || "نامشخص"), kyc: String(form.get("kyc") || "نامشخص"), proofUrl: String(form.get("proofUrl") || "").trim() }, ...current]);
    event.currentTarget.reset();
  }
  function updateStatus(id: string, status: string) {
    if (OPPORTUNITY_WORKFLOW_PAUSED) return;
    setOpportunities(current => current.map(item => item.id === id ? { ...item, status } : item));
  }
  function removeOpportunity(id: string) {
    if (OPPORTUNITY_WORKFLOW_PAUSED) return;
    setOpportunities(current => current.filter(item => item.id !== id));
  }

  const [backupNotice, setBackupNotice] = useState("");
  const [backupPassword, setBackupPassword] = useState("");
  const [backupPasswordConfirm, setBackupPasswordConfirm] = useState("");
  const [importPassword, setImportPassword] = useState("");
  const [hasPreImportBackup, setHasPreImportBackup] = useState(false);
  useEffect(() => {
    setHasPreImportBackup(Boolean(localStorage.getItem("creativeops-pre-import-backup-v1")));
  }, []);

  async function exportBackup() {
    if (backupPassword.length < 12 || backupPassword !== backupPasswordConfirm) {
      setBackupNotice("برای پشتیبان رمزگذاری‌شده، رمز حداقل ۱۲ کاراکتری وارد کن و تکرارش را دقیقاً یکسان بنویس.");
      return;
    }
    try {
      const backup = {
        app: "AI Creative Earnings",
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        opportunities,
        assistantRuns: readStoredJson<unknown[]>("creativeops-assistant-runs-v1", []),
        deliveries,
        income,
        earningsAudit: readStoredJson<unknown[]>("creativeops-earnings-audit-v1", []),
        wallet: { address: walletAddress, network: walletNetwork },
        kycRecords: readStoredJson<unknown[]>("creativeops-kyc-intelligence-v1", []),
        kycResidence: localStorage.getItem("creativeops-kyc-residence-v2") || "AM",
        kycCitizenship: localStorage.getItem("creativeops-kyc-citizenship-v1") || "IR",
        kycBankCountry: localStorage.getItem("creativeops-kyc-bank-country-v1") || "AM",
        socialTaskPreferences: readStoredJson("creativeops-social-task-preferences-v1", { platforms: [], actions: [], allowProofPreparation: true, allowProofSubmission: false })
      };
      const encrypted = await encryptBackupPayload(backup, backupPassword);
      const blob = new Blob([encrypted], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ai-creative-earnings-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupPassword("");
      setBackupPasswordConfirm("");
      setBackupNotice("فایل پشتیبان با AES-256-GCM رمزگذاری شد. رمز را جدا از فایل نگه دار؛ بازیابی بدون آن ممکن نیست.");
    } catch {
      setBackupNotice("رمزگذاری در این مرورگر ممکن نشد. از HTTPS یا localhost استفاده کن؛ فایل بدون رمز ساخته نشد.");
    }
  }

  function downloadPreImportBackup() {
    const raw = localStorage.getItem("creativeops-pre-import-backup-v1");
    if (!raw) return;
    const blob = new Blob([raw], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ai-creative-earnings-before-import-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsedFile: unknown = JSON.parse(raw);
      if (!parsedFile || typeof parsedFile !== "object" || Array.isArray(parsedFile)) throw new Error("invalid");
      const envelope = parsedFile as Record<string, unknown>;
      let parsed: unknown;
      if (envelope.format === "ai-creative-earnings-backup" && envelope.version === 2) {
        if (!importPassword) {
          setBackupNotice("رمز فایل پشتیبان را وارد کن.");
          return;
        }
        parsed = await decryptBackupPayload(envelope, importPassword);
      } else {
        if (!window.confirm("این فایل قدیمی و بدون رمزگذاری است. فقط اگر منبع فایل را می‌شناسی ادامه بده. اطلاعات حساس آن ممکن است قابل خواندن باشد. ادامه می‌دهی؟")) return;
        parsed = parsedFile;
      }

      if (!parsed || typeof parsed !== "object") throw new Error("invalid");
      const data = parsed as { app?: unknown; schemaVersion?: unknown; opportunities?: unknown; assistantRuns?: unknown; deliveries?: unknown; income?: unknown; earningsAudit?: unknown; wallet?: unknown; kycRecords?: unknown; kycResidence?: unknown; kycCitizenship?: unknown; kycBankCountry?: unknown; socialTaskPreferences?: unknown };
      const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
      const validOpportunities = Array.isArray(data.opportunities) && data.opportunities.every(item => isRecord(item) && typeof item.id === "string" && typeof item.title === "string" && typeof item.status === "string");
      const validAssistantRuns = data.assistantRuns === undefined || (Array.isArray(data.assistantRuns) && data.assistantRuns.length <= 20 && data.assistantRuns.every(item => isRecord(item) && item.ok === true && Array.isArray(item.stages) && JSON.stringify(item).length <= 500000));
      const validDeliveries = Array.isArray(data.deliveries) && data.deliveries.every(item => isRecord(item) && typeof item.id === "string" && typeof item.title === "string" && typeof item.status === "string");
      const validIncome = Array.isArray(data.income) && data.income.every(item => isRecord(item) && typeof item.id === "string" && typeof item.source === "string" && typeof item.amount === "number" && Number.isFinite(item.amount) && typeof item.received === "boolean");
      const validEarningsAudit = data.earningsAudit === undefined || (Array.isArray(data.earningsAudit) && data.earningsAudit.length <= 1000 && data.earningsAudit.every(item => isRecord(item) && typeof item.source === "string" && item.source.length <= 500 && typeof item.currency === "string" && /^[A-Z0-9._-]{2,20}$/.test(item.currency) && typeof item.expectedAmount === "string" && typeof item.status === "string" && ["pending_payment", "review_required", "disputed", "refunded", "amount_mismatch", "received_reference_recorded", "received_unreferenced"].includes(item.status) && item.paymentVerification === "user_attested_only" && JSON.stringify(item).length <= 50000));
      const validWallet = data.wallet === undefined || (isRecord(data.wallet) && typeof data.wallet.address === "string" && data.wallet.address.length <= 256 && !/[\s\u0000-\u001F\u007F]/.test(data.wallet.address) && typeof data.wallet.network === "string");
      const validCountryCode = (value: unknown) => value === undefined || (typeof value === "string" && /^[A-Z]{2}$/.test(value));
      const validKycRecord = (value: unknown) => {
        if (!isRecord(value)) return false;
        const enumValue = (candidate: unknown, allowed: string[]) => typeof candidate === "string" && allowed.includes(candidate);
        const validCountryMap = (candidate: unknown) => candidate === undefined || (isRecord(candidate) && Object.entries(candidate).every(([code, status]) => /^[A-Z]{2}$/.test(code) && enumValue(status, ["accepted", "rejected", "unknown", "allowed", "blocked"])));
        return typeof value.id === "string" && value.id.length > 0 && value.id.length <= 120 &&
          typeof value.platform === "string" && value.platform.length > 0 && value.platform.length <= 160 &&
          typeof value.url === "string" && value.url.startsWith("https://") &&
          enumValue(value.kyc, ["none", "id", "address", "selfie", "unknown"]) &&
          enumValue(value.iranianPassport, ["accepted", "rejected", "unknown"]) &&
          validCountryMap(value.passportAcceptanceByCitizenship) && validCountryMap(value.countryAccessByResidence) &&
          enumValue(value.countryAccess, ["allowed", "blocked", "unknown"]) &&
          enumValue(value.payout, ["direct-crypto", "platform-wallet", "fiat", "unknown"]) &&
          enumValue(value.cost, ["free", "fee", "deposit", "unknown"]) &&
          ["asset", "network", "minimum", "fee", "evidenceUrl", "checkedAt"].every(key => typeof value[key] === "string");
      };
      const validKyc = (data.kycRecords === undefined || (Array.isArray(data.kycRecords) && data.kycRecords.length <= 500 && data.kycRecords.every(validKycRecord))) &&
        validCountryCode(data.kycResidence) && validCountryCode(data.kycCitizenship) && validCountryCode(data.kycBankCountry);
      const validSocial = data.socialTaskPreferences === undefined || (isRecord(data.socialTaskPreferences) &&
        Array.isArray(data.socialTaskPreferences.platforms) && data.socialTaskPreferences.platforms.length <= 10 && data.socialTaskPreferences.platforms.every(value => ["instagram", "youtube", "telegram", "discord", "x", "tiktok", "facebook", "linkedin", "reddit", "pinterest"].includes(String(value))) &&
        Array.isArray(data.socialTaskPreferences.actions) && data.socialTaskPreferences.actions.length <= 8 && data.socialTaskPreferences.actions.every(value => ["follow", "join", "like", "comment", "share", "publish", "community", "referral"].includes(String(value))) &&
        typeof data.socialTaskPreferences.allowProofPreparation === "boolean" && typeof data.socialTaskPreferences.allowProofSubmission === "boolean");
      if (data.app !== "AI Creative Earnings" || data.schemaVersion !== 1 || !validOpportunities || !validAssistantRuns || !validDeliveries || !validIncome || !validEarningsAudit || !validWallet || !validKyc || !validSocial) throw new Error("invalid");
      if (!window.confirm("اطلاعات فعلی جایگزین اطلاعات داخل فایل پشتیبان شود؟ قبل از ادامه، از داده‌های فعلی خروجی بگیر.")) {
        event.target.value = "";
        return;
      }
      const currentBackup = {
        app: "AI Creative Earnings",
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        backupReason: "automatic-before-import",
        opportunities,
        assistantRuns: readStoredJson<unknown[]>("creativeops-assistant-runs-v1", []),
        deliveries,
        income,
        earningsAudit: readStoredJson<unknown[]>("creativeops-earnings-audit-v1", []),
        wallet: { address: walletAddress, network: walletNetwork },
        kycRecords: readStoredJson<unknown[]>("creativeops-kyc-intelligence-v1", []),
        kycResidence: localStorage.getItem("creativeops-kyc-residence-v2") || "AM",
        kycCitizenship: localStorage.getItem("creativeops-kyc-citizenship-v1") || "IR",
        kycBankCountry: localStorage.getItem("creativeops-kyc-bank-country-v1") || "AM",
        socialTaskPreferences: readStoredJson("creativeops-social-task-preferences-v1", { platforms: [], actions: [], allowProofPreparation: true, allowProofSubmission: false })
      };
      let protectionPassword = importPassword || backupPassword;
      if (protectionPassword.length < 12) {
        const entered = window.prompt("برای رمزگذاری نسخه پشتیبان خودکار، یک رمز حداقل ۱۲ کاراکتری وارد کن. این رمز ذخیره نمی‌شود.");
        if (!entered || entered.length < 12) throw new Error("backup-password-required");
        protectionPassword = entered;
      }
      const protectedCurrentBackup = await encryptBackupPayload(currentBackup, protectionPassword);
      localStorage.setItem("creativeops-pre-import-backup-v1", protectedCurrentBackup);
      setHasPreImportBackup(true);
      setOpportunities(data.opportunities as Opportunity[]);
      if (Array.isArray(data.assistantRuns)) {
        localStorage.setItem("creativeops-assistant-runs-v1", JSON.stringify(data.assistantRuns));
        const lastRun = data.assistantRuns[data.assistantRuns.length - 1];
        if (lastRun) localStorage.setItem("creativeops-last-assistant-pipeline-v1", JSON.stringify(lastRun));
      }
      setDeliveries(data.deliveries as Delivery[]);
      setIncome(data.income as Income[]);
      if (Array.isArray(data.earningsAudit)) localStorage.setItem("creativeops-earnings-audit-v1", JSON.stringify(data.earningsAudit));
      if (data.wallet && typeof data.wallet === "object" && "address" in data.wallet && "network" in data.wallet) {
        const restoredWallet = data.wallet as { address: string; network: string };
        setWalletAddress(restoredWallet.address);
        setWalletNetwork(restoredWallet.network);
        localStorage.setItem("creativeops-wallet-v1", JSON.stringify(restoredWallet));
      }
      // Older schema-v1 backups may not contain KYC review data. Preserve the current catalogue in that case.
      if (Array.isArray(data.kycRecords)) localStorage.setItem("creativeops-kyc-intelligence-v1", JSON.stringify(data.kycRecords));
      if (typeof data.kycResidence === "string") localStorage.setItem("creativeops-kyc-residence-v2", data.kycResidence);
      if (typeof data.kycCitizenship === "string") localStorage.setItem("creativeops-kyc-citizenship-v1", data.kycCitizenship);
      if (typeof data.kycBankCountry === "string") localStorage.setItem("creativeops-kyc-bank-country-v1", data.kycBankCountry);
      if (data.socialTaskPreferences && typeof data.socialTaskPreferences === "object") localStorage.setItem("creativeops-social-task-preferences-v1", JSON.stringify(data.socialTaskPreferences));
      window.dispatchEvent(new Event("creativeops-workspace-changed"));
      window.dispatchEvent(new Event("creativeops-earnings-audit-imported"));
      window.dispatchEvent(new Event("creativeops-kyc-imported"));
      setImportPassword("");
      setBackupNotice("اطلاعات فایل پشتیبان با موفقیت در این دستگاه بازیابی شد.");
    } catch {
      setBackupNotice("رمز اشتباه است، فایل دستکاری شده یا ساختار آن معتبر نیست. هیچ داده‌ای بازیابی نشد.");
    } finally {
      event.target.value = "";
    }
  }
  async function handleLogout() {
    if (logoutBusy) return;
    setLogoutBusy(true);
    setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("logout_failed");
      window.location.assign("/");
    } catch {
      setLogoutError("خروج از حساب انجام نشد. اتصال را بررسی و دوباره تلاش کن.");
      setLogoutBusy(false);
    }
  }

  return (
    <main className="shell">
      <RegistrationActionCenter />
      <header className="mobile-app-header">
        <button type="button" className="mobile-menu-button" aria-label="بازکردن منوی اصلی" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><i/><i/><i/></button>
        <div className="mobile-app-brand"><span className="mobile-brand-mark">AI</span><strong>AI Creative<br/><b>Earnings</b></strong></div>
        <div className="mobile-header-actions">
          <button type="button" className="mobile-notification-button" aria-label="بازکردن پیام‌ها" aria-expanded={messagesOpen} aria-haspopup="dialog" onClick={() => setMessagesOpen(true)}><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5c-8 0-13 6-13 14v8L6 35h36l-5-8v-8C37 11 32 5 24 5Z" fill="#3f8dff" stroke="#c4f3ff" strokeWidth="2"/><path d="M18 37a6 6 0 0 0 12 0" fill="#ffd36a"/></svg></button>
          <span className="mobile-user-avatar" aria-label="حساب کاربری">{profileInitials}</span>
        </div>
      </header>

      {messagesOpen && <div className="messages-backdrop" onClick={() => setMessagesOpen(false)}>
        <section className="messages-panel" role="dialog" aria-modal="true" aria-labelledby="messages-title" onClick={event => event.stopPropagation()}>
          <div className="messages-panel-head">
            <div><span className="eyebrow">SYSTEM INBOX</span><h2 id="messages-title">پیام‌های سیستمی</h2><p>۳ پیام راهنما و وضعیت پروژه</p></div>
            <button type="button" className="messages-close" aria-label="بستن پیام‌ها" onClick={() => setMessagesOpen(false)}>×</button>
          </div>
          <article className="system-message"><span className="system-message-icon">⌕</span><div><strong>بررسی فرصت‌های درآمدی</strong><p>فرصت‌های ثبت‌شده تا زمان بررسی رسمی کشور، احراز هویت، روش پرداخت و هزینه‌ها در وضعیت «نیازمند بررسی» باقی می‌مانند.</p><small>پیام ایمنی پروژه</small></div></article>
          <article className="system-message"><span className="system-message-icon">✦</span><div><strong>وضعیت دستیارهای هوشمند</strong><p>پیشنهادهای دستیارها برای بازبینی آماده می‌شوند؛ ثبت پیشنهاد به معنی ارسال درخواست، پذیرش سفارش یا کسب درآمد نیست.</p><small>پیام گردش‌کار</small></div></article>
          <article className="system-message"><span className="system-message-icon">◇</span><div><strong>امنیت پرداخت و کیف پول</strong><p>اپلیکیشن بدون تأیید شما تراکنش، برداشت، خرید اشتراک یا پرداخت هزینه انجام نمی‌دهد. عبارت بازیابی و کلید خصوصی را وارد نکنید.</p><small>پیام امنیتی</small></div></article>
          <button type="button" className="messages-done" onClick={() => setMessagesOpen(false)}>متوجه شدم</button>
        </section>
      </div>}


      {menuOpen && <button type="button" className="drawer-backdrop" aria-label="بستن منو" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? "drawer-open" : ""}`} aria-label="منوی اصلی برنامه">
        <div className="drawer-mobile-head">
          <button type="button" className="drawer-close" aria-label="بستن منو" onClick={() => setMenuOpen(false)}>×</button>
          <div className="drawer-profile">
            <span className="drawer-profile-avatar"><Menu3DIcon name="account"/></span>
            <span className="drawer-profile-copy"><strong>{profileName}</strong><small>{profileEmail || "برای همگام‌سازی، وارد شوید"}</small></span>
            <span className="drawer-profile-role">پروفایل</span>
          </div>
        </div>
        <div className="brand desktop-brand drawer-brand"><span className="brand-icon">AI</span><div><strong>AI Creative<br/>Earnings</strong><small>خلق کن • درآمد کسب کن</small></div></div>

        <div className="creativeops-drawer-heading"><span className="eyebrow">CREATIVEOPS WORKSPACE</span><strong>فضای کاری شما</strong><small>همه مسیرها، یک منوی جمع‌وجور</small></div>
        <div className="side-label">استودیو</div>
        <button type="button" className={`nav-item ${activeTab === "home" ? "active" : ""}`} aria-current={activeTab === "home" ? "page" : undefined} onClick={() => { setActiveTab("home"); setMenuOpen(false); window.scrollTo({top:0,behavior:"smooth"}); }}><Menu3DIcon name="star"/><span className="nav-label">خانه و نمای کلی</span><span className="nav-chevron">‹</span></button>
        <button type="button" className={`nav-item ${activeTab === "opportunities" ? "active" : ""}`} aria-current={activeTab === "opportunities" ? "page" : undefined} onClick={() => { setActiveTab("opportunities"); setMenuOpen(false); document.getElementById("opportunities")?.scrollIntoView({behavior:"smooth",block:"start"}); }}><Menu3DIcon name="cart"/><span className="nav-label">فرصت‌های درآمدی</span><span className="nav-chevron">‹</span></button>
        <button type="button" className={`nav-item ${activeTab === "production" ? "active" : ""}`} aria-current={activeTab === "production" ? "page" : undefined} onClick={() => { setActiveTab("production"); setMenuOpen(false); document.getElementById("production")?.scrollIntoView({behavior:"smooth",block:"start"}); }}><Menu3DIcon name="briefcase"/><span className="nav-label">Production Studio</span><span className="legacy-nav-alias">کارها و سفارش‌ها</span><span className="nav-chevron">‹</span></button>
        {isOwner && <button type="button" className={`nav-item ${activeTab === "assistants" ? "active" : ""}`} aria-current={activeTab === "assistants" ? "page" : undefined} onClick={() => { setActiveTab("assistants"); setMenuOpen(false); }}><Menu3DIcon name="fire"/><span className="nav-label">دستیارهای هوشمند</span><span className="nav-chevron">‹</span></button>}
        <button type="button" className="nav-item" onClick={() => { setActiveTab("account"); setMenuOpen(false); const el=document.getElementById("income-hub"); if(el){el.removeAttribute("hidden");(el as HTMLDetailsElement).open=true;el.scrollIntoView({behavior:"smooth",block:"start"});} }}><Menu3DIcon name="chart"/><span className="nav-label">Income Hub · مرکز درآمد</span><span className="legacy-nav-alias">درآمد و کیف پول</span><span className="nav-chevron">‹</span></button>
        <button type="button" className="nav-item" onClick={() => { setActiveTab("account"); setMenuOpen(false); const el=document.getElementById("tools"); if(el){el.removeAttribute("hidden");(el as HTMLDetailsElement).open=true;el.scrollIntoView({behavior:"smooth",block:"start"});} }}><Menu3DIcon name="star"/><span className="nav-label">ابزارهای هوش مصنوعی</span><span className="nav-chevron">‹</span></button>
        <div className="drawer-divider" />
        <div className="side-label">حساب، پرداخت و تحویل</div>
        <button type="button" className="nav-item" onClick={() => { setActiveTab("account"); setMenuOpen(false); const el=document.getElementById("accounts"); if(el){el.removeAttribute("hidden");(el as HTMLDetailsElement).open=true;el.scrollIntoView({behavior:"smooth",block:"start"});} }}><Menu3DIcon name="account"/><span className="nav-label">حساب‌ها و اتصال‌ها</span><span className="legacy-nav-alias">پروفایل و حساب</span><span className="nav-chevron">‹</span></button>
        {isOwner && <button type="button" className="nav-item" onClick={() => { setActiveTab("account"); setAdminMode(true); setMenuOpen(false); document.getElementById("kyc-payment")?.scrollIntoView({behavior:"smooth",block:"start"}); }}><Menu3DIcon name="wallet"/><span className="nav-label">KYC & Payment Intelligence</span><span className="nav-chevron">‹</span></button>}
        <button type="button" className="nav-item" onClick={() => { setMenuOpen(false); document.getElementById("deliveries")?.scrollIntoView({behavior:"smooth",block:"end"}); }}><Menu3DIcon name="briefcase"/><span className="nav-label">تحویل‌ها و خروجی‌ها</span><span className="nav-chevron">‹</span></button>
        <button type="button" className="nav-item" onClick={() => { setActiveTab("account"); setMenuOpen(false); document.getElementById("finance")?.scrollIntoView({behavior:"smooth",block:"center"}); }}><Menu3DIcon name="chart"/><span className="nav-label">گزارش مالی و دریافتی</span><span className="nav-chevron">‹</span></button>
        <div className="drawer-divider" />
        <div className="side-label">پشتیبانی</div>
        <button type="button" className="nav-item nav-item-secondary" onClick={() => { setActiveTab("account"); setMenuOpen(false); const el=document.getElementById("accounts"); if(el){el.removeAttribute("hidden");(el as HTMLDetailsElement).open=true;el.scrollIntoView({behavior:"smooth",block:"start"});} }}><Menu3DIcon name="wallet"/><span className="nav-label">تنظیمات و امنیت</span><span className="nav-chevron">‹</span></button>
        <button type="button" className="nav-item nav-item-secondary" aria-haspopup="dialog" aria-expanded={messagesOpen} onClick={() => { setMessagesOpen(true); setMenuOpen(false); }}><Menu3DIcon name="messages"/><span className="nav-label">پیام‌ها</span><span className="nav-badge">3</span></button>
        <button type="button" className="nav-item nav-item-secondary" onClick={() => { setMenuOpen(false); document.getElementById("human-verification-center")?.scrollIntoView({behavior:"smooth",block:"start"}); }}><Menu3DIcon name="notifications"/><span className="nav-label">اعلان‌ها و تأییدها</span><span className="nav-chevron">‹</span></button>
        <a className="nav-item nav-item-secondary drawer-help-link" href="https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/issues" target="_blank" rel="noreferrer"><Menu3DIcon name="help"/><span className="nav-label">راهنما و پشتیبانی</span><span className="nav-chevron">↗</span></a>
        {logoutError && <p className="logout-error" role="alert">{logoutError}</p>}
        <button type="button" className="logout-button" onClick={handleLogout} disabled={logoutBusy}><Menu3DIcon name="logout"/><span>{logoutBusy ? "در حال خروج..." : "خروج از حساب"}</span></button>
        <div className="sidebar-bottom"><strong>AI Creative Earnings</strong><small>خلق کن • درآمد کسب کن</small></div>
      </aside>

      <section className="main" id="overview">
        <header className="topbar"><div><div className="eyebrow">WORKSPACE / OVERVIEW</div><h1>استودیوی درآمد خلاق</h1><p>از پیدا کردن سفارش تا آماده‌سازی خروجی، همه‌چیز در یک جا.</p></div><div className="top-actions"><span className="live-dot">● محیط آزمایشی</span>{isOwner && <button type="button" className="secondary-button" onClick={() => setAdminMode(value => !value)}>{adminMode ? "بستن پنل مدیریت" : "پنل مدیریت"}</button>}<div className="date-chip">{todayLabel || "—"}</div></div></header>

        <section className="hero" hidden={activeTab !== "home"}>
          <div className="hero-copy"><span className="pill">شروع بدون سرمایه</span><h2>اول سفارش معتبر،<br/><em>بعد تولید هوشمند.</em></h2><p>فرصت‌های جهانی نگارش، موسیقی، نظرسنجی و داوری، تولید تصویر و ویدئو، میکروتسک و تست وب را بررسی می‌کنیم. هیچ آگهی تا زمان بررسی کشور، احراز هویت، روش واقعی دریافت پول، کارمزد و هزینه ورود تأییدشده محسوب نمی‌شود.</p><a className="hero-link" href="#workflow">مشاهده مسیر اجرا <span>←</span></a></div>
          <div className="hero-art"><div className="orbit orbit-one"></div><div className="orbit orbit-two"></div><div className="art-core">✳<small>AI</small></div><div className="float-card card-a">✦ تصویر</div><div className="float-card card-b">▶ ویدئو</div><div className="float-card card-c">↗ درآمد</div></div>
        </section>

        <div className="section-heading" hidden={activeTab !== "home"}><div><span className="eyebrow">PERFORMANCE</span><h2>نمای کلی عملکرد</h2></div><span className="muted">هنوز سفارش یا درآمدی ثبت نشده است</span></div>
        <section className="stats" hidden={activeTab !== "home"}>
          <article className="stat-card"><span className="stat-icon purple">⌕</span><span className="stat-label">فرصت‌های ثبت‌شده</span><strong>{opportunities.length}</strong><small>فرصت‌های ذخیره‌شده در این مرورگر</small></article>
          <article className="stat-card"><span className="stat-icon blue">▧</span><span className="stat-label">سفارش‌های تولید ثبت‌شده</span><strong>{deliveries.length}</strong><small>سفارش‌های ثبت‌شده برای تولید</small></article>
          <article className="stat-card"><span className="stat-icon green">⇧</span><span className="stat-label">تحویل‌های موفق</span><strong>{deliveries.filter(item => item.status === "تحویل شد").length}</strong><small>تحویل‌های ثبت‌شده</small></article>
          <article className="stat-card"><span className="stat-icon amber">¤</span><span className="stat-label">درآمد واقعی دریافت‌شده</span><strong>{Object.keys(receivedByAsset).length ? Object.keys(receivedByAsset).length+" نوع ارز/دارایی" : "۰"}</strong><small>{receivedSummary}</small></article>
        </section>

        <section className="content-grid" id="workflow" hidden={activeTab !== "home"}>
          <div className="panel workflow-panel"><div className="panel-head"><div><span className="eyebrow">PIPELINE</span><h2>مراحل اجرای سفارش</h2></div><span className="counter">۰ از ۵</span></div><div className="workflow-list">{workflow.map((item) => <div className="workflow-row" key={item.number}><div className="step-number">{item.number}</div><div className="step-copy"><strong>{item.title}</strong><p>{item.detail}</p></div><span className="status">{item.state}</span></div>)}</div></div>
          <div className="panel goal-panel" id="finance"><span className="eyebrow">INCOME TRACKING</span><h2>دریافتی واقعی به تفکیک ارز و دارایی</h2><div className="goal-value">{Object.keys(receivedByAsset).length} نوع</div><p>هیچ ارز یا دارایی‌ای اولویت ندارد. هر نماد جداگانه ثبت می‌شود و ارزها یا دارایی‌های متفاوت بدون نرخ تبدیل تأییدشده با هم جمع نمی‌شوند.</p><div className="goal-foot"><span>مبالغ دریافت‌شده</span><strong>{receivedSummary}</strong></div><div className="goal-note">فقط پرداختی که واقعاً به کیف پول رسیده ثبت می‌شود.</div></div>
        </section>

        <HumanVerificationCenter />

        <details className="compact-section" id="tools" hidden={activeTab !== "account"}><summary>ابزارهای هوش مصنوعی و دسترسی‌ها</summary><section className="panel tools-panel"><div className="panel-head"><div><span className="eyebrow">PROJECT CREATIVE TOOLKIT</span><h2>ابزارهای پروژه و دسترسی‌ها</h2></div><span className="free-tag">اولویت با رایگان‌ها</span></div><div className="tool-grid">{tools.map((tool) => <article className="tool-card" key={tool.mark}><div className="tool-mark">{tool.mark}</div><div><strong>{tool.name}</strong><p>{tool.note}</p><small>{tool.status}</small><a href={tool.url} target="_blank" rel="noreferrer" style={{display:"inline-block",marginTop:7,color:"#b9a4ff",fontSize:10,textDecoration:"none"}}>بازکردن ابزار ↗</a></div></article>)}</div><p className="footnote">این ابزارها سرویس‌های جداگانه‌اند و بر اساس دسترسی حساب کاربر استفاده می‌شوند؛ نمایش آن‌ها به معنی اتصال مستقیم API به اپ یا بازار سفارش نیست. سهمیه، دسترسی منطقه‌ای، واترمارک و مجوز تجاری را پیش از استفاده بررسی کن.</p></section></details>

        <details className="compact-section" id="accounts" hidden={activeTab !== "account"}><summary>حساب کاربری و همگام‌سازی ابری</summary><AccountConnections /><ProfileEditor /><SocialAccountConnections /><WindsorSocialBridge /><SocialTaskPermissions /><CloudWorkspaceSync onReady={handleCloudSyncReady} onPending={handleCloudSyncPending} /></details>
        {isOwner && adminMode && activeTab === "account" && <div id="kyc-payment"><KycPaymentIntelligence /></div>}

        <details className="compact-section" id="income-hub" hidden={activeTab !== "account"}><summary>مسیرهای درآمدی و امکانات پروژه</summary><section className="panel income-hub">
          <div className="panel-head"><div><span className="eyebrow">MULTI-STREAM INCOME</span><h2>مرکز درآمد چندگانه · AI Income Hub</h2><p className="hub-intro">پروژه مستقل AI Creative Earnings؛ هیچ بخش ایردراپ یا تسک رمزارزی AIRDROP AI در این داشبورد ادغام نمی‌شود.</p></div><span className="free-tag">شروع با هزینه صفر</span></div>
          <p className="hub-intro">ده مسیر درآمدی: نگارش متن و مقاله، تولید موسیقی، رأی‌گیری و داوری آهنگ، نظرسنجی و تحقیقات بازار، تولید تصویر، تولید ویدئو، میکروتسک و تست وب، فریلنسری و سفارش مستقیم، نقد و ارزیابی محصول و محتوای رسانه‌ای، و مشاهده تبلیغات پولی معتبر. این پروژه کاملاً جدا از AIRDROP AI است؛ اطلاعات، کیف پول‌ها و گزارش‌های ایردراپ وارد این پروژه نمی‌شوند. هر فرصت پیش از شروع از نظر اعتبار، کشور مجاز، زمان، حداقل برداشت و روش پرداخت بررسی می‌شود.</p>
          <div className="crypto-only-policy"><strong>قانون پرداخت: هیچ ارز یا روش دریافتی اولویت ندارد</strong><p>رمزارز و پرداخت فیات هر دو قابل بررسی‌اند. روش مناسب بر اساس پذیرش کشور، تابعیت و مدارک، KYC، مالکیت حساب یا کیف پول، کارمزد، حداقل برداشت، زمان تسویه و امکان دریافت واقعی انتخاب می‌شود. نوع ارز، توکن یا شبکه به‌تنهایی اولویت ایجاد نمی‌کند. سپرده، خرید، اشتراک یا هزینه اجباری برای بازکردن تسک یا آزادسازی برداشت پذیرفته نیست.</p></div>
          <div className="income-module-grid">
            <article className="income-module">
              <div className="module-icon writing">✎</div><div className="module-kicker">01 · AI WRITING</div><h3>تولید متن و مقاله</h3>
              <p>مقاله، توضیحات محصول، محتوای وبلاگ، متن تبلیغاتی و ویرایش سفارش‌های مشتری.</p>
              <ul><li>سفارش‌های نگارش و ویرایش</li><li>محتوای فروشگاهی و سئو</li><li>بازبینی کیفیت و اصالت متن</li></ul>
              <span className="module-status">مرحله فعلی: آماده طراحی گردش‌کار</span>
              <a href="#opportunities">ثبت فرصت نگارش ←</a>
            </article>
            <article className="income-module">
              <div className="module-icon music">♫</div><div className="module-kicker">02 · AI MUSIC</div><h3>موسیقی و تولید صدا</h3>
              <p>ساخت موسیقی اختصاصی، افکت صوتی، صدای پس‌زمینه و فایل صوتی تبلیغاتی.</p>
              <ul><li>موسیقی تبلیغاتی و سینمایی</li><li>افکت صوتی و صداگذاری</li><li>کنترل مجوز تجاری و حقوق خروجی</li></ul>
              <span className="module-status">مرحله فعلی: بررسی ابزارهای رایگان و مجوزها</span>
              <a href="#opportunities">ثبت فرصت صوتی ←</a>
            </article>
            <article className="income-module">
              <div className="module-icon music">♫</div><div className="module-kicker">03 · MUSIC VOTING</div><h3>رأی‌گیری و داوری آهنگ</h3>
              <p>شرکت در رأی‌گیری‌های موسیقی، انتخاب آثار، مسابقات شنیداری و داوری آهنگ؛ فقط در برنامه‌هایی که پاداش واقعی و قوانین روشن دارند.</p>
              <ul><li>رأی‌گیری یا امتیازدهی به قطعات</li><li>مسابقات و چالش‌های انتخاب موسیقی</li><li>بررسی روش پرداخت و منع رأی جعلی</li></ul>
              <span className="module-status">مرحله فعلی: نیازمند شناسایی پلتفرم‌های معتبر</span>
              <a href="#opportunities">ثبت فرصت رأی‌گیری آهنگ ←</a>
            </article>
            <article className="income-module">
              <div className="module-icon survey">☷</div><div className="module-kicker">04 · PAID SURVEYS</div><h3>نظرسنجی و تحقیقات بازار</h3>
              <p>شرکت در نظرسنجی‌های عمومی پولی، تست محصول و تحقیقات بازار؛ جدا از رأی‌گیری‌های تخصصی موسیقی.</p>
              <ul><li>بررسی واجد شرایط بودن کشور</li><li>ثبت زمان صرف‌شده و پاداش</li><li>کنترل حداقل برداشت و کارمزد</li></ul>
              <span className="module-status">مرحله فعلی: نیازمند فهرست پلتفرم‌های معتبر</span>
              <a href="#opportunities">ثبت نظرسنجی ←</a>
            </article>
            <article className="income-module">
              <div className="module-icon video">▧</div><div className="module-kicker">05 · AI IMAGE & DESIGN</div><h3>ساخت تصویر و طراحی گرافیک</h3>
              <p>تولید تصویر محصول، طراحی تبلیغاتی، پوستر، بنر، تصویر بندانگشتی و فایل‌های گرافیکی برای سفارش‌دهنده یا بازار فروش محتوا.</p>
              <ul><li>تصویر محصول و تبلیغات</li><li>پوستر، بنر و thumbnail</li><li>کنترل کیفیت و مجوز استفاده تجاری</li></ul>
              <span className="module-status">مرحله فعلی: ابزارها فهرست شده‌اند؛ اتصال سفارش و تحویل در حال توسعه</span>
              <a href="#production">رفتن به میز تولید تصویر ←</a>
            </article>
            <article className="income-module">
              <div className="module-icon video">▶</div><div className="module-kicker">06 · AI VIDEO & MOTION</div><h3>ساخت ویدئو و موشن‌گرافیک</h3>
              <p>تولید و تدوین ویدئوی کوتاه، تبلیغات ویدئویی، زیرنویس، موشن‌گرافیک و آماده‌سازی خروجی برای سفارش‌دهنده.</p>
              <ul><li>ویدئوی کوتاه و تبلیغاتی</li><li>تدوین، زیرنویس و موشن‌گرافیک</li><li>بررسی واترمارک و حقوق تجاری</li></ul>
              <span className="module-status">مرحله فعلی: ابزارها فهرست شده‌اند؛ اتصال سفارش و تحویل در حال توسعه</span>
              <a href="#production">رفتن به میز تولید ویدئو ←</a>
            </article>
            <article className="income-module">
              <div className="module-icon survey">⌕</div><div className="module-kicker">07 · BROWSER TASKS & WEB TESTING</div><h3>میکروتسک و تست وب‌سایت</h3>
              <p>انجام کارهای کوتاه، ارزیابی محتوا و تست سایت‌ها و رابط‌های وب که مستقیماً در مرورگر گوشی قابل انجام باشند.</p>
              <ul><li>تست وب‌سایت و فرم‌ها در مرورگر</li><li>برچسب‌گذاری و ارزیابی داده و محتوا</li><li>حذف تسک‌های نیازمند نصب اجباری اپ یا بازی</li></ul>
              <span className="module-status">مرحله فعلی: فهرست پلتفرم‌ها موجود است؛ سازگاری مرورگر، کشور و پرداخت باید برای هر تسک تأیید شود</span>
              <a href="#opportunities">ثبت میکروتسک یا تست وب ←</a>
            </article>
            <article className="income-module">
              <div className="module-icon writing">⌘</div><div className="module-kicker">08 · FREELANCE & CLIENT PROJECTS</div><h3>فریلنسری و سفارش مستقیم مشتری</h3>
              <p>پیداکردن پروژه و کارفرمای واقعی برای انجام سفارش‌های مستقل، قراردادهای کوتاه‌مدت و همکاری دورکار.</p>
              <ul><li>پروژه‌های طراحی، تصویر، ویدئو و موسیقی</li><li>نگارش، ترجمه، مقاله و ورود/ارزیابی داده</li><li>بررسی قرارداد، کارمزد، امانت‌داری و پرداخت پیش از پذیرش</li></ul>
              <span className="module-status">مرحله فعلی: منابع فریلنسری در کاتالوگ و فیدها؛ احراز شرایط هر سفارش الزامی</span>
              <a href="#opportunities">مشاهده پروژه‌های فریلنسری ←</a>
            </article>
            <article className="income-module">
              <div className="module-icon survey">◎</div><div className="module-kicker">09 · PRODUCT & MEDIA REVIEW</div><h3>نقد و ارزیابی محصول و رسانه</h3>
              <p>دریافت پاداش برای بازخورد واقعی و مستقل درباره محصولات، عکس‌ها، ویدئوها، موسیقی و محتوای دیجیتال.</p>
              <ul><li>بررسی و امتیازدهی صادقانه محصول و تجربه کاربری</li><li>ارزیابی کیفیت عکس، ویدئو، موسیقی و محتوای AI</li><li>داوری و بازخورد متنی با معیارهای شفاف</li></ul>
              <span className="module-status">مرحله فعلی: فرصت‌ها باید از نظر پرداخت، کشور و منع دست‌کاری امتیاز بررسی شوند</span>
              <a href="#opportunities">مشاهده تسک‌های نقد و ارزیابی ←</a>
            </article>
            <article className="income-module">
              <div className="module-icon music">▶</div><div className="module-kicker">10 · PAID AD VIEWING</div><h3>مشاهده تبلیغات و پاداش</h3>
              <p>مشاهده تبلیغات یا ویدئوهای تبلیغاتی در برنامه‌های معتبر که برای تماشای واقعی، پاداش شفاف و قابل برداشت می‌دهند.</p>
              <ul><li>تماشای تبلیغ در سرویس مجاز و ثبت پاداش واقعی</li><li>بررسی حداقل برداشت، کشور، KYC و روش پرداخت</li><li>رد طرح‌های نیازمند خرید، سپرده، کلیک جعلی یا تکرار خودکار</li></ul>
              <span className="module-status">مرحله فعلی: دسته‌بندی اضافه شد؛ ارائه‌دهنده معتبر و قابل استفاده باید جداگانه تأیید شود</span>
              <a href="#opportunities">مشاهده فرصت‌های تبلیغاتی ←</a>
            </article>
          </div>
          <div className="income-manager" id="income-manager">
            <div><span className="eyebrow">INCOME MANAGER</span><h3>مدیریت یکپارچه درآمد</h3><p>درآمد هر مسیر جداگانه ثبت می‌شود؛ هر ارز یا دارایی با نماد خودش نگهداری می‌شود و مقادیر متفاوت بدون نرخ تبدیل تأییدشده با هم مخلوط نمی‌شوند.</p></div>
            <div className="income-manager-stats"><div><small>مسیرهای درآمدی</small><strong>۱۰</strong></div><div><small>درآمد تأییدشده</small><strong>{receivedSummary}</strong></div><div><small>هزینه ابزار</small><strong>ثبت نشده</strong></div></div>
          </div>
          <p className="hub-footnote">فید زنده فعلی ۱۰ منبع عمومی دارد: LaborX، Subnano، Superteam Earn، Dealwork AI، Remotive، Himalayas، Remote OK، Taskmarket، Jobicy و We Work Remotely. فرصت‌های استخدامی از سفارش‌های فریلنسری و پروژه‌ای جدا دسته‌بندی می‌شوند؛ ۳۹ منبع دیگر فقط در کاتالوگ هستند و یک منبع به دلیل محدودیت قطعی رد شده است. برای نظرسنجی و داوری موسیقی هنوز همه زیرشاخه‌ها فید اختصاصی متصل ندارند. هیچ درآمدی تضمین‌شده نیست؛ ثبت‌نام، احراز هویت، ارسال سفارش و تأییدهای مالی فقط با تأیید کاربر انجام می‌شود.</p>
        </section></details>

        {loaded && <div hidden={activeTab !== "opportunities"}>{OPPORTUNITY_WORKFLOW_PAUSED ? <section className="panel" role="status"><strong>گردش‌کار فرصت‌های درآمدی موقتاً متوقف است.</strong><p className="hub-intro">تا تکمیل اپلیکیشن، هیچ جست‌وجو، افزودن فرصت، ارزیابی دسته‌ای یا بررسی پلتفرم اجرا نمی‌شود. فرصت‌های ذخیره‌شده حذف یا بازنویسی نمی‌شوند.</p></section> : <><OpportunityBatchReview opportunities={opportunities} onUpdate={(reviewedRows) => setOpportunities(current => current.map(item => { const reviewed = reviewedRows.find(row => row.id === item.id); return reviewed ? { ...item, ...reviewed } : item; }))} /><OpportunityDiscovery enabled={loaded && cloudSyncReady} onAdd={(lead) => setOpportunities(current => upsertDiscoveredOpportunity(current, lead))} /></>}</div>}
        <div hidden={activeTab !== "production"}><CreativeProducer /><QualityReviewer /><DeliveryAssistant /></div>
        <div id="assistants" hidden={activeTab !== "assistants"}>{isOwner && <EarningsAuditor />}{isOwner && <AssistantPipeline />}{isOwner && adminMode && <OrchestrationManager />}</div>

        {!OPPORTUNITY_WORKFLOW_PAUSED && isOwner && adminMode && activeTab === "opportunities" && <PlatformReviewCatalog
          existingPlatforms={opportunities.map(item => item.platform)}
          onAdd={(lead) => setOpportunities(current => upsertDiscoveredOpportunity(current, lead))}
        />}

        {!OPPORTUNITY_WORKFLOW_PAUSED && isOwner && adminMode && activeTab === "opportunities" && <section className="panel vetted-opportunities" id="verified-opportunities">
          <div className="panel-head"><div><span className="eyebrow">PAYMENT EVIDENCE</span><h2>نمونه پلتفرم‌های دارای مستندات رسمی پرداخت</h2></div><span className="free-tag">بدون سپرده اولیه</span></div>
          <p className="hub-intro">این نمونه‌ها فرصت قطعی یا درآمد تضمین‌شده نیستند؛ فقط برخی شرایط پرداخت و کارمزدشان در منبع رسمی مستند شده است. مسیرهای فیات و رمزارزی بدون اولویت و بر اساس دسترسی واقعی کشور، احراز هویت، هزینه و امکان برداشت بررسی می‌شوند.</p>
          <div className="lead-grid">
            <article className="saved-opportunity"><div><strong>Subnano · فروش محتوای دیجیتال</strong><p>پرداخت سازنده به‌ازای هر فروش تأییدشده به کیف پول Nano یا آدرس Base برای USDC ارسال می‌شود. حداقل موجودی برداشت ندارد.</p><p className="opportunity-meta">کارمزد: ۷.۵٪ برای Nano و ۱۵٪ برای USDC · محدودیت کشور و KYC: نیازمند بررسی حساب</p><a href="https://subnano.ai/faq" target="_blank" rel="noreferrer">FAQ رسمی و شرایط پرداخت ↗</a></div><span className="status">نیازمند بررسی حساب</span></article>
            <article className="saved-opportunity"><div><strong>LaborX · سفارش‌های فریلنسری</strong><p>پرداخت رمزارزی از طریق قراردادهای پلتفرم؛ Ethereum و BNB Chain و استیبل‌کوین‌هایی مانند USDT و USDC پشتیبانی می‌شوند.</p><p className="opportunity-meta">کارمزد پایه فریلنسر: ۱۰٪ · کشور، KYC و جزئیات برداشت: نیازمند بررسی حساب</p><a href="https://laborx.com/vacancies/crypto" target="_blank" rel="noreferrer">صفحه رسمی پرداخت‌های رمزارزی ↗</a></div><span className="status">نیازمند بررسی حساب</span></article>
          </div>
          <p className="hub-footnote">هیچ روش پرداختی از پیش برتری یا ممنوعیت عمومی ندارد؛ PayPal، Payoneer، Wise، کارت و برداشت بانکی هم مانند رمزارز فقط پس از بررسی دسترسی کشور، KYC، مالکیت حساب، کارمزد و حداقل برداشت ارزیابی می‌شوند. هیچ Deposit، خرید یا اشتراک اجباری پذیرفته نیست و هیچ محدودیت کشوری را با VPN یا اطلاعات نادرست دور نمی‌زنیم.</p>
        </section>}

        <section className="bottom-grid" hidden={activeTab !== "opportunities" && activeTab !== "production"}><div className="panel" id="opportunities" hidden={activeTab !== "opportunities"}><span className="eyebrow">OPPORTUNITY RADAR</span><h2>فرصت‌های درآمدی</h2><form hidden={OPPORTUNITY_WORKFLOW_PAUSED} onSubmit={addOpportunity} className="opportunity-form">
              <input name="title" required placeholder="عنوان فرصت / سفارش" aria-label="عنوان فرصت"/>
              <input name="platform" placeholder="نام پلتفرم / کارفرما" aria-label="پلتفرم"/>
              <input name="pay" placeholder="مبلغ و واحد پاداش" aria-label="مبلغ و پاداش"/>
              <select name="stream" aria-label="مسیر درآمدی"><option value="نوشتن و مقاله">نوشتن و مقاله</option><option value="موسیقی و صدا">موسیقی و صدا</option><option value="رأی‌گیری آهنگ">رأی‌گیری آهنگ</option><option value="نظرسنجی">نظرسنجی و تحقیقات بازار</option><option value="عکس و ویدئو">عکس و ویدئو</option><option value="میکروتسک و تست وب">میکروتسک و تست وب</option><option value="فریلنسری و سفارش مستقیم">فریلنسری و سفارش مستقیم</option><option value="نقد و ارزیابی محصول و رسانه">نقد و ارزیابی محصول و رسانه</option><option value="مشاهده تبلیغات پولی">مشاهده تبلیغات پولی</option><option value="تسک شبکه‌های اجتماعی و کامیونیتی">تسک شبکه‌های اجتماعی و کامیونیتی</option></select>
              <input name="country" placeholder="کشورهای مجاز / محدودیت کشور" aria-label="کشورهای مجاز"/>
              <select name="payout" aria-label="روش برداشت"><option value="نامشخص">روش برداشت نامشخص</option><option value="کیف پول مستقیم">رمزارز مستقیم به کیف پول شخصی</option><option value="رمزارز از طریق قرارداد به کیف پول">رمزارز از طریق قرارداد/امانت به کیف پول شخصی</option><option value="انتقال بانکی">انتقال بانکی</option><option value="PayPal">PayPal</option><option value="Payoneer">Payoneer</option><option value="Wise">Wise</option><option value="کارت بانکی">کارت بانکی</option><option value="کارت هدیه">کارت هدیه</option><option value="سایر">سایر</option></select>
              <input name="payoutProvider" placeholder="ارائه‌دهنده پرداخت" aria-label="ارائه‌دهنده پرداخت"/>
              <input name="withdrawalRoute" placeholder="مسیر برداشت و دریافت" aria-label="مسیر برداشت"/>
              <input name="network" placeholder="شبکه برداشت (مثلاً TRC20)" aria-label="شبکه برداشت"/>
              <input name="minimum" placeholder="حداقل برداشت" aria-label="حداقل برداشت"/>
              <input name="fee" placeholder="کارمزد برداشت" aria-label="کارمزد"/>
              <select name="kyc" aria-label="احراز هویت"><option value="نامشخص">وضعیت KYC نامشخص</option><option value="بدون KYC">بدون KYC</option><option value="نیازمند KYC">نیازمند KYC</option></select>
              <input name="proofUrl" type="url" placeholder="لینک رسمی شرایط پرداخت / منبع" aria-label="لینک منبع رسمی"/>
              <button type="submit">+ ثبت برای بررسی</button>
            </form>
            {opportunities.length === 0 ? <div className="empty-state"><span>⌕</span><strong>هنوز فرصتی ثبت نشده</strong><p>فرصت‌ها را دستی ثبت کن؛ این فهرست به‌معنی تأیید اعتبار یا پرداخت نیست؛ پس از ورود، اطلاعات فضای کاری طبق وضعیت همگام‌سازی حساب در فضای ابری نیز ذخیره می‌شود.</p></div> :
              <div className="saved-opportunities">{opportunities.map(item => <article className="saved-opportunity" key={item.id}>
                <div><strong>{item.title}</strong><p>{item.platform} · {item.pay}</p><p className="opportunity-meta">{item.stream || "مسیر نامشخص"} · کشور: {item.country || "نامشخص"} · برداشت: {item.payout || "نامشخص"} · ارائه‌دهنده: {item.payoutProvider || "نامشخص"} · مسیر: {item.withdrawalRoute || "نامشخص"} · شبکه: {item.network || "نامشخص"}</p><p className="opportunity-meta">حداقل برداشت: {item.minimum || "نامشخص"} · کارمزد: {item.fee || "نامشخص"} · احراز هویت: {item.kyc || "نامشخص"}</p>{item.stream === "نوشتن و مقاله" && <p className="opportunity-meta">نوع متن: {item.writingType || "نامشخص"} · زبان: {item.contentLanguage || "نامشخص"} · حجم: {item.wordCount || "نامشخص"} · مهلت: {item.deadline || "نامشخص"} · سئو: {item.seoRequired || "نامشخص"} · حقوق تجاری: {item.commercialRights || "نامشخص"}</p>}{item.proofUrl ? <a href={item.proofUrl} target="_blank" rel="noreferrer">مشاهده منبع رسمی ↗</a> : <small>لینک منبع رسمی ثبت نشده</small>}</div>
                <select disabled={OPPORTUNITY_WORKFLOW_PAUSED} aria-label="وضعیت بررسی فرصت" value={item.status} onChange={e => updateStatus(item.id, e.target.value)}>
                  <option>نیازمند بررسی</option><option>در حال بررسی</option><option>رد شد</option><option>درخواست ارسال شد</option><option>پذیرفته شد</option><option>تحویل شد</option><option>پرداخت شد</option>
                </select>
                <button type="button" className="remove-opportunity" disabled={OPPORTUNITY_WORKFLOW_PAUSED} onClick={() => removeOpportunity(item.id)} aria-label="حذف فرصت">×</button>
              </article>)}</div>}</div><div className="panel" id="production" hidden={activeTab !== "production"}><span className="eyebrow">CREATION DESK</span><h2>میز تولید و پیگیری تحویل</h2>
          <form className="opportunity-form" onSubmit={addDelivery}><input name="deliveryTitle" required placeholder="عنوان سفارش / نوع محتوا" aria-label="عنوان سفارش"/><input name="client" placeholder="مشتری یا پلتفرم" aria-label="مشتری"/><input name="due" type="date" aria-label="مهلت تحویل"/><button type="submit">+ ثبت سفارش تولید</button></form>
          {deliveries.length === 0 ? <div className="empty-state"><span>✧</span><strong>هنوز سفارش تولیدی ثبت نشده</strong><p>سفارش پذیرفته‌شده را دستی ثبت و تا تحویل پیگیری کن؛ اطلاعات پس از ورود و فعال‌بودن همگام‌سازی در فضای ابری نیز نگهداری می‌شود.</p></div> : <div className="saved-opportunities">{deliveries.map(item => <article className="saved-opportunity" key={item.id}><div><strong>{item.title}</strong><p>{item.client}{item.due ? " · مهلت: "+item.due : ""}</p></div><select aria-label="وضعیت تحویل" value={item.status} onChange={e => setDeliveries(rows => rows.map(row => row.id === item.id ? {...row,status:e.target.value} : row))}><option>در حال آماده‌سازی</option><option>در انتظار بازبینی</option><option>آماده تحویل</option><option>تحویل شد</option><option>لغو شد</option></select><button type="button" className="remove-opportunity" onClick={() => setDeliveries(rows => rows.filter(row => row.id !== item.id))} aria-label="حذف سفارش">×</button></article>)}</div>}

          <div className="panel-head" style={{marginTop:24}}><div><span className="eyebrow">CREATIVE TOOLKIT</span><h3>ابزارهای تولید محتوا</h3></div><span className="free-tag">دسترسی مستقیم</span></div><p className="hub-intro">ابزارها از اینجا باز می‌شوند. تا وقتی API و ذخیره‌سازی خروجی در خود اپ آزمایش نشده، آن‌ها را متصل حساب نمی‌کنیم.</p><div className="tool-grid">{tools.map(tool => <article className="tool-card" key={tool.mark}><div className="tool-mark">{tool.mark}</div><div><strong>{tool.name}</strong><p>{tool.note}</p><small>{tool.status}</small><a href={tool.url} target="_blank" rel="noreferrer" style={{display:"inline-block",marginTop:7,color:"#b9a4ff",fontSize:10,textDecoration:"none"}}>بازکردن ابزار ↗</a></div></article>)}</div>
        </div></section>
        <section className="panel income-log" id="income-log" hidden={activeTab !== "account"}><div className="panel-head"><div><span className="eyebrow">PAYMENT TRACKER</span><h2>ثبت درآمد و پرداخت‌ها</h2></div><span className="free-tag">ثبت دستی و شفاف</span></div><p className="hub-intro">طلب یا مبلغی را که از انجام کار کسب کرده‌ای، حتی بدون اتصال کیف پول، در این دفتر با وضعیت «در انتظار دریافت» ثبت کن. فقط پس از رسیدن واقعی وجه، گزینه دریافت‌شده را علامت بزن. اتصال کیف پول فقط برای دریافت یا برداشت وجه است و شرط ثبت درآمد نیست. اطلاعات ابتدا در همین دستگاه ذخیره و پس از ورود طبق وضعیت همگام‌سازی حساب به فضای ابری منتقل می‌شود.</p>
          <form className="income-form" onSubmit={addIncome}><input name="incomeSource" required placeholder="منبع درآمد / سفارش" aria-label="منبع درآمد"/><input name="amount" type="number" min="0.01" step="0.01" required placeholder="مبلغ" aria-label="مبلغ"/><input name="currency" required maxLength={20} pattern="[A-Za-z0-9._-]{2,20}" placeholder="نماد ارز یا توکن، مثلاً USD، EUR یا USDT" aria-label="نماد ارز یا توکن"/><label className="received-check"><input name="received" type="checkbox"/> واقعاً دریافت شده</label><button type="submit">+ ثبت درآمد</button></form>
          {income.length === 0 ? <div className="empty-state"><span>¤</span><strong>هنوز پرداختی ثبت نشده</strong><p>درآمد واقعی را پس از دریافت ثبت کن.</p></div> : <div className="saved-opportunities">{income.map(item => <article className="saved-opportunity" key={item.id}><div><strong>{item.source}</strong><p>{item.date} · {item.amount.toFixed(2)} {item.currency}</p></div><label className="received-check"><input type="checkbox" checked={item.received} onChange={e => setIncome(rows => rows.map(row => row.id === item.id ? {...row,received:e.target.checked} : row))}/>{item.received ? "دریافت شده" : "در انتظار دریافت"}</label><button type="button" className="remove-opportunity" onClick={() => setIncome(rows => rows.filter(row => row.id !== item.id))} aria-label="حذف درآمد">×</button></article>)}</div>}
        </section>

        <details className="compact-section" id="wallet" hidden={activeTab !== "account"}><summary>کیف پول و تنظیمات دریافت</summary><section className="panel wallet-panel">
          <div className="panel-head"><div><span className="eyebrow">PAYOUT DESTINATION</span><h2>کیف پول دریافت درآمد</h2></div><span className="free-tag">{walletConnected ? "متصل در این نشست" : "ذخیره آدرس عمومی"}</span></div>
          <p className="hub-intro">اتصال مستقیم EVM از مرورگر DApp متامسک یا OKX با درخواست استاندارد کیف پول انجام می‌شود؛ این نسخه فعلاً شبکه‌های EVM را پشتیبانی می‌کند. فقط آدرس عمومی و شناسه شبکه خوانده و ذخیره می‌شوند؛ برنامه هرگز عبارت بازیابی یا کلید خصوصی نمی‌خواهد و هیچ تراکنشی امضا یا ارسال نمی‌کند. در مرورگر معمولی، این اتصال ممکن است در دسترس نباشد؛ برنامه را از داخل مرورگر کیف پول باز کن. آدرس و شبکه باید با روش برداشت پلتفرم یکی باشند.</p>
          <form className="opportunity-form" onSubmit={saveWallet}>
            <input name="walletAddress" value={walletAddress} onChange={e => setWalletAddress(e.target.value)} placeholder="آدرس عمومی کیف پول برای شبکه انتخابی" aria-label="آدرس عمومی کیف پول" autoComplete="off" spellCheck={false}/>
            <input aria-label="شبکه کیف پول" value={walletNetwork} onChange={e => setWalletNetwork(e.target.value)} placeholder="شبکه: Solana، Bitcoin، TON، TRON، Base و غیره"/>
            <button type="button" onClick={connectWallet}>اتصال EVM · MetaMask / OKX</button>
            <button type="submit">ذخیره آدرس عمومی</button>
            <button type="button" onClick={copyWallet} disabled={!walletAddress}>کپی آدرس</button>
          </form>
          <p className="backup-notice" role="status">{walletNotice || "هشدار: ذخیره آدرس به معنی تأیید AML، پشتیبانی همه توکن‌ها یا امن‌بودن شبکه نیست. پیش از دریافت وجه، شبکه و وضعیت آدرس را در سرویس پرداخت بررسی کن."}</p>
        </section>

        <section className="panel backup-panel" id="backup" hidden={activeTab !== "account"}>
          <div className="panel-head"><div><span className="eyebrow">DATA SAFETY</span><h2>پشتیبان‌گیری و بازیابی اطلاعات</h2></div><span className="free-tag">بدون هزینه</span></div>
          <p className="hub-intro">از فرصت‌ها، سفارش‌های تولید، درآمدها، مقصد کیف پول و فهرست بررسی KYC/کشور یک فایل پشتیبان JSON رمزگذاری‌شده بساز. همگام‌سازی ابری پس از ورود از بخش جداگانه فضای کاری انجام می‌شود؛ فایل پشتیبان برای بازیابی اضطراری و انتقال دستی است.</p>
          <div className="backup-actions">
            <input type="password" autoComplete="new-password" minLength={12} value={backupPassword} onChange={e => setBackupPassword(e.target.value)} placeholder="رمز پشتیبان، حداقل ۱۲ کاراکتر" aria-label="رمزگذاری فایل پشتیبان"/>
            <input type="password" autoComplete="new-password" minLength={12} value={backupPasswordConfirm} onChange={e => setBackupPasswordConfirm(e.target.value)} placeholder="تکرار رمز پشتیبان" aria-label="تکرار رمز پشتیبان"/>
            <button type="button" onClick={exportBackup}>ساخت و دانلود پشتیبان رمزگذاری‌شده</button>
            <input type="password" autoComplete="current-password" value={importPassword} onChange={e => setImportPassword(e.target.value)} placeholder="رمز فایل برای بازیابی" aria-label="رمز بازیابی فایل"/>
            {hasPreImportBackup && <button type="button" onClick={downloadPreImportBackup}>دانلود نسخه خودکار قبل از بازیابی</button>}
            <label className="backup-import">انتخاب و بازیابی فایل پشتیبان
              <input type="file" accept="application/json,.json" onChange={importBackup}/>
            </label>
          </div>
          <p className="backup-notice" role="status">{backupNotice || "پشتیبان جدید با AES-256-GCM و کلید مشتق‌شده PBKDF2 رمزگذاری می‌شود. رمز را در جای امن و جدا از فایل نگه دار. فایل‌های قدیمی فقط با هشدار قابل بازیابی‌اند."}</p>
        </section>

        </details>

        <footer id="deliveries"><span>CREATIVEOPS · نسخه ۰.۲.۰</span><span>ساخته‌شده برای گردش‌کار کم‌هزینه و شفاف</span></footer>
      </section>
      <nav className="mobile-bottom-nav" aria-label="ناوبری اصلی موبایل">
        <button type="button" className={`mobile-bottom-nav-item ${activeTab === "home" ? "active" : ""}`} aria-current={activeTab === "home" ? "page" : undefined} onClick={() => { setActiveTab("home"); setMenuOpen(false); }}>
          <Menu3DIcon name="star"/><span className="nav-label">خانه</span>
        </button>
        <button type="button" className={`mobile-bottom-nav-item ${activeTab === "opportunities" ? "active" : ""}`} aria-current={activeTab === "opportunities" ? "page" : undefined} onClick={() => { setActiveTab("opportunities"); setMenuOpen(false); }}>
          <Menu3DIcon name="cart"/><span className="nav-label">فرصت‌ها</span>
        </button>
        <button type="button" className={`mobile-bottom-nav-item ${activeTab === "production" ? "active" : ""}`} aria-current={activeTab === "production" ? "page" : undefined} onClick={() => { setActiveTab("production"); setMenuOpen(false); }}>
          <Menu3DIcon name="briefcase"/><span className="nav-label">کارها</span>
        </button>
        {isOwner && <button type="button" className={`mobile-bottom-nav-item ${activeTab === "assistants" ? "active" : ""}`} aria-current={activeTab === "assistants" ? "page" : undefined} onClick={() => { setActiveTab("assistants"); setMenuOpen(false); }}>
          <Menu3DIcon name="fire"/><span className="nav-label">دستیارها</span>
        </button>}
        <button type="button" className={`mobile-bottom-nav-item ${activeTab === "account" ? "active" : ""}`} aria-current={activeTab === "account" ? "page" : undefined} onClick={() => { setActiveTab("account"); setMenuOpen(false); }}>
          <Menu3DIcon name="wallet"/><span className="nav-label">درآمد</span>
        </button>
      </nav>
    </main>
  );
}

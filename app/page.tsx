"use client";

import { useEffect, useId, useState } from "react";
import AccountConnections from "./components/account-connections";
import CloudWorkspaceSync from "./components/cloud-workspace-sync";
import OpportunityDiscovery from "./components/opportunity-discovery";
import CreativeProducer from "./components/creative-producer";
import QualityReviewer from "./components/quality-reviewer";
import DeliveryAssistant from "./components/delivery-assistant";
import EarningsAuditor from "./components/earnings-auditor";
import OrchestrationManager from "./components/orchestration-manager";
import AssistantPipeline from "./components/assistant-pipeline";
import KycPaymentIntelligence from "./components/kyc-payment-intelligence";
import PlatformReviewCatalog from "./components/platform-review-catalog";

const workflow = [
  { number: "۰۱", title: "کشف فرصت‌ها", detail: "جست‌وجوی زنده در فیدهای عمومی جهانی؛ آگهی‌ها هنوز سفارش تأییدشده نیستند", state: "فعال · بررسی اولیه" },
  { number: "۰۲", title: "غربالگری و تطبیق شرایط", detail: "دستیار آگهی‌های مرتبط را خودکار انتخاب می‌کند؛ وضعیت نامشخص KYC، کشور، پرداخت و هزینه را برچسب می‌زند. تأیید تک‌تک فرصت‌ها لازم نیست.", state: "انتخاب خودکار · اقدام نهایی فقط با اجازه کاربر" },
  { number: "۰۳", title: "تولید محتوای خلاق", detail: "آماده‌سازی متن، موسیقی، تصویر و ویدئو با ابزارهای رایگان و مجاز و کنترل حقوق تجاری", state: "آماده اجرا با تأیید ابزار" },
  { number: "۰۴", title: "کنترل کیفیت", detail: "بازبینی محتوا، حقوق تجاری، قالب و تطبیق با شرح سفارش", state: "آماده بازبینی" },
  { number: "۰۵", title: "تحویل و درآمد", detail: "ثبت تحویل و درآمد واقعی پس از پرداخت؛ ارسال و دریافت خودکار فعال نیست", state: "ثبت دستی · پرداخت تأییدنشده" }
];

const tools = [
  { name: "Dreamina", note: "ساخت تصویر و ویدئو با اعتبار رایگان؛ مقدار اعتبار، مدل‌های قابل استفاده، دسترسی منطقه‌ای و مجوز تجاری را داخل حساب و شرایط همان قابلیت بررسی کن.", status: "رایگان محدود · شرایط و حقوق خروجی وابسته به حساب", mark: "DREAMINA", url: "https://dreamina.capcut.com/" },
  { name: "Krea", note: "صفحه رسمی تولید ویدئو برای پلن رایگان ۱۰۰ واحد روزانه و مدل‌های رایگان منتخب را اعلام می‌کند؛ خروجی پلن رایگان فقط استفاده شخصی است. مجوز تجاری در پلن پولی است. API جداگانه است و ممکن است هزینه داشته باشد.", status: "رایگان محدود · فقط استفاده شخصی در پلن رایگان", mark: "KREA", url: "https://www.krea.ai/" },
  { name: "Canva", note: "طراحی پوستر، تبلیغات، تصاویر محصول و محتوای شبکه‌های اجتماعی؛ امکانات AI رایگان محدود است.", status: "برای طراحی و آماده‌سازی فایل مشتری", mark: "CANVA", url: "https://www.canva.com/" },
  { name: "CapCut", note: "تدوین ویدئو، زیرنویس و صداگذاری؛ برخی قابلیت‌ها و دارایی‌ها پولی یا منطقه‌ای هستند.", status: "برای تدوین و خروجی نهایی ویدئو", mark: "CAPCUT", url: "https://www.capcut.com/" },
  { name: "ChatGPT", note: "کمک در ایده‌پردازی، نوشتن پرامپت، طراحی بریف، کنترل کیفیت و آماده‌سازی اصلاحات.", status: "دستیار اصلی آماده‌سازی و بازبینی خروجی بصری", mark: "CHATGPT", url: "https://chatgpt.com/" },
  { name: "ComfyUI + Wan", note: "مسیر متن‌باز برای تولید ویدئو؛ نرم‌افزار و مدل می‌توانند رایگان باشند، اما اجرای مدل به GPU و حافظه کافی نیاز دارد و GPU ابری ممکن است پولی باشد. API رایگان یا اجرای مستقیم روی گوشی تضمین نمی‌شود.", status: "متن‌باز · نیازمند سخت‌افزار مناسب یا GPU ابری", mark: "WAN / OPEN", url: "https://github.com/comfyanonymous/ComfyUI" }
];

type Opportunity = { id: string; title: string; platform: string; pay: string; status: string; stream?: string; country?: string; payout?: string; payoutProvider?: string; withdrawalRoute?: string; network?: string; minimum?: string; fee?: string; kyc?: string; proofUrl?: string; writingType?: string; contentLanguage?: string; wordCount?: string; deadline?: string; seoRequired?: string; commercialRights?: string };
type Delivery = { id: string; title: string; client: string; due: string; status: string };
type Income = { id: string; source: string; amount: number; currency: string; received: boolean; date: string };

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
const INITIAL_OPPORTUNITIES: Opportunity[] = [
  { id: "laborx-2026", title: "سفارش‌های فریلنسری نوشتن و طراحی با پرداخت رمزارزی", platform: "LaborX", pay: "مبلغ توافقی در قرارداد و سفارش", status: "نیازمند بررسی", stream: "نوشتن و مقاله / عکس و ویدئو", country: "پذیرش کشور محل اقامت و محدودیت‌های قانونی باید پیش از ثبت‌نام بررسی شود؛ ادعای جهانی بودن جای بررسی حساب را نمی‌گیرد", payout: "پرداخت رمزارزی از مسیر قرارداد و امانت‌داری پلتفرم؛ مقصد و شرایط برداشت داخل حساب تأیید شود", network: "Ethereum و BNB Chain؛ از جمله USDT و USDC", minimum: "در منبع رسمی بررسی‌شده مشخص نشده", fee: "۱۰٪ کارمزد فریلنسر برای هر سفارش؛ Premium برای نرخ پایه اجباری نیست", kyc: "در منبع رسمی بررسی‌شده مشخص نشده", proofUrl: "https://laborx.com/vacancies/crypto" },
  { id: "subnano-2026", title: "فروش مقاله و محتوای دیجیتال", platform: "Subnano", pay: "فروش تکی؛ درآمد فقط با خرید واقعی محتوا یا انعام", status: "نیازمند بررسی", stream: "نوشتن و مقاله / فایل و محتوای دیجیتال", country: "دسترسی و شرایط پذیرش کشور محل اقامت هنوز باید در زمان ساخت حساب بررسی شود", payout: "سهم سازنده پس از تأیید هر پرداخت به‌صورت خودکار ارسال می‌شود؛ موجودی برای برداشت تجمیع نمی‌شود", network: "Nano (XNO) یا USDC بومی روی Base", minimum: "حداقل موجودی/نوبت برداشت ندارد؛ فروش به‌ازای هر پرداخت", fee: "۷.۵٪ فروش Nano؛ ۱۵٪ فروش USDC", kyc: "ورود با ایمیل یا کیف پول؛ الزام KYC در FAQ مشخص نشده", proofUrl: "https://subnano.ai/faq" }
];


import { encryptBackupPayload, decryptBackupPayload } from "../lib/backup-crypto.mjs";



type NavIconName = "home" | "search" | "briefcase" | "bot" | "wallet" | "settings" | "spark";
function NavIcon({ name, className = "" }: { name: NavIconName; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const face = `nav-face-${uid}`;
  const edge = `nav-edge-${uid}`;
  const side = `nav-side-${uid}`;
  const glow = `nav-glow-${uid}`;
  const paths: Record<NavIconName, React.ReactNode> = {
    home: <><path d="M7 20v-8.2L16 4l9 7.8V20h-6v-6h-6v6z" /><path d="M4 11.5 16 2l12 9.5" fill="none" stroke={`url(#${edge})`} strokeWidth="2.5" strokeLinecap="round" /></>,
    search: <><circle cx="13" cy="12" r="8" /><path d="m19 18 7 7" fill="none" stroke={`url(#${edge})`} strokeWidth="4" strokeLinecap="round" /></>,
    briefcase: <><rect x="4" y="9" width="24" height="16" rx="3" /><path d="M11 9V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3M4 15h24M14 15v3h4v-3" fill="none" stroke={`url(#${edge})`} strokeWidth="2.5" strokeLinejoin="round" /></>,
    bot: <><rect x="5" y="9" width="22" height="17" rx="6" /><path d="M16 4v5M13 4h6M10 16h2m8 0h2M12 22h8" fill="none" stroke={`url(#${edge})`} strokeWidth="2.5" strokeLinecap="round" /><circle cx="16" cy="4" r="2" /></>,
    wallet: <><path d="M5 8h20a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 2-3l15-3 2 4-15 3" /><path d="M20 14h8v6h-8a3 3 0 0 1 0-6Z" fill="none" stroke={`url(#${edge})`} strokeWidth="2.5" /><circle cx="21" cy="17" r="1" fill="#ffe28a" /></>,
    settings: <><path d="m16 3 2 2.5 3.2-.2 1.3 3 2.8 1.7-.8 3.1.8 3.1-2.8 1.7-1.3 3-3.2-.2-2 2.5-2-2.5-3.2.2-1.3-3-2.8-1.7.8-3.1-.8-3.1 2.8-1.7 1.3-3 3.2.2z" /><circle cx="16" cy="13.5" r="4" fill="#142d70" stroke={`url(#${edge})`} strokeWidth="2" /></>,
    spark: <><path d="m16 2 3.2 9.2L28 15l-8.8 3.8L16 28l-3.2-9.2L4 15l8.8-3.8z" /><path d="m26 2 1.2 3.3L30 6.5l-2.8 1.2L26 11l-1.2-3.3L22 6.5l2.8-1.2z" /></>
  };
  return <svg className={`nav-object ${className}`} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={face} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#b9ffff"/><stop offset=".34" stopColor="#21c5f5"/><stop offset=".7" stopColor="#5269f4"/><stop offset="1" stopColor="#bd68ff"/></linearGradient>
      <linearGradient id={edge} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffffff"/><stop offset=".5" stopColor="#8cf6ff"/><stop offset="1" stopColor="#9b72ff"/></linearGradient>
      <linearGradient id={side} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#1262b7"/><stop offset="1" stopColor="#20165f"/></linearGradient>
      <filter id={glow} x="-70%" y="-70%" width="240%" height="240%"><feGaussianBlur stdDeviation="1.2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <g filter={`url(#${glow})`} stroke="#c5fbff" strokeWidth="1.05" strokeLinejoin="round" paintOrder="stroke">
      <g fill={`url(#${side})`} transform="translate(0 4.2)">{paths[name]}</g>
      <g fill={`url(#${side})`} transform="translate(0 2.8)">{paths[name]}</g>
      <g fill={`url(#${face})`} transform="translate(0 .5)">{paths[name]}</g>
    </g>
    <path d="M7 8 12 4" stroke="#fff" strokeWidth="1.25" strokeLinecap="round" opacity=".9"/>
  </svg>;
}

export default function Home() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [todayLabel, setTodayLabel] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  const [activeTab, setActiveTab] = useState<"home" | "opportunities" | "production" | "assistants" | "income" | "account">("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [income, setIncome] = useState<Income[]>([]);
  const [walletAddress, setWalletAddress] = useState(DEFAULT_WALLET_ADDRESS);
  const [walletNetwork, setWalletNetwork] = useState("شبکه را مطابق دارایی دیجیتال و پلتفرم وارد کن");
  const [walletNotice, setWalletNotice] = useState("");
  const receivedByAsset = income.filter(item => item.received).reduce<Record<string, number>>((totals, item) => { const asset = item.currency.toUpperCase(); totals[asset] = (totals[asset] || 0) + item.amount; return totals; }, {});
  const receivedSummary = Object.entries(receivedByAsset).map(([asset, amount]) => `${amount.toFixed(4)} ${asset}`).join(" · ") || "هنوز دریافتی ثبت نشده";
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
  function saveWallet(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = walletAddress.trim();
    if (address && /\s/.test(address)) {
      setWalletNotice("آدرس کیف پول نباید فاصله یا خط جدید داشته باشد.");
      return;
    }
    localStorage.setItem("creativeops-wallet-v1", JSON.stringify({ address, network: walletNetwork }));
    window.dispatchEvent(new Event("creativeops-workspace-changed"));
    setWalletAddress(address);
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
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") || "").trim();
    if (!title) return;
    const payout = String(form.get("payout") || "نامشخص");
    setOpportunities(current => [{ id: crypto.randomUUID(), title, platform: String(form.get("platform") || "نامشخص"), pay: String(form.get("pay") || "نامشخص"), status: "نیازمند بررسی", stream: String(form.get("stream") || "نامشخص"), country: String(form.get("country") || "نامشخص"), payout, payoutProvider: String(form.get("payoutProvider") || "نامشخص"), withdrawalRoute: String(form.get("withdrawalRoute") || "نامشخص"), network: String(form.get("network") || "نامشخص"), minimum: String(form.get("minimum") || "نامشخص"), fee: String(form.get("fee") || "نامشخص"), kyc: String(form.get("kyc") || "نامشخص"), proofUrl: String(form.get("proofUrl") || "").trim() }, ...current]);
    event.currentTarget.reset();
  }
  function updateStatus(id: string, status: string) {
    setOpportunities(current => current.map(item => item.id === id ? { ...item, status } : item));
  }
  function removeOpportunity(id: string) {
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
        kycBankCountry: localStorage.getItem("creativeops-kyc-bank-country-v1") || "AM"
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
      const data = parsed as { app?: unknown; schemaVersion?: unknown; opportunities?: unknown; assistantRuns?: unknown; deliveries?: unknown; income?: unknown; earningsAudit?: unknown; wallet?: unknown; kycRecords?: unknown; kycResidence?: unknown; kycCitizenship?: unknown; kycBankCountry?: unknown };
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
      if (data.app !== "AI Creative Earnings" || data.schemaVersion !== 1 || !validOpportunities || !validAssistantRuns || !validDeliveries || !validIncome || !validEarningsAudit || !validWallet || !validKyc) throw new Error("invalid");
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
        kycBankCountry: localStorage.getItem("creativeops-kyc-bank-country-v1") || "AM"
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
  return (
    <main className="shell">
      {menuOpen && <button type="button" className="drawer-backdrop" aria-label="بستن منو" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? "drawer-open" : ""}`}>
        <div className="drawer-mobile-head">
          <div className="brand"><span className="brand-icon"><NavIcon name="spark" /></span><div><strong>CreativeOps</strong><small>AI EARNINGS STUDIO</small></div></div>
          <button type="button" className="drawer-close" aria-label="بستن منو" onClick={() => setMenuOpen(false)}>×</button>
        </div>
        <div className="brand desktop-brand"><span className="brand-icon"><NavIcon name="spark" /></span><div><strong>CreativeOps</strong><small>AI EARNINGS STUDIO</small></div></div>
        <div className="side-label">منوی اصلی</div>
        <div className="nav-group-label">فضای کاری</div>
        <button type="button" className={`nav-item ${activeTab === "home" ? "active" : ""}`} onClick={() => { setActiveTab("home"); setMenuOpen(false); }}><span className="nav-3d-icon"><NavIcon name="home" /></span> خانه</button>
        <button type="button" className={`nav-item ${activeTab === "opportunities" ? "active" : ""}`} onClick={() => { setActiveTab("opportunities"); setMenuOpen(false); }}><span className="nav-3d-icon"><NavIcon name="search" /></span> فرصت‌ها</button>
        <button type="button" className={`nav-item ${activeTab === "production" ? "active" : ""}`} onClick={() => { setActiveTab("production"); setMenuOpen(false); }}><span className="nav-3d-icon"><NavIcon name="briefcase" /></span> کارها و تولید</button>
        <button type="button" className={`nav-item ${activeTab === "assistants" ? "active" : ""}`} onClick={() => { setActiveTab("assistants"); setMenuOpen(false); }}><span className="nav-3d-icon"><NavIcon name="bot" /></span> دستیارها</button>
        <button type="button" className={`nav-item ${activeTab === "income" ? "active" : ""}`} onClick={() => { setActiveTab("income"); setMenuOpen(false); }}><span className="nav-3d-icon"><NavIcon name="wallet" /></span> درآمد</button>
        <div className="nav-group-label nav-more-label">حساب و تنظیمات</div>
        <button type="button" className={`nav-item ${activeTab === "account" ? "active" : ""}`} onClick={() => { setActiveTab("account"); setMenuOpen(false); }}><span className="nav-3d-icon"><NavIcon name="settings" /></span> حساب من</button>
        <div className="sidebar-bottom"><div className="avatar">AI</div><div><strong>AI Creative Earnings</strong><small>فضای کاری شخصی</small></div></div>
      </aside>

      <section className="main" id="overview">
        <header className="topbar"><button type="button" className="drawer-trigger" aria-label="بازکردن منو" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><span className="hamburger-3d" aria-hidden="true">☰</span><span>منو</span></button><div><div className="eyebrow">WORKSPACE / OVERVIEW</div><h1>استودیوی درآمد خلاق</h1><p>از پیدا کردن سفارش تا آماده‌سازی خروجی، همه‌چیز در یک جا.</p></div><div className="top-actions"><span className="live-dot">● محیط آزمایشی</span>{isOwner && <button type="button" className="secondary-button" onClick={() => setAdminMode(value => !value)}>{adminMode ? "بستن پنل مدیریت" : "پنل مدیریت"}</button>}<div className="date-chip">{todayLabel || "—"}</div></div></header>

        <section className="dashboard-hero" hidden={activeTab !== "home"}>
          <div className="dashboard-hero-copy">
            <span className="dashboard-kicker"><span className="dashboard-kicker-dot" /> AI CREATIVE EARNINGS</span>
            <h2>مرکز فرماندهی<br/><em>درآمد خلاق</em></h2>
            <p>فرصت‌های معتبر را پیدا کن، سفارش‌ها را مدیریت کن و تولید محتوا را با دستیارهای هوشمند پیش ببر.</p>
            <div className="dashboard-hero-actions">
              <button type="button" className="dashboard-primary-action" onClick={() => setActiveTab("opportunities")}><NavIcon name="search"/> مشاهده فرصت‌ها <span>←</span></button>
              <button type="button" className="dashboard-secondary-action" onClick={() => setActiveTab("assistants")}><NavIcon name="bot"/> ورود به دستیارها</button>
            </div>
            <div className="dashboard-trust-line"><span>●</span> بدون سپرده اجباری · بررسی کشور و پرداخت پیش از اقدام</div>
          </div>
          <div className="dashboard-visual-stage" aria-label="نمای گرافیکی استودیوی هوش مصنوعی">
            <div className="stage-halo stage-halo-one"/><div className="stage-halo stage-halo-two"/>
            <div className="stage-orbit"><span className="orbit-node node-one"/><span className="orbit-node node-two"/><span className="orbit-node node-three"/></div>
            <div className="stage-core"><div className="stage-core-inner"><NavIcon name="spark"/><strong>AI</strong><small>CREATIVE STUDIO</small></div></div>
            <div className="stage-float stage-float-top"><NavIcon name="search"/><span><b>DISCOVER</b><small>فرصت‌یابی</small></span></div>
            <div className="stage-float stage-float-right"><NavIcon name="bot"/><span><b>ASSISTANTS</b><small>تولید هوشمند</small></span></div>
            <div className="stage-float stage-float-bottom"><NavIcon name="wallet"/><span><b>EARNINGS</b><small>ثبت دریافتی</small></span></div>
          </div>
        </section>

        <section className="dashboard-quick-area" hidden={activeTab !== "home"}>
          <div className="dashboard-section-title"><div><span className="eyebrow">WORKSPACE NAVIGATION</span><h2>فضای کاری شما</h2></div><span>دسترسی سریع به بخش‌های اصلی</span></div>
          <div className="dashboard-launch-grid">
            <button type="button" className="dashboard-launch-card launch-opportunities" onClick={() => setActiveTab("opportunities")}><span className="launch-icon"><NavIcon name="search"/></span><span className="launch-copy"><b>فرصت‌های درآمدی</b><small>کشف و بررسی سفارش‌های جهانی</small></span><span className="launch-arrow">↗</span></button>
            <button type="button" className="dashboard-launch-card launch-production" onClick={() => setActiveTab("production")}><span className="launch-icon"><NavIcon name="briefcase"/></span><span className="launch-copy"><b>کارها و تولید</b><small>مدیریت سفارش و تحویل محتوا</small></span><span className="launch-arrow">↗</span></button>
            <button type="button" className="dashboard-launch-card launch-assistants" onClick={() => setActiveTab("assistants")}><span className="launch-icon"><NavIcon name="bot"/></span><span className="launch-copy"><b>دستیارهای هوشمند</b><small>اجرای گردش‌کار و کنترل کیفیت</small></span><span className="launch-arrow">↗</span></button>
            <button type="button" className="dashboard-launch-card launch-income" onClick={() => setActiveTab("income")}><span className="launch-icon"><NavIcon name="wallet"/></span><span className="launch-copy"><b>درآمد و پرداخت‌ها</b><small>پیگیری دریافتی‌های واقعی</small></span><span className="launch-arrow">↗</span></button>
          </div>
        </section>

        <section className="dashboard-metrics" hidden={activeTab !== "home"}>
          <div className="dashboard-section-title"><div><span className="eyebrow">LIVE WORKSPACE DATA</span><h2>وضعیت فعالیت</h2></div><span>اطلاعات ثبت‌شده در این دستگاه</span></div>
          <div className="dashboard-metric-grid">
            <article className="dashboard-metric metric-cyan"><span className="metric-icon"><NavIcon name="search"/></span><div><small>فرصت‌های ثبت‌شده</small><strong>{opportunities.length}</strong><span>ذخیره‌شده برای بررسی</span></div></article>
            <article className="dashboard-metric metric-blue"><span className="metric-icon"><NavIcon name="briefcase"/></span><div><small>سفارش‌های تولید</small><strong>{deliveries.length}</strong><span>در فهرست کارها</span></div></article>
            <article className="dashboard-metric metric-violet"><span className="metric-icon"><NavIcon name="bot"/></span><div><small>تحویل‌های موفق</small><strong>{deliveries.filter(item => item.status === "تحویل شد").length}</strong><span>ثبت‌شده در فضای کاری</span></div></article>
            <article className="dashboard-metric metric-gold"><span className="metric-icon"><NavIcon name="wallet"/></span><div><small>دارایی‌های دریافتی</small><strong>{Object.keys(receivedByAsset).length}</strong><span>{receivedSummary}</span></div></article>
          </div>
        </section>

        <section className="dashboard-bottom-grid" hidden={activeTab !== "home"}>
          <div className="dashboard-process-panel">
            <div className="dashboard-section-title"><div><span className="eyebrow">HOW IT WORKS</span><h2>مسیر تبدیل فرصت به درآمد</h2></div><span className="process-count">۰۵ مرحله</span></div>
            <div className="dashboard-process-list">{workflow.map((item, index) => <div className="dashboard-process-row" key={item.number}><span className="process-index">{item.number}</span><div><b>{item.title}</b><p>{item.detail}</p></div><span className="process-state">{index === 0 ? "کشف" : index === 1 ? "بررسی" : index === 2 ? "تولید" : index === 3 ? "بازبینی" : "تحویل"}</span></div>)}</div>
          </div>
          <aside className="dashboard-income-panel"><span className="eyebrow">REAL PAYOUT TRACKER</span><span className="income-panel-icon"><NavIcon name="wallet"/></span><h2>دریافتی واقعی</h2><strong className="income-panel-number">{Object.keys(receivedByAsset).length}</strong><p>نوع ارز یا دارایی ثبت‌شده</p><div className="income-panel-summary">{receivedSummary}</div><button type="button" onClick={() => setActiveTab("income")}>مشاهده دفتر درآمد <span>←</span></button></aside>
        </section>

        <details className="compact-section" id="tools" hidden={activeTab !== "account"}><summary>ابزارهای هوش مصنوعی و دسترسی‌ها</summary><section className="panel tools-panel"><div className="panel-head"><div><span className="eyebrow">PROJECT CREATIVE TOOLKIT</span><h2>ابزارهای پروژه و دسترسی‌ها</h2></div><span className="free-tag">اولویت با رایگان‌ها</span></div><div className="tool-grid">{tools.map((tool) => <article className="tool-card" key={tool.mark}><div className="tool-mark">{tool.mark}</div><div><strong>{tool.name}</strong><p>{tool.note}</p><small>{tool.status}</small><a href={tool.url} target="_blank" rel="noreferrer" style={{display:"inline-block",marginTop:7,color:"#b9a4ff",fontSize:10,textDecoration:"none"}}>بازکردن ابزار ↗</a></div></article>)}</div><p className="footnote">این ابزارها سرویس‌های جداگانه‌اند و بر اساس دسترسی حساب کاربر استفاده می‌شوند؛ نمایش آن‌ها به معنی اتصال مستقیم API به اپ یا بازار سفارش نیست. سهمیه، دسترسی منطقه‌ای، واترمارک و مجوز تجاری را پیش از استفاده بررسی کن.</p></section></details>

        <details className="compact-section" id="accounts" hidden={activeTab !== "account" && activeTab !== "income"} open={activeTab === "income"}><summary>حساب کاربری و همگام‌سازی ابری</summary><AccountConnections /><CloudWorkspaceSync /></details>
        {isOwner && adminMode && activeTab === "account" && <KycPaymentIntelligence />}

        <details className="compact-section" id="income-hub" hidden={activeTab !== "income"} open={activeTab === "income"}><summary>مسیرهای درآمدی و امکانات پروژه</summary><section className="panel income-hub">
          <div className="panel-head"><div><span className="eyebrow">MULTI-STREAM INCOME</span><h2>مرکز درآمد چندگانه · AI Income Hub</h2><p className="hub-intro">پروژه مستقل AI Creative Earnings؛ هیچ بخش ایردراپ یا تسک رمزارزی AIRDROP AI در این داشبورد ادغام نمی‌شود.</p></div><span className="free-tag">شروع با هزینه صفر</span></div>
          <p className="hub-intro">هفت مسیر درآمدی: نگارش متن و مقاله، تولید موسیقی، رأی‌گیری و داوری آهنگ، نظرسنجی و تحقیقات بازار، تولید تصویر، تولید ویدئو، و میکروتسک و تست وب‌سایت در مرورگر. این پروژه کاملاً جدا از AIRDROP AI است؛ اطلاعات، کیف پول‌ها و گزارش‌های ایردراپ وارد این پروژه نمی‌شوند. هر فرصت پیش از شروع از نظر اعتبار، کشور مجاز، زمان، حداقل برداشت و روش پرداخت بررسی می‌شود.</p>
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
          </div>
          <div className="income-manager" id="income-manager">
            <div><span className="eyebrow">INCOME MANAGER</span><h3>مدیریت یکپارچه درآمد</h3><p>درآمد هر مسیر جداگانه ثبت می‌شود؛ هر ارز یا دارایی با نماد خودش نگهداری می‌شود و مقادیر متفاوت بدون نرخ تبدیل تأییدشده با هم مخلوط نمی‌شوند.</p></div>
            <div className="income-manager-stats"><div><small>مسیرهای درآمدی</small><strong>۷</strong></div><div><small>درآمد تأییدشده</small><strong>{receivedSummary}</strong></div><div><small>هزینه ابزار</small><strong>ثبت نشده</strong></div></div>
          </div>
          <p className="hub-footnote">فید زنده فعلی هشت منبع عمومی دارد: LaborX، Subnano، Superteam Earn، Dealwork AI، Remotive، Himalayas، Remote OK و Taskmarket. سه تابلوی شغلی استخدامی به معنی سفارش فریلنسری یا پرداخت تضمین‌شده نیستند؛ ۱۹ منبع دیگر فقط در کاتالوگ بررسی‌اند و یک منبع به دلیل محدودیت قطعی رد شده است. برای نظرسنجی و داوری موسیقی هنوز همه زیرشاخه‌ها فید اختصاصی متصل ندارند. هیچ درآمدی تضمین‌شده نیست؛ ثبت‌نام، احراز هویت، ارسال سفارش و تأییدهای مالی فقط با تأیید کاربر انجام می‌شود.</p>
        </section></details>

        <div hidden={activeTab !== "opportunities"}><OpportunityDiscovery onAdd={(lead) => setOpportunities(current =>
          current.some(item => item.id === lead.id || (item.proofUrl && item.proofUrl === lead.proofUrl))
            ? current
            : [{ ...lead }, ...current]
)} /></div>
        <div hidden={activeTab !== "production"}><CreativeProducer /><QualityReviewer /><DeliveryAssistant /></div>
        <div hidden={activeTab !== "assistants"}><EarningsAuditor />{isOwner && adminMode && <><AssistantPipeline /><OrchestrationManager /></>}</div>

        {isOwner && adminMode && activeTab === "opportunities" && <PlatformReviewCatalog
          existingPlatforms={opportunities.map(item => item.platform)}
          onAdd={(lead) => setOpportunities(current =>
            current.some(item => item.id === lead.id) ? current : [{ ...lead }, ...current]
          )}
        />}

        {isOwner && adminMode && activeTab === "opportunities" && <section className="panel vetted-opportunities" id="verified-opportunities">
          <div className="panel-head"><div><span className="eyebrow">PAYMENT EVIDENCE</span><h2>نمونه پلتفرم‌های دارای مستندات رسمی پرداخت</h2></div><span className="free-tag">بدون سپرده اولیه</span></div>
          <p className="hub-intro">این نمونه‌ها فرصت قطعی یا درآمد تضمین‌شده نیستند؛ فقط برخی شرایط پرداخت و کارمزدشان در منبع رسمی مستند شده است. مسیرهای فیات و رمزارزی بدون اولویت و بر اساس دسترسی واقعی کشور، احراز هویت، هزینه و امکان برداشت بررسی می‌شوند.</p>
          <div className="lead-grid">
            <article className="saved-opportunity"><div><strong>Subnano · فروش محتوای دیجیتال</strong><p>پرداخت سازنده به‌ازای هر فروش تأییدشده به کیف پول Nano یا آدرس Base برای USDC ارسال می‌شود. حداقل موجودی برداشت ندارد.</p><p className="opportunity-meta">کارمزد: ۷.۵٪ برای Nano و ۱۵٪ برای USDC · محدودیت کشور و KYC: نیازمند بررسی حساب</p><a href="https://subnano.ai/faq" target="_blank" rel="noreferrer">FAQ رسمی و شرایط پرداخت ↗</a></div><span className="status">نیازمند بررسی حساب</span></article>
            <article className="saved-opportunity"><div><strong>LaborX · سفارش‌های فریلنسری</strong><p>پرداخت رمزارزی از طریق قراردادهای پلتفرم؛ Ethereum و BNB Chain و استیبل‌کوین‌هایی مانند USDT و USDC پشتیبانی می‌شوند.</p><p className="opportunity-meta">کارمزد پایه فریلنسر: ۱۰٪ · کشور، KYC و جزئیات برداشت: نیازمند بررسی حساب</p><a href="https://laborx.com/vacancies/crypto" target="_blank" rel="noreferrer">صفحه رسمی پرداخت‌های رمزارزی ↗</a></div><span className="status">نیازمند بررسی حساب</span></article>
          </div>
          <p className="hub-footnote">هیچ روش پرداختی از پیش برتری یا ممنوعیت عمومی ندارد؛ PayPal، Payoneer، Wise، کارت و برداشت بانکی هم مانند رمزارز فقط پس از بررسی دسترسی کشور، KYC، مالکیت حساب، کارمزد و حداقل برداشت ارزیابی می‌شوند. هیچ Deposit، خرید یا اشتراک اجباری پذیرفته نیست و هیچ محدودیت کشوری را با VPN یا اطلاعات نادرست دور نمی‌زنیم.</p>
        </section>}

        <section className="bottom-grid" hidden={activeTab !== "opportunities" && activeTab !== "production"}><div className="panel" id="opportunities" hidden={activeTab !== "opportunities"}><span className="eyebrow">OPPORTUNITY RADAR</span><h2>فرصت‌های درآمدی</h2><form onSubmit={addOpportunity} className="opportunity-form">
              <input name="title" required placeholder="عنوان فرصت / سفارش" aria-label="عنوان فرصت"/>
              <input name="platform" placeholder="نام پلتفرم / کارفرما" aria-label="پلتفرم"/>
              <input name="pay" placeholder="مبلغ و واحد پاداش" aria-label="مبلغ و پاداش"/>
              <select name="stream" aria-label="مسیر درآمدی"><option value="نوشتن و مقاله">نوشتن و مقاله</option><option value="موسیقی و صدا">موسیقی و صدا</option><option value="رأی‌گیری آهنگ">رأی‌گیری آهنگ</option><option value="نظرسنجی">نظرسنجی و تحقیقات بازار</option><option value="عکس و ویدئو">عکس و ویدئو</option><option value="میکروتسک و تست وب">میکروتسک و تست وب</option></select>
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
                <select aria-label="وضعیت بررسی فرصت" value={item.status} onChange={e => updateStatus(item.id, e.target.value)}>
                  <option>نیازمند بررسی</option><option>در حال بررسی</option><option>رد شد</option><option>درخواست ارسال شد</option><option>پذیرفته شد</option><option>تحویل شد</option><option>پرداخت شد</option>
                </select>
                <button type="button" className="remove-opportunity" onClick={() => removeOpportunity(item.id)} aria-label="حذف فرصت">×</button>
              </article>)}</div>}</div><div className="panel" id="production" hidden={activeTab !== "production"}><span className="eyebrow">CREATION DESK</span><h2>میز تولید و پیگیری تحویل</h2>
          <form className="opportunity-form" onSubmit={addDelivery}><input name="deliveryTitle" required placeholder="عنوان سفارش / نوع محتوا" aria-label="عنوان سفارش"/><input name="client" placeholder="مشتری یا پلتفرم" aria-label="مشتری"/><input name="due" type="date" aria-label="مهلت تحویل"/><button type="submit">+ ثبت سفارش تولید</button></form>
          {deliveries.length === 0 ? <div className="empty-state"><span>✧</span><strong>هنوز سفارش تولیدی ثبت نشده</strong><p>سفارش پذیرفته‌شده را دستی ثبت و تا تحویل پیگیری کن؛ اطلاعات پس از ورود و فعال‌بودن همگام‌سازی در فضای ابری نیز نگهداری می‌شود.</p></div> : <div className="saved-opportunities">{deliveries.map(item => <article className="saved-opportunity" key={item.id}><div><strong>{item.title}</strong><p>{item.client}{item.due ? " · مهلت: "+item.due : ""}</p></div><select aria-label="وضعیت تحویل" value={item.status} onChange={e => setDeliveries(rows => rows.map(row => row.id === item.id ? {...row,status:e.target.value} : row))}><option>در حال آماده‌سازی</option><option>در انتظار بازبینی</option><option>آماده تحویل</option><option>تحویل شد</option><option>لغو شد</option></select><button type="button" className="remove-opportunity" onClick={() => setDeliveries(rows => rows.filter(row => row.id !== item.id))} aria-label="حذف سفارش">×</button></article>)}</div>}
        </div></section>
        <section className="panel income-log" hidden={activeTab !== "income"}><div className="panel-head"><div><span className="eyebrow">PAYMENT TRACKER</span><h2>ثبت درآمد و پرداخت‌ها</h2></div><span className="free-tag">ثبت دستی و شفاف</span></div><p className="hub-intro">پرداخت فیات یا رمزارزی را فقط پس از دریافت واقعی ثبت کن؛ مبلغ مورد انتظار یا پرداخت در انتظار، درآمد دریافتی محسوب نمی‌شود. اطلاعات این دفتر ابتدا در همین دستگاه ذخیره و پس از ورود، طبق وضعیت همگام‌سازی حساب به فضای ابری منتقل می‌شود.</p>
          <form className="income-form" onSubmit={addIncome}><input name="incomeSource" required placeholder="منبع درآمد / سفارش" aria-label="منبع درآمد"/><input name="amount" type="number" min="0.01" step="0.01" required placeholder="مبلغ" aria-label="مبلغ"/><input name="currency" required maxLength={20} pattern="[A-Za-z0-9._-]{2,20}" placeholder="نماد ارز یا توکن، مثلاً USD، EUR یا USDT" aria-label="نماد ارز یا توکن"/><label className="received-check"><input name="received" type="checkbox"/> واقعاً دریافت شده</label><button type="submit">+ ثبت درآمد</button></form>
          {income.length === 0 ? <div className="empty-state"><span>¤</span><strong>هنوز پرداختی ثبت نشده</strong><p>درآمد واقعی را پس از دریافت ثبت کن.</p></div> : <div className="saved-opportunities">{income.map(item => <article className="saved-opportunity" key={item.id}><div><strong>{item.source}</strong><p>{item.date} · {item.amount.toFixed(2)} {item.currency}</p></div><label className="received-check"><input type="checkbox" checked={item.received} onChange={e => setIncome(rows => rows.map(row => row.id === item.id ? {...row,received:e.target.checked} : row))}/>{item.received ? "دریافت شده" : "در انتظار دریافت"}</label><button type="button" className="remove-opportunity" onClick={() => setIncome(rows => rows.filter(row => row.id !== item.id))} aria-label="حذف درآمد">×</button></article>)}</div>}
        </section>

        <details className="compact-section" id="wallet" hidden={activeTab !== "account"}><summary>کیف پول و تنظیمات دریافت</summary><section className="panel wallet-panel">
          <div className="panel-head"><div><span className="eyebrow">PAYOUT DESTINATION</span><h2>کیف پول دریافت درآمد</h2></div><span className="free-tag">ذخیره محلی</span></div>
          <p className="hub-intro">این بخش فقط مقصد دریافت را نگه می‌دارد و خودش پرداخت یا اتصال کیف پول انجام نمی‌دهد. آدرس و شبکه باید دقیقاً با توکن و روش برداشت پلتفرم یکی باشد. برای شبکه‌ها یا دارایی‌های مختلف، آدرس و شبکه متناظر را جداگانه بررسی کن؛ این بخش فقط یک مقصد عمومی را ذخیره می‌کند و پس از ورود، طبق وضعیت همگام‌سازی حساب به فضای ابری نیز منتقل می‌شود.</p>
          <form className="opportunity-form" onSubmit={saveWallet}>
            <input name="walletAddress" value={walletAddress} onChange={e => setWalletAddress(e.target.value)} placeholder="آدرس عمومی کیف پول برای شبکه انتخابی" aria-label="آدرس عمومی کیف پول" autoComplete="off" spellCheck={false}/>
            <input aria-label="شبکه کیف پول" value={walletNetwork} onChange={e => setWalletNetwork(e.target.value)} placeholder="شبکه: Solana، Bitcoin، TON، TRON، Base و غیره"/>
            <button type="submit">ذخیره آدرس</button>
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

        <nav className="mobile-bottom-nav" aria-label="ناوبری اصلی">
          <button type="button" className={activeTab === "home" ? "active" : ""} aria-current={activeTab === "home" ? "page" : undefined} onClick={() => setActiveTab("home")}><span className="nav-3d-icon"><NavIcon name="home" /></span><small>خانه</small></button>
          <button type="button" className={activeTab === "opportunities" ? "active" : ""} aria-current={activeTab === "opportunities" ? "page" : undefined} onClick={() => setActiveTab("opportunities")}><span className="nav-3d-icon"><NavIcon name="search" /></span><small>فرصت‌ها</small></button>
          <button type="button" className={activeTab === "production" ? "active" : ""} aria-current={activeTab === "production" ? "page" : undefined} onClick={() => setActiveTab("production")}><span className="nav-3d-icon"><NavIcon name="briefcase" /></span><small>کارها</small></button>
          <button type="button" className={activeTab === "assistants" ? "active" : ""} aria-current={activeTab === "assistants" ? "page" : undefined} onClick={() => setActiveTab("assistants")}><span className="nav-3d-icon"><NavIcon name="bot" /></span><small>دستیارها</small></button>
          <button type="button" className={activeTab === "income" ? "active" : ""} aria-current={activeTab === "income" ? "page" : undefined} onClick={() => setActiveTab("income")}><span className="nav-3d-icon"><NavIcon name="wallet" /></span><small>درآمد</small></button>
        </nav>
        <footer id="deliveries"><span>CREATIVEOPS · نسخه ۰.۲.۰</span><span>ساخته‌شده برای گردش‌کار کم‌هزینه و شفاف</span></footer>
      </section>
    </main>
  );
}

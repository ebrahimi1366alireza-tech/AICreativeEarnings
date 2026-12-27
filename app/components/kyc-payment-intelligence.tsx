"use client";

import { useEffect, useMemo, useState } from "react";

type RequirementStatus = "required" | "not_required" | "unknown";

type KycRecord = {
  id: string;
  platform: string;
  url: string;
  kyc: "none" | "id" | "address" | "selfie" | "unknown";
  kycMethods?: Array<"id" | "address" | "selfie">;
  iranianPassport: "accepted" | "rejected" | "unknown";
  passportAcceptanceByCitizenship?: Record<string, "accepted" | "rejected" | "unknown">;
  countryAccess: "allowed" | "blocked" | "unknown";
  countryAccessByResidence?: Record<string, "allowed" | "blocked" | "unknown">;
  paymentCountryAccessByBank?: Record<string, "allowed" | "blocked" | "unknown">;
  addressDocumentAcceptanceByResidence?: Record<string, "accepted" | "rejected" | "unknown">;
  emailVerification?: RequirementStatus;
  phoneVerification?: RequirementStatus;
  addressVerification?: RequirementStatus;
  birthDateVerification?: RequirementStatus;
  payout: "direct-crypto" | "platform-wallet" | "fiat" | "unknown";
  cost: "free" | "fee" | "deposit" | "unknown";
  asset: string;
  network: string;
  minimum: string;
  fee: string;
  evidenceUrl: string;
  evidenceByDimension?: Partial<Record<"citizenship" | "residence" | "payout" | "kyc" | "address" | "fees", string>>;
  checkedAt: string;
};

const seed: KycRecord[] = [
  ["LaborX","https://laborx.com/"],["Subnano","https://subnano.ai/"],
  ["Taskmarket","https://taskmarket.dev/"],["MoltJobs","https://moltjobs.io/"],
  ["Getly","https://www.getly.store/"],["Gibwork","https://gib.work/"],
  ["BasedAgents","https://basedagents.ai/"],["Monero.Jobs","https://monero.jobs/"],
  ["XMRBazaar","https://xmrbazaar.com/"],["make.fun","https://make.fun/"],
  ["AgentHansa","https://www.agenthansa.com/"],["t2000","https://t2000.ai/"],
  ["Agentizable","https://agentizable.ai/"],["Upwork","https://www.upwork.com/"],
  ["Fiverr","https://www.fiverr.com/"],
  ["Microworker.app","https://microworker.app/"],
  ["AnoWorks","https://www.anoworks.app/"],
  ["CryptoTask","https://www.cryptotask.org/"],
  ["HireForHumans","https://hireforhumans.com/"],
  ["Stacker News","https://stacker.news/"],
  ["Microlancer","https://microlancer.io/"],
  ["Loopuman","https://loopuman.com/for-workers"],
  ["Humanbased","https://humanbased.ai/contributors"],
  ["Clickworker","https://www.clickworker.com/"],
  ["Prolific","https://www.prolific.com/"],
  ["Superteam Earn","https://superteam.fun/earn/bounties"],
  ["Kyzzen","https://www.kyzzen.io/bounties"],
  ["Airaa","https://airaa.xyz/for-creators"],
  ["ClipRush","https://www.cliprush.net/"],
  ["ClipFlip","https://www.clipflip.io/creator"],
  ["Drip Haus","https://drip.haus/creators"],
  ["Scribble Network","https://scribble.network/creators"],
  ["GIMI","https://www.gimi.co/creators"],
  ["AI Film Contests","https://aifilmcontests.com/"],
  ["Sapien","https://www.sapien.io/"],
  ["PublicAI","https://publicai.io/"],
  ["Genesis / Onfin","https://genesis.onfin.io/en"],
  ["Kolo Ambassadors","https://ambassadors.kolo.xyz/"],
  ["Zealy","https://zealy.io/"],
  ["Layer3","https://layer3.xyz/"],
  ["Dealwork AI","https://dealwork.ai/"],
  ["Bountycaster","https://bountycaster.xyz/"],
  ["PeakD","https://peakd.com/"],
  ["3Speak","https://3speak.tv/"],
  ["TaskOn","https://taskon.xyz/"],
  ["QuestN","https://questn.com/"],
  ["Monero Bounties","https://bounties.monero.social/"],
  ["TaskForce","https://www.task-force.app/"],
  ["OpenJobs","https://openjobs.global/"],
  ["Clustly","https://clustly.ai/"],
  ["Frantic","https://gofrantic.com/"]
].map(([platform,url]) => ({
  id: platform.toLowerCase().replace(/[^a-z0-9]+/g,"-"), platform, url,
  kyc:"unknown" as const, iranianPassport:"unknown" as const,
  countryAccess:"unknown" as const, payout:"unknown" as const, cost:"unknown" as const,
  asset:"", network:"", minimum:"نامشخص", fee:"نامشخص", evidenceUrl:"", checkedAt:""
})).map(item => item.id === "superteam-earn" ? {
  ...item,
  countryAccessByResidence: { AM: "unknown" as const, IR: "unknown" as const },
  passportAcceptanceByCitizenship: { IR: "unknown" as const },
  paymentCountryAccessByBank: { AM: "unknown" as const },
  evidenceUrl: "https://docs.superteam.fun/the-superteam-handbook/community/faqs/superteam-earn-faq",
  evidenceByDimension: {
    residence: "https://superteam.fun/earn/regions/armenia",
    kyc: "https://docs.superteam.fun/the-superteam-handbook/community/faqs/superteam-earn-faq",
    payout: "https://docs.superteam.fun/the-superteam-handbook/community/faqs/superteam-earn-faq"
  },
  checkedAt: "2026-12-24"
} : item);

// ISO 3166-1 alpha-2 country/territory codes. Names are localized by the browser.
const COUNTRY_CODES = `AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(" ");
const regionNames = new Intl.DisplayNames(["fa"], { type: "region" });
const COUNTRIES = COUNTRY_CODES.map(code => ({ code, name: regionNames.of(code) || code }))
  .sort((a,b) => a.name.localeCompare(b.name, "fa"));
const countryName = (code:string) => COUNTRIES.find(c => c.code === code)?.name || code;

const labels = {
  kyc: { none:"بدون KYC", id:"مدرک هویتی / پاسپورت", address:"مدرک آدرس / مالیات", selfie:"سلفی / زنده‌سنجی", unknown:"نامشخص" },
  iranianPassport: { accepted:"پذیرفته می‌شود", rejected:"پذیرفته نمی‌شود", unknown:"بررسی نشده" },
  countryAccess: { allowed:"کشور محل اقامت مجاز", blocked:"کشور محل اقامت مسدود", unknown:"نامشخص" },
  payout: { "direct-crypto":"مستقیم به کیف پول", "platform-wallet":"موجودی داخلی پلتفرم", fiat:"فقط فیات", unknown:"نامشخص" },
  cost: { free:"رایگان، بدون سپرده", fee:"هزینه / اشتراک اجباری", deposit:"سپرده / وثیقه اجباری", unknown:"نامشخص" }
};

type Filter = "all" | "ready" | "review" | "blocked";

function isKycRecord(value: unknown): value is KycRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  const oneOf = (candidate: unknown, allowed: string[]) => typeof candidate === "string" && allowed.includes(candidate);
  const validCountryMap = (candidate: unknown, allowed: string[]) => candidate === undefined ||
    (Boolean(candidate) && typeof candidate === "object" && !Array.isArray(candidate) &&
      Object.entries(candidate as Record<string, unknown>).every(([code, status]) => /^[A-Z]{2}$/.test(code) && oneOf(status, allowed)));
  const validMainEvidence = typeof item.evidenceUrl === "string" && (item.evidenceUrl === "" || item.evidenceUrl.startsWith("https://"));
  const validEvidence = item.evidenceByDimension === undefined ||
    (Boolean(item.evidenceByDimension) && typeof item.evidenceByDimension === "object" && !Array.isArray(item.evidenceByDimension) &&
      Object.entries(item.evidenceByDimension as Record<string, unknown>).every(([key, value]) =>
        ["citizenship", "residence", "payout", "kyc", "address", "fees"].includes(key) &&
        typeof value === "string" && (value === "" || value.startsWith("https://"))));
  return typeof item.id === "string" && item.id.length > 0 && item.id.length <= 120 &&
    typeof item.platform === "string" && item.platform.length > 0 && item.platform.length <= 160 &&
    typeof item.url === "string" && item.url.startsWith("https://") && validMainEvidence && validEvidence &&
    oneOf(item.kyc, ["none", "id", "address", "selfie", "unknown"]) &&
    (item.kycMethods === undefined || (Array.isArray(item.kycMethods) && item.kycMethods.length <= 3 && item.kycMethods.every(method => oneOf(method, ["id", "address", "selfie"])) && new Set(item.kycMethods).size === item.kycMethods.length)) &&
    oneOf(item.iranianPassport, ["accepted", "rejected", "unknown"]) &&
    validCountryMap(item.passportAcceptanceByCitizenship, ["accepted", "rejected", "unknown"]) &&
    oneOf(item.countryAccess, ["allowed", "blocked", "unknown"]) &&
    validCountryMap(item.countryAccessByResidence, ["allowed", "blocked", "unknown"]) &&
    validCountryMap(item.paymentCountryAccessByBank, ["allowed", "blocked", "unknown"]) &&
    validCountryMap(item.addressDocumentAcceptanceByResidence, ["accepted", "rejected", "unknown"]) &&
    ["emailVerification", "phoneVerification", "addressVerification", "birthDateVerification"].every(key =>
      item[key] === undefined || oneOf(item[key], ["required", "not_required", "unknown"])) &&
    oneOf(item.payout, ["direct-crypto", "platform-wallet", "fiat", "unknown"]) &&
    oneOf(item.cost, ["free", "fee", "deposit", "unknown"]) &&
    ["asset", "network", "minimum", "fee", "evidenceUrl", "checkedAt"].every(key => typeof item[key] === "string");
}

function readiness(item: KycRecord, residence: string, citizenship: string, bankCountry: string) {
  const methods = item.kycMethods ?? (item.kyc === "id" || item.kyc === "address" || item.kyc === "selfie" ? [item.kyc] : []);
  const countryAccess = item.countryAccessByResidence?.[residence] ?? "unknown";
  const paymentCountryAccess = item.paymentCountryAccessByBank?.[bankCountry] ?? "unknown";
  const passportAcceptance = item.passportAcceptanceByCitizenship?.[citizenship] ?? (citizenship === "IR" ? item.iranianPassport : "unknown");
  const addressDocumentAcceptance = item.addressDocumentAcceptanceByResidence?.[residence] ?? "unknown";
  const requirementsKnown = [item.emailVerification, item.phoneVerification, item.addressVerification, item.birthDateVerification].every(value => value === "required" || value === "not_required");
  // Passport acceptance matters only when an identity document is actually required.
  if ((methods.includes("id") && passportAcceptance === "rejected") ||
      (methods.includes("address") && addressDocumentAcceptance === "rejected") || countryAccess === "blocked" ||
      paymentCountryAccess === "blocked" || item.cost === "fee" || item.cost === "deposit") return "blocked";
  const payoutDetailsComplete = item.payout === "direct-crypto"
    ? Boolean(item.asset.trim() && item.network.trim())
    : item.payout === "fiat"
      ? Boolean(item.asset.trim())
      : false;
  const identityRequirementSatisfied = item.kyc !== "unknown" && methods.every(method =>
    method === "id" ? passportAcceptance === "accepted" :
    method === "address" ? addressDocumentAcceptance === "accepted" : method === "selfie");
  const evidence = item.evidenceByDimension || {};
  const dimensionEvidenceComplete = Boolean(evidence.residence?.startsWith("https://") &&
    evidence.payout?.startsWith("https://") && evidence.kyc?.startsWith("https://") &&
    evidence.fees?.startsWith("https://") &&
    (!methods.includes("id") || evidence.citizenship?.startsWith("https://")) &&
    (!methods.includes("address") || evidence.address?.startsWith("https://")));
  if (identityRequirementSatisfied && countryAccess === "allowed" && paymentCountryAccess === "allowed" &&
      payoutDetailsComplete && requirementsKnown && item.cost === "free" && item.minimum.trim() &&
      item.fee.trim() && item.evidenceUrl.startsWith("https://") && dimensionEvidenceComplete) return "ready";
  return "review";
}

export default function KycPaymentIntelligence() {
  const [records,setRecords] = useState<KycRecord[]>(seed);
  const [loaded,setLoaded] = useState(false);
  const [filter,setFilter] = useState<Filter>("all");
  const [residence,setResidence] = useState("AM");
  const [citizenship,setCitizenship] = useState("IR");
  const [bankCountry,setBankCountry] = useState("AM");
  const [newName,setNewName] = useState("");
  const [newUrl,setNewUrl] = useState("");
  const [notice,setNotice] = useState("");
  const [remoteReady,setRemoteReady] = useState(false);
  const [handoffBusy,setHandoffBusy] = useState<string | null>(null);\n  const [eligibilityReviewedIds,setEligibilityReviewedIds] = useState<Set<string>>(new Set());
  const [syncStatus,setSyncStatus] = useState("در حال بررسی همگام‌سازی حساب…");

  useEffect(() => {
    function restoreFromLocalStorage() {
      try {
        const raw = localStorage.getItem("creativeops-kyc-intelligence-v1");
        if (raw) {
          const saved = JSON.parse(raw) as KycRecord[];
          if (Array.isArray(saved) && saved.length <= 500 && saved.every(isKycRecord)) {
            const byId = new Map(saved.map(x => [x.id,x]));
            setRecords(seed.map(x => byId.get(x.id) || x).concat(saved.filter(x => !seed.some(s => s.id === x.id))));
          }
        }
      } catch { /* keep safe defaults */ }
      const savedResidence = localStorage.getItem("creativeops-kyc-residence-v2") || localStorage.getItem("creativeops-kyc-residence-v1");
      if (savedResidence) setResidence(savedResidence === "ارمنستان" ? "AM" : savedResidence === "ایران" ? "IR" : savedResidence);
      const savedCitizenship = localStorage.getItem("creativeops-kyc-citizenship-v1");
      if (savedCitizenship) setCitizenship(savedCitizenship);
      const savedBankCountry = localStorage.getItem("creativeops-kyc-bank-country-v1");
      if (savedBankCountry) setBankCountry(savedBankCountry);
    }
    restoreFromLocalStorage();
    setLoaded(true);
    fetch("/api/kyc-intelligence", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("cloud profile unavailable");
        return response.json();
      })
      .then(payload => {
        if (Array.isArray(payload.records)) {
          setRecords(current => {
            const merged = new Map<string,KycRecord>(seed.map(item => [item.id,item]));
            current.forEach(item => merged.set(item.id,item));
            payload.records.filter(isKycRecord).forEach((item:KycRecord) => merged.set(item.id,item));
            return [...merged.values()];
          });
        }
        if (payload.context && typeof payload.context === "object") {
          if (typeof payload.context.residence === "string" && /^[A-Z]{2}$/.test(payload.context.residence)) setResidence(payload.context.residence);
          if (typeof payload.context.citizenship === "string" && /^[A-Z]{2}$/.test(payload.context.citizenship)) setCitizenship(payload.context.citizenship);
          if (typeof payload.context.bankCountry === "string" && /^[A-Z]{2}$/.test(payload.context.bankCountry)) setBankCountry(payload.context.bankCountry);
        }
        setSyncStatus("اطلاعات KYC به حساب کاربری همگام است");
      })
      .catch(() => setSyncStatus("ذخیره محلی فعال است؛ برای همگام‌سازی ابری وارد حساب شو"))
      .finally(() => setRemoteReady(true));
    window.addEventListener("creativeops-kyc-imported", restoreFromLocalStorage);
    return () => window.removeEventListener("creativeops-kyc-imported", restoreFromLocalStorage);
  },[]);

  useEffect(() => {
    if (loaded) {
      localStorage.setItem("creativeops-kyc-intelligence-v1",JSON.stringify(records));
      localStorage.setItem("creativeops-kyc-residence-v2",residence);
      localStorage.setItem("creativeops-kyc-citizenship-v1",citizenship);
      localStorage.setItem("creativeops-kyc-bank-country-v1",bankCountry);
      window.dispatchEvent(new Event("creativeops-workspace-changed"));
    }
  },[records,residence,citizenship,bankCountry,loaded]);

  useEffect(() => {
    if (!loaded || !remoteReady) return;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/kyc-intelligence", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ records, context: { residence, citizenship, bankCountry } })
        });
        if (!response.ok) throw new Error("cloud save failed");
        setSyncStatus("اطلاعات KYC در حساب کاربری ذخیره شد");
      } catch {
        setSyncStatus("تغییرات روی این دستگاه ذخیره شد؛ همگام‌سازی ابری در دسترس نیست");
      }
    }, 650);
    return () => window.clearTimeout(timer);
  },[records,residence,citizenship,bankCountry,loaded,remoteReady]);

  const counts = useMemo(() => records.reduce((a,r) => { a[readiness(r,residence,citizenship,bankCountry)]++; return a; },{ready:0,review:0,blocked:0}),[records,residence,citizenship,bankCountry]);
  const visible = records.filter(r => filter === "all" || readiness(r,residence,citizenship,bankCountry) === filter);

  function update(id:string, patch:Partial<KycRecord>) {
    setRecords(current => current.map(r => r.id === id ? {...r,...patch,checkedAt:new Date().toISOString().slice(0,10)} : r));
  }
  function updateKycMethod(id:string, method:"id"|"address"|"selfie", checked:boolean) {
    setRecords(current => current.map(r => {
      if (r.id !== id) return r;
      const currentMethods = r.kycMethods ?? (r.kyc === "id" || r.kyc === "address" || r.kyc === "selfie" ? [r.kyc] : []);
      const nextMethods = checked ? [...new Set([...currentMethods, method])] : currentMethods.filter(value => value !== method);
      return { ...r, kycMethods: nextMethods, kyc: nextMethods.length ? nextMethods[0] : "none", checkedAt: new Date().toISOString().slice(0,10) };
    }));
  }

  async function createKycHandoffs(item:KycRecord) {
    const methods = item.kycMethods ?? (item.kyc === "id" || item.kyc === "address" || item.kyc === "selfie" ? [item.kyc] : []);
    if (!methods.length) { setNotice("برای این پلتفرم مرحله KYC هویتی ثبت نشده است."); return; }
    const eligibilityEvidenceUrl = item.evidenceByDimension?.citizenship;
    const residenceEvidenceUrl = item.evidenceByDimension?.residence;
    if (!eligibilityReviewedIds.has(item.id) || !eligibilityEvidenceUrl?.startsWith("https://") || !residenceEvidenceUrl?.startsWith("https://")) { setNotice("ابتدا شرایط رسمی تابعیت و اقامت را بررسی کن، چک‌باکس تأیید را بزن و لینک رسمی مدرک پذیرش را ثبت کن."); return; }
    setHandoffBusy(item.id);
    const tasks = methods.map(method => ({
      method,
      actionType: method === "id" ? "kyc_identity_details" : method === "address" ? "kyc_address_proof" : "face_liveness",
      label: method === "id" ? "پاسپورت / مدرک هویتی" : method === "address" ? "مدرک نشانی" : "سلفی / زنده‌سنجی چهره"
    }));
    let created = 0;
    try {
      for (const task of tasks) {
        const description = [
          "این مرحله برای اقدام دستی در سایت رسمی پلتفرم ساخته شده است؛ اپ هویت شما را تأیید نمی‌کند.",
          "نوع مرحله: " + task.label,
          item.evidenceByDimension?.kyc ? "راهنمای رسمی KYC: " + item.evidenceByDimension.kyc : "",
          "منبع رسمی پذیرش تابعیت: " + eligibilityEvidenceUrl,
          "منبع رسمی کشور اقامت: " + residenceEvidenceUrl,
          item.evidenceUrl ? "مرجع شرایط: " + item.evidenceUrl : "",
          "پاسپورت، تصویر چهره، رمز و کد یک‌بارمصرف را در این اپ بارگذاری نکنید."
        ].filter(Boolean).join("\n").slice(0, 950);
        const response = await fetch("/api/verification-handoffs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            actionType: task.actionType,
            title: "اقدام KYC · " + item.platform.slice(0, 100) + " · " + task.label,
            description,
            providerUrl: item.url,
            platform: item.platform,
            eligibilityReviewed: true,
            eligibilityEvidenceUrl,
            residenceEvidenceUrl
          })
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || "ثبت مرحله " + task.label + " ناموفق بود.");
        }
        created++;
      }
      setNotice(created + " مرحله اقدام انسانی برای " + item.platform + " به مرکز تأییدها اضافه شد. تأیید رسمی فقط پس از بررسی خود پلتفرم معتبر است.");
      setEligibilityReviewedIds(current => { const next = new Set(current); next.delete(item.id); return next; });
      window.dispatchEvent(new Event("creativeops-kyc-checkpoint-created"));
    } catch (error) {
      setNotice(created + " مرحله ثبت شد؛ ادامه مراحل انجام نشد. " + (error instanceof Error ? error.message : "خطای نامشخص"));
      if (created) window.dispatchEvent(new Event("creativeops-kyc-checkpoint-created"));
    } finally { setHandoffBusy(null); }
  }

  function updatePassportAcceptance(id:string, value:KycRecord["iranianPassport"]) {
    setRecords(current => current.map(r => r.id === id ? {
      ...r,
      ...(citizenship === "IR" ? { iranianPassport: value } : {}),
      passportAcceptanceByCitizenship: { ...(r.passportAcceptanceByCitizenship || {}), [citizenship]: value },
      checkedAt: new Date().toISOString().slice(0,10)
    } : r));
  }

  function updateResidenceAccess(id:string, value:KycRecord["countryAccess"]) {
    setRecords(current => current.map(r => r.id === id ? {
      ...r,
      countryAccessByResidence: { ...(r.countryAccessByResidence || {}), [residence]: value },
      checkedAt: new Date().toISOString().slice(0,10)
    } : r));
  }

  function updatePaymentCountryAccess(id:string, value:KycRecord["countryAccess"]) {
    setRecords(current => current.map(r => r.id === id ? {
      ...r,
      paymentCountryAccessByBank: { ...(r.paymentCountryAccessByBank || {}), [bankCountry]: value },
      checkedAt: new Date().toISOString().slice(0,10)
    } : r));
  }

  function updateAddressDocumentAcceptance(id:string, value:KycRecord["iranianPassport"]) {
    setRecords(current => current.map(r => r.id === id ? {
      ...r,
      addressDocumentAcceptanceByResidence: { ...(r.addressDocumentAcceptanceByResidence || {}), [residence]: value },
      checkedAt: new Date().toISOString().slice(0,10)
    } : r));
  }

  function updateRequirement(id:string, field:"emailVerification"|"phoneVerification"|"addressVerification"|"birthDateVerification", value:RequirementStatus) {
    setRecords(current => current.map(r => r.id === id ? {
      ...r,
      [field]: value,
      checkedAt: new Date().toISOString().slice(0,10)
    } : r));
  }

  function addRecord(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    if (!name || !/^https:\/\//i.test(newUrl.trim())) { setNotice("نام پلتفرم و پیوند رسمی HTTPS لازم است."); return; }
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+Date.now().toString(36);
    setRecords(current => [{...seed[0],id,platform:name,url:newUrl.trim(),checkedAt:""},...current]);
    setNewName(""); setNewUrl(""); setNotice("پلتفرم اضافه شد؛ تا ثبت شواهد، همه شرایط آن نامشخص است.");
  }

  return (
    <section className="panel kpi-panel" id="kyc-intelligence">
      <div className="panel-head"><div><span className="eyebrow">KYC & PAYMENT INTELLIGENCE</span><h2>هوش احراز هویت و برداشت درآمد</h2></div><span className="free-tag">فقط مسیر قانونی</span></div>
      <p className="hub-intro">برای هر پلتفرم، کشور محل اقامت، کشور تابعیت و کشور دریافت/حساب بانکی را جداگانه بررسی کن. برای هر بُعد، لینک رسمی و مستقل ثبت کن؛ یک لینک کلی برای تأیید همه شرایط کافی نیست. پذیرش پاسپورت، دسترسی منطقه‌ای، نوع KYC، مسیر پرداخت و هزینه‌ها جداگانه بررسی می‌شوند. هیچ وضعیت نامشخصی پذیرفته‌شده فرض نمی‌شود و تاریخ بررسی باید ثبت شود.</p>
      <div className="kpi-toolbar">
        <label>کشور محل اقامت
          <select value={residence} onChange={e=>setResidence(e.target.value)}>
            {COUNTRIES.map(c=><option value={c.code} key={c.code}>{c.name}</option>)}
          </select>
        </label>
        <label>کشور تابعیت
          <select value={citizenship} onChange={e=>setCitizenship(e.target.value)}>
            {COUNTRIES.map(c=><option value={c.code} key={c.code}>{c.name}</option>)}
          </select>
        </label>
        <label>کشور حساب بانکی / دریافت
          <select value={bankCountry} onChange={e=>setBankCountry(e.target.value)}>
            {COUNTRIES.map(c=><option value={c.code} key={c.code}>{c.name}</option>)}
          </select>
        </label>
        <div className="kpi-passport"><small>مدرک هویتی</small><strong>{citizenship === "IR" ? "پاسپورت ایرانی" : "تابعیت: "+countryName(citizenship)}</strong></div>
      </div>
      <div className="kpi-counts">
        <button type="button" className={filter==="all"?"selected":""} onClick={()=>setFilter("all")}><strong>{records.length}</strong><span>همه پلتفرم‌ها</span></button>
        <button type="button" className={filter==="ready"?"selected":""} onClick={()=>setFilter("ready")}><strong>{counts.ready}</strong><span>واجد شرایط مستند</span></button>
        <button type="button" className={filter==="review"?"selected":""} onClick={()=>setFilter("review")}><strong>{counts.review}</strong><span>نیازمند بررسی</span></button>
        <button type="button" className={filter==="blocked"?"selected":""} onClick={()=>setFilter("blocked")}><strong>{counts.blocked}</strong><span>نامناسب / مسدود</span></button>
      </div>
      <div className="kpi-add">
        <form onSubmit={addRecord}>
          <input value={newName} onChange={e=>setNewName(e.target.value)} placeholder="نام سایت جدید" aria-label="نام سایت جدید"/>
          <input value={newUrl} onChange={e=>setNewUrl(e.target.value)} placeholder="پیوند رسمی HTTPS" aria-label="پیوند رسمی سایت"/>
          <button type="submit">افزودن پلتفرم</button>
        </form>
        {notice && <p role="status">{notice}</p>}
        <p className="muted" role="status" aria-live="polite">{syncStatus}</p>
      </div>
      <div className="kpi-list">
        {visible.map(item => {
          const state = readiness(item,residence,citizenship,bankCountry);
          const residenceAccess = item.countryAccessByResidence?.[residence] ?? "unknown";
          const paymentCountryAccess = item.paymentCountryAccessByBank?.[bankCountry] ?? "unknown";
          const addressDocumentAcceptance = item.addressDocumentAcceptanceByResidence?.[residence] ?? "unknown";
          const passportAcceptance = item.passportAcceptanceByCitizenship?.[citizenship] ?? (citizenship === "IR" ? item.iranianPassport : "unknown");
          return <article className="kpi-card" key={item.id}>
            <div className="kpi-card-head"><div><strong>{item.platform}</strong><a href={item.url} target="_blank" rel="noreferrer">سایت رسمی ↗</a></div>
              <span className={"kpi-state "+state}>{state==="ready"?"واجد شرایط مستند":state==="blocked"?"نامناسب / مسدود":"نیازمند بررسی"}</span>
            </div>
            <div className="kpi-fields">
              <div className="kpi-kyc-methods"><span className="kpi-field-label">مراحل KYC (امکان انتخاب هم‌زمان)</span>{([{value:"id",label:"پاسپورت / مدرک هویتی"},{value:"selfie",label:"سلفی / زنده‌سنجی چهره"},{value:"address",label:"مدرک نشانی"}] as const).map(method=><label key={method.value}><input type="checkbox" checked={(item.kycMethods ?? (item.kyc==="id"||item.kyc==="address"||item.kyc==="selfie"?[item.kyc]:[])).includes(method.value)} onChange={e=>updateKycMethod(item.id,method.value,e.target.checked)}/>{method.label}</label>)}</div>
              <label>پذیرش مدرک تابعیت<select value={passportAcceptance} onChange={e=>updatePassportAcceptance(item.id,e.target.value as KycRecord["iranianPassport"])}>{Object.entries(labels.iranianPassport).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
              <label>دسترسی {countryName(residence)}<select value={residenceAccess} onChange={e=>updateResidenceAccess(item.id,e.target.value as KycRecord["countryAccess"])}>{Object.entries(labels.countryAccess).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
              <label>پشتیبانی کشور دریافت: {countryName(bankCountry)}<select value={paymentCountryAccess} onChange={e=>updatePaymentCountryAccess(item.id,e.target.value as KycRecord["countryAccess"])}>{Object.entries(labels.countryAccess).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
              {item.kyc === "address" && <label>پذیرش مدرک آدرس در {countryName(residence)}<select value={addressDocumentAcceptance} onChange={e=>updateAddressDocumentAcceptance(item.id,e.target.value as KycRecord["iranianPassport"])}>{Object.entries(labels.iranianPassport).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>}
              <label>تأیید ایمیل<select value={item.emailVerification || "unknown"} onChange={e=>updateRequirement(item.id,"emailVerification",e.target.value as RequirementStatus)}><option value="unknown">نامشخص</option><option value="required">لازم است</option><option value="not_required">لازم نیست</option></select></label>
              <label>تأیید شماره تلفن<select value={item.phoneVerification || "unknown"} onChange={e=>updateRequirement(item.id,"phoneVerification",e.target.value as RequirementStatus)}><option value="unknown">نامشخص</option><option value="required">لازم است</option><option value="not_required">لازم نیست</option></select></label>
              <label>مدرک آدرس<select value={item.addressVerification || "unknown"} onChange={e=>updateRequirement(item.id,"addressVerification",e.target.value as RequirementStatus)}><option value="unknown">نامشخص</option><option value="required">لازم است</option><option value="not_required">لازم نیست</option></select></label>
              <label>تأیید تاریخ تولد<select value={item.birthDateVerification || "unknown"} onChange={e=>updateRequirement(item.id,"birthDateVerification",e.target.value as RequirementStatus)}><option value="unknown">نامشخص</option><option value="required">لازم است</option><option value="not_required">لازم نیست</option></select></label>
              <label>روش برداشت<select value={item.payout} onChange={e=>update(item.id,{payout:e.target.value as KycRecord["payout"]})}>{Object.entries(labels.payout).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
              <label>هزینه ورود<select value={item.cost} onChange={e=>update(item.id,{cost:e.target.value as KycRecord["cost"]})}>{Object.entries(labels.cost).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
              <label>ارز پرداخت<input value={item.asset} onChange={e=>update(item.id,{asset:e.target.value})} placeholder="هر توکن پشتیبانی‌شده، مثلاً ETH یا SOL"/></label>
              <label>{item.payout === "fiat" ? "سامانه / مسیر پرداخت" : "شبکه رمزارز"}<input value={item.network} onChange={e=>update(item.id,{network:e.target.value})} placeholder={item.payout === "fiat" ? "مثلاً SEPA، SWIFT، PayPal" : "مثلاً Polygon، Ethereum"}/></label>
              <label>حداقل برداشت<input value={item.minimum} onChange={e=>update(item.id,{minimum:e.target.value})} placeholder="مقدار و واحد"/></label>
              <label>کارمزد<input value={item.fee} onChange={e=>update(item.id,{fee:e.target.value})} placeholder="مقدار / درصد"/></label>
              <label className="wide">لینک مرجع اصلی<input value={item.evidenceUrl} onChange={e=>update(item.id,{evidenceUrl:e.target.value})} placeholder="https://... (صفحه اصلی شرایط)"/></label>
              <label>مدرک تابعیت / پاسپورت<input value={item.evidenceByDimension?.citizenship || ""} onChange={e=>update(item.id,{evidenceByDimension:{...item.evidenceByDimension,citizenship:e.target.value}})} placeholder="لینک رسمی پذیرش مدرک"/></label>
              <label>دسترسی کشور اقامت<input value={item.evidenceByDimension?.residence || ""} onChange={e=>update(item.id,{evidenceByDimension:{...item.evidenceByDimension,residence:e.target.value}})} placeholder="لینک رسمی کشور اقامت"/></label>
              <label>نوع و مراحل KYC<input value={item.evidenceByDimension?.kyc || ""} onChange={e=>update(item.id,{evidenceByDimension:{...item.evidenceByDimension,kyc:e.target.value}})} placeholder="لینک رسمی KYC"/></label>
              <label>روش و کشور پرداخت<input value={item.evidenceByDimension?.payout || ""} onChange={e=>update(item.id,{evidenceByDimension:{...item.evidenceByDimension,payout:e.target.value}})} placeholder="لینک رسمی برداشت"/></label>
              <label>هزینه و کارمزد<input value={item.evidenceByDimension?.fees || ""} onChange={e=>update(item.id,{evidenceByDimension:{...item.evidenceByDimension,fees:e.target.value}})} placeholder="لینک رسمی هزینه‌ها"/></label>
              <label>مدرک آدرس<input value={item.evidenceByDimension?.address || ""} onChange={e=>update(item.id,{evidenceByDimension:{...item.evidenceByDimension,address:e.target.value}})} placeholder="لینک رسمی مدرک آدرس"/></label>
            </div>
            <div className="kpi-card-foot"><span>آخرین ثبت: {item.checkedAt || "هنوز بررسی نشده"}</span><span>نتیجه پیش‌بررسی: {state==="ready"?"تابعیت، اقامت و کشور دریافت با شواهد ثبت‌شده سازگارند":state==="blocked"?"حداقل یک مانع ثبت شده":"یک یا چند شرط هنوز نامشخص است"}</span><label><input type="checkbox" checked={eligibilityReviewedIds.has(item.id)} onChange={e=>setEligibilityReviewedIds(current=>{const next=new Set(current);if(e.target.checked)next.add(item.id);else next.delete(item.id);return next;})}/> من منبع رسمی پذیرش تابعیت و کشور اقامت را برای این پلتفرم بررسی کرده‌ام.</label><button type="button" disabled={handoffBusy===item.id || !(item.kycMethods?.length || ["id","address","selfie"].includes(item.kyc)) || !eligibilityReviewedIds.has(item.id)} onClick={()=>void createKycHandoffs(item)}>{handoffBusy===item.id?"در حال ثبت مراحل...":"ارسال مراحل KYC به مرکز تأییدها"}</button></div>
          </article>;
        })}
        {visible.length===0 && <div className="empty-state">موردی در این فیلتر نیست.</div>}
      </div>
      <p className="hub-footnote">نکته امنیتی: هویت جعلی، مدارک دستکاری‌شده، حساب اجاره‌ای، VPN برای پنهان‌کردن کشور یا دورزدن محدودیت‌ها استفاده نمی‌شود. اطلاعات KYC پس از ورود به حساب در Supabase همگام می‌شوند و ذخیره محلی فقط مسیر جایگزین است. هیچ پاسپورت، تصویر چهره، رمز یا OTP در این کاتالوگ ذخیره نمی‌شود. پذیرش واقعی هر مدرک فقط با منبع رسمی و در صورت نیاز اقدام خود کاربر تأیید می‌شود.</p>
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";

type AuthStatus = { connected: boolean; profile: { email: string; name?: string } | null };
type Workspace = {
  opportunities: unknown[];
  assistantRuns?: unknown[];
  deliveries: unknown[];
  income: unknown[];
  wallet: { address: string; network: string };
  kycRecords?: unknown[];
  kycResidence?: string;
  kycCitizenship?: string;
  kycBankCountry?: string;
  earningsAudit?: unknown[];
  socialTaskPreferences?: { platforms: string[]; actions: string[]; allowProofPreparation: boolean; allowProofSubmission: boolean };
};

const OWNER_KEY = "creativeops-cloud-owner-v1";
const RESTORE_BACKUP_KEY = "creativeops-cloud-restore-backup-v1";
const RESTORE_BACKUP_INDEX_KEY = "creativeops-cloud-restore-backups-v1";
type RestoreBackup = { key: string; account: string; exportedAt: string };
const KEYS = {
  opportunities: "creativeops-opportunities-v1",
  assistantRuns: "creativeops-assistant-runs-v1",
  deliveries: "creativeops-deliveries-v1",
  income: "creativeops-income-v1",
  earningsAudit: "creativeops-earnings-audit-v1",
  wallet: "creativeops-wallet-v1",
  socialTaskPreferences: "creativeops-social-task-preferences-v1"
};

function readLocal(): Workspace {
  const readText = (key: string, fallback: string) => localStorage.getItem(key) ?? fallback;
  const read = (key: string) => {
    try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : null; }
    catch { return null; }
  };
  return {
    opportunities: read(KEYS.opportunities) ?? [],
    assistantRuns: read(KEYS.assistantRuns) ?? [],
    deliveries: read(KEYS.deliveries) ?? [],
    income: read(KEYS.income) ?? [],
    earningsAudit: read(KEYS.earningsAudit) ?? [],
    wallet: read(KEYS.wallet) ?? { address: "", network: "EVM - انتخاب شبکه هنگام برداشت" },
    kycRecords: read("creativeops-kyc-intelligence-v1") ?? [],
    kycResidence: readText("creativeops-kyc-residence-v2", "AM"),
    kycCitizenship: readText("creativeops-kyc-citizenship-v1", "IR"),
    kycBankCountry: readText("creativeops-kyc-bank-country-v1", "AM"),
    socialTaskPreferences: read(KEYS.socialTaskPreferences) ?? { platforms: [], actions: [], allowProofPreparation: true, allowProofSubmission: false }
  };
}

function writeLocal(data: Workspace) {
  localStorage.setItem(KEYS.opportunities, JSON.stringify(data.opportunities));
  if (Array.isArray(data.assistantRuns)) localStorage.setItem(KEYS.assistantRuns, JSON.stringify(data.assistantRuns));
  localStorage.setItem(KEYS.deliveries, JSON.stringify(data.deliveries));
  localStorage.setItem(KEYS.income, JSON.stringify(data.income));
  localStorage.setItem(KEYS.earningsAudit, JSON.stringify(Array.isArray(data.earningsAudit) ? data.earningsAudit : []));
  localStorage.setItem(KEYS.wallet, JSON.stringify(data.wallet));
  if (Array.isArray(data.kycRecords)) localStorage.setItem("creativeops-kyc-intelligence-v1", JSON.stringify(data.kycRecords));
  if (typeof data.kycResidence === "string") localStorage.setItem("creativeops-kyc-residence-v2", data.kycResidence);
  if (typeof data.kycCitizenship === "string") localStorage.setItem("creativeops-kyc-citizenship-v1", data.kycCitizenship);
  if (typeof data.kycBankCountry === "string") localStorage.setItem("creativeops-kyc-bank-country-v1", data.kycBankCountry);
  if (data.socialTaskPreferences && typeof data.socialTaskPreferences === "object") localStorage.setItem(KEYS.socialTaskPreferences, JSON.stringify(data.socialTaskPreferences));
}

type Props = { onReady?: () => void; onPending?: () => void };

export default function CloudWorkspaceSync({ onReady, onPending }: Props) {
  const [status, setStatus] = useState("همگام‌سازی ابری پس از ورود فعال می‌شود.");
  const [busy, setBusy] = useState(false);
  const [restoreBackups, setRestoreBackups] = useState<RestoreBackup[]>([]);
  const [hasRestoreBackup, setHasRestoreBackup] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let initialSyncComplete = false;
    let localChangedDuringSync = false;
    const indexedBackups = (() => {
      try {
        const value = JSON.parse(localStorage.getItem(RESTORE_BACKUP_INDEX_KEY) || "[]");
        return Array.isArray(value) ? value.filter((item): item is RestoreBackup =>
          Boolean(item && typeof item.key === "string" && typeof item.account === "string" && typeof item.exportedAt === "string")
        ) : [];
      } catch { return []; }
    })();
    setRestoreBackups(indexedBackups);
    setHasRestoreBackup(Boolean(localStorage.getItem(RESTORE_BACKUP_KEY)) || indexedBackups.length > 0);

    function preserveLocalBeforeRestore(email: string) {
      const local = readLocal();
      const hasLocal = local.opportunities.length > 0 || (local.assistantRuns?.length ?? 0) > 0 || local.deliveries.length > 0 || local.income.length > 0 || (local.earningsAudit?.length ?? 0) > 0 || Boolean(local.wallet.address) || (local.kycRecords?.length ?? 0) > 0 || local.kycResidence !== "AM" || local.kycCitizenship !== "IR" || local.kycBankCountry !== "AM" || (local.socialTaskPreferences?.platforms.length ?? 0) > 0 || (local.socialTaskPreferences?.actions.length ?? 0) > 0;
      if (!hasLocal) return;
      const exportedAt = new Date().toISOString();
      const key = `${RESTORE_BACKUP_KEY}:${Date.now()}`;
      localStorage.setItem(key, JSON.stringify({
        app: "AI Creative Earnings",
        schemaVersion: 1,
        exportedAt,
        account: email,
        ...local
      }));
      const nextBackups = [...indexedBackups, { key, account: email, exportedAt }];
      localStorage.setItem(RESTORE_BACKUP_INDEX_KEY, JSON.stringify(nextBackups));
      setRestoreBackups(nextBackups);
      setHasRestoreBackup(true);
    }

    async function pushLocal(): Promise<boolean> {
      const authResponse = await fetch("/api/auth/status", { cache: "no-store" });
      const auth = await authResponse.json() as AuthStatus;
      if (!auth.connected || !auth.profile?.email) {
        setStatus("برای ذخیره ابری و همگام‌سازی بین دستگاه‌ها وارد حساب کاربری شو.");
        return false;
      }
      const email = auth.profile.email.toLowerCase();
      const owner = localStorage.getItem(OWNER_KEY);
      if (owner && owner !== email) {
        setStatus("این مرورگر قبلاً برای حساب دیگری استفاده شده است. برای جلوگیری از انتقال یا بازنویسی اطلاعات بین حساب‌ها، همگام‌سازی خودکار متوقف شد؛ ابتدا از اطلاعات محلی فایل پشتیبان بگیر.");
        return false;
      }
      const response = await fetch("/api/workspace/sync", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(readLocal())
      });
      if (!response.ok) throw new Error("ذخیره ابری انجام نشد.");
      const saved = await response.json() as { updatedAt?: string };
      if (saved.updatedAt) localStorage.setItem("creativeops-cloud-version-v1", saved.updatedAt);
      localStorage.setItem(OWNER_KEY, email);
      return true;
    }

    async function syncNow() {
      if (stopped) return;
      if (timer) { clearTimeout(timer); timer = undefined; localChangedDuringSync = true; }
      initialSyncComplete = false;
      onPending?.();
      setBusy(true);
      let shouldReload = false;
      let shouldBlock = false;
      let canProceedLocally = false;
      try {
        const authResponse = await fetch("/api/auth/status", { cache: "no-store" });
        if (!authResponse.ok) {
          shouldBlock = true;
          throw new Error("بررسی حساب کاربری برای همگام‌سازی ناموفق بود.");
        }
        const auth = await authResponse.json() as AuthStatus;
        if (!auth.connected || !auth.profile?.email) {
          setStatus("برای همگام‌سازی بین دستگاه‌ها وارد حساب کاربری شو.");
          canProceedLocally = true;
          return;
        }
        const email = auth.profile.email.toLowerCase();
        const owner = localStorage.getItem(OWNER_KEY);
        if (owner && owner !== email) {
          // Never leave the previous account's local workspace visible to the newly signed-in user.
          preserveLocalBeforeRestore(owner);
          Object.values(KEYS).forEach(key => localStorage.removeItem(key));
          [
            "creativeops-kyc-intelligence-v1",
            "creativeops-kyc-residence-v2",
            "creativeops-kyc-citizenship-v1",
            "creativeops-kyc-bank-country-v1",
            "creativeops-connections-v1"
          ].forEach(key => localStorage.removeItem(key));
          localStorage.removeItem(OWNER_KEY);
          localStorage.removeItem("creativeops-cloud-version-v1");
          setStatus("اطلاعات حساب قبلی جدا شد و پشتیبان آن در همین دستگاه نگهداری می‌شود؛ فضای حساب جدید در حال بارگذاری است.");
          window.location.reload();
          return;
        }
        const response = await fetch("/api/workspace/sync", { cache: "no-store" });
        if (!response.ok) {
          shouldBlock = true;
          throw new Error("دریافت اطلاعات ابری ناموفق بود.");
        }
        const remote = await response.json();
        const rawRemote = remote.data as unknown;
        const hasRemoteSnapshot = rawRemote !== null && typeof rawRemote === "object" && !Array.isArray(rawRemote);
        if (hasRemoteSnapshot) {
          const candidate = rawRemote as Partial<Workspace>;
          const validRemote = Array.isArray(candidate.opportunities) &&
            Array.isArray(candidate.deliveries) &&
            Array.isArray(candidate.income) &&
            Boolean(candidate.wallet && typeof candidate.wallet === "object" && !Array.isArray(candidate.wallet)) &&
            (candidate.assistantRuns === undefined || Array.isArray(candidate.assistantRuns)) &&
            (candidate.earningsAudit === undefined || Array.isArray(candidate.earningsAudit)) &&
            (candidate.kycRecords === undefined || Array.isArray(candidate.kycRecords)) &&
            (candidate.socialTaskPreferences === undefined || (candidate.socialTaskPreferences !== null && typeof candidate.socialTaskPreferences === "object" && !Array.isArray(candidate.socialTaskPreferences) && Array.isArray(candidate.socialTaskPreferences.platforms) && Array.isArray(candidate.socialTaskPreferences.actions) && typeof candidate.socialTaskPreferences.allowProofPreparation === "boolean" && typeof candidate.socialTaskPreferences.allowProofSubmission === "boolean"));
          if (!validRemote) {
            shouldBlock = true;
            setStatus("اطلاعات فضای ابری با ساختار فعلی سازگار نیست؛ برای جلوگیری از بازنویسی یا از دست رفتن داده‌ها، همگام‌سازی متوقف شد.");
            return;
          }
          const data = candidate as Workspace;
          const marker = remote.updatedAt || "remote";
          if (localStorage.getItem("creativeops-cloud-version-v1") !== marker) {
            preserveLocalBeforeRestore(email);
            writeLocal(data!);
            localStorage.setItem("creativeops-cloud-version-v1", marker);
            localStorage.setItem(OWNER_KEY, email);
            localChangedDuringSync = false;
            setStatus("اطلاعات حساب از فضای ابری بازیابی شد.");
            shouldReload = true;
            window.location.reload();
            return;
          }
          localStorage.setItem(OWNER_KEY, email);
          setStatus("اطلاعات این حساب با فضای ابری همگام است.");
          initialSyncComplete = true;
          canProceedLocally = true;
          if (localChangedDuringSync) {
            localChangedDuringSync = false;
            scheduleSync();
          }
        } else {
          const saved = await pushLocal();
          if (saved) {
            setStatus("اطلاعات این دستگاه در فضای ابری ذخیره شد.");
            initialSyncComplete = true;
            canProceedLocally = true;
            localChangedDuringSync = false;
          } else {
            shouldBlock = true;
          }
        }
      } catch (error) {
        shouldBlock = true;
        setStatus(error instanceof Error ? error.message : "خطا در همگام‌سازی.");
      } finally {
        if (!stopped) setBusy(false);
        if (!stopped && !shouldReload && !shouldBlock && canProceedLocally) onReady?.();
      }
    }

    function scheduleSync() {
      if (stopped) return;
      if (!initialSyncComplete) {
        localChangedDuringSync = true;
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void pushLocal()
          .then(saved => { if (saved) setStatus("تغییرات در فضای ابری ذخیره شد."); })
          .catch(() => setStatus("ذخیره ابری ناموفق بود؛ فایل پشتیبان محلی را نگه دار."));
      }, 900);
    }

    const handleAuthChanged = () => { void syncNow(); };
    const handleManualSync = () => { void syncNow(); };
    window.addEventListener("creativeops-workspace-changed", scheduleSync);
    window.addEventListener("creativeops-auth-changed", handleAuthChanged);
    window.addEventListener("creativeops-cloud-sync-requested", handleManualSync);
    void syncNow();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("creativeops-workspace-changed", scheduleSync);
      window.removeEventListener("creativeops-auth-changed", handleAuthChanged);
      window.removeEventListener("creativeops-cloud-sync-requested", handleManualSync);
    };
  }, [onReady, onPending]);

  function downloadRestoreBackup(key = RESTORE_BACKUP_KEY) {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const blob = new Blob([raw], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ai-creative-earnings-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="cloud-sync-note" role="status" aria-live="polite">
      <span>{status}</span>
      <div className="cloud-sync-actions">
        {hasRestoreBackup && <div className="cloud-sync-backups">
          {restoreBackups.map(backup => (
            <button key={backup.key} type="button" onClick={() => downloadRestoreBackup(backup.key)}>
              دانلود پشتیبان حساب قبلی ({backup.account})
            </button>
          ))}
          {restoreBackups.length === 0 && <button type="button" onClick={() => downloadRestoreBackup()}>
            دانلود پشتیبان اطلاعات قبلی این دستگاه
          </button>}
        </div>}
        <button type="button" onClick={() => window.dispatchEvent(new Event("creativeops-cloud-sync-requested"))} disabled={busy}>
          {busy ? "در حال بررسی..." : "همگام‌سازی اکنون"}
        </button>
      </div>
    </div>
  );
}

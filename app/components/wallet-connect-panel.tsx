"use client";

import { useEffect, useRef, useState } from "react";

type Eip1193Provider = {
  isMetaMask?: boolean;
  isOkxWallet?: boolean;
  isMises?: boolean;
  providers?: Eip1193Provider[];
  request(args: { method: string; params?: unknown[] | Record<string, unknown> }): Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
};

type SolanaProvider = {
  isPhantom?: boolean;
  isOKXWallet?: boolean;
  isMises?: boolean;
  publicKey?: { toString(): string };
  connect(options?: { onlyIfTrusted?: boolean }): Promise<{ publicKey?: { toString(): string } }>;
  disconnect?(): Promise<void>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
    solana?: SolanaProvider;
    okxwallet?: { ethereum?: Eip1193Provider; solana?: SolanaProvider };
    MisesEthereum?: Eip1193Provider;
  }
}

type WalletKind = "MetaMask" | "OKX Wallet" | "Mises" | "Browser wallet";
type Connection = { wallet: WalletKind; address: string; chain: string; namespace: "EVM" | "Solana" };

function injectedEvm(): Array<{ wallet: WalletKind; provider: Eip1193Provider }> {
  const root = window.ethereum;
  const candidates = root?.providers?.length ? root.providers : root ? [root] : [];
  const all = [
    ...candidates.map(provider => ({ wallet: provider.isOkxWallet ? "OKX Wallet" as const : provider.isMises ? "Mises" as const : provider.isMetaMask ? "MetaMask" as const : "Browser wallet" as const, provider })),
    ...(window.okxwallet?.ethereum ? [{ wallet: "OKX Wallet" as const, provider: window.okxwallet.ethereum }] : []),
    ...(window.MisesEthereum ? [{ wallet: "Mises" as const, provider: window.MisesEthereum }] : [])
  ];
  return all.filter((item, index) => all.findIndex(other => other.provider === item.provider) === index);
}

export default function WalletConnectPanel() {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [savedPayout, setSavedPayout] = useState<{ address: string; network: string } | null>(null);
  const connectionRef = useRef<Connection | null>(null);
  function setLiveConnection(next: Connection | null) {
    connectionRef.current = next;
    setConnection(next);
  }
  const [notice, setNotice] = useState("اتصال فقط برای خواندن آدرس عمومی است؛ هیچ امضا یا تراکنشی درخواست نمی‌شود.");
  const [busy, setBusy] = useState(false);
  const [evm, setEvm] = useState<Array<{ wallet: WalletKind; provider: Eip1193Provider }>>([]);
  const [solana, setSolana] = useState<SolanaProvider | undefined>(undefined);

  function refreshWallets() {
    const providers = injectedEvm();
    const solanaProvider = window.okxwallet?.solana ?? window.solana;
    try {
      const payout = localStorage.getItem("creativeops-wallet-v1");
      if (payout) setSavedPayout(JSON.parse(payout) as { address: string; network: string });
    } catch { /* keep the wallet connection flow independent of an invalid payout record */ }
    setEvm(providers);
    setSolana(solanaProvider);
    setNotice(providers.length || solanaProvider ? "کیف پول‌های سازگار دوباره شناسایی شدند." : "کیف پولی شناسایی نشد. صفحه را از مرورگر داخلی کیف پول باز کن و دوباره بررسی کن.");
  }

  useEffect(() => {
    const providers = injectedEvm();
    const solanaProvider = window.okxwallet?.solana ?? window.solana;
    const refreshSavedPayout = () => {
      try {
        const payout = localStorage.getItem("creativeops-wallet-v1");
        setSavedPayout(payout ? JSON.parse(payout) as { address: string; network: string } : null);
      } catch { setSavedPayout(null); }
    };
    refreshSavedPayout();
    window.addEventListener("creativeops-workspace-changed", refreshSavedPayout);
    setEvm(providers);
    setSolana(solanaProvider);
    try {
      const saved = localStorage.getItem("creativeops-wallet-connection-v1");
      if (saved) {
        const parsed = JSON.parse(saved) as Connection;
        if (parsed.namespace === "EVM") {
          const match = providers.find(item => item.wallet === parsed.wallet);
          if (match) {
            void match.provider.request({ method: "eth_accounts" }).then(async value => {
              const accounts = value as string[];
              if (Array.isArray(accounts) && accounts.some(address => address.toLowerCase() === parsed.address.toLowerCase())) {
                const chain = await match.provider.request({ method: "eth_chainId" });
                const verified = { ...parsed, chain: String(chain || parsed.chain) };
                setLiveConnection(verified);
                localStorage.setItem("creativeops-wallet-connection-v1", JSON.stringify(verified));
              } else localStorage.removeItem("creativeops-wallet-connection-v1");
            }).catch(() => localStorage.removeItem("creativeops-wallet-connection-v1"));
          } else localStorage.removeItem("creativeops-wallet-connection-v1");
        } else if (parsed.namespace === "Solana" && solanaProvider?.publicKey?.toString() === parsed.address) {
          setLiveConnection(parsed);
        } else localStorage.removeItem("creativeops-wallet-connection-v1");
      }
    } catch { localStorage.removeItem("creativeops-wallet-connection-v1"); }
    return () => window.removeEventListener("creativeops-workspace-changed", refreshSavedPayout);
  }, []);

  function persist(next: Connection | null) {
    setLiveConnection(next);
    if (next) {
      localStorage.setItem("creativeops-wallet-connection-v1", JSON.stringify(next));
      const payout = { address: next.address, network: next.chain, wallet: next.wallet, namespace: next.namespace };
      localStorage.setItem("creativeops-wallet-v1", JSON.stringify(payout));
      setSavedPayout(payout);
    } else {
      localStorage.removeItem("creativeops-wallet-connection-v1");
    }
    window.dispatchEvent(new Event("creativeops-workspace-changed"));
  }

  async function connectEvm(item: { wallet: WalletKind; provider: Eip1193Provider }) {
    setBusy(true);
    try {
      const accounts = await item.provider.request({ method: "eth_requestAccounts" }) as string[];
      if (!Array.isArray(accounts) || !accounts[0]) throw new Error("کیف پول هیچ آدرسی برنگرداند.");
      const chainId = await item.provider.request({ method: "eth_chainId" });
      const next = { wallet: item.wallet, address: accounts[0], chain: String(chainId || "نامشخص"), namespace: "EVM" as const };
      persist(next);
      setNotice("کیف پول متصل شد. فقط آدرس عمومی و شناسه شبکه خوانده شد؛ هیچ امضایی انجام نشد.");
      item.provider.on?.("accountsChanged", (value: unknown) => {
        const list = value as string[];
        if (!Array.isArray(list) || !list[0]) {
          persist(null);
          return;
        }
        const current = connectionRef.current;
        if (current?.namespace === "EVM") persist({ ...current, address: list[0] });
      });
      item.provider.on?.("chainChanged", (value: unknown) => {
        const current = connectionRef.current;
        if (current?.namespace === "EVM") persist({ ...current, chain: String(value) });
      });
      item.provider.on?.("disconnect", () => persist(null));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "اتصال کیف پول انجام نشد.");
    } finally { setBusy(false); }
  }

  async function connectSolana() {
    if (!solana) return;
    setBusy(true);
    try {
      const result = await solana.connect();
      const address = result.publicKey?.toString() || solana.publicKey?.toString();
      if (!address) throw new Error("آدرس عمومی سولانا دریافت نشد.");
      persist({ wallet: solana.isOKXWallet ? "OKX Wallet" : solana.isMises ? "Mises" : "Browser wallet", address, chain: "Solana", namespace: "Solana" });
      setNotice("کیف پول سولانا متصل شد. فقط آدرس عمومی خوانده شد؛ هیچ امضایی انجام نشد.");
      solana.on?.("disconnect", () => persist(null));
      solana.on?.("accountChanged", (key: unknown) => {
        const nextAddress = key && typeof (key as { toString?: unknown }).toString === "function" ? String(key) : "";
        if (!nextAddress) persist(null);
        else persist({ wallet: solana.isOKXWallet ? "OKX Wallet" : solana.isMises ? "Mises" : "Browser wallet", address: nextAddress, chain: "Solana", namespace: "Solana" });
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "اتصال کیف پول سولانا انجام نشد.");
    } finally { setBusy(false); }
  }

  async function disconnect() {
    if (connection?.namespace === "Solana") {
      try { await solana?.disconnect?.(); } catch { /* local disconnect remains available */ }
    }
    persist(null);
    setNotice("اتصال مرورگر قطع شد؛ آدرس عمومی ذخیره‌شده برای دریافت درآمد حفظ شد. برای لغو کامل مجوز سایت، دسترسی برنامه را در خود کیف پول هم لغو کن.");
  }

  return (
    <section className="wallet-connect-card" aria-labelledby="wallet-connect-title">
      <div className="panel-head"><div><span className="eyebrow">NON-CUSTODIAL WALLET</span><h3 id="wallet-connect-title">اتصال کیف پول شخصی</h3></div><span className="free-tag">بدون کارمزد اتصال</span></div>
      <p className="hub-intro">اتصال از طریق مرورگر داخلی کیف پول انجام می‌شود. کلید خصوصی و عبارت بازیابی هرگز به این برنامه داده نمی‌شود. فعلاً اتصال مستقیم EVM و Solana از کیف پول‌های نصب‌شده پشتیبانی می‌شود.</p>
      {connection ? (
        <div className="wallet-connected-state">
          <div><strong>{connection.wallet} · {connection.namespace}</strong><p className="opportunity-meta">{connection.address}</p><small>شبکه: {connection.chain}</small></div>
          <button type="button" className="remove-opportunity" onClick={disconnect}>قطع اتصال</button>
        </div>
      ) : (
        <>
        {savedPayout?.address && <div className="wallet-saved-payout"><strong>آدرس ذخیره‌شده برای دریافت درآمد</strong><p>{savedPayout.address}</p><small>شبکه: {savedPayout.network || "هنوز مشخص نشده"} · این آدرس در فضای ابری حساب همگام می‌شود، اگر وارد حساب شده باشی؛ به معنی اتصال زنده کیف پول نیست.</small></div>}
        <div className="wallet-connect-actions">
          {evm.map((item, index) => <button type="button" key={item.wallet + index} disabled={busy} onClick={() => void connectEvm(item)}>اتصال {item.wallet}</button>)}
          {solana && <button type="button" disabled={busy} onClick={() => void connectSolana()}>اتصال کیف پول Solana</button>}
          {!evm.length && !solana && <p className="backup-notice">کیف پول سازگار در این مرورگر شناسایی نشد. برنامه را از مرورگر داخلی MetaMask، OKX یا Mises باز کن. اتصال WalletConnect از راه QR/Relay هنوز به شناسه پروژه مستقل نیاز دارد و در این نسخه فعال نیست.</p>}
        </div>
        </>
      )}
      <div className="wallet-discovery-tools"><button type="button" className="secondary-button" onClick={refreshWallets} disabled={busy}>جستجوی دوباره کیف پول‌ها</button></div>
      <p className="backup-notice" role="status">{notice}</p>
      <small>این اتصال به معنی تأیید پرداخت، AML، مالکیت دارایی یا امکان برداشت از هر پلتفرم نیست. هر امضا، پیام یا تراکنش آینده باید جداگانه و با تأیید روشن تو انجام شود.</small>
    </section>
  );
}

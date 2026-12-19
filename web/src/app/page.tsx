"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Activity,
  Code2,
  ExternalLink,
  Layers,
  RefreshCw,
  Server,
  Zap,
} from "lucide-react";
import { WalletBar } from "@/components/WalletBar";
import { PlaygroundTab } from "@/components/PlaygroundTab";
import { ProviderStudioTab } from "@/components/ProviderStudioTab";
import { SdkDocsTab } from "@/components/SdkDocsTab";
import {
  ConnectedWallet,
  WalletBalances,
  clearSavedDemoWallet,
  connectFreighterWallet,
  createDemoTestnetWallet,
  fetchWalletBalances,
  loadSavedDemoWallet,
} from "@/lib/stellar-client";
import type { OnChainService, OnChainStats } from "@/lib/stellar-server";
import { stroopsToXlm, txExplorerUrl } from "@/lib/config";

interface SessionTx {
  label: string;
  txHash: string;
  at: string;
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<"playground" | "provider" | "sdk">(
    "playground"
  );
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [balances, setBalances] = useState<WalletBalances | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [stats, setStats] = useState<OnChainStats>({
    totalServices: 0,
    totalCalls: "0",
    totalVolumeStroops: "0",
  });
  const [services, setServices] = useState<OnChainService[]>([]);
  const [loadingProtocol, setLoadingProtocol] = useState(true);
  const [recentTxs, setRecentTxs] = useState<SessionTx[]>([]);

  const loadProtocol = useCallback(async () => {
    setLoadingProtocol(true);
    try {
      const res = await fetch("/api/protocol", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.stats) setStats(data.stats);
        if (Array.isArray(data.services)) setServices(data.services);
      }
    } finally {
      setLoadingProtocol(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await loadProtocol();
    if (wallet) {
      const b = await fetchWalletBalances(wallet.address);
      setBalances(b);
    }
  }, [loadProtocol, wallet]);

  useEffect(() => {
    void loadProtocol();
    const saved = loadSavedDemoWallet();
    if (saved) {
      setWallet(saved);
    }
  }, [loadProtocol]);

  useEffect(() => {
    if (!wallet) {
      setBalances(null);
      return;
    }
    void fetchWalletBalances(wallet.address).then(setBalances).catch(() => {});
  }, [wallet]);

  const handleConnectDemo = async () => {
    setWalletError(null);
    setConnecting(true);
    try {
      const w = await createDemoTestnetWallet();
      setWallet(w);
    } catch (err) {
      setWalletError(
        err instanceof Error ? err.message : "Failed to create demo wallet."
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleConnectFreighter = async () => {
    setWalletError(null);
    setConnecting(true);
    try {
      const w = await connectFreighterWallet();
      setWallet(w);
    } catch (err) {
      setWalletError(
        err instanceof Error ? err.message : "Failed to connect Freighter."
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearSavedDemoWallet();
    setWallet(null);
    setBalances(null);
  };

  const handleTxSuccess = (label: string, txHash: string) => {
    setRecentTxs((prev) => [
      { label, txHash, at: new Date().toLocaleTimeString() },
      ...prev.slice(0, 9),
    ]);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <WalletBar
        wallet={wallet}
        balances={balances}
        connecting={connecting}
        onConnectDemo={handleConnectDemo}
        onConnectFreighter={handleConnectFreighter}
        onDisconnect={handleDisconnect}
        onRefresh={refreshAll}
        onTxSuccess={handleTxSuccess}
      />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {walletError && (
          <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {walletError}
          </div>
        )}

        {/* Hero + Live On-Chain KPIs */}
        <section className="mb-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Pay-Per-Call APIs &amp; AI Agents on Stellar
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-zinc-400">
                No credit cards. No monthly subscriptions. HTTP{" "}
                <code className="rounded bg-amber-500/15 px-1.5 py-0.5 text-xs text-amber-300">
                  402 Payment Required
                </code>{" "}
                settled in ~5 seconds on Stellar Soroban for fractions of a
                cent.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingProtocol ? "animate-spin" : ""}`}
              />
              Refresh On-Chain State
            </button>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="text-xs text-zinc-400">On-Chain Services</div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {stats.totalServices}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="text-xs text-zinc-400">Verified Paid Calls</div>
              <div className="mt-1 font-mono text-2xl font-bold text-cyan-300">
                {stats.totalCalls}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="text-xs text-zinc-400">Protocol Volume</div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-300">
                {stroopsToXlm(stats.totalVolumeStroops)} XLM
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="text-xs text-zinc-400">Settlement Finality</div>
              <div className="mt-1 font-mono text-2xl font-bold text-zinc-100">
                ~5s
              </div>
            </div>
          </div>
        </section>

        {/* Navigation Tabs */}
        <nav
          aria-label="Workspace sections"
          className="mb-6 flex flex-wrap items-center gap-2 border-b border-zinc-800 pb-3"
        >
          <button
            type="button"
            onClick={() => setActiveTab("playground")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "playground"
                ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/40"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            HTTP 402 Playground
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("provider")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "provider"
                ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/40"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            Provider Studio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("sdk")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "sdk"
                ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/40"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            SDK &amp; On-Chain Docs
          </button>
        </nav>

        {/* Tab Content */}
        {activeTab === "playground" && (
          <PlaygroundTab
            wallet={wallet}
            balances={balances}
            onChainServices={services}
            onConnectDemo={handleConnectDemo}
            onRefresh={refreshAll}
            onTxSuccess={handleTxSuccess}
          />
        )}

        {activeTab === "provider" && (
          <ProviderStudioTab
            wallet={wallet}
            balances={balances}
            services={services}
            onRefresh={refreshAll}
            onTxSuccess={handleTxSuccess}
          />
        )}

        {activeTab === "sdk" && <SdkDocsTab />}

        {/* Session On-Chain Activity Log */}
        {recentTxs.length > 0 && (
          <section className="mt-8 rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Activity className="h-4 w-4 text-emerald-400" />
              Your Verified Session Transactions
            </div>
            <div className="divide-y divide-zinc-800/70">
              {recentTxs.map((tx) => (
                <div
                  key={tx.txHash}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <Layers className="h-3.5 w-3.5 text-cyan-400" />
                    <span className="text-zinc-200">{tx.label}</span>
                    <span className="text-zinc-500">{tx.at}</span>
                  </div>
                  <a
                    href={txExplorerUrl(tx.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-cyan-400 hover:text-cyan-300"
                  >
                    {tx.txHash.slice(0, 12)}...{tx.txHash.slice(-8)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

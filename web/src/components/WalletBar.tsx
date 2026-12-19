"use client";

import { useState } from "react";
import {
  Zap,
  Wallet,
  Sparkles,
  ExternalLink,
  LogOut,
  PlusCircle,
  ArrowDownToLine,
  Loader2,
  Copy,
  Check,
  ShieldCheck,
  Coins,
} from "lucide-react";
import {
  ConnectedWallet,
  WalletBalances,
  depositToVault,
  withdrawFromVault,
} from "@/lib/stellar-client";
import {
  STELLAR_CONFIG,
  accountExplorerUrl,
  contractExplorerUrl,
  stroopsToXlm,
  xlmToStroops,
} from "@/lib/config";

interface WalletBarProps {
  wallet: ConnectedWallet | null;
  balances: WalletBalances | null;
  connecting: boolean;
  onConnectDemo: () => Promise<void>;
  onConnectFreighter: () => Promise<void>;
  onDisconnect: () => void;
  onRefresh: () => Promise<void>;
  onTxSuccess: (label: string, txHash: string) => void;
}

export function WalletBar({
  wallet,
  balances,
  connecting,
  onConnectDemo,
  onConnectFreighter,
  onDisconnect,
  onRefresh,
  onTxSuccess,
}: WalletBarProps) {
  const [vaultBusy, setVaultBusy] = useState<"deposit" | "withdraw" | null>(
    null
  );
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const shortAddr = wallet
    ? `${wallet.address.slice(0, 6)}...${wallet.address.slice(-6)}`
    : "";

  const shortContract = STELLAR_CONFIG.contractId
    ? `${STELLAR_CONFIG.contractId.slice(0, 6)}...${STELLAR_CONFIG.contractId.slice(-4)}`
    : "";

  const handleCopy = async () => {
    if (!wallet) return;
    await navigator.clipboard.writeText(wallet.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleQuickDeposit = async (amountXlm: number) => {
    if (!wallet) return;
    setVaultError(null);
    setVaultBusy("deposit");
    try {
      const txHash = await depositToVault(wallet, xlmToStroops(amountXlm));
      onTxSuccess(
        `Moved ${amountXlm} XLM from Wallet → Soroban Vault (${shortContract})`,
        txHash
      );
      await onRefresh();
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : "Top-up failed.");
    } finally {
      setVaultBusy(null);
    }
  };

  const handleWithdrawDeposit = async () => {
    if (!wallet || !balances) return;
    const current = BigInt(balances.vaultStroops || "0");
    if (current <= BigInt(0)) return;
    setVaultError(null);
    setVaultBusy("withdraw");
    try {
      const txHash = await withdrawFromVault(wallet, current);
      onTxSuccess(
        `Returned ${stroopsToXlm(current)} XLM from Vault → Your Wallet`,
        txHash
      );
      await onRefresh();
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : "Withdrawal failed.");
    } finally {
      setVaultBusy(null);
    }
  };

  return (
    <header className="border-b border-zinc-800/80 bg-zinc-950/95">
      {/* Top Brand + Connect Bar */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 ring-1 ring-cyan-500/40">
            <Zap className="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-white">
                MicroPulse
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                Stellar Testnet
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span>Pay-Per-Call APIs on Soroban</span>
              {STELLAR_CONFIG.contractId && (
                <a
                  href={contractExplorerUrl(STELLAR_CONFIG.contractId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
                >
                  <span>Vault Contract</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!wallet ? (
            <>
              <button
                type="button"
                disabled={connecting}
                onClick={onConnectDemo}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-cyan-400 disabled:opacity-60"
              >
                {connecting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {connecting
                  ? "Funding Free Testnet Wallet..."
                  : "Get Free Testnet Wallet"}
              </button>
              <button
                type="button"
                disabled={connecting}
                onClick={onConnectFreighter}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800 disabled:opacity-50"
              >
                <Wallet className="h-3.5 w-3.5 text-cyan-400" />
                Freighter
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {wallet.mode === "demo" && (
                <button
                  type="button"
                  onClick={onConnectFreighter}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
                >
                  <Wallet className="h-3.5 w-3.5 text-cyan-400" />
                  Switch to Freighter
                </button>
              )}
              <button
                type="button"
                onClick={onDisconnect}
                title="Disconnect wallet"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Prominent Wallet & Prepaid Vault Panel */}
      {wallet && (
        <div className="border-t border-zinc-800/80 bg-zinc-900/60">
          <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
            <div className="grid gap-3 md:grid-cols-3">
              {/* Card 1: Your Stellar Wallet */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                    <Wallet className="h-4 w-4 text-zinc-300" />
                    <span>Your Stellar Wallet</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {wallet.mode === "demo" ? "Auto Testnet" : "Freighter"}
                  </span>
                </div>
                <div className="mt-1.5 font-mono text-xl font-bold text-white">
                  {balances ? `${balances.xlmWallet} XLM` : "Loading..."}
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                  <a
                    href={accountExplorerUrl(wallet.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-zinc-300 hover:text-cyan-300"
                  >
                    {shortAddr}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-300 hover:text-white"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Card 2: Prepaid Soroban Vault (Where Top-Up XLM Goes!) */}
              <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/5 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-cyan-300">
                    <ShieldCheck className="h-4 w-4 text-cyan-400" />
                    <span>Prepaid Vault Credits</span>
                  </div>
                  {STELLAR_CONFIG.contractId && (
                    <a
                      href={contractExplorerUrl(STELLAR_CONFIG.contractId)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[10px] text-cyan-300/80 hover:text-cyan-200"
                    >
                      {shortContract}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                </div>
                <div className="mt-1.5 font-mono text-xl font-bold text-cyan-300">
                  {balances
                    ? `${stroopsToXlm(balances.vaultStroops)} XLM`
                    : "Loading..."}
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Held in the non-custodial Soroban contract for your API calls.
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={vaultBusy !== null}
                    onClick={() => handleQuickDeposit(2)}
                    className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 transition hover:bg-cyan-400 disabled:opacity-50"
                  >
                    {vaultBusy === "deposit" ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <PlusCircle className="h-3 w-3" />
                    )}
                    Quick Top-Up +2 XLM
                  </button>
                  {balances && BigInt(balances.vaultStroops || "0") > BigInt(0) && (
                    <button
                      type="button"
                      disabled={vaultBusy !== null}
                      onClick={handleWithdrawDeposit}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-40"
                    >
                      {vaultBusy === "withdraw" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <ArrowDownToLine className="h-3 w-3" />
                      )}
                      Cash Out
                    </button>
                  )}
                </div>
              </div>

              {/* Card 3: Provider API Earnings */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-3.5">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                  <Coins className="h-4 w-4 text-emerald-400" />
                  <span>Your API Earnings</span>
                </div>
                <div className="mt-1.5 font-mono text-xl font-bold text-emerald-300">
                  {balances
                    ? `${stroopsToXlm(balances.earningsStroops)} XLM`
                    : "Loading..."}
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  Earned when others call APIs you launch in{" "}
                  <strong className="text-zinc-200">Provider Studio</strong>.
                </p>
              </div>
            </div>

            {vaultError && (
              <div className="mt-2.5 text-xs text-rose-400">{vaultError}</div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

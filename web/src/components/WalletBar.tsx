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
      onTxSuccess(`Loaded ${amountXlm} XLM into Prepaid Vault`, txHash);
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
        `Returned ${stroopsToXlm(current)} XLM to your wallet`,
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
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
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
                  <span>Contract</span>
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
                  className="hidden items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white sm:inline-flex"
                >
                  <Wallet className="h-3.5 w-3.5 text-cyan-400" />
                  Switch to Freighter
                </button>
              )}
              <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="text-[11px] font-medium text-zinc-400">
                  {wallet.mode === "demo" ? "Auto Testnet" : "Freighter"}
                </span>
                <a
                  href={accountExplorerUrl(wallet.address)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-zinc-100 hover:text-cyan-300"
                >
                  {shortAddr}
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Copy wallet address"
                  className="text-zinc-400 hover:text-zinc-200"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={onDisconnect}
                title="Disconnect wallet"
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {wallet && balances && (
        <div className="border-t border-zinc-800/70 bg-zinc-900/50">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-zinc-400">Wallet: </span>
                <span className="font-mono font-semibold text-zinc-100">
                  {balances.xlmWallet} XLM
                </span>
              </div>
              <div className="h-3.5 w-px bg-zinc-800" />
              <div>
                <span className="text-zinc-400">Prepaid Credits: </span>
                <span className="font-mono font-semibold text-cyan-300">
                  {stroopsToXlm(balances.vaultStroops)} XLM
                </span>
              </div>
              <div className="h-3.5 w-px bg-zinc-800" />
              <div>
                <span className="text-zinc-400">API Earnings: </span>
                <span className="font-mono font-semibold text-emerald-300">
                  {stroopsToXlm(balances.earningsStroops)} XLM
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={vaultBusy !== null}
                onClick={() => handleQuickDeposit(2)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-50"
              >
                {vaultBusy === "deposit" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PlusCircle className="h-3.5 w-3.5" />
                )}
                Quick Top-Up +2 XLM
              </button>
              {BigInt(balances.vaultStroops || "0") > BigInt(0) && (
                <button
                  type="button"
                  disabled={vaultBusy !== null}
                  onClick={handleWithdrawDeposit}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-40"
                >
                  {vaultBusy === "withdraw" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                  )}
                  Cash Out Credits
                </button>
              )}
            </div>
          </div>
          {vaultError && (
            <div className="mx-auto max-w-6xl px-4 pb-2 text-xs text-rose-400 sm:px-6">
              {vaultError}
            </div>
          )}
        </div>
      )}
    </header>
  );
}

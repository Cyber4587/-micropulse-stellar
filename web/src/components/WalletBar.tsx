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
  const [depositXlm, setDepositXlm] = useState("2");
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

  const handleDeposit = async () => {
    if (!wallet) return;
    const amt = Number(depositXlm);
    if (!Number.isFinite(amt) || amt <= 0) {
      setVaultError("Enter a positive XLM amount.");
      return;
    }
    setVaultError(null);
    setVaultBusy("deposit");
    try {
      const txHash = await depositToVault(wallet, xlmToStroops(amt));
      onTxSuccess(`Deposited ${amt} XLM to Vault`, txHash);
      await onRefresh();
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : "Deposit failed.");
    } finally {
      setVaultBusy(null);
    }
  };

  const handleWithdrawDeposit = async () => {
    if (!wallet || !balances) return;
    const current = BigInt(balances.vaultStroops || "0");
    if (current <= BigInt(0)) {
      setVaultError("No prepaid vault balance to withdraw.");
      return;
    }
    setVaultError(null);
    setVaultBusy("withdraw");
    try {
      const txHash = await withdrawFromVault(wallet, current);
      onTxSuccess(
        `Withdrew ${stroopsToXlm(current)} XLM from Vault`,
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
              <span>HTTP 402 Soroban Micropayments</span>
              {STELLAR_CONFIG.contractId && (
                <a
                  href={contractExplorerUrl(STELLAR_CONFIG.contractId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
                >
                  <span>
                    {STELLAR_CONFIG.contractId.slice(0, 6)}...
                    {STELLAR_CONFIG.contractId.slice(-4)}
                  </span>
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
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-cyan-400 disabled:opacity-50"
              >
                {connecting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                1-Click Testnet Wallet (Friendbot)
              </button>
              <button
                type="button"
                disabled={connecting}
                onClick={onConnectFreighter}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800 disabled:opacity-50"
              >
                <Wallet className="h-3.5 w-3.5 text-cyan-400" />
                Connect Freighter
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs">
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
                  {wallet.mode === "demo" ? "Demo" : "Freighter"}
                </span>
                <a
                  href={accountExplorerUrl(wallet.address)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-zinc-200 hover:text-cyan-300"
                >
                  {shortAddr}
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Copy address"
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
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-zinc-400">Wallet: </span>
                <span className="font-mono font-semibold text-zinc-100">
                  {balances.xlmWallet} XLM
                </span>
              </div>
              <div className="h-3.5 w-px bg-zinc-800" />
              <div>
                <span className="text-zinc-400">Vault Prepaid: </span>
                <span className="font-mono font-semibold text-cyan-300">
                  {stroopsToXlm(balances.vaultStroops)} XLM
                </span>
              </div>
              <div className="h-3.5 w-px bg-zinc-800" />
              <div>
                <span className="text-zinc-400">Provider Earnings: </span>
                <span className="font-mono font-semibold text-emerald-300">
                  {stroopsToXlm(balances.earningsStroops)} XLM
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                {["1", "5"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={vaultBusy !== null}
                    onClick={() => setDepositXlm(preset)}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] transition ${
                      depositXlm === preset
                        ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {preset} XLM
                  </button>
                ))}
              </div>
              <div className="flex items-center overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950">
                <input
                  type="number"
                  min="0.1"
                  step="0.5"
                  value={depositXlm}
                  onChange={(e) => setDepositXlm(e.target.value)}
                  aria-label="Deposit amount in XLM"
                  className="w-16 bg-transparent px-2 py-1 text-right font-mono text-xs text-zinc-100 focus:outline-none"
                />
                <span className="pr-2 text-[11px] text-zinc-500">XLM</span>
              </div>
              <button
                type="button"
                disabled={vaultBusy !== null}
                onClick={handleDeposit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-50"
              >
                {vaultBusy === "deposit" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PlusCircle className="h-3.5 w-3.5" />
                )}
                Deposit to Vault
              </button>
              <button
                type="button"
                disabled={
                  vaultBusy !== null ||
                  BigInt(balances.vaultStroops || "0") <= BigInt(0)
                }
                onClick={handleWithdrawDeposit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-40"
              >
                {vaultBusy === "withdraw" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                )}
                Withdraw Unused
              </button>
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

"use client";

import { useState } from "react";
import {
  Plus,
  Loader2,
  ArrowDownToLine,
  Server,
  ExternalLink,
  ArrowRight,
} from "lucide-react";
import {
  ConnectedWallet,
  WalletBalances,
  registerOnChainService,
  withdrawProviderEarnings,
} from "@/lib/stellar-client";
import type { OnChainService } from "@/lib/stellar-server";
import { accountExplorerUrl, stroopsToXlm, xlmToStroops } from "@/lib/config";

interface ProviderStudioTabProps {
  wallet: ConnectedWallet | null;
  balances: WalletBalances | null;
  services: OnChainService[];
  onEnsureWallet: () => Promise<ConnectedWallet>;
  onTestService: (serviceId: string) => void;
  onRefresh: () => Promise<void>;
  onTxSuccess: (label: string, txHash: string) => void;
}

export function ProviderStudioTab({
  wallet,
  balances,
  services,
  onEnsureWallet,
  onTestService,
  onRefresh,
  onTxSuccess,
}: ProviderStudioTabProps) {
  const [serviceId, setServiceId] = useState("my_api");
  const [name, setName] = useState("Custom Sentiment API");
  const [priceXlm, setPriceXlm] = useState("0.02");
  const [busy, setBusy] = useState<"register" | "withdraw" | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = serviceId.trim().toLowerCase();
    if (!/^[a-z0-9_]{2,12}$/.test(cleanId)) {
      setError(
        "Service ID must be 2-12 lowercase letters, numbers, or underscores."
      );
      return;
    }
    const price = Number(priceXlm);
    if (!Number.isFinite(price) || price <= 0) {
      setError("Price must be a positive XLM amount.");
      return;
    }

    setError(null);
    setBusy("register");
    try {
      let activeWallet = wallet;
      if (!activeWallet) {
        setStatusMsg("Creating & funding 1-Click Testnet Wallet via Friendbot...");
        activeWallet = await onEnsureWallet();
      }
      setStatusMsg(`Submitting register_service("${cleanId}") to Stellar Testnet...`);
      const txHash = await registerOnChainService(
        activeWallet,
        cleanId,
        name.trim() || cleanId,
        xlmToStroops(price)
      );
      onTxSuccess(`Registered service "${cleanId}" (${price} XLM)`, txHash);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Service registration failed."
      );
    } finally {
      setBusy(null);
      setStatusMsg(null);
    }
  };

  const handleWithdraw = async () => {
    if (!wallet) return;
    setError(null);
    setBusy("withdraw");
    setStatusMsg("Submitting withdraw_earnings() to Stellar Testnet...");
    try {
      const txHash = await withdrawProviderEarnings(wallet);
      onTxSuccess("Withdrew provider earnings to wallet", txHash);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Withdrawal failed.");
    } finally {
      setBusy(null);
      setStatusMsg(null);
    }
  };

  const earningsStroops = BigInt(balances?.earningsStroops || "0");

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Register & Withdraw */}
      <div className="min-w-0 space-y-5 lg:col-span-5">
        <form
          onSubmit={handleRegister}
          className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5"
        >
          <h2 className="text-sm font-semibold text-zinc-100">
            Launch Your Own Paid API On-Chain
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Pick a quick template below or enter your own details.
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              { id: "weather_api", name: "Weather Oracle API", price: "0.005" },
              { id: "sent_ai", name: "Sentiment AI API", price: "0.02" },
              { id: "fx_feed", name: "Live FX Price Feed", price: "0.01" },
            ].map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setServiceId(tpl.id);
                  setName(tpl.name);
                  setPriceXlm(tpl.price);
                }}
                className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300 hover:border-cyan-500/40 hover:text-cyan-300"
              >
                {tpl.name} ({tpl.price} XLM)
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Service ID (Soroban Symbol, 2-12 chars)
              </label>
              <input
                type="text"
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                placeholder="e.g. my_api"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Display Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sentiment Analysis API"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Price per API Call (XLM)
              </label>
              <input
                type="number"
                step="0.001"
                min="0.0001"
                value={priceXlm}
                onChange={(e) => setPriceXlm(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy !== null}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-cyan-400 disabled:opacity-40"
          >
            {busy === "register" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Register Service on Stellar Testnet
          </button>

          {statusMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              <span>{statusMsg}</span>
            </div>
          )}

          {error && (
            <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
        </form>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Your Provider Earnings
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Accumulated from paid API calls to your registered services.
              </p>
            </div>
            <div className="font-mono text-lg font-bold text-emerald-300">
              {stroopsToXlm(earningsStroops)} XLM
            </div>
          </div>

          <button
            type="button"
            disabled={busy !== null || !wallet || earningsStroops <= BigInt(0)}
            onClick={handleWithdraw}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
          >
            {busy === "withdraw" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowDownToLine className="h-4 w-4" />
            )}
            Withdraw Earnings On-Chain
          </button>
        </div>
      </div>

      {/* Right: On-Chain Service Registry */}
      <div className="min-w-0 lg:col-span-7">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                On-Chain Service Registry ({services.length})
              </h2>
            </div>
            <span className="text-xs text-zinc-400">Live from Soroban RPC</span>
          </div>

          {services.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
              No services found on-chain yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400">
                    <th className="pb-2.5 font-medium">Service</th>
                    <th className="pb-2.5 font-medium">Price</th>
                    <th className="pb-2.5 font-medium">Calls</th>
                    <th className="pb-2.5 font-medium">Earned</th>
                    <th className="pb-2.5 font-medium">Provider</th>
                    <th className="pb-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {services.map((svc) => (
                    <tr key={svc.id} className="hover:bg-zinc-950/40">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-zinc-100">
                          {svc.name}
                        </div>
                        <code className="text-[11px] text-cyan-400">
                          {svc.id}
                        </code>
                      </td>
                      <td className="py-3 pr-3 font-mono text-zinc-200">
                        {stroopsToXlm(svc.priceStroops)} XLM
                      </td>
                      <td className="py-3 pr-3 font-mono text-zinc-200">
                        {svc.totalCalls}
                      </td>
                      <td className="py-3 pr-3 font-mono text-emerald-300">
                        {stroopsToXlm(svc.totalEarned)} XLM
                      </td>
                      <td className="py-3 pr-3 font-mono text-zinc-400">
                        <a
                          href={accountExplorerUrl(svc.provider)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:text-cyan-300"
                        >
                          {svc.provider.slice(0, 5)}...{svc.provider.slice(-4)}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onTestService(svc.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 transition hover:bg-cyan-500/20"
                        >
                          Test
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

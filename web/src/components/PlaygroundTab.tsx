"use client";

import { useState, useEffect } from "react";
import {
  Play,
  ShieldAlert,
  CheckCircle2,
  Loader2,
  ExternalLink,
  Sparkles,
  RotateCcw,
} from "lucide-react";
import {
  BUILTIN_SERVICES,
  stroopsToXlm,
  txExplorerUrl,
} from "@/lib/config";
import { ConnectedWallet, WalletBalances } from "@/lib/stellar-client";
import { micropulseFetch } from "@/lib/micropulse-sdk";
import type { OnChainService } from "@/lib/stellar-server";

interface PlaygroundTabProps {
  wallet: ConnectedWallet | null;
  balances: WalletBalances | null;
  onChainServices: OnChainService[];
  onConnectDemo: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onTxSuccess: (label: string, txHash: string) => void;
}

interface PlaygroundResult {
  status: number;
  paidAutomatically: boolean;
  txHash?: string;
  body: unknown;
  elapsedMs: number;
}

export function PlaygroundTab({
  wallet,
  balances,
  onChainServices,
  onConnectDemo,
  onRefresh,
  onTxSuccess,
}: PlaygroundTabProps) {
  const [selectedId, setSelectedId] = useState<string>(BUILTIN_SERVICES[0].id);
  const [paymentMode, setPaymentMode] = useState<"vault" | "direct">("direct");
  const [inputText, setInputText] = useState<string>(
    BUILTIN_SERVICES[0].sampleInput
  );
  const [busy, setBusy] = useState<"unpaid" | "paid" | null>(null);
  const [statusLine, setStatusLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlaygroundResult | null>(null);

  // Auto-switch to vault mode once user has prepaid vault balance
  useEffect(() => {
    if (balances && BigInt(balances.vaultStroops || "0") > BigInt(0)) {
      setPaymentMode("vault");
    }
  }, [balances]);

  const builtinMeta = BUILTIN_SERVICES.find((s) => s.id === selectedId);
  const onChainMatch = onChainServices.find((s) => s.id === selectedId);
  const activePriceStroops = onChainMatch
    ? Number(onChainMatch.priceStroops)
    : builtinMeta?.priceStroops ?? 100_000;

  const handleSelectService = (id: string) => {
    setSelectedId(id);
    setError(null);
    setResult(null);
    const meta = BUILTIN_SERVICES.find((s) => s.id === id);
    if (meta) {
      if (id === "acct_scan") {
        setInputText(
          wallet?.address ||
            "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"
        );
      } else {
        setInputText(meta.sampleInput);
      }
    } else {
      setInputText("Hello from MicroPulse custom metered API!");
    }
  };

  const handleTriggerUnpaid = async () => {
    setError(null);
    setBusy("unpaid");
    setStatusLine("Sending unpaid POST request without X-MicroPulse-Tx...");
    const start = performance.now();
    try {
      const res = await fetch(`/api/services/${selectedId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: inputText }),
      });
      const body = await res.json();
      setResult({
        status: res.status,
        paidAutomatically: false,
        body,
        elapsedMs: Math.round(performance.now() - start),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(null);
      setStatusLine(null);
    }
  };

  const handleAutoPayRun = async () => {
    if (!wallet) {
      setError(
        "Connect a wallet (or click 1-Click Testnet Wallet above) to settle micropayments on Stellar Testnet."
      );
      return;
    }

    if (
      paymentMode === "vault" &&
      BigInt(balances?.vaultStroops || "0") < BigInt(activePriceStroops)
    ) {
      setError(
        "Prepaid vault balance is lower than the service price. Deposit XLM in the top bar or switch to Direct Atomic (pay_direct) mode."
      );
      return;
    }

    setError(null);
    setBusy("paid");
    const start = performance.now();
    try {
      const res = await micropulseFetch(
        `/api/services/${selectedId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: inputText }),
        },
        {
          wallet,
          paymentMode,
          onStatus: (msg) => setStatusLine(msg),
        }
      );

      setResult({
        status: res.status,
        paidAutomatically: res.paidAutomatically,
        txHash: res.txHash,
        body: res.data,
        elapsedMs: Math.round(performance.now() - start),
      });

      if (res.txHash) {
        onTxSuccess(
          `Paid ${stroopsToXlm(activePriceStroops)} XLM for ${selectedId}`,
          res.txHash
        );
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-pay request failed.");
    } finally {
      setBusy(null);
      setStatusLine(null);
    }
  };

  // Combine builtin + any custom on-chain services registered by users
  const extraServices = onChainServices.filter(
    (s) => !BUILTIN_SERVICES.some((b) => b.id === s.id)
  );

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Request Builder */}
      <div className="space-y-5 lg:col-span-6">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">
              1. Choose a Metered API
            </h2>
            <span className="font-mono text-xs text-cyan-400">
              {stroopsToXlm(activePriceStroops)} XLM / call
            </span>
          </div>

          <div className="grid gap-2.5">
            {BUILTIN_SERVICES.map((svc) => {
              const chainSvc = onChainServices.find((c) => c.id === svc.id);
              const price = chainSvc
                ? Number(chainSvc.priceStroops)
                : svc.priceStroops;
              const selected = selectedId === svc.id;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => handleSelectService(svc.id)}
                  className={`flex items-start justify-between rounded-lg border p-3 text-left transition ${
                    selected
                      ? "border-cyan-500/60 bg-cyan-500/10"
                      : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100">
                        {svc.name}
                      </span>
                      <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300">
                        {svc.id}
                      </code>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{svc.tagline}</p>
                  </div>
                  <div className="ml-3 shrink-0 text-right">
                    <div className="font-mono text-xs font-semibold text-cyan-300">
                      {stroopsToXlm(price)} XLM
                    </div>
                    {chainSvc && (
                      <div className="mt-0.5 text-[11px] text-zinc-500">
                        {chainSvc.totalCalls} calls
                      </div>
                    )}
                  </div>
                </button>
              );
            })}

            {extraServices.map((svc) => {
              const selected = selectedId === svc.id;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => handleSelectService(svc.id)}
                  className={`flex items-start justify-between rounded-lg border p-3 text-left transition ${
                    selected
                      ? "border-cyan-500/60 bg-cyan-500/10"
                      : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100">
                        {svc.name}
                      </span>
                      <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300">
                        {svc.id}
                      </code>
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                        Custom
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      Provider-registered metered endpoint on Soroban
                    </p>
                  </div>
                  <div className="ml-3 shrink-0 text-right">
                    <div className="font-mono text-xs font-semibold text-cyan-300">
                      {stroopsToXlm(svc.priceStroops)} XLM
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">
                      {svc.totalCalls} calls
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="mb-2 flex items-center justify-between">
            <label
              htmlFor="service-input"
              className="text-sm font-semibold text-zinc-100"
            >
              2. {builtinMeta?.inputLabel || "Request Payload"}
            </label>
            <button
              type="button"
              onClick={() => handleSelectService(selectedId)}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-cyan-300"
            >
              <RotateCcw className="h-3 w-3" />
              Load sample
            </button>
          </div>
          <textarea
            id="service-input"
            rows={4}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={builtinMeta?.inputPlaceholder || "Enter request payload..."}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500/60 focus:outline-none"
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5 text-xs">
            <span className="text-zinc-400">Settlement mode:</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaymentMode("direct")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  paymentMode === "direct"
                    ? "bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Direct Atomic (pay_direct)
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode("vault")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  paymentMode === "vault"
                    ? "bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Prepaid Vault (pay_call)
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={busy !== null || !inputText.trim()}
              onClick={handleTriggerUnpaid}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-40"
            >
              {busy === "unpaid" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )}
              Send Unpaid (Trigger 402)
            </button>

            {wallet ? (
              <button
                type="button"
                disabled={busy !== null || !inputText.trim()}
                onClick={handleAutoPayRun}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-cyan-400 disabled:opacity-40"
              >
                {busy === "paid" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Auto-Pay ({stroopsToXlm(activePriceStroops)} XLM) & Run
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectDemo}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-cyan-400"
              >
                <Sparkles className="h-4 w-4" />
                Create Demo Wallet to Auto-Pay
              </button>
            )}
          </div>

          {statusLine && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              <span>{statusLine}</span>
            </div>
          )}

          {error && (
            <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Right: HTTP & On-Chain Inspector */}
      <div className="lg:col-span-6">
        <div className="flex h-full flex-col rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">
              Live HTTP & On-Chain Receipt Inspector
            </h2>
            {result && (
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-400">
                  {result.elapsedMs}ms
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                    result.status === 200
                      ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40"
                      : result.status === 402
                      ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40"
                      : "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/40"
                  }`}
                >
                  {result.status === 200 ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  )}
                  HTTP {result.status}
                </span>
              </div>
            )}
          </div>

          {!result ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-zinc-800 bg-zinc-950/50 p-8 text-center">
              <p className="text-sm font-medium text-zinc-300">
                No request sent yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-zinc-500">
                Try clicking <strong className="text-amber-300">Send Unpaid</strong> first
                to inspect the raw HTTP 402 payment challenge, then click{" "}
                <strong className="text-cyan-300">Auto-Pay & Run</strong> to settle on
                Stellar Testnet and unlock the API response.
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-3">
              {result.txHash && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>Verified on Stellar Testnet</span>
                  </div>
                  <a
                    href={txExplorerUrl(result.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-emerald-300 underline decoration-emerald-500/50 hover:text-emerald-200"
                  >
                    {result.txHash.slice(0, 12)}...{result.txHash.slice(-8)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}

              <pre className="max-h-[460px] flex-1 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-200">
                {JSON.stringify(result.body, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

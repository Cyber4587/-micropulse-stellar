"use client";

import { useState, useEffect } from "react";
import {
  Play,
  ShieldAlert,
  CheckCircle2,
  Loader2,
  ExternalLink,
  Sparkles,
  Code,
  LayoutGrid,
  Wand2,
} from "lucide-react";
import {
  BUILTIN_SERVICES,
  stroopsToXlm,
  txExplorerUrl,
} from "@/lib/config";
import { ConnectedWallet, WalletBalances } from "@/lib/stellar-client";
import { micropulseFetch, PipelineStage } from "@/lib/micropulse-sdk";
import type { OnChainService } from "@/lib/stellar-server";

interface PlaygroundTabProps {
  wallet: ConnectedWallet | null;
  balances: WalletBalances | null;
  onChainServices: OnChainService[];
  selectedServiceId?: string | null;
  onEnsureWallet: () => Promise<ConnectedWallet>;
  onRefresh: () => Promise<void>;
  onTxSuccess: (label: string, txHash: string) => void;
}

interface PlaygroundResult {
  status: number;
  paidAutomatically: boolean;
  usedMode?: "vault" | "direct";
  txHash?: string;
  body: unknown;
  elapsedMs: number;
}

const QUICK_SAMPLES: Record<string, Array<{ label: string; value: string }>> = {
  ai_sum: [
    {
      label: "Stellar & HTTP 402",
      value: BUILTIN_SERVICES[0].sampleInput,
    },
    {
      label: "AI Agent Economy",
      value:
        "Autonomous AI agents need to call external APIs, search live data, and pay for compute without human credit card approvals. Traditional payment networks charge a 30-cent fixed fee, which blocks micro-transactions under a dollar. With Stellar Soroban, an AI agent can hold a small prepaid balance and settle 0.01 XLM per API request in five seconds with full on-chain auditability.",
    },
  ],
  json_ext: [
    {
      label: "Sample Invoice",
      value: BUILTIN_SERVICES[1].sampleInput,
    },
    {
      label: "Team Payout Note",
      value:
        "Payout #INV-99 due 2026-12-29: send 120 XLM ($18.00) to GB5YZN4SM72CG373ASYFFXD26H33OWWT33P2AZXKZRK35E5SHGA5UAHX. Receipt copies to ops@micropulse.dev and https://micropulse-stellar.vercel.app.",
    },
  ],
  acct_scan: [
    {
      label: "MicroPulse Treasury",
      value: "GB5YZN4SM72CG373ASYFFXD26H33OWWT33P2AZXKZRK35E5SHGA5UAHX",
    },
  ],
};

const PIPELINE_STEPS: Array<{ key: PipelineStage; label: string }> = [
  { key: "request", label: "1. Call API" },
  { key: "challenge_402", label: "2. Price Check (402)" },
  { key: "settling", label: "3. Auto-Pay (~5s)" },
  { key: "verifying", label: "4. Unlocked (200)" },
];

function stageRank(stage: PipelineStage): number {
  switch (stage) {
    case "wallet":
      return 0;
    case "request":
      return 1;
    case "challenge_402":
      return 2;
    case "settling":
      return 3;
    case "verifying":
      return 4;
    case "done":
      return 5;
    default:
      return -1;
  }
}

function FormattedApiOutput({ body }: { body: unknown }) {
  if (!body || typeof body !== "object") return null;
  const payload = body as { result?: Record<string, unknown> };
  const res = payload.result;
  if (!res || typeof res !== "object") return null;

  const serviceName = String(res.service || "");

  if (serviceName === "AI Text Summarizer") {
    const summary = String(res.summary || "");
    const keywords =
      (res.topKeywords as Array<{ word: string; count: number }>) || [];
    const metrics = (res.metrics as Record<string, string | number>) || {};
    return (
      <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950/90 p-4 text-xs">
        <div className="font-semibold text-cyan-300">Summary Result</div>
        <p className="text-sm leading-relaxed text-zinc-100">{summary}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <span className="rounded-md bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 ring-1 ring-zinc-800">
            Shorter by{" "}
            <strong className="text-emerald-300">
              {String(metrics.compressionRatio ?? "-")}
            </strong>
          </span>
          <span className="rounded-md bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 ring-1 ring-zinc-800">
            {String(metrics.originalWords ?? 0)} →{" "}
            {String(metrics.summaryWords ?? 0)} words
          </span>
          <span className="rounded-md bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 ring-1 ring-zinc-800">
            ~{String(metrics.estimatedReadingSeconds ?? 0)}s read
          </span>
        </div>
        {keywords.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] text-zinc-500">Top topics:</span>
            {keywords.map((k) => (
              <span
                key={k.word}
                className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[11px] text-cyan-200 ring-1 ring-cyan-500/30"
              >
                {k.word}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (serviceName === "Structured JSON Extractor") {
    const extracted = (res.extracted as Record<string, string[]>) || {};
    const entries = Object.entries(extracted).filter(
      ([, vals]) => vals.length > 0
    );
    return (
      <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950/90 p-4 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-cyan-300">
            Extracted Data Fields
          </span>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
            {String(res.entityCount ?? 0)} items found
          </span>
        </div>
        {entries.length === 0 ? (
          <p className="text-zinc-400">No structured items detected.</p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {entries.map(([key, vals]) => (
              <div
                key={key}
                className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5"
              >
                <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                  {key}
                </div>
                <div className="flex flex-wrap gap-1">
                  {vals.map((v) => (
                    <code
                      key={v}
                      className="break-all rounded bg-zinc-950 px-1.5 py-0.5 text-[11px] text-cyan-200"
                    >
                      {v}
                    </code>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (serviceName === "Live Stellar Account Analyzer") {
    const bal = (res.balances as Record<string, string | number>) || {};
    const meta = (res.accountMeta as Record<string, string | number>) || {};
    const ops =
      (res.recentOperations as Array<{
        id: string;
        type: string;
        txHash: string;
      }>) || [];
    return (
      <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950/90 p-4 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-cyan-300">
            Live Stellar Account Report
          </span>
          {typeof res.explorerUrl === "string" && (
            <a
              href={res.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
            >
              Stellar Expert <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5">
            <div className="text-[11px] text-zinc-400">Total XLM</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-white">
              {String(bal.xlmTotal ?? "0")}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5">
            <div className="text-[11px] text-zinc-400">Available XLM</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-emerald-300">
              {String(bal.availableXlm ?? "0")}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5">
            <div className="text-[11px] text-zinc-400">Subentries</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-zinc-200">
              {String(meta.subentryCount ?? 0)}
            </div>
          </div>
        </div>
        {ops.length > 0 && (
          <div>
            <div className="mb-1.5 text-[11px] text-zinc-400">
              Recent On-Chain Activity
            </div>
            <div className="space-y-1">
              {ops.map((op) => (
                <div
                  key={op.id}
                  className="flex items-center justify-between rounded bg-zinc-900/60 px-2.5 py-1.5 font-mono text-[11px]"
                >
                  <span className="text-zinc-200">{op.type}</span>
                  <a
                    href={txExplorerUrl(op.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-cyan-400 hover:underline"
                  >
                    {op.txHash.slice(0, 8)}...{op.txHash.slice(-6)}
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}

export function PlaygroundTab({
  wallet,
  balances,
  onChainServices,
  selectedServiceId,
  onEnsureWallet,
  onRefresh,
  onTxSuccess,
}: PlaygroundTabProps) {
  const [selectedId, setSelectedId] = useState<string>(BUILTIN_SERVICES[0].id);
  const [inputText, setInputText] = useState<string>(
    BUILTIN_SERVICES[0].sampleInput
  );
  const [busy, setBusy] = useState<"unpaid" | "paid" | null>(null);
  const [pipelineStage, setPipelineStage] = useState<PipelineStage>("idle");
  const [statusLine, setStatusLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlaygroundResult | null>(null);
  const [viewMode, setViewMode] = useState<"formatted" | "json">("formatted");

  useEffect(() => {
    if (selectedServiceId && selectedServiceId !== selectedId) {
      handleSelectService(selectedServiceId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedServiceId]);

  const builtinMeta = BUILTIN_SERVICES.find((s) => s.id === selectedId);
  const onChainMatch = onChainServices.find((s) => s.id === selectedId);
  const activePriceStroops = onChainMatch
    ? Number(onChainMatch.priceStroops)
    : builtinMeta?.priceStroops ?? 100_000;

  // Smart automatic payment mode: use Prepaid Credits if funded, otherwise atomic wallet pay
  const hasEnoughCredits =
    BigInt(balances?.vaultStroops || "0") >= BigInt(activePriceStroops);
  const autoMode: "vault" | "direct" = hasEnoughCredits ? "vault" : "direct";

  const handleSelectService = (id: string) => {
    setSelectedId(id);
    setError(null);
    setResult(null);
    setPipelineStage("idle");
    const meta = BUILTIN_SERVICES.find((s) => s.id === id);
    if (meta) {
      if (id === "acct_scan") {
        setInputText(wallet?.address || meta.sampleInput);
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
    setPipelineStage("request");
    setStatusLine("Sending unpaid request to demonstrate HTTP 402 block...");
    const start = performance.now();
    try {
      const res = await fetch(`/api/services/${selectedId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: inputText }),
      });
      const body = await res.json();
      setPipelineStage(res.status === 402 ? "challenge_402" : "done");
      setViewMode("json");
      setResult({
        status: res.status,
        paidAutomatically: false,
        body,
        elapsedMs: Math.round(performance.now() - start),
      });
    } catch (err) {
      setPipelineStage("error");
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(null);
      setStatusLine(null);
    }
  };

  const handleAutoPayRun = async () => {
    setError(null);
    setBusy("paid");
    const start = performance.now();
    try {
      let activeWallet = wallet;
      if (!activeWallet) {
        setPipelineStage("wallet");
        setStatusLine("Setting up your free Testnet wallet automatically...");
        activeWallet = await onEnsureWallet();
      }

      const res = await micropulseFetch(
        `/api/services/${selectedId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: inputText }),
        },
        {
          wallet: activeWallet,
          paymentMode: autoMode,
          onStatus: (msg, stage) => {
            setStatusLine(msg);
            setPipelineStage(stage);
          },
        }
      );

      setViewMode("formatted");
      setResult({
        status: res.status,
        paidAutomatically: res.paidAutomatically,
        usedMode: res.usedMode,
        txHash: res.txHash,
        body: res.data,
        elapsedMs: Math.round(performance.now() - start),
      });

      if (res.txHash) {
        onTxSuccess(
          `Paid ${stroopsToXlm(activePriceStroops)} XLM for ${
            builtinMeta?.name || selectedId
          }`,
          res.txHash
        );
      }
      await onRefresh();
    } catch (err) {
      setPipelineStage("error");
      setError(err instanceof Error ? err.message : "Payment failed.");
    } finally {
      setBusy(null);
      setStatusLine(null);
    }
  };

  const extraServices = onChainServices.filter(
    (s) => !BUILTIN_SERVICES.some((b) => b.id === s.id)
  );

  const samples = [
    ...(QUICK_SAMPLES[selectedId] ?? []),
    ...(selectedId === "acct_scan" && wallet
      ? [{ label: "My Connected Wallet", value: wallet.address }]
      : []),
  ];

  const currentRank = stageRank(pipelineStage);
  const hasFormattedView =
    result?.status === 200 &&
    Boolean(
      result.body &&
        typeof result.body === "object" &&
        "result" in result.body &&
        [
          "AI Text Summarizer",
          "Structured JSON Extractor",
          "Live Stellar Account Analyzer",
        ].includes(
          String(
            (result.body as { result?: { service?: string } }).result
              ?.service || ""
          )
        )
    );

  return (
    <div className="space-y-5">
      {/* Live 4-Step Protocol Pipeline */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PIPELINE_STEPS.map((step, i) => {
          const stepNum = i + 1;
          const isComplete = currentRank > stepNum || pipelineStage === "done";
          const isActive = currentRank === stepNum && busy !== null;
          const isChallengeHold =
            step.key === "challenge_402" &&
            pipelineStage === "challenge_402" &&
            busy === null;
          return (
            <div
              key={step.key}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                isComplete
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : isChallengeHold
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                  : isActive
                  ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-200"
                  : "border-zinc-800 bg-zinc-900/40 text-zinc-500"
              }`}
            >
              {isComplete ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              ) : isActive ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-400" />
              ) : isChallengeHold ? (
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              ) : (
                <span className="h-2 w-2 shrink-0 rounded-full bg-zinc-700" />
              )}
              <span className="truncate font-medium">{step.label}</span>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Request Builder */}
        <div className="min-w-0 space-y-5 lg:col-span-6">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">
                1. Pick an API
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
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {svc.tagline}
                      </p>
                    </div>
                    <div className="ml-3 shrink-0 text-right">
                      <div className="font-mono text-xs font-semibold text-cyan-300">
                        {stroopsToXlm(price)} XLM
                      </div>
                      {chainSvc && (
                        <div className="mt-0.5 text-[11px] text-zinc-500">
                          {chainSvc.totalCalls} runs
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
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                          Custom
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        User-created API on Stellar Testnet
                      </p>
                    </div>
                    <div className="ml-3 shrink-0 text-right">
                      <div className="font-mono text-xs font-semibold text-cyan-300">
                        {stroopsToXlm(svc.priceStroops)} XLM
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-500">
                        {svc.totalCalls} runs
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="service-input"
                className="text-sm font-semibold text-zinc-100"
              >
                2. {builtinMeta?.inputLabel || "Input"}
              </label>
              {samples.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {samples.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => setInputText(s.value)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-300 hover:border-cyan-500/40 hover:text-cyan-300"
                    >
                      <Wand2 className="h-3 w-3 text-cyan-400" />
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <textarea
              id="service-input"
              rows={4}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                builtinMeta?.inputPlaceholder || "Type or paste your input..."
              }
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500/60 focus:outline-none"
            />

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                disabled={busy !== null || !inputText.trim()}
                onClick={handleAutoPayRun}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-cyan-400 disabled:opacity-40"
              >
                {busy === "paid" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Pay {stroopsToXlm(activePriceStroops)} XLM &amp; Run API
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>
                  Payment source:{" "}
                  <strong className="text-zinc-200">
                    {autoMode === "vault"
                      ? "Prepaid Credits (auto)"
                      : "Wallet Direct (auto)"}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={busy !== null || !inputText.trim()}
                  onClick={handleTriggerUnpaid}
                  className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 disabled:opacity-40"
                >
                  {busy === "unpaid" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <ShieldAlert className="h-3 w-3" />
                  )}
                  Try without paying (see HTTP 402 block)
                </button>
              </div>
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

        {/* Right: Output & On-Chain Proof */}
        <div className="min-w-0 lg:col-span-6">
          <div className="flex h-full flex-col rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-100">
                3. Result &amp; On-Chain Receipt
              </h2>
              {result && (
                <div className="flex items-center gap-2">
                  {hasFormattedView && (
                    <div className="flex overflow-hidden rounded-md border border-zinc-800 bg-zinc-950 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setViewMode("formatted")}
                        className={`inline-flex items-center gap-1 px-2 py-1 ${
                          viewMode === "formatted"
                            ? "bg-zinc-800 text-white"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <LayoutGrid className="h-3 w-3" />
                        Result
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("json")}
                        className={`inline-flex items-center gap-1 px-2 py-1 ${
                          viewMode === "json"
                            ? "bg-zinc-800 text-white"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <Code className="h-3 w-3" />
                        JSON
                      </button>
                    </div>
                  )}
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
                <Sparkles className="mb-2 h-6 w-6 text-cyan-400" />
                <p className="text-sm font-medium text-zinc-200">
                  One click to see it work live
                </p>
                <p className="mt-1 max-w-sm text-xs text-zinc-400">
                  Press{" "}
                  <strong className="text-cyan-300">
                    Pay {stroopsToXlm(activePriceStroops)} XLM &amp; Run API
                  </strong>{" "}
                  on the left. Your free Testnet wallet pays automatically and
                  unlocks the result in ~5 seconds.
                </p>
              </div>
            ) : (
              <div className="flex flex-1 flex-col gap-3">
                {result.txHash && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2 text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>Paid &amp; verified on Stellar Testnet</span>
                    </div>
                    <a
                      href={txExplorerUrl(result.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-emerald-300 underline decoration-emerald-500/50 hover:text-emerald-200"
                    >
                      View Receipt
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}

                {hasFormattedView && viewMode === "formatted" ? (
                  <FormattedApiOutput body={result.body} />
                ) : (
                  <pre className="max-h-[460px] flex-1 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-200">
                    {JSON.stringify(result.body, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

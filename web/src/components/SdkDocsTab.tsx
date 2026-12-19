"use client";

import { useState } from "react";
import { Copy, Check, ExternalLink, Terminal } from "lucide-react";
import { STELLAR_CONFIG, contractExplorerUrl } from "@/lib/config";

export function SdkDocsTab() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sdkSnippet = `import { micropulseFetch } from "@/lib/micropulse-sdk";

// Automatically handles HTTP 402 -> Stellar Soroban settlement -> retry
const res = await micropulseFetch(
  "/api/services/ai_sum",
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input: "Long article text to summarize..." }),
  },
  {
    wallet,                // Freighter or agent Stellar Keypair
    paymentMode: "vault",  // "vault" (pay_call) or "direct" (pay_direct)
  }
);

console.log(res.txHash, res.data);`;

  const baseUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://micropulse-stellar.vercel.app";

  const curlSnippet = `# 1. Trigger HTTP 402 Payment Required challenge
curl -i -X POST ${baseUrl}/api/services/ai_sum \\
  -H "Content-Type: application/json" \\
  -d '{"input":"Stellar Soroban makes sub-cent API micropayments possible."}'

# 2. Retry with a verified Stellar Testnet Soroban pay_call / pay_direct tx hash
curl -X POST ${baseUrl}/api/services/ai_sum \\
  -H "Content-Type: application/json" \\
  -H "X-MicroPulse-Tx: <YOUR_STELLAR_TESTNET_TX_HASH>" \\
  -d '{"input":"Stellar Soroban makes sub-cent API micropayments possible."}'`;

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="min-w-0 space-y-5 lg:col-span-7">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">
              Drop-In TypeScript SDK (`micropulseFetch`)
            </h2>
            <button
              type="button"
              onClick={() => copyText("sdk", sdkSnippet)}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500"
            >
              {copiedId === "sdk" ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy
            </button>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-xs leading-relaxed text-cyan-100">
            {sdkSnippet}
          </pre>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Verify HTTP 402 via cURL
              </h2>
            </div>
            <button
              type="button"
              onClick={() => copyText("curl", curlSnippet)}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500"
            >
              {copiedId === "curl" ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy
            </button>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-200">
            {curlSnippet}
          </pre>
        </div>
      </div>

      <div className="min-w-0 space-y-5 lg:col-span-5">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-sm font-semibold text-zinc-100">
            On-Chain Deployment Details
          </h2>
          <dl className="mt-4 space-y-3 text-xs">
            <div>
              <dt className="text-zinc-400">Network</dt>
              <dd className="mt-0.5 font-mono text-emerald-300">
                Stellar {STELLAR_CONFIG.network}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-400">MicroPulseVault Contract ID</dt>
              <dd className="mt-0.5 break-all font-mono text-cyan-300">
                {STELLAR_CONFIG.contractId || "Not deployed yet"}
              </dd>
              {STELLAR_CONFIG.contractId && (
                <a
                  href={contractExplorerUrl(STELLAR_CONFIG.contractId)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
                >
                  View on Stellar Expert <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <div>
              <dt className="text-zinc-400">Payment Asset (Native XLM SAC)</dt>
              <dd className="mt-0.5 break-all font-mono text-zinc-300">
                {STELLAR_CONFIG.xlmSacId}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-400">Soroban RPC</dt>
              <dd className="mt-0.5 break-all font-mono text-zinc-300">
                {STELLAR_CONFIG.sorobanRpcUrl}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-400">Agentic Discovery (OpenAPI + CAIP-2)</dt>
              <dd className="mt-0.5">
                <a
                  href="/api/openapi.json"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-cyan-400 hover:text-cyan-300"
                >
                  /api/openapi.json (stellar:testnet)
                  <ExternalLink className="h-3 w-3" />
                </a>
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-sm font-semibold text-zinc-100">
            Security & Verification Guarantees
          </h2>
          <ul className="mt-3 space-y-2 text-xs text-zinc-400">
            <li>
              <strong className="text-zinc-200">Non-Custodial Vault:</strong>{" "}
              Users can withdraw unused prepaid XLM at any time via{" "}
              <code>withdraw_deposit()</code>.
            </li>
            <li>
              <strong className="text-zinc-200">On-Chain Event Proof:</strong>{" "}
              API routes verify Soroban <code>(&quot;mpulse&quot;, &quot;pay_call&quot;)</code>{" "}
              events directly against Stellar Testnet RPC.
            </li>
            <li>
              <strong className="text-zinc-200">Replay Protection:</strong>{" "}
              Consumed transaction hashes are rejected with{" "}
              <code>409 Conflict</code> if resubmitted.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

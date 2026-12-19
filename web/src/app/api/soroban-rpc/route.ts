import { NextRequest, NextResponse } from "next/server";
import { STELLAR_CONFIG } from "@/lib/config";

export const dynamic = "force-dynamic";

const ALLOWED_RPC_METHODS = new Set([
  "getHealth",
  "getNetwork",
  "getLatestLedger",
  "getLedgerEntries",
  "getTransaction",
  "getTransactions",
  "getEvents",
  "simulateTransaction",
  "sendTransaction",
  "getFeeStats",
  "getVersionInfo",
]);

/**
 * Same-origin Soroban JSON-RPC proxy.
 * Eliminates browser CORS, ad-blocker, and flaky client-side ISP errors
 * when calling Stellar Testnet Soroban RPC from mobile or desktop browsers.
 */
export async function POST(req: NextRequest) {
  let body: { method?: string; jsonrpc?: string; id?: unknown; params?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON-RPC request body." },
      { status: 400 }
    );
  }

  if (!body.method || !ALLOWED_RPC_METHODS.has(body.method)) {
    return NextResponse.json(
      { error: `RPC method "${String(body.method)}" is not allowed.` },
      { status: 400 }
    );
  }

  let lastStatus = 502;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const upstream = await fetch(STELLAR_CONFIG.sorobanRpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const text = await upstream.text();
      if (upstream.ok) {
        return new NextResponse(text, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      lastStatus = upstream.status;
    } catch {
      lastStatus = 502;
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  return NextResponse.json(
    { error: `Stellar Testnet RPC unavailable (HTTP ${lastStatus}).` },
    { status: 502 }
  );
}

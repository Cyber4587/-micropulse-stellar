import { NextResponse } from "next/server";
import { fetchProtocolState } from "@/lib/stellar-server";
import { STELLAR_CONFIG, contractExplorerUrl } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await fetchProtocolState();
    return NextResponse.json({
      network: STELLAR_CONFIG.network,
      sorobanRpcUrl: STELLAR_CONFIG.sorobanRpcUrl,
      xlmSacId: STELLAR_CONFIG.xlmSacId,
      contractExplorerUrl: state.contractId
        ? contractExplorerUrl(state.contractId)
        : null,
      ...state,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch on-chain state.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

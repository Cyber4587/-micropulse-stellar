import { NextResponse } from "next/server";
import { STELLAR_CONFIG } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "micropulse-web",
    network: STELLAR_CONFIG.network,
    contractId: STELLAR_CONFIG.contractId,
    timestamp: new Date().toISOString(),
  });
}

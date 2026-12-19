import { NextResponse } from "next/server";
import { fetchProtocolState } from "@/lib/stellar-server";
import { STELLAR_CONFIG, stroopsToXlm } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * Machine-readable OpenAPI 3.1 + Stellar CAIP-2 agentic payment discovery document.
 * Allows autonomous AI agents to discover MicroPulse HTTP 402 endpoints and live on-chain pricing.
 */
export async function GET() {
  const state = await fetchProtocolState();
  const baseUrl = "https://micropulse-stellar.vercel.app";

  const paths: Record<string, unknown> = {};
  for (const svc of state.services) {
    paths[`/api/services/${svc.id}`] = {
      post: {
        summary: svc.name,
        operationId: `call_${svc.id}`,
        "x-payment": {
          protocol: "MicroPulse-HTTP-402",
          network: "stellar:testnet",
          contractId: state.contractId,
          assetSac: STELLAR_CONFIG.xlmSacId,
          serviceId: svc.id,
          priceStroops: svc.priceStroops,
          priceXlm: stroopsToXlm(svc.priceStroops),
          header: "X-MicroPulse-Tx",
          methods: ["pay_call", "pay_direct"],
        },
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["input"],
                properties: {
                  input: { type: "string", minLength: 1, maxLength: 8000 },
                },
              },
            },
          },
        },
        responses: {
          "402": {
            description: "Payment Required — returns Stellar Soroban payment challenge",
          },
          "200": {
            description: "Verified on-chain Soroban receipt + API result",
          },
          "409": {
            description: "Replay rejected — transaction hash already redeemed",
          },
        },
      },
    };
  }

  return NextResponse.json({
    openapi: "3.1.0",
    info: {
      title: "MicroPulse — HTTP 402 Stellar Soroban Agentic Payments API",
      version: "1.0.0",
      description:
        "Machine-readable discovery manifest for pay-per-use APIs settled on Stellar Testnet (stellar:testnet) via MicroPulseVault.",
    },
    servers: [{ url: baseUrl }],
    "x-stellar": {
      network: "stellar:testnet",
      contractId: state.contractId,
      assetSac: STELLAR_CONFIG.xlmSacId,
      totalServices: state.stats.totalServices,
      totalCalls: state.stats.totalCalls,
    },
    paths,
  });
}

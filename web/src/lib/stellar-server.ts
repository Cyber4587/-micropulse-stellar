import {
  Account,
  Address,
  Contract,
  Horizon,
  TransactionBuilder,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { STELLAR_CONFIG, BUILTIN_SERVICES, txExplorerUrl } from "./config";

export interface OnChainService {
  id: string;
  provider: string;
  name: string;
  priceStroops: string;
  totalCalls: string;
  totalEarned: string;
  active: boolean;
}

export interface OnChainStats {
  totalServices: number;
  totalCalls: string;
  totalVolumeStroops: string;
}

export interface VerifiedPaymentReceipt {
  txHash: string;
  payer: string;
  serviceId: string;
  units: number;
  costStroops: string;
  ledger: number;
  explorerUrl: string;
}

// In-memory replay protection set for consumed transaction hashes.
// Prevents a caller from reusing the same on-chain payment tx across multiple API calls.
const consumedTxHashes = new Set<string>();

function getRpcServer(): rpc.Server {
  return new rpc.Server(STELLAR_CONFIG.sorobanRpcUrl);
}

export function getHorizonServer(): Horizon.Server {
  return new Horizon.Server(STELLAR_CONFIG.horizonUrl);
}

// Dummy source account for read-only Soroban simulations
const SIM_SOURCE =
  "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export async function fetchProtocolState(): Promise<{
  contractId: string;
  stats: OnChainStats;
  services: OnChainService[];
}> {
  const contractId = STELLAR_CONFIG.contractId;
  if (!contractId) {
    return {
      contractId: "",
      stats: { totalServices: 0, totalCalls: "0", totalVolumeStroops: "0" },
      services: [],
    };
  }

  const server = getRpcServer();
  const contract = new Contract(contractId);
  const dummyAccount = new Account(SIM_SOURCE, "0");

  const [statsSim, servicesSim] = await Promise.all([
    server.simulateTransaction(
      new TransactionBuilder(dummyAccount, {
        fee: "100",
        networkPassphrase: STELLAR_CONFIG.networkPassphrase,
      })
        .addOperation(contract.call("get_stats"))
        .setTimeout(30)
        .build()
    ),
    server.simulateTransaction(
      new TransactionBuilder(dummyAccount, {
        fee: "100",
        networkPassphrase: STELLAR_CONFIG.networkPassphrase,
      })
        .addOperation(contract.call("list_services"))
        .setTimeout(30)
        .build()
    ),
  ]);

  let stats: OnChainStats = {
    totalServices: 0,
    totalCalls: "0",
    totalVolumeStroops: "0",
  };
  if (rpc.Api.isSimulationSuccess(statsSim) && statsSim.result) {
    const raw = scValToNative(statsSim.result.retval) as {
      total_services?: number;
      total_calls?: bigint | number;
      total_volume_stroops?: bigint | number;
    };
    stats = {
      totalServices: Number(raw.total_services ?? 0),
      totalCalls: String(raw.total_calls ?? 0),
      totalVolumeStroops: String(raw.total_volume_stroops ?? 0),
    };
  }

  let services: OnChainService[] = [];
  if (rpc.Api.isSimulationSuccess(servicesSim) && servicesSim.result) {
    const rawList = scValToNative(servicesSim.result.retval) as Array<{
      id: string;
      provider: string;
      name: string;
      price_stroops: bigint | number;
      total_calls: bigint | number;
      total_earned: bigint | number;
      active: boolean;
    }>;
    if (Array.isArray(rawList)) {
      services = rawList.map((s) => ({
        id: String(s.id),
        provider: String(s.provider),
        name: String(s.name),
        priceStroops: String(s.price_stroops),
        totalCalls: String(s.total_calls),
        totalEarned: String(s.total_earned),
        active: Boolean(s.active),
      }));
    }
  }

  return { contractId, stats, services };
}

export async function getExpectedServicePrice(
  serviceId: string
): Promise<number> {
  const builtin = BUILTIN_SERVICES.find((s) => s.id === serviceId);
  try {
    const { services } = await fetchProtocolState();
    const onChain = services.find((s) => s.id === serviceId);
    if (onChain) return Number(onChain.priceStroops);
  } catch {
    // Fallback to default price if RPC is momentarily slow
  }
  return builtin ? builtin.priceStroops : 100_000;
}

/**
 * Verifies a Stellar Testnet Soroban transaction hash on-chain:
 * 1. Rejects already-consumed tx hashes (replay protection)
 * 2. Fetches transaction from Soroban RPC & checks SUCCESS status
 * 3. Inspects emitted contract events for ("mpulse", "pay_call") from our Vault contract
 *    matching the requested `expectedServiceId`.
 */
export async function verifyPaymentTransaction(
  txHash: string,
  expectedServiceId: string,
  minCostStroops = 1
): Promise<
  | { ok: true; receipt: VerifiedPaymentReceipt }
  | { ok: false; status: number; error: string }
> {
  const normalizedHash = txHash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalizedHash)) {
    return {
      ok: false,
      status: 400,
      error: "Invalid Stellar transaction hash format (expected 64 hex chars).",
    };
  }

  if (consumedTxHashes.has(normalizedHash)) {
    return {
      ok: false,
      status: 409,
      error:
        "Payment transaction hash has already been redeemed (replay protection).",
    };
  }

  const contractId = STELLAR_CONFIG.contractId;
  if (!contractId) {
    return {
      ok: false,
      status: 503,
      error: "MicroPulse contract ID is not configured on the server.",
    };
  }

  // Query Soroban JSON-RPC directly so verification is resilient across Protocol 23+ TransactionMetaV4
  const rpcRes = await fetch(STELLAR_CONFIG.sorobanRpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getTransaction",
      params: { hash: normalizedHash },
    }),
    cache: "no-store",
  });

  if (!rpcRes.ok) {
    return {
      ok: false,
      status: 502,
      error: `Stellar Testnet RPC returned HTTP ${rpcRes.status}.`,
    };
  }

  const rpcJson = (await rpcRes.json()) as {
    result?: {
      status?: string;
      ledger?: number;
      events?: { contractEventsXdr?: string[][] };
    };
  };
  const txResp = rpcJson.result;

  if (!txResp || txResp.status !== "SUCCESS") {
    return {
      ok: false,
      status: 402,
      error: `Transaction ${normalizedHash.slice(0, 10)}... is not confirmed SUCCESS on Stellar Testnet (status: ${txResp?.status ?? "NOT_FOUND"}).`,
    };
  }

  // Decode emitted Soroban contract events and verify contractId + ("mpulse", "pay_call") + serviceId
  const rawEventGroups = txResp.events?.contractEventsXdr ?? [];
  const rawEventB64List = rawEventGroups.flat();

  for (const b64 of rawEventB64List) {
    try {
      const ev = xdr.ContractEvent.fromXDR(b64, "base64");
      const rawCid = ev.contractId();
      if (!rawCid) continue;
      const emittedContractId = Address.contract(rawCid).toString();
      if (emittedContractId !== contractId) continue;

      const body = ev.body().v0();
      const topics = body.topics().map((t) => scValToNative(t));
      if (
        topics.length >= 2 &&
        String(topics[0]) === "mpulse" &&
        String(topics[1]) === "pay_call"
      ) {
        const data = scValToNative(body.data());
        // Tuple emitted by contract: (payer, service_id, units, total_cost)
        if (Array.isArray(data) && data.length >= 4) {
          const [payer, serviceId, units, totalCost] = data;
          const paidUnits = Number(units);
          const paidStroops = BigInt(String(totalCost));
          if (
            String(serviceId) === expectedServiceId &&
            paidUnits >= 1 &&
            paidStroops >= BigInt(minCostStroops)
          ) {
            consumedTxHashes.add(normalizedHash);
            return {
              ok: true,
              receipt: {
                txHash: normalizedHash,
                payer: String(payer),
                serviceId: String(serviceId),
                units: paidUnits,
                costStroops: paidStroops.toString(),
                ledger: Number(txResp.ledger ?? 0),
                explorerUrl: txExplorerUrl(normalizedHash),
              },
            };
          }
        }
      }
    } catch {
      continue;
    }
  }

  return {
    ok: false,
    status: 402,
    error: `Transaction succeeded on Stellar Testnet, but no matching ("mpulse", "pay_call") event for service "${expectedServiceId}" was found.`,
  };
}

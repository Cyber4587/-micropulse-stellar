"use client";

import {
  Address,
  Contract,
  Horizon,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import {
  getNetwork,
  isConnected,
  requestAccess,
  signTransaction as freighterSignTransaction,
} from "@stellar/freighter-api";
import { STELLAR_CONFIG } from "./config";

export type WalletMode = "freighter" | "demo";

export interface ConnectedWallet {
  address: string;
  mode: WalletMode;
  secretKey?: string; // Only present for ephemeral Testnet Demo Wallet in sessionStorage
}

export interface WalletBalances {
  xlmWallet: string;
  vaultStroops: string;
  earningsStroops: string;
}

const DEMO_STORAGE_KEY = "micropulse_testnet_demo_wallet_v1";

function getRpcServer(): rpc.Server {
  return new rpc.Server(STELLAR_CONFIG.sorobanRpcUrl);
}

function getHorizonServer(): Horizon.Server {
  return new Horizon.Server(STELLAR_CONFIG.horizonUrl);
}

export function loadSavedDemoWallet(): ConnectedWallet | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { address?: string; secretKey?: string };
    if (parsed.address && parsed.secretKey) {
      return {
        address: parsed.address,
        secretKey: parsed.secretKey,
        mode: "demo",
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function clearSavedDemoWallet(): void {
  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem(DEMO_STORAGE_KEY);
  }
}

/**
 * Generates a fresh Stellar Testnet keypair and funds it via Friendbot (10,000 XLM)
 * with automatic retry for Testnet reliability.
 * Stored only in sessionStorage for zero-friction hackathon testing.
 */
export async function createDemoTestnetWallet(): Promise<ConnectedWallet> {
  const kp = Keypair.random();
  const publicKey = kp.publicKey();
  const secretKey = kp.secret();

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      // Use same-origin server proxy to avoid browser CORS / extension blockers
      const res = await fetch("/api/friendbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: publicKey }),
      });
      if (res.ok) {
        lastErr = null;
        break;
      }
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      lastErr = new Error(errData.error || `Friendbot returned HTTP ${res.status}`);
    } catch (err) {
      lastErr =
        err instanceof Error ? err : new Error("Network error funding wallet");
    }
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  }

  if (lastErr) {
    throw new Error(
      `Friendbot funding failed after retries (${lastErr.message}). Please try again.`
    );
  }

  const wallet: ConnectedWallet = {
    address: publicKey,
    secretKey,
    mode: "demo",
  };

  if (typeof window !== "undefined") {
    window.sessionStorage.setItem(
      DEMO_STORAGE_KEY,
      JSON.stringify({ address: publicKey, secretKey })
    );
  }

  return wallet;
}

export async function connectFreighterWallet(): Promise<ConnectedWallet> {
  const conn = await isConnected();
  if (!conn.isConnected) {
    throw new Error(
      "Freighter wallet extension not detected. Install Freighter or use the Auto Testnet wallet."
    );
  }

  const net = await getNetwork();
  if (net.network && net.network.toUpperCase() !== "TESTNET") {
    throw new Error(
      `Freighter is currently set to ${net.network}. Please switch Freighter to TESTNET in the extension settings and try again.`
    );
  }

  const access = await requestAccess();
  if (access.error || !access.address) {
    throw new Error(
      access.error || "Freighter access was rejected by the user."
    );
  }

  return {
    address: access.address,
    mode: "freighter",
  };
}

export async function fetchWalletBalances(
  address: string
): Promise<WalletBalances> {
  const horizon = getHorizonServer();
  let xlmWallet = "0";
  try {
    const acct = await horizon.loadAccount(address);
    const native = acct.balances.find((b) => b.asset_type === "native");
    if (native && "balance" in native) {
      xlmWallet = Number(native.balance).toFixed(2);
    }
  } catch {
    xlmWallet = "0";
  }

  if (!STELLAR_CONFIG.contractId) {
    return { xlmWallet, vaultStroops: "0", earningsStroops: "0" };
  }

  const server = getRpcServer();
  const contract = new Contract(STELLAR_CONFIG.contractId);
  const account = await server.getAccount(address);

  const [balSim, earnSim] = await Promise.all([
    server.simulateTransaction(
      new TransactionBuilder(account, {
        fee: "100",
        networkPassphrase: STELLAR_CONFIG.networkPassphrase,
      })
        .addOperation(
          contract.call("get_user_balance", Address.fromString(address).toScVal())
        )
        .setTimeout(30)
        .build()
    ),
    server.simulateTransaction(
      new TransactionBuilder(account, {
        fee: "100",
        networkPassphrase: STELLAR_CONFIG.networkPassphrase,
      })
        .addOperation(
          contract.call(
            "get_provider_earnings",
            Address.fromString(address).toScVal()
          )
        )
        .setTimeout(30)
        .build()
    ),
  ]);

  let vaultStroops = "0";
  if (rpc.Api.isSimulationSuccess(balSim) && balSim.result) {
    vaultStroops = String(scValToNative(balSim.result.retval));
  }

  let earningsStroops = "0";
  if (rpc.Api.isSimulationSuccess(earnSim) && earnSim.result) {
    earningsStroops = String(scValToNative(earnSim.result.retval));
  }

  return { xlmWallet, vaultStroops, earningsStroops };
}

async function signAndSubmitContractCall(
  wallet: ConnectedWallet,
  method: string,
  args: ReturnType<typeof nativeToScVal>[]
): Promise<{ txHash: string; returnValue: unknown }> {
  if (!STELLAR_CONFIG.contractId) {
    throw new Error("MicroPulse contract ID is not configured.");
  }

  const server = getRpcServer();
  const account = await server.getAccount(wallet.address);
  const contract = new Contract(STELLAR_CONFIG.contractId);

  const rawTx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(60)
    .build();

  const sim = await server.simulateTransaction(rawTx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`Soroban simulation failed: ${sim.error}`);
  }

  const assembled = rpc.assembleTransaction(rawTx, sim).build();
  let signedXdr: string;

  if (wallet.mode === "demo") {
    if (!wallet.secretKey) {
      throw new Error("Demo wallet secret key is missing.");
    }
    const kp = Keypair.fromSecret(wallet.secretKey);
    assembled.sign(kp);
    signedXdr = assembled.toXDR();
  } else {
    const res = await freighterSignTransaction(assembled.toXDR(), {
      networkPassphrase: STELLAR_CONFIG.networkPassphrase,
    });
    if (res.error || !res.signedTxXdr) {
      throw new Error(res.error || "Freighter transaction signing failed.");
    }
    signedXdr = res.signedTxXdr;
  }

  const txToSend = TransactionBuilder.fromXDR(
    signedXdr,
    STELLAR_CONFIG.networkPassphrase
  );
  const sendResp = await server.sendTransaction(txToSend);

  if (sendResp.status === "ERROR") {
    throw new Error(
      `Transaction rejected by Stellar Testnet RPC (${sendResp.hash}).`
    );
  }

  // Poll via JSON-RPC directly (resilient across Protocol 23+ TransactionMetaV4)
  for (let i = 0; i < 30; i++) {
    const pollRes = await fetch(STELLAR_CONFIG.sorobanRpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: { hash: sendResp.hash },
      }),
    });
    if (pollRes.ok) {
      const pollJson = (await pollRes.json()) as {
        result?: { status?: string };
      };
      const status = pollJson.result?.status;
      if (status === "SUCCESS") {
        return { txHash: sendResp.hash, returnValue: null };
      }
      if (status === "FAILED") {
        throw new Error(`On-chain execution failed for tx ${sendResp.hash}`);
      }
    }
    await new Promise((r) => setTimeout(r, 1200));
  }

  throw new Error("Timed out waiting for Stellar Testnet confirmation.");
}

export async function depositToVault(
  wallet: ConnectedWallet,
  amountStroops: bigint
): Promise<string> {
  const { txHash } = await signAndSubmitContractCall(wallet, "deposit", [
    Address.fromString(wallet.address).toScVal(),
    nativeToScVal(amountStroops, { type: "i128" }),
  ]);
  return txHash;
}

export async function withdrawFromVault(
  wallet: ConnectedWallet,
  amountStroops: bigint
): Promise<string> {
  const { txHash } = await signAndSubmitContractCall(
    wallet,
    "withdraw_deposit",
    [
      Address.fromString(wallet.address).toScVal(),
      nativeToScVal(amountStroops, { type: "i128" }),
    ]
  );
  return txHash;
}

export async function payCallFromVault(
  wallet: ConnectedWallet,
  serviceId: string,
  units = 1
): Promise<string> {
  const { txHash } = await signAndSubmitContractCall(wallet, "pay_call", [
    Address.fromString(wallet.address).toScVal(),
    nativeToScVal(serviceId, { type: "symbol" }),
    nativeToScVal(units, { type: "u32" }),
  ]);
  return txHash;
}

export async function payCallDirect(
  wallet: ConnectedWallet,
  serviceId: string,
  units = 1
): Promise<string> {
  const { txHash } = await signAndSubmitContractCall(wallet, "pay_direct", [
    Address.fromString(wallet.address).toScVal(),
    nativeToScVal(serviceId, { type: "symbol" }),
    nativeToScVal(units, { type: "u32" }),
  ]);
  return txHash;
}

export async function registerOnChainService(
  wallet: ConnectedWallet,
  serviceId: string,
  name: string,
  priceStroops: bigint
): Promise<string> {
  const { txHash } = await signAndSubmitContractCall(
    wallet,
    "register_service",
    [
      Address.fromString(wallet.address).toScVal(),
      nativeToScVal(serviceId, { type: "symbol" }),
      nativeToScVal(name, { type: "string" }),
      nativeToScVal(priceStroops, { type: "i128" }),
    ]
  );
  return txHash;
}

export async function withdrawProviderEarnings(
  wallet: ConnectedWallet
): Promise<string> {
  const { txHash } = await signAndSubmitContractCall(
    wallet,
    "withdraw_earnings",
    [Address.fromString(wallet.address).toScVal()]
  );
  return txHash;
}

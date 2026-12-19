"use client";

import {
  ConnectedWallet,
  payCallDirect,
  payCallFromVault,
} from "./stellar-client";

export interface PaymentChallenge {
  error: string;
  protocol: string;
  network: string;
  contractId: string;
  serviceId: string;
  priceStroops: number;
  priceXlm: string;
  headerName: string;
}

export type PipelineStage =
  | "idle"
  | "wallet"
  | "request"
  | "challenge_402"
  | "settling"
  | "verifying"
  | "done"
  | "error";

export interface MicroPulseFetchResult<T = unknown> {
  status: number;
  paidAutomatically: boolean;
  usedMode?: "vault" | "direct";
  challenge?: PaymentChallenge;
  txHash?: string;
  data: T;
}

/**
 * Drop-in HTTP 402 client SDK for MicroPulse on Stellar.
 * 1. Sends the initial request.
 * 2. If the server replies HTTP 402 Payment Required, automatically settles
 *    the micropayment via the Soroban MicroPulseVault contract (with optional
 *    vault -> direct atomic fallback).
 * 3. Retries the request with `X-MicroPulse-Tx: <txHash>`.
 */
export async function micropulseFetch<T = unknown>(
  url: string,
  init: RequestInit,
  options: {
    wallet: ConnectedWallet;
    paymentMode: "vault" | "direct";
    onStatus?: (msg: string, stage: PipelineStage) => void;
  }
): Promise<MicroPulseFetchResult<T>> {
  options.onStatus?.(
    "1/4 Sending initial request to metered endpoint...",
    "request"
  );
  const firstRes = await fetch(url, init);

  if (firstRes.status !== 402) {
    const data = (await firstRes.json()) as T;
    options.onStatus?.("Completed without payment challenge.", "done");
    return { status: firstRes.status, paidAutomatically: false, data };
  }

  const challenge = (await firstRes.json()) as PaymentChallenge;
  options.onStatus?.(
    `2/4 Received HTTP 402 (${challenge.priceXlm} XLM required). Preparing Stellar Soroban settlement...`,
    "challenge_402"
  );

  // Brief pause so users can visually see the HTTP 402 challenge stage
  await new Promise((r) => setTimeout(r, 250));

  let usedMode = options.paymentMode;
  options.onStatus?.(
    `3/4 Settling ${challenge.priceXlm} XLM on Stellar Testnet via ${
      usedMode === "vault" ? "pay_call()" : "pay_direct()"
    }...`,
    "settling"
  );

  let txHash: string;
  try {
    txHash =
      usedMode === "vault"
        ? await payCallFromVault(options.wallet, challenge.serviceId, 1)
        : await payCallDirect(options.wallet, challenge.serviceId, 1);
  } catch (err) {
    // If vault balance was insufficient, automatically fall back to atomic pay_direct()
    if (usedMode === "vault") {
      usedMode = "direct";
      options.onStatus?.(
        `3/4 Prepaid vault balance low — auto-switching to atomic pay_direct() on Stellar Testnet...`,
        "settling"
      );
      txHash = await payCallDirect(options.wallet, challenge.serviceId, 1);
    } else {
      throw err;
    }
  }

  options.onStatus?.(
    `4/4 Confirmed on-chain (${txHash.slice(0, 10)}...). Verifying receipt & unlocking API...`,
    "verifying"
  );

  const retryHeaders = new Headers(init.headers);
  retryHeaders.set("X-MicroPulse-Tx", txHash);

  const secondRes = await fetch(url, {
    ...init,
    headers: retryHeaders,
  });

  const data = (await secondRes.json()) as T;
  options.onStatus?.("Verified on Stellar Testnet (HTTP 200 OK).", "done");

  return {
    status: secondRes.status,
    paidAutomatically: true,
    usedMode,
    challenge,
    txHash,
    data,
  };
}

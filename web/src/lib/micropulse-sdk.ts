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

export interface MicroPulseFetchResult<T = unknown> {
  status: number;
  paidAutomatically: boolean;
  challenge?: PaymentChallenge;
  txHash?: string;
  data: T;
}

/**
 * Drop-in HTTP 402 client SDK for MicroPulse on Stellar.
 * 1. Sends the initial request.
 * 2. If the server replies HTTP 402 Payment Required, automatically settles
 *    the micropayment via the Soroban MicroPulseVault contract.
 * 3. Retries the request with `X-MicroPulse-Tx: <txHash>`.
 */
export async function micropulseFetch<T = unknown>(
  url: string,
  init: RequestInit,
  options: {
    wallet: ConnectedWallet;
    paymentMode: "vault" | "direct";
    onStatus?: (msg: string) => void;
  }
): Promise<MicroPulseFetchResult<T>> {
  options.onStatus?.("1/3 Sending initial request to metered endpoint...");
  const firstRes = await fetch(url, init);

  if (firstRes.status !== 402) {
    const data = (await firstRes.json()) as T;
    return { status: firstRes.status, paidAutomatically: false, data };
  }

  const challenge = (await firstRes.json()) as PaymentChallenge;
  options.onStatus?.(
    `2/3 Received HTTP 402 (${challenge.priceXlm} XLM). Settling on Stellar Testnet via ${
      options.paymentMode === "vault" ? "pay_call()" : "pay_direct()"
    }...`
  );

  const txHash =
    options.paymentMode === "vault"
      ? await payCallFromVault(options.wallet, challenge.serviceId, 1)
      : await payCallDirect(options.wallet, challenge.serviceId, 1);

  options.onStatus?.(
    `3/3 Confirmed on-chain (${txHash.slice(0, 10)}...). Retrying request with X-MicroPulse-Tx...`
  );

  const retryHeaders = new Headers(init.headers);
  retryHeaders.set("X-MicroPulse-Tx", txHash);

  const secondRes = await fetch(url, {
    ...init,
    headers: retryHeaders,
  });

  const data = (await secondRes.json()) as T;
  return {
    status: secondRes.status,
    paidAutomatically: true,
    challenge,
    txHash,
    data,
  };
}

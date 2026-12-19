import { NextRequest, NextResponse } from "next/server";
import {
  Account,
  Address,
  Contract,
  Horizon,
  TransactionBuilder,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "@/lib/config";

export const dynamic = "force-dynamic";

const SIM_SOURCE =
  "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

/**
 * Same-origin wallet + Soroban Vault balance loader.
 * Fetches Horizon XLM balance, prepaid vault credits, and provider earnings
 * server-side so mobile/desktop browsers never hit cross-origin Stellar RPC errors.
 */
export async function GET(req: NextRequest) {
  const address = (req.nextUrl.searchParams.get("address") || "").trim();
  if (!/^G[A-Z2-7]{55}$/.test(address)) {
    return NextResponse.json(
      { error: "Invalid Stellar public address." },
      { status: 400 }
    );
  }

  let xlmWallet = "0";
  try {
    const horizon = new Horizon.Server(STELLAR_CONFIG.horizonUrl);
    const acct = await horizon.loadAccount(address);
    const native = acct.balances.find((b) => b.asset_type === "native");
    if (native && "balance" in native) {
      xlmWallet = Number(native.balance).toFixed(2);
    }
  } catch {
    xlmWallet = "0";
  }

  let vaultStroops = "0";
  let earningsStroops = "0";

  if (STELLAR_CONFIG.contractId) {
    try {
      const server = new rpc.Server(STELLAR_CONFIG.sorobanRpcUrl);
      const contract = new Contract(STELLAR_CONFIG.contractId);
      const dummy = new Account(SIM_SOURCE, "0");

      const [balSim, earnSim] = await Promise.all([
        server.simulateTransaction(
          new TransactionBuilder(dummy, {
            fee: "100",
            networkPassphrase: STELLAR_CONFIG.networkPassphrase,
          })
            .addOperation(
              contract.call(
                "get_user_balance",
                Address.fromString(address).toScVal()
              )
            )
            .setTimeout(30)
            .build()
        ),
        server.simulateTransaction(
          new TransactionBuilder(dummy, {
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

      if (rpc.Api.isSimulationSuccess(balSim) && balSim.result) {
        vaultStroops = String(scValToNative(balSim.result.retval));
      }
      if (rpc.Api.isSimulationSuccess(earnSim) && earnSim.result) {
        earningsStroops = String(scValToNative(earnSim.result.retval));
      }
    } catch {
      // Return wallet balance even if Soroban read momentarily lags
    }
  }

  return NextResponse.json({
    address,
    xlmWallet,
    vaultStroops,
    earningsStroops,
  });
}

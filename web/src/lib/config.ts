export const STELLAR_CONFIG = {
  network: "TESTNET" as const,
  networkPassphrase: "Test SDF Network ; September 2015",
  sorobanRpcUrl:
    process.env.NEXT_PUBLIC_SOROBAN_RPC_URL ||
    "https://soroban-testnet.stellar.org",
  horizonUrl:
    process.env.NEXT_PUBLIC_HORIZON_URL ||
    "https://horizon-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  stellarExpertBase: "https://stellar.expert/explorer/testnet",
  // Deployed MicroPulseVault contract on Stellar Testnet
  contractId:
    process.env.NEXT_PUBLIC_MICROPULSE_CONTRACT_ID ||
    "CAILTOKSSP2NKS3R64JQI3QT2MHPEPTMEF62KSOOSR5BHIYYVJJFLEGR",
  xlmSacId:
    process.env.NEXT_PUBLIC_XLM_SAC_ID ||
    "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
} as const;

export const STROOPS_PER_XLM = 10_000_000;

export function stroopsToXlm(stroops: string | number | bigint): string {
  const val = typeof stroops === "bigint" ? Number(stroops) : Number(stroops);
  if (!Number.isFinite(val)) return "0";
  return (val / STROOPS_PER_XLM).toFixed(4).replace(/\.?0+$/, "") || "0";
}

export function xlmToStroops(xlm: number): bigint {
  return BigInt(Math.round(xlm * STROOPS_PER_XLM));
}

export function txExplorerUrl(txHash: string): string {
  return `${STELLAR_CONFIG.stellarExpertBase}/tx/${txHash}`;
}

export function contractExplorerUrl(contractId: string): string {
  return `${STELLAR_CONFIG.stellarExpertBase}/contract/${contractId}`;
}

export function accountExplorerUrl(address: string): string {
  return `${STELLAR_CONFIG.stellarExpertBase}/account/${address}`;
}

export interface MeteredServiceMeta {
  id: string;
  name: string;
  tagline: string;
  priceStroops: number;
  endpoint: string;
  sampleInput: string;
  inputLabel: string;
  inputPlaceholder: string;
}

export const BUILTIN_SERVICES: MeteredServiceMeta[] = [
  {
    id: "ai_sum",
    name: "AI Text Summarizer",
    tagline: "Extractive summary, key takeaways, reading time & top terms",
    priceStroops: 100_000, // 0.01 XLM
    endpoint: "/api/services/ai_sum",
    inputLabel: "Text or article to summarize",
    inputPlaceholder: "Paste an article, paper abstract, or meeting notes...",
    sampleInput:
      "Stellar is an open-source, decentralized payments network designed for fast, low-cost cross-border transactions. With Soroban smart contracts, developers can now build programmable financial rails with ~5-second finality and sub-cent transaction fees. Traditional payment processors charge $0.30 plus 2.9% per transaction, which makes pay-per-request API billing and AI agent micropayments economically impossible. MicroPulse solves this by combining HTTP 402 Payment Required challenges with an on-chain Soroban metering vault, letting any developer monetize API calls at fractions of a cent without credit cards or monthly subscriptions.",
  },
  {
    id: "json_ext",
    name: "Structured JSON Extractor",
    tagline: "Extracts emails, URLs, Stellar addresses, amounts & dates into JSON",
    priceStroops: 250_000, // 0.025 XLM
    endpoint: "/api/services/json_ext",
    inputLabel: "Unstructured text to parse",
    inputPlaceholder: "Paste an invoice, email, or raw log...",
    sampleInput:
      "Invoice #MP-2026-042 due 2026-12-29 for $14.50 (or 50 XLM). Contact billing@micropulse.dev or visit https://stellar.org/soroban. Send settlement to GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF for API usage batch #19.",
  },
  {
    id: "acct_scan",
    name: "Live Stellar Account Analyzer",
    tagline: "Queries live Stellar Testnet Horizon data for balances, reserves & activity",
    priceStroops: 150_000, // 0.015 XLM
    endpoint: "/api/services/acct_scan",
    inputLabel: "Stellar Testnet Account Address (G...)",
    inputPlaceholder: "G...",
    sampleInput: "GB5YZN4SM72CG373ASYFFXD26H33OWWT33P2AZXKZRK35E5SHGA5UAHX",
  },
];

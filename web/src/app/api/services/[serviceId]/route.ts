import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  STELLAR_CONFIG,
  stroopsToXlm,
  accountExplorerUrl,
} from "@/lib/config";
import {
  getExpectedServicePrice,
  getHorizonServer,
  verifyPaymentTransaction,
} from "@/lib/stellar-server";

export const dynamic = "force-dynamic";

const ServiceRequestSchema = z.object({
  input: z.string().trim().min(1, "Input cannot be empty").max(8000),
});

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "can", "will", "into", "their", "they",
  "them", "which", "about", "there", "been", "being", "than", "then", "also",
  "more", "only", "such", "when", "where", "your", "our", "its", "any", "all",
  "per", "now", "how", "who", "why", "what", "one", "two", "out", "use",
]);

function runSummarizer(text: string) {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const freq = new Map<string, number>();
  for (const w of words) {
    if (!STOP_WORDS.has(w)) {
      freq.set(w, (freq.get(w) ?? 0) + 1);
    }
  }

  const scored = sentences.map((sentence, idx) => {
    const sWords = sentence
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
    const score =
      sWords.reduce((acc, w) => acc + (freq.get(w) ?? 0), 0) /
        Math.max(sWords.length, 1) +
      (idx === 0 ? 0.6 : 0);
    return { sentence, idx, score };
  });

  const targetCount = Math.max(1, Math.min(2, Math.ceil(sentences.length / 2)));
  const topSentences = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, targetCount)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.sentence);

  const topKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word, count]) => ({ word, count }));

  const summary = topSentences.join(" ");
  const totalWords = text.split(/\s+/).filter(Boolean).length;
  const summaryWords = summary.split(/\s+/).filter(Boolean).length;

  return {
    service: "AI Text Summarizer",
    summary,
    keyPoints: topSentences,
    topKeywords,
    metrics: {
      originalWords: totalWords,
      summaryWords,
      compressionRatio: `${Math.round((1 - summaryWords / Math.max(totalWords, 1)) * 100)}%`,
      estimatedReadingSeconds: Math.max(3, Math.round((totalWords / 200) * 60)),
    },
  };
}

function runJsonExtractor(text: string) {
  const emails = Array.from(
    new Set(text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [])
  );
  const urls = Array.from(
    new Set(text.match(/https?:\/\/[^\s,;)"]+/g) ?? [])
  );
  const dates = Array.from(
    new Set(
      text.match(
        /\b(?:\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi
      ) ?? []
    )
  );
  const amounts = Array.from(
    new Set(
      text.match(
        /(?:\$\s?\d+(?:,\d{3})*(?:\.\d{1,4})?|\b\d+(?:,\d{3})*(?:\.\d{1,7})?\s?(?:XLM|USDC|USD|EUR|stroops)\b)/gi
      ) ?? []
    )
  );
  const stellarAccounts = Array.from(
    new Set(text.match(/\bG[A-Z2-7]{55}\b/g) ?? [])
  );
  const stellarContracts = Array.from(
    new Set(text.match(/\bC[A-Z2-7]{55}\b/g) ?? [])
  );
  const references = Array.from(
    new Set(text.match(/#[A-Za-z0-9_-]+/g) ?? [])
  );

  return {
    service: "Structured JSON Extractor",
    extracted: {
      emails,
      urls,
      dates,
      amounts,
      stellarAccounts,
      stellarContracts,
      references,
    },
    entityCount:
      emails.length +
      urls.length +
      dates.length +
      amounts.length +
      stellarAccounts.length +
      stellarContracts.length +
      references.length,
  };
}

async function runStellarAccountScan(addressInput: string) {
  const addr = addressInput.trim();
  if (!/^G[A-Z2-7]{55}$/.test(addr)) {
    throw new Error(
      "Please enter a valid Stellar public key starting with 'G' (56 characters)."
    );
  }

  const horizon = getHorizonServer();
  let account;
  try {
    account = await horizon.loadAccount(addr);
  } catch {
    throw new Error(
      `Account ${addr.slice(0, 6)}...${addr.slice(-4)} was not found on Stellar Testnet (not funded yet). Try GB5YZN4SM72CG373ASYFFXD26H33OWWT33P2AZXKZRK35E5SHGA5UAHX or your connected Testnet wallet.`
    );
  }
  const opsPage = await horizon
    .operations()
    .forAccount(addr)
    .order("desc")
    .limit(5)
    .call();

  const nativeBal = account.balances.find((b) => b.asset_type === "native");
  const xlmBalance =
    nativeBal && "balance" in nativeBal ? Number(nativeBal.balance) : 0;
  const minReserveXlm = (2 + account.subentry_count) * 0.5;
  const availableXlm = Math.max(0, xlmBalance - minReserveXlm);

  const trustlines = account.balances
    .filter((b) => b.asset_type !== "native")
    .map((b) => ({
      assetCode: "asset_code" in b ? b.asset_code : b.asset_type,
      balance: b.balance,
    }));

  return {
    service: "Live Stellar Account Analyzer",
    network: STELLAR_CONFIG.network,
    address: addr,
    explorerUrl: accountExplorerUrl(addr),
    balances: {
      xlmTotal: xlmBalance.toFixed(4),
      minReserveXlm: minReserveXlm.toFixed(2),
      availableXlm: availableXlm.toFixed(4),
      trustlineCount: trustlines.length,
      trustlines,
    },
    accountMeta: {
      sequence: account.sequence,
      subentryCount: account.subentry_count,
      signersCount: account.signers.length,
    },
    recentOperations: opsPage.records.map((op) => ({
      id: op.id,
      type: op.type,
      createdAt: op.created_at,
      txHash: op.transaction_hash,
    })),
  };
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ serviceId: string }> }
) {
  const { serviceId } = await context.params;
  if (!/^[a-z0-9_]{1,12}$/i.test(serviceId)) {
    return NextResponse.json(
      { error: "Invalid serviceId parameter." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = ServiceRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  const txHash = req.headers.get("x-micropulse-tx");
  if (!txHash) {
    const priceStroops = await getExpectedServicePrice(serviceId);
    const priceXlm = stroopsToXlm(priceStroops);
    return NextResponse.json(
      {
        error: "Payment Required",
        protocol: "MicroPulse-HTTP-402",
        network: STELLAR_CONFIG.network,
        contractId: STELLAR_CONFIG.contractId,
        serviceId,
        priceStroops,
        priceXlm,
        headerName: "X-MicroPulse-Tx",
        message: `Pay ${priceXlm} XLM via MicroPulseVault (${serviceId}) on Stellar Testnet and retry with header X-MicroPulse-Tx: <txHash>.`,
      },
      {
        status: 402,
        headers: {
          "WWW-Authenticate": `Stellar-MicroPulse contract="${STELLAR_CONFIG.contractId}", service="${serviceId}", price_stroops="${priceStroops}", network="TESTNET"`,
        },
      }
    );
  }

  // Verify real on-chain Stellar Testnet payment receipt (including minimum price check)
  const expectedPrice = await getExpectedServicePrice(serviceId);
  const verification = await verifyPaymentTransaction(
    txHash,
    serviceId,
    expectedPrice
  );
  if (!verification.ok) {
    return NextResponse.json(
      { error: verification.error },
      { status: verification.status }
    );
  }

  try {
    let result: unknown;
    if (serviceId === "ai_sum") {
      result = runSummarizer(parsed.data.input);
    } else if (serviceId === "json_ext") {
      result = runJsonExtractor(parsed.data.input);
    } else if (serviceId === "acct_scan") {
      result = await runStellarAccountScan(parsed.data.input);
    } else {
      // Custom provider-registered service echo/metering demo
      result = {
        service: `Custom Metered Service (${serviceId})`,
        processedAt: new Date().toISOString(),
        inputLength: parsed.data.input.length,
        preview: parsed.data.input.slice(0, 200),
      };
    }

    return NextResponse.json({
      ok: true,
      receipt: verification.receipt,
      result,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Service execution failed.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}

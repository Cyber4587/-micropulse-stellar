import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { STELLAR_CONFIG } from "@/lib/config";

export const dynamic = "force-dynamic";

const FriendbotSchema = z.object({
  address: z
    .string()
    .trim()
    .regex(/^G[A-Z2-7]{55}$/, "Invalid Stellar public address."),
});

/**
 * Server-side Friendbot proxy for Stellar Testnet.
 * Avoids browser CORS / ad-blocker issues when funding ephemeral demo wallets.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = FriendbotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid Stellar address." },
      { status: 400 }
    );
  }

  let lastStatus = 502;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(
        `${STELLAR_CONFIG.friendbotUrl}?addr=${encodeURIComponent(parsed.data.address)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        return NextResponse.json({ ok: true, address: parsed.data.address });
      }
      // 400 "createAccountAlreadyExist" means the account is already funded
      if (res.status === 400) {
        const txt = await res.text();
        if (txt.includes("createAccountAlreadyExist")) {
          return NextResponse.json({ ok: true, address: parsed.data.address });
        }
      }
      lastStatus = res.status;
    } catch {
      lastStatus = 502;
    }
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
  }

  return NextResponse.json(
    {
      error: `Stellar Testnet Friendbot is temporarily busy (HTTP ${lastStatus}). Please try again in a moment.`,
    },
    { status: 502 }
  );
}

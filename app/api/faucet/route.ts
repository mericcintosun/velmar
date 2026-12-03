import type { NextResponse } from "next/server";
import { apiCaught, apiFail, apiOk, parseBody } from "@/lib/api";
import { PREDICT_FAUCET_URL, logStep } from "@/lib/config";
import { outboundFetch } from "@/lib/errors";
import { faucetBodySchema } from "@/lib/schemas";
import type { ApiResult } from "@/lib/types";

type FaucetResult = { requested: true; amount: number | null };

/**
 * POST /api/faucet { wallet }: asks PREDICT's devnet faucet for mUSDC for one burner wallet.
 * Server side only because the faucet is a cross-origin POST. No key is involved.
 * Timeout and one retry on network failure or 5xx; a 429 is never retried.
 */
export async function POST(req: Request): Promise<NextResponse<ApiResult<FaucetResult>>> {
  const parsed = await parseBody(req, faucetBodySchema);
  if (!parsed.ok) return apiFail<FaucetResult>("invalid_input", parsed.fail);
  const { wallet } = parsed.data;
  const t0 = Date.now();
  try {
    const res = await outboundFetch(PREDICT_FAUCET_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // The faucet's field name is not documented where we could read it; both are sent.
      body: JSON.stringify({ wallet, address: wallet }),
    });
    logStep("faucet", { status: res.status, ms: Date.now() - t0 });
    if (res.status === 429) {
      return apiFail<FaucetResult>("upstream_error", "The mUSDC faucet allows one request per wallet per hour. Try again later.", 429);
    }
    if (!res.ok) return apiFail<FaucetResult>("upstream_error", "The mUSDC faucet refused the request. Try again in a minute.");
    let amount: number | null = null;
    try {
      const body: unknown = await res.json();
      if (body && typeof body === "object" && "amount" in body && typeof body.amount === "number") amount = body.amount;
    } catch {
      // A non-JSON success body is still a success.
    }
    return apiOk<FaucetResult>({ requested: true, amount });
  } catch (e) {
    logStep("faucet", { status: "failed", ms: Date.now() - t0 });
    return apiCaught<FaucetResult>(e);
  }
}

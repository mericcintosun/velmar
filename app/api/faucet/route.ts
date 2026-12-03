import type { NextResponse } from "next/server";
import { apiFail, apiOk, parseBody } from "@/lib/api";
import { PREDICT_FAUCET_URL, logStep } from "@/lib/config";
import { outboundFetch, toVelmarError } from "@/lib/errors";
import { faucetBodySchema } from "@/lib/schemas";
import type { ApiResult, ErrorCode } from "@/lib/types";

type FaucetResult = { requested: true; amount: number | null };

type FaucetOutcome = { ok: true; data: FaucetResult } | { ok: false; error: ErrorCode; hint: string; status?: number };

/**
 * Faucet answers by idempotencyKey. A repeat with the same key gets the same pending or
 * successful answer; failed entries are dropped so the person can try again.
 * This map lives in one serverless instance's memory only: two instances do not share it.
 * The faucet's own limit (one request per wallet per hour) is the backstop.
 */
const answers = new Map<string, Promise<FaucetOutcome>>();
const MAX_ENTRIES = 500;

async function askFaucet(wallet: string): Promise<FaucetOutcome> {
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
      return { ok: false, error: "upstream_error", hint: "The mUSDC faucet allows one request per wallet per hour. Try again later.", status: 429 };
    }
    if (!res.ok) return { ok: false, error: "upstream_error", hint: "The mUSDC faucet refused the request. Try again in a minute." };
    let amount: number | null = null;
    try {
      const body: unknown = await res.json();
      if (body && typeof body === "object" && "amount" in body && typeof body.amount === "number") amount = body.amount;
    } catch {
      // A non-JSON success body is still a success.
    }
    return { ok: true, data: { requested: true, amount } };
  } catch (e) {
    logStep("faucet", { status: "failed", ms: Date.now() - t0 });
    const v = toVelmarError(e);
    return { ok: false, error: v.error, hint: v.hint };
  }
}

/**
 * POST /api/faucet { wallet, idempotencyKey? }: asks PREDICT's devnet faucet for mUSDC for
 * one burner wallet. Server side only because the faucet is a cross-origin POST. No key is
 * involved. Timeout and one retry on network failure or 5xx; a 429 is never retried.
 */
export async function POST(req: Request): Promise<NextResponse<ApiResult<FaucetResult>>> {
  const parsed = await parseBody(req, faucetBodySchema);
  if (!parsed.ok) return apiFail<FaucetResult>("invalid_input", parsed.fail);
  const { wallet, idempotencyKey } = parsed.data;

  let pending: Promise<FaucetOutcome>;
  const key = idempotencyKey ? `${wallet}|${idempotencyKey}` : null;
  const existing = key ? answers.get(key) : undefined;
  if (existing) {
    logStep("faucet", { repeat: true });
    pending = existing;
  } else {
    pending = askFaucet(wallet);
    if (key) {
      if (answers.size >= MAX_ENTRIES) {
        const oldest = answers.keys().next().value;
        if (oldest !== undefined) answers.delete(oldest);
      }
      answers.set(key, pending);
      void pending.then((o) => {
        if (!o.ok) answers.delete(key);
      });
    }
  }

  const outcome = await pending;
  if (outcome.ok) return apiOk<FaucetResult>(outcome.data);
  return apiFail<FaucetResult>(outcome.error, outcome.hint, outcome.status);
}

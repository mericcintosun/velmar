// Velmar's error vocabulary. Every failure the UI or an API route shows is an ErrorCode plus
// a hint written by us. Provider text and stack traces never pass through.

import { OUTBOUND_RETRIES, OUTBOUND_TIMEOUT_MS } from "@/lib/config";
import type { ErrorCode } from "@/lib/types";

export type { ErrorCode };

export interface VelmarError {
  error: ErrorCode;
  hint: string;
}

/** Thrown inside Velmar code when we already know the code and the hint. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly hint: string;
  constructor(code: ErrorCode, hint: string) {
    super(hint);
    this.name = "AppError";
    this.code = code;
    this.hint = hint;
  }
}

export const HTTP_STATUS: Record<ErrorCode, number> = {
  invalid_input: 400,
  upstream_timeout: 504,
  upstream_error: 502,
  parse_failure: 502,
  not_configured: 501,
  room_not_found: 404,
  room_resolved: 409,
  insufficient_funds: 402,
};

const DEFAULT_HINT: Record<ErrorCode, string> = {
  invalid_input: "The request was not in the expected shape.",
  upstream_timeout: "The network did not answer in time. If this was a transaction, the room re-reads the market before you try again.",
  upstream_error: "An outside service refused the request. Try again in a minute.",
  parse_failure: "An outside service answered in a shape Velmar does not understand.",
  not_configured: "This action is not available in this build.",
  room_not_found: "No room with that id.",
  room_resolved: "This room is already resolved.",
  insufficient_funds: "The wallet does not hold enough mUSDC or SOL for this.",
};

function looksLikeTimeout(e: { name?: string; message?: string }): boolean {
  const s = `${e.name ?? ""} ${e.message ?? ""}`.toLowerCase();
  return s.includes("timeout") || s.includes("timed out") || s.includes("aborterror") || s.includes("blockheight exceeded") || s.includes("expired");
}

function looksLikeFunds(e: { message?: string }): boolean {
  const s = (e.message ?? "").toLowerCase();
  return s.includes("insufficient") || s.includes("0x1 ") || s.endsWith("0x1") || s.includes("attempt to debit an account but found no record");
}

/** Maps anything thrown to { error, hint }. Only AppError hints are passed through verbatim. */
export function toVelmarError(e: unknown): VelmarError {
  if (e instanceof AppError) return { error: e.code, hint: e.hint };
  if (e && typeof e === "object") {
    const o = e as { name?: string; message?: string; issues?: unknown };
    if (o.name === "ZodError" || Array.isArray(o.issues)) return { error: "invalid_input", hint: DEFAULT_HINT.invalid_input };
    if (o.name === "GithubError" && typeof o.message === "string") {
      // GithubError messages are written by lib/github.ts, not copied from GitHub.
      return { error: "upstream_error", hint: o.message };
    }
    if (o.name === "SyntaxError") return { error: "parse_failure", hint: DEFAULT_HINT.parse_failure };
    if (looksLikeTimeout(o)) return { error: "upstream_timeout", hint: DEFAULT_HINT.upstream_timeout };
    if (looksLikeFunds(o)) return { error: "insufficient_funds", hint: DEFAULT_HINT.insufficient_funds };
    const msg = (o.message ?? "").toLowerCase();
    if (msg.includes("slippage") || msg.includes("6007")) {
      return { error: "upstream_error", hint: "The price moved before the trade landed. The room re-read the market; try again." };
    }
  }
  return { error: "upstream_error", hint: DEFAULT_HINT.upstream_error };
}

export const hintOf = (e: unknown): string => toVelmarError(e).hint;

/**
 * fetch with the configured timeout and exactly one retry (on timeout, network failure or
 * 5xx; a 429 is returned to the caller, never retried). Never use it for anything that must not be repeated without a check first.
 */
export async function outboundFetch(url: string, init: RequestInit = {}): Promise<Response> {
  let last: unknown = null;
  for (let attempt = 0; attempt <= OUTBOUND_RETRIES; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS) });
      if (res.status >= 500 && attempt < OUTBOUND_RETRIES) {
        last = new AppError("upstream_error", DEFAULT_HINT.upstream_error);
        continue;
      }
      return res;
    } catch (e) {
      last = e;
    }
  }
  const mapped = toVelmarError(last);
  throw new AppError(mapped.error, mapped.hint);
}

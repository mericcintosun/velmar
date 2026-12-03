// Pure market rules used by the real adapter and the room. No runtime imports (type-only),
// so `node --experimental-strip-types --test` loads this file directly (tests/core.test.mjs).
// Constants are passed in by the caller (lib/config.ts holds them).

import type { Side } from "./types";

export const PRICE_MIN = 0.01;
export const PRICE_MAX = 0.99;

/** Clamps a probability to the range a pm-AMM market can open at: 1% to 99%. */
export function clampProbability(p: number): number {
  if (!Number.isFinite(p)) return 0.5;
  return Math.min(PRICE_MAX, Math.max(PRICE_MIN, p));
}

/** Probability to basis points, clamped to 100..9900. */
export function priceToBps(p: number): number {
  return Math.round(clampProbability(p) * 10_000);
}

export type MarketEnd = { ok: true; endTs: number; demo: boolean } | { ok: false; secondsAhead: number; minSeconds: number };

/**
 * The market's end time in unix seconds: the milestone's due date, or now + demoSeconds for
 * a short demo market. Rejected when it is less than minSeconds ahead.
 */
export function marketEndTs(args: { dueOnIso: string; nowSec: number; demo: boolean; demoSeconds: number; minSeconds: number }): MarketEnd {
  const endTs = args.demo ? Math.floor(args.nowSec) + args.demoSeconds : Math.floor(Date.parse(args.dueOnIso) / 1000);
  const secondsAhead = endTs - Math.floor(args.nowSec);
  if (!Number.isFinite(endTs) || secondsAhead < args.minSeconds) return { ok: false, secondsAhead, minSeconds: args.minSeconds };
  return { ok: true, endTs, demo: args.demo };
}

/** Human token amount to raw integer units (mUSDC has 6 decimals). Floors, never rounds up. */
export function toRawUnits(human: number, decimals: number): number {
  if (!Number.isFinite(human) || human <= 0) return 0;
  return Math.floor(human * 10 ** decimals + 1e-6);
}

export function fromRawUnits(raw: number, decimals: number): number {
  return raw / 10 ** decimals;
}

/** Outcome tokens that pay out for a resolved outcome (each pays 1 mUSDC). 0 while unresolved. */
export function winningShares(outcome: Side | null, balances: { yes: number; no: number }): number {
  if (outcome === "YES") return balances.yes;
  if (outcome === "NO") return balances.no;
  return 0;
}

/**
 * The YES rule's deadline: the market end for a short demo market (it ends before the
 * milestone's due date), otherwise the milestone's due date.
 */
export function ruleDeadlineIso(dueOnIso: string, marketEndTs: number | null): string {
  if (marketEndTs === null) return dueOnIso;
  const endIso = new Date(marketEndTs * 1000).toISOString();
  return Date.parse(endIso) < Date.parse(dueOnIso) ? endIso : dueOnIso;
}

export const LIVE_MARKET_LABEL = "pm-AMM on Solana devnet";
export const SIMULATED_MARKET_LABEL = "Sample data, simulated market: no devnet transaction.";

/** The words for what a room runs on, from the adapter mode and the room source. */
export function marketLabel(mode: "fake" | "real", source: "seed" | "github"): string {
  return mode === "real" && source === "github" ? LIVE_MARKET_LABEL : SIMULATED_MARKET_LABEL;
}

/** Whether a settlement transaction may be sent now. */
export function canSettleNow(nowSec: number, endTs: number, onlyAfterEnd: boolean): boolean {
  return !onlyAfterEnd || nowSec >= endTs;
}

/** GitHub poll interval: the base rate, faster inside the final window before the end. */
export function githubPollMs(nowMs: number, endMs: number, baseMs: number, finalMs: number, windowMs: number): number {
  const left = endMs - nowMs;
  return left <= windowMs ? finalMs : baseMs;
}

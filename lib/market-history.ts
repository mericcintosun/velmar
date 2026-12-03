// Team price history from a pm-AMM market's own devnet transactions. Pure: type-only imports,
// so `node --experimental-strip-types --test` loads it directly (tests/core.test.mjs).
//
// The pm-AMM swap emits no event (the IDL's only event is LZeroSuggestion), so a fill is read
// from the fee payer's token balances before and after the transaction:
//   a buy = mUSDC goes down and exactly one of YES or NO goes up.
// Market creation, deposits, claims and sells do not match and return null.

import type { Side } from "./types";

/** Swap fee on a mUSDC buy: 2% (SWAP_FEE_BPS = 200 in @pm-amm/sdk). */
export const SWAP_FEE_SHARE = 0.02;
/** Half the fee goes to the market creator (market.authority), the other half to the DAO. */
export const CREATOR_FEE_SHARE = SWAP_FEE_SHARE / 2;

/** One token balance row from a parsed transaction (pre or post), in human units. */
export interface TokenRow {
  mint: string;
  owner: string | null;
  amount: number;
}

/** What Velmar keeps from one parsed, successful transaction. Immutable once confirmed. */
export interface TxSummary {
  signature: string;
  /** Unix seconds, or null when the RPC did not report it. */
  blockTime: number | null;
  feePayer: string;
  pre: TokenRow[];
  post: TokenRow[];
}

export interface MarketKeys {
  usdcMint: string;
  yesMint: string;
  noMint: string;
  authority: string;
}

export interface Fill {
  signature: string;
  /** Milliseconds, or null when the block time is unknown. */
  t: number | null;
  trader: string;
  side: Side;
  /** mUSDC the trader paid, fee included. */
  gross: number;
  shares: number;
  /** Average fill expressed as the YES price, 0 to 1. */
  price: number;
}

const EPS = 1e-9;

function sumFor(rows: TokenRow[], owner: string, mint: string): number {
  let s = 0;
  for (const r of rows) if (r.owner === owner && r.mint === mint) s += r.amount;
  return s;
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);

/** One buy read from the fee payer's balances, or null when the transaction is not a buy. */
export function fillFromTx(tx: TxSummary, keys: MarketKeys): Fill | null {
  const who = tx.feePayer;
  const delta = (mint: string) => sumFor(tx.post, who, mint) - sumFor(tx.pre, who, mint);
  const usdc = delta(keys.usdcMint);
  const yes = delta(keys.yesMint);
  const no = delta(keys.noMint);
  if (!(usdc < -EPS)) return null;
  const yesUp = yes > EPS;
  const noUp = no > EPS;
  if (yesUp === noUp) return null;
  const spent = -usdc;
  // The creator gets half the fee back in the same transaction, so their balance drops by 99%.
  const gross = who === keys.authority ? spent / (1 - CREATOR_FEE_SHARE) : spent;
  const shares = yesUp ? yes : no;
  const sidePrice = ((1 - SWAP_FEE_SHARE) * gross) / shares;
  return {
    signature: tx.signature,
    t: tx.blockTime === null ? null : tx.blockTime * 1000,
    trader: who,
    side: yesUp ? "YES" : "NO",
    gross: Math.round(gross * 1e6) / 1e6,
    shares,
    price: clamp01(yesUp ? sidePrice : 1 - sidePrice),
  };
}

/** Every buy in a list of transactions, oldest first (unknown times last). */
export function fillsFrom(txs: TxSummary[], keys: MarketKeys): Fill[] {
  const out: Fill[] = [];
  for (const tx of txs) {
    const f = fillFromTx(tx, keys);
    if (f) out.push(f);
  }
  return out.sort((a, b) => (a.t ?? Number.MAX_SAFE_INTEGER) - (b.t ?? Number.MAX_SAFE_INTEGER));
}

export interface PricePoint {
  t: number;
  price: number;
}

/**
 * The team line: the opening price at startTs, one point per fill (its average fill price),
 * then the current account price as the last point.
 */
export function seriesFromFills(args: { startTs: number; initialPrice: number; fills: Fill[]; nowMs: number; currentPrice: number }): PricePoint[] {
  const start = args.startTs * 1000;
  const pts: PricePoint[] = [{ t: start, price: clamp01(args.initialPrice) }];
  for (const f of args.fills) {
    if (f.t === null || f.t < start) continue;
    pts.push({ t: f.t, price: f.price });
  }
  pts.sort((a, b) => a.t - b.t);
  const lastT = pts[pts.length - 1].t;
  pts.push({ t: Math.max(args.nowMs, lastT), price: clamp01(args.currentPrice) });
  return pts;
}

/** "AbCd...WxYz" for a base58 address. */
export function shortAddress(a: string): string {
  return a.length > 10 ? `${a.slice(0, 4)}...${a.slice(-4)}` : a;
}

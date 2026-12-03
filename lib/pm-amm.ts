// pm-AMM pricing (Paradigm, "pm-AMM: A Uniform AMM for Prediction Markets", 2024)
// plus the adapters that will call the official $PREDICT pm-AMM program on devnet.
//
// Dynamic pm-AMM invariant, with z = (y - x) / (L * sqrt(T - t)):
//   (y - x) * Phi(z) + L * sqrt(T - t) * phi(z) - y = 0,   YES price = Phi(z)
// Liquidity shrinks with sqrt(T - t), so late trades move the price less per
// unit of liquidity left and the LP is protected from last-hour certainty.
// That is exactly the shape of a "will this milestone ship by its due date" market.

import type { Side } from "@/lib/data";

export const PM_AMM_PROGRAM_ID = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
export const BURNER_START_BALANCE = 100;
export const MAX_TRADE = 50;

const DAY_MS = 86_400_000;
const MIN_LEFT_MS = 5 * 60_000;
const INV_SQRT_2PI = 0.3989422804014327;

export function normalPdf(z: number): number {
  return INV_SQRT_2PI * Math.exp(-0.5 * z * z);
}

/** Standard normal CDF via Abramowitz and Stegun 7.1.26 (error below 1.5e-7). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

function solve(f: (z: number) => number, target: number, increasing: boolean): number {
  let lo = -8;
  let hi = 8;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < target === increasing) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export const clampPrice = (p: number) => Math.min(0.99, Math.max(0.01, p));

/** Effective liquidity L * sqrt(T - t), with T - t in days (floored at five minutes). */
export function liquidityAt(liquidity: number, msLeft: number): number {
  return liquidity * Math.sqrt(Math.max(msLeft, MIN_LEFT_MS) / DAY_MS);
}

/** Pool reserves (x = YES, y = NO) that hold price Phi(z) at effective liquidity lt. */
export function reserves(z: number, lt: number): { x: number; y: number } {
  const Phi = normalCdf(z);
  const phi = normalPdf(z);
  return { y: lt * (z * Phi + phi), x: lt * (phi - z * (1 - Phi)) };
}

export interface SwapQuote {
  priceBefore: number;
  priceAfter: number;
  /** Outcome tokens the trader receives (each pays 1 mUSDC if its side wins). */
  shares: number;
  avgPrice: number;
}

/**
 * Buy `amount` mUSDC of YES or NO. The collateral mints `amount` of both tokens;
 * the unwanted side goes into the pool and the pool releases the wanted side
 * until the invariant holds again.
 */
export function quoteSwap(args: { price: number; liquidity: number; msLeft: number; side: Side; amount: number }): SwapQuote {
  const priceBefore = clampPrice(args.price);
  if (!(args.amount > 0)) return { priceBefore, priceAfter: priceBefore, shares: 0, avgPrice: 0 };
  const lt = liquidityAt(args.liquidity, args.msLeft);
  const z0 = solve(normalCdf, priceBefore, true);
  const r0 = reserves(z0, lt);
  let z1: number;
  let shares: number;
  if (args.side === "YES") {
    z1 = solve((z) => reserves(z, lt).y, r0.y + args.amount, true);
    shares = args.amount + (r0.x - reserves(z1, lt).x);
  } else {
    z1 = solve((z) => reserves(z, lt).x, r0.x + args.amount, false);
    shares = args.amount + (r0.y - reserves(z1, lt).y);
  }
  return { priceBefore, priceAfter: clampPrice(normalCdf(z1)), shares, avgPrice: args.amount / shares };
}

// Adapters. Each one is the single place a mock lives; the UI already calls
// them with the arguments the real SDK needs.

export interface MarketHandle {
  roomId: string;
  marketAddress: string | null;
  signature: string | null;
  simulated: boolean;
}

export async function createMarket(args: {
  roomId: string;
  question: string;
  seedPrice: number;
  endTs: number;
  liquidity: number;
}): Promise<MarketHandle> {
  // TODO: swap mock for @pm-amm/sdk createMarket on program PM_AMM_PROGRAM_ID:
  //   endTs = milestone due_on (unix seconds, at least 300 s in the future),
  //   initial price = args.seedPrice (the Poisson burndown probability),
  //   collateral = devnet mUSDC, liquidity L = args.liquidity.
  // Return the market PDA and the transaction signature for the explorer link.
  void args;
  return { roomId: args.roomId, marketAddress: null, signature: null, simulated: true };
}

export async function executeSwap(args: {
  roomId: string;
  side: Side;
  amount: number;
  price: number;
  liquidity: number;
  msLeft: number;
}): Promise<SwapQuote & { signature: string | null }> {
  // TODO: swap mock for @pm-amm/sdk swap (quote via pm-amm-helpers.ts, signed by the burner wallet).
  return { ...quoteSwap(args), signature: null };
}

export async function resolveMarket(args: { roomId: string; outcome: Side; closedAt: string | null }): Promise<{ signature: string | null }> {
  // TODO: swap mock for @pm-amm/sdk resolveMarket, signed by the room creator's wallet.
  void args;
  return { signature: null };
}

export async function claimWinnings(args: { roomId: string; shares: number }): Promise<{ payout: number; signature: string | null }> {
  // TODO: swap mock for @pm-amm/sdk claimWinnings. Each winning share redeems 1 mUSDC.
  return { payout: args.shares, signature: null };
}

export async function fundBurner(): Promise<{ address: string; balance: number }> {
  // TODO: swap mock for the PREDICT burner wallet kit (burner.ts) plus the devnet
  // mUSDC faucet POST. The address below is a local label, not a real keypair.
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let address = "";
  for (let i = 0; i < 8; i++) address += alphabet[Math.floor(Math.random() * alphabet.length)];
  return { address, balance: BURNER_START_BALANCE };
}

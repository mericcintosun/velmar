// The only file in Velmar that imports @pm-amm/sdk. lib/adapter/real.ts loads it with
// `await import()` inside its methods, so server rendering never evaluates the SDK.
// Browser only: every transaction is signed by this browser's burner keypair (lib/burner.ts).
//
// SDK CONTRACT (checked against node_modules/@pm-amm/sdk/dist/index.d.ts and math.d.ts):
//   import { PmAmmClient, type MarketAccount } from "@pm-amm/sdk"
//   import { capitalPhi, phi } from "@pm-amm/sdk/math"     (no price-of-account helper exists)
//   PmAmmClient.fromProvider(provider, programId, collateralMint)
//   client.send.createMarket({ name, durationSecs, initialPriceBps, depositUsdc, collateralMint })
//       -> Promise<{ marketId: number; marketPda: string; signature: string }>   (end_ts = now + durationSecs)
//   client.send.swap(market, "usdcToYes" | "usdcToNo", amountInMicro, minOutputMicro) -> Promise<string>
//   client.send.resolveMarket(market, "yes" | "no") -> Promise<string>
//   client.send.claimWinnings(market) -> Promise<string>
//   client.fetchMarket(market) -> Promise<MarketAccount | null>; fields used: authority, collateralMint,
//       yesMint, noMint, startTs, endTs (BN), reserveYes, reserveNo (u128), resolved, winningSide (u8), initialPriceBps
// send.* adds the compute budget and token accounts; the SDK documents no priority fee option.
// Swaps emit no event, so lib/market-history.ts reads fills from token balance changes.
// UNVERIFIED: the market's winningSide encoding is undocumented; this file assumes the bet-vault
// convention (1 = YES, 2 = NO). Check it against the first resolved devnet market.

import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient, type MarketAccount } from "@pm-amm/sdk";
import { capitalPhi, phi } from "@pm-amm/sdk/math";
import { Keypair, PublicKey, Transaction, VersionedTransaction, type Connection } from "@solana/web3.js";
import { loadBurner, tokenBalances } from "@/lib/burner";
import { MUSDC_DECIMALS, MUSDC_MINT, PM_AMM_PROGRAM_ID } from "@/lib/config";
import { clampProbability, priceToBps } from "@/lib/market-core";
import { connection } from "@/lib/solana";
import type { Side } from "@/lib/types";

/** Whether the opening price is the burndown model (program parameter) or the program default. */
export const OPENING_PRICE: "model" | "program-default" = "model";

/** Outcome tokens are assumed to use the collateral's decimals. */
const OUTCOME_DECIMALS = MUSDC_DECIMALS;

function signWith(kp: Keypair, tx: Transaction | VersionedTransaction): void {
  if (tx instanceof VersionedTransaction) tx.sign([kp]);
  else tx.partialSign(kp);
}

/** Anchor wallet backed by the burner keypair. The secret never leaves this object. */
class BurnerWallet {
  readonly payer: Keypair;
  constructor(payer: Keypair) {
    this.payer = payer;
  }
  get publicKey(): PublicKey {
    return this.payer.publicKey;
  }
  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    signWith(this.payer, tx);
    return tx;
  }
  async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
    for (const tx of txs) signWith(this.payer, tx);
    return txs;
  }
}

let shared: { client: PmAmmClient; conn: Connection } | null = null;

/** The signing client, rebuilt whenever lib/solana.ts hands out a new Connection (RPC switch). */
function client(): PmAmmClient {
  const conn = connection();
  if (shared && shared.conn === conn) return shared.client;
  const wallet = new BurnerWallet(loadBurner());
  const provider = new AnchorProvider(conn, wallet, { commitment: "confirmed", preflightCommitment: "confirmed" });
  shared = { client: PmAmmClient.fromProvider(provider, new PublicKey(PM_AMM_PROGRAM_ID), new PublicKey(MUSDC_MINT)), conn };
  return shared.client;
}

const asNumber = (v: { toString(): string } | number | bigint): number => Number(v.toString());

/** Market winningSide (u8). Assumed 1 = YES, 2 = NO, as on the bet vault; see the header. */
function sideFrom(resolved: boolean, v: number): Side | null {
  if (!resolved) return null;
  return v === 1 ? "YES" : v === 2 ? "NO" : null;
}

/**
 * YES price from the pool reserves. The pm-AMM invariant gives y = L(uΦ(u)+φ(u)) and
 * x = L(uΦ(u)+φ(u)−u) with u = (y−x)/L and P = Φ(u) (x = YES reserve, y = NO reserve, as in
 * the SDK's estimateSwapOutput). The ratio y/x depends on u alone and rises with it, so u is
 * found by bisection without knowing L_eff or the fixed-point scale of the reserves.
 */
function priceFromAccount(acc: MarketAccount): number {
  const x = asNumber(acc.reserveYes);
  const y = asNumber(acc.reserveNo);
  if (!(x > 0) || !(y > 0)) return acc.initialPriceBps > 0 ? acc.initialPriceBps / 10_000 : 0.5;
  const target = Math.log(y / x);
  const logRatio = (u: number): number => {
    const g = u * capitalPhi(u) + phi(u);
    return Math.log(g) - Math.log(g - u);
  };
  // |u| ≤ 4 covers P from 0.00003 to 0.99997 (the UI clamps to 1% to 99%) and keeps g − u well
  // above the error of the SDK's Φ approximation.
  let lo = -4;
  let hi = 4;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (logRatio(mid) < target) lo = mid;
    else hi = mid;
  }
  return capitalPhi((lo + hi) / 2);
}

export interface ChainMarket {
  price: number;
  endTs: number;
  resolved: boolean;
  outcome: Side | null;
  authority: string;
  mint: string;
  startTs: number;
  initialPrice: number;
  yesMint: string;
  noMint: string;
  yes: number;
  no: number;
  usdc: number;
}

/** One read of the market account plus this burner's YES, NO and mUSDC balances. */
export async function readChainMarket(marketAddress: string): Promise<ChainMarket | null> {
  const market = new PublicKey(marketAddress);
  const acc = await client().fetchMarket(market);
  if (!acc) return null;
  const authority: PublicKey = acc.authority;
  const collateralMint: PublicKey = acc.collateralMint;
  const yesMint: PublicKey = acc.yesMint;
  const noMint: PublicKey = acc.noMint;
  const owner = loadBurner().publicKey;
  const [yes, no, usdc] = await tokenBalances(connection(), owner, [
    { mint: yesMint, decimals: OUTCOME_DECIMALS },
    { mint: noMint, decimals: OUTCOME_DECIMALS },
    { mint: new PublicKey(MUSDC_MINT), decimals: MUSDC_DECIMALS },
  ]);
  const price = priceFromAccount(acc);
  return {
    price: clampProbability(price),
    endTs: asNumber(acc.endTs),
    resolved: Boolean(acc.resolved),
    outcome: sideFrom(Boolean(acc.resolved), acc.winningSide),
    authority: authority.toBase58(),
    mint: collateralMint.toBase58(),
    startTs: asNumber(acc.startTs),
    // 0 means the legacy 50/50 seed.
    initialPrice: acc.initialPriceBps > 0 ? acc.initialPriceBps / 10_000 : 0.5,
    yesMint: yesMint.toBase58(),
    noMint: noMint.toBase58(),
    yes,
    no,
    usdc,
  };
}

/** Opens a market with devnet mUSDC as collateral. Liquidity is in human mUSDC. */
export async function createChainMarket(args: { endTs: number; initialPrice: number; liquidityUsdc: number }): Promise<{ market: string; signature: string }> {
  // The SDK takes a duration and sets end_ts = now + durationSecs itself, so the on-chain
  // end can land a second or two after args.endTs; readChainMarket reports the real one.
  const durationSecs = Math.max(1, args.endTs - Math.floor(Date.now() / 1000));
  const res = await client().send.createMarket({
    name: "Velmar forecast",
    durationSecs,
    initialPriceBps: priceToBps(clampProbability(args.initialPrice)),
    depositUsdc: args.liquidityUsdc,
    collateralMint: new PublicKey(MUSDC_MINT),
  });
  return { market: res.marketPda, signature: res.signature };
}

/** Buys one side with raw mUSDC units; minOutRaw protects against a price that moved. */
export async function swapChain(marketAddress: string, side: Side, amountInRaw: number, minOutRaw: number): Promise<string> {
  const signature: string = await client().send.swap(new PublicKey(marketAddress), side === "YES" ? "usdcToYes" : "usdcToNo", amountInRaw, minOutRaw);
  return signature;
}

export async function resolveChain(marketAddress: string, outcome: Side): Promise<string> {
  const signature: string = await client().send.resolveMarket(new PublicKey(marketAddress), outcome === "YES" ? "yes" : "no");
  return signature;
}

export async function claimChain(marketAddress: string): Promise<string> {
  const signature: string = await client().send.claimWinnings(new PublicKey(marketAddress));
  return signature;
}

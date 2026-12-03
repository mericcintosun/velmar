// Real adapter: the pm-AMM market lifecycle (create, swap, resolve, claim) on Solana devnet,
// program GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y, collateral devnet mUSDC, signed by a
// browser burner wallet. The default; ADAPTER_MODE=fake swaps in the fake adapter.
//
// Seed rooms have no GitHub milestone, so every method delegates them to the fake adapter and
// they stay simulated (and say so on screen). Live GitHub rooms go to devnet. The SDK is
// loaded with `await import()` inside the methods so server rendering never evaluates it.

import { fakeAdapter } from "@/lib/adapter/fake";
import {
  DEMO_MARKET_SECONDS,
  MARKET_LIQUIDITY_USDC,
  MAX_MARKET_SECONDS,
  MIN_MARKET_SECONDS,
  MUSDC_DECIMALS,
  SETTLE_ONLY_AFTER_END,
  logStep,
} from "@/lib/config";
import { FEATURED_ROOM_ID, getRoom as findSeedRoom } from "@/lib/data/seed";
import { AppError, toVelmarError } from "@/lib/errors";
import { checkResolution as checkGithubResolution, parseRoomId } from "@/lib/github";
import { canSettleNow, swapMinOut, toRawUnits, winningShares } from "@/lib/market-core";
import { SWAP_FEE_SHARE } from "@/lib/market-history";
import { fmtTime } from "@/lib/model";
import { quoteSwap } from "@/lib/pm-amm";
import type {
  ChainQuoteArgs,
  ChainQuotes,
  ClaimArgs,
  CreateMarketArgs,
  FundedWallet,
  MarketHandle,
  MarketState,
  ReadMarketArgs,
  ResolutionArgs,
  ResolutionCheck,
  ResolveArgs,
  SwapArgs,
  SwapResult,
  VelmarAdapter,
} from "@/lib/types";

/**
 * Share of the expected shares we accept. Floor: a buy of N mUSDC always returns at least ~N
 * shares below a price of 1. When the market's own depth gives a sane quote, 95% of that quote.
 */
const MIN_OUT_SHARE = 0.95;

/**
 * Where every live-path failure points: the featured seed room, which runs on the simulated
 * market and says so. Never a faked devnet transaction for a live room.
 */
export const FALLBACK_ROOM_HREF = `/forecast/${FEATURED_ROOM_ID}`;

const isSeed = (roomId: string) => findSeedRoom(roomId) !== undefined;

function browserOnly(): void {
  if (typeof window === "undefined") {
    throw new AppError("not_configured", "Market actions on live rooms run in the browser with the room's burner wallet.");
  }
}

async function chain() {
  browserOnly();
  const [client, burner, solana] = await Promise.all([
    import("@/lib/adapter/pm-amm-client"),
    import("@/lib/burner"),
    import("@/lib/solana"),
  ]);
  return { client, burner, solana };
}

function needMarket(address: string | null | undefined): string {
  if (!address) throw new AppError("not_configured", "No pm-AMM market is open for this room yet. Open one from /forecast.");
  return address;
}

/** Re-throws anything from the chain as an AppError with our own hint. */
function rethrow(step: string, t0: number, e: unknown): never {
  const v = toVelmarError(e);
  logStep(step, { ok: false, code: v.error, ms: Date.now() - t0 });
  throw new AppError(v.error, v.hint);
}

async function postFaucet(wallet: string): Promise<{ ok: true } | { ok: false; hint: string }> {
  // Same key for the whole hour: a repeat inside the hour gets the first answer back.
  const idempotencyKey = `${wallet}:${new Date().toISOString().slice(0, 13)}`;
  try {
    const res = await fetch("/api/faucet", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet, idempotencyKey }),
    });
    const body: unknown = await res.json();
    if (body && typeof body === "object" && "ok" in body && body.ok === true) return { ok: true };
    const hint = body && typeof body === "object" && "hint" in body && typeof body.hint === "string" ? body.hint : "The mUSDC faucet did not answer.";
    return { ok: false, hint };
  } catch {
    return { ok: false, hint: "The mUSDC faucet did not answer." };
  }
}

export const realAdapter: VelmarAdapter = {
  mode: "real",

  async listRooms() {
    // Seed rooms only: live rooms are read from GitHub in the browser, never on the server.
    return fakeAdapter.listRooms();
  },

  async getRoom(id) {
    return fakeAdapter.getRoom(id);
  },

  async walletAddress(args): Promise<string | null> {
    if (isSeed(args.roomId) || typeof window === "undefined") return null;
    const burner = await import("@/lib/burner");
    return burner.burnerAddress();
  },

  async fundWallet(args): Promise<FundedWallet> {
    if (!args?.roomId || isSeed(args.roomId)) return fakeAdapter.fundWallet(args);
    const t0 = Date.now();
    const { burner, solana } = await chain();
    try {
      const conn = solana.connection();
      if (args.readOnly) {
        // Balances only: no airdrop, no faucet. Used to tell "never funded" from "ready".
        const b = await burner.readBurnerBalances(conn);
        return { address: b.address, balance: b.usdc, sol: b.sol, needsSol: false, hint: null, simulated: false };
      }
      const sol = await burner.ensureSol(conn);
      let b = await burner.readBurnerBalances(conn);
      let hint: string | null = null;
      if (b.usdc < 1) {
        const f = await postFaucet(b.address);
        if (f.ok) {
          b = await burner.readBurnerBalances(conn);
          hint = b.usdc < 1 ? "The faucet accepted the request; the mUSDC may take a few seconds to show. Check balance again." : null;
        } else {
          hint = f.hint;
        }
      }
      logStep("fund", { ok: true, sol: sol.ok, ms: Date.now() - t0 });
      return {
        address: b.address,
        balance: b.usdc,
        sol: b.sol,
        needsSol: !sol.ok,
        hint,
        simulated: false,
      };
    } catch (e) {
      return rethrow("fund", t0, e);
    }
  },

  async createMarket(args: CreateMarketArgs): Promise<MarketHandle> {
    if (isSeed(args.roomId)) return fakeAdapter.createMarket(args);
    const nowSec = Math.floor(Date.now() / 1000);
    if (args.endTs - nowSec < MIN_MARKET_SECONDS) {
      throw new AppError(
        "invalid_input",
        `The market would end in under ${MIN_MARKET_SECONDS / 60} minutes. Pick a later due date, or the ${DEMO_MARKET_SECONDS / 60} minute demo market.`
      );
    }
    if (args.endTs - nowSec > MAX_MARKET_SECONDS) {
      throw new AppError(
        "invalid_input",
        `The pm-AMM caps a market at ${MAX_MARKET_SECONDS / 86_400} days. Tick the ${DEMO_MARKET_SECONDS / 60} minute short demo market instead.`
      );
    }
    const t0 = Date.now();
    const { client, burner, solana } = await chain();
    const conn = solana.connection();
    const b = await burner.readBurnerBalances(conn);
    if (b.usdc < MARKET_LIQUIDITY_USDC) {
      throw new AppError("insufficient_funds", `Opening a market puts ${MARKET_LIQUIDITY_USDC} mUSDC of liquidity in. This wallet holds ${b.usdc.toFixed(1)}.`);
    }
    try {
      const res = await client.createChainMarket({ endTs: args.endTs, initialPrice: args.seedPrice, liquidityUsdc: MARKET_LIQUIDITY_USDC });
      logStep("create", { room: args.roomId, market: res.market, sig: res.signature, ms: Date.now() - t0 });
      return {
        roomId: args.roomId,
        marketAddress: res.market,
        signature: res.signature,
        simulated: false,
        endTs: args.endTs,
        openingPrice: client.OPENING_PRICE,
      };
    } catch (e) {
      return rethrow("create", t0, e);
    }
  },

  async executeSwap(args: SwapArgs): Promise<SwapResult> {
    if (isSeed(args.roomId)) return fakeAdapter.executeSwap(args);
    const address = needMarket(args.marketAddress);
    const t0 = Date.now();
    const { client } = await chain();
    // Quote from a fresh read, never from the price on screen.
    const before = await client.readChainMarket(address);
    if (!before) throw new AppError("room_not_found", "The market account was not found on devnet.");
    if (before.resolved || Date.now() / 1000 >= before.endTs) throw new AppError("room_resolved", "This market has ended. Trades are closed.");
    if (before.usdc < args.amount) {
      throw new AppError("insufficient_funds", `This wallet holds ${before.usdc.toFixed(1)} mUSDC, less than ${args.amount}.`);
    }
    const quote = quoteSwap({ price: before.price, liquidity: args.liquidity, msLeft: before.endTs * 1000 - Date.now(), side: args.side, amount: args.amount });
    // Slippage bound from the market's own depth (after the 2% fee); any failed read keeps the floor.
    let chainShares: number | null = null;
    try {
      const q = await client.quoteChain(address, args.amount, SWAP_FEE_SHARE);
      chainShares = q?.[args.side]?.shares ?? null;
    } catch {
      chainShares = null;
    }
    const amountRaw = toRawUnits(args.amount, MUSDC_DECIMALS);
    const minOutRaw = toRawUnits(swapMinOut(args.amount, chainShares, MIN_OUT_SHARE), MUSDC_DECIMALS);
    let signature: string;
    try {
      signature = await client.swapChain(address, args.side, amountRaw, minOutRaw);
    } catch (e) {
      // No resend here: the room re-reads the market and balances before the next trade.
      return rethrow("swap", t0, e);
    }
    const after = await client.readChainMarket(address);
    const got = after ? (args.side === "YES" ? after.yes - before.yes : after.no - before.no) : quote.shares;
    const shares = got > 0 ? got : quote.shares;
    logStep("swap", { market: address, side: args.side, sig: signature, ms: Date.now() - t0 });
    return {
      priceBefore: before.price,
      priceAfter: after?.price ?? quote.priceAfter,
      shares,
      avgPrice: args.amount / shares,
      signature,
    };
  },

  async quoteChain(args: ChainQuoteArgs): Promise<ChainQuotes | null> {
    if (isSeed(args.roomId) || !args.marketAddress || typeof window === "undefined") return null;
    try {
      const { client } = await chain();
      return await client.quoteChain(args.marketAddress, args.amount, SWAP_FEE_SHARE);
    } catch {
      // An estimate only: the room falls back to its local-curve wording.
      return null;
    }
  },

  async readMarket(args: ReadMarketArgs): Promise<MarketState | null> {
    if (isSeed(args.roomId) || !args.marketAddress || typeof window === "undefined") return null;
    const { client } = await chain();
    try {
      const m = await client.readChainMarket(args.marketAddress);
      return m ? { address: args.marketAddress, ...m } : null;
    } catch (e) {
      const v = toVelmarError(e);
      throw new AppError(v.error, v.hint);
    }
  },

  async checkResolution(args: ResolutionArgs): Promise<ResolutionCheck> {
    if (isSeed(args.roomId)) return fakeAdapter.checkResolution(args);
    browserOnly();
    const ref = parseRoomId(args.roomId);
    if (!ref) throw new AppError("invalid_input", "Room ids look like owner--repo--number.");
    return checkGithubResolution(ref, args.dueOn, args.nowMs);
  },

  async resolveMarket(args: ResolveArgs): Promise<{ signature: string | null }> {
    if (isSeed(args.roomId)) return fakeAdapter.resolveMarket(args);
    const address = needMarket(args.marketAddress);
    const t0 = Date.now();
    const { client, burner } = await chain();
    // Always read the chain first: a settlement whose status was unknown is never sent twice.
    const m = await client.readChainMarket(address);
    if (!m) throw new AppError("room_not_found", "The market account was not found on devnet.");
    if (m.resolved) return { signature: null };
    if (m.authority !== burner.burnerAddress()) {
      throw new AppError("not_configured", "Only the browser that opened this market can settle it. This tab keeps reading the chain.");
    }
    if (!canSettleNow(Math.floor(Date.now() / 1000), m.endTs, SETTLE_ONLY_AFTER_END)) {
      throw new AppError("invalid_input", `The pm-AMM allows settlement from ${fmtTime(m.endTs * 1000)}.`);
    }
    try {
      const signature = await client.resolveChain(address, args.outcome);
      logStep("resolve", { market: address, outcome: args.outcome, sig: signature, ms: Date.now() - t0 });
      return { signature };
    } catch (e) {
      return rethrow("resolve", t0, e);
    }
  },

  async claimWinnings(args: ClaimArgs): Promise<{ payout: number; signature: string | null }> {
    if (isSeed(args.roomId)) return fakeAdapter.claimWinnings(args);
    const address = needMarket(args.marketAddress);
    const t0 = Date.now();
    const { client } = await chain();
    const before = await client.readChainMarket(address);
    if (!before) throw new AppError("room_not_found", "The market account was not found on devnet.");
    if (!before.resolved) throw new AppError("invalid_input", "The market is not settled yet.");
    const winning = winningShares(before.outcome, before);
    if (winning <= 0) throw new AppError("insufficient_funds", "This wallet holds no winning shares.");
    try {
      const signature = await client.claimChain(address);
      const after = await client.readChainMarket(address);
      const payout = after ? Math.max(0, after.usdc - before.usdc) : winning;
      logStep("claim", { market: address, sig: signature, ms: Date.now() - t0 });
      return { payout: payout > 0 ? payout : winning, signature };
    } catch (e) {
      return rethrow("claim", t0, e);
    }
  },
};

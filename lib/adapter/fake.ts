// Fake adapter: every market action Velmar needs, with no transaction behind it.
// Pricing still runs through the real pm-AMM curve (quoteSwap). Used for every room in
// fake mode and for seed rooms in real mode (they have no GitHub milestone).
// Deterministic: no Math.random(), no wall clock. Callers pass the time in.

import { getRoom as findSeedRoom, rooms as seedRooms } from "@/lib/data/seed";
import { outcomeFor } from "@/lib/github";
import { BURNER_START_BALANCE, quoteSwap } from "@/lib/pm-amm";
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
  Room,
  SwapArgs,
  SwapResult,
  VelmarAdapter,
} from "@/lib/types";

/** The fixed label the fake wallet goes by. Not a keypair. */
export const FAKE_WALLET_ADDRESS = "demo-wallet";

// Simulated GitHub milestone closes, keyed by room id. In-memory only (one browser
// tab, or one server instance); nothing is persisted or written anywhere.
const simulatedCloses = new Map<string, string>();

/**
 * Stands in for "someone closed the milestone on GitHub". It only records the close
 * time; the room notices it later through checkResolution, like it would on GitHub.
 */
export function simulateMilestoneClose(roomId: string, closedAt: string): void {
  simulatedCloses.set(roomId, closedAt);
}

/** Pure: moves the first `count` open issues into closures, stamped at `atIso`. */
export function closeIssues(room: Room, count: number, atIso: string): Room {
  const moved = room.openIssues.slice(0, Math.max(0, count));
  return {
    ...room,
    openIssues: room.openIssues.slice(moved.length),
    closures: [...room.closures, ...moved.map((i) => ({ number: i.number, closedAt: atIso }))],
  };
}

export const fakeAdapter: VelmarAdapter = {
  mode: "fake",

  async listRooms(): Promise<Room[]> {
    return seedRooms;
  },

  async getRoom(id: string): Promise<Room | null> {
    return findSeedRoom(id) ?? null;
  },

  async walletAddress(args: { roomId: string }): Promise<string | null> {
    // Simulated wallets have no keypair, so no address can be the market authority.
    void args;
    return null;
  },

  async fundWallet(args?: { roomId?: string; readOnly?: boolean }): Promise<FundedWallet> {
    // Simulated: a fixed local label, not a keypair, and no faucet call. The real burner
    // and faucet live in lib/burner.ts and app/api/faucet (real adapter, live rooms).
    void args;
    return { address: FAKE_WALLET_ADDRESS, balance: BURNER_START_BALANCE, sol: null, needsSol: false, hint: null, simulated: true };
  },

  async createMarket(args: CreateMarketArgs): Promise<MarketHandle> {
    // Simulated: no transaction. lib/adapter/real.ts opens a real pm-AMM market for live rooms.
    return { roomId: args.roomId, marketAddress: null, signature: null, simulated: true, endTs: null, openingPrice: null };
  },

  async executeSwap(args: SwapArgs): Promise<SwapResult> {
    // Simulated: priced by the local pm-AMM curve, no transaction.
    return { ...quoteSwap(args), signature: null };
  },

  async readMarket(args: ReadMarketArgs): Promise<MarketState | null> {
    // No market account exists for a simulated market.
    void args;
    return null;
  },

  async quoteChain(args: ChainQuoteArgs): Promise<ChainQuotes | null> {
    // A simulated market has no on-chain depth; the room quotes from the local curve.
    void args;
    return null;
  },

  async checkResolution(args: ResolutionArgs): Promise<ResolutionCheck> {
    // Seed rooms read the simulated close recorded by simulateMilestoneClose. Live rooms in
    // real mode read GitHub through lib/adapter/real.ts.
    const closedAt = simulatedCloses.get(args.roomId) ?? null;
    const outcome = outcomeFor(closedAt ? "closed" : "open", closedAt, args.dueOn, args.nowMs);
    if (outcome === "YES") return { outcome, closedAt, detail: "Simulated: the milestone was closed on or before its due date." };
    if (outcome === "NO") {
      return {
        outcome,
        closedAt,
        detail: closedAt ? "Simulated: the milestone closed after its due date." : "The due date passed with the milestone still open.",
      };
    }
    return { outcome: null, closedAt: null, detail: "The milestone is still open and the due date has not passed." };
  },

  async resolveMarket(args: ResolveArgs): Promise<{ signature: string | null }> {
    // Simulated: no transaction. record_outcome on the Velmar program is not called in any mode.
    void args;
    return { signature: null };
  },

  async claimWinnings(args: ClaimArgs): Promise<{ payout: number; signature: string | null }> {
    // Simulated: each winning share pays 1 mUSDC into the tab's local wallet label.
    return { payout: args.shares, signature: null };
  },
};

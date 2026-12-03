// Fake adapter: every market action Velmar needs, with no transaction behind it.
// Pricing still runs through the real pm-AMM curve (quoteSwap). Each mock carries a
// `TODO: swap mock for ...` line naming what replaces it in lib/adapter/real.ts.
// Deterministic: no Math.random(), no wall clock. Callers pass the time in.

import { getRoom as findSeedRoom, rooms as seedRooms } from "@/lib/data/seed";
import { outcomeFor } from "@/lib/github";
import { BURNER_START_BALANCE, quoteSwap } from "@/lib/pm-amm";
import type {
  ClaimArgs,
  CreateMarketArgs,
  FundedWallet,
  MarketHandle,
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

  async fundWallet(): Promise<FundedWallet> {
    // TODO: swap mock for the PREDICT burner wallet kit (burner.ts) plus the devnet
    // mUSDC faucet POST. The address below is a fixed local label, not a real keypair.
    return { address: FAKE_WALLET_ADDRESS, balance: BURNER_START_BALANCE, simulated: true };
  },

  async createMarket(args: CreateMarketArgs): Promise<MarketHandle> {
    // TODO: swap mock for @pm-amm/sdk createMarket on program PM_AMM_PROGRAM_ID:
    //   endTs = milestone due_on (unix seconds, at least 300 s in the future),
    //   initial price = args.seedPrice (the Poisson burndown probability),
    //   collateral = devnet mUSDC, liquidity L = args.liquidity.
    // Return the market PDA and the transaction signature for the explorer link.
    return { roomId: args.roomId, marketAddress: null, signature: null, simulated: true };
  },

  async executeSwap(args: SwapArgs): Promise<SwapResult> {
    // TODO: swap mock for @pm-amm/sdk swap (quote via pm-amm-helpers.ts, signed by the burner wallet).
    return { ...quoteSwap(args), signature: null };
  },

  async checkResolution(args: ResolutionArgs): Promise<ResolutionCheck> {
    // TODO: swap mock for a GitHub milestone read (lib/github.ts checkResolution) for live
    // rooms; seed rooms read the simulated close recorded by simulateMilestoneClose.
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
    // TODO: swap mock for @pm-amm/sdk resolveMarket, signed by the room creator's wallet,
    // plus record_outcome on the Velmar program (emits OutcomeRecorded).
    void args;
    return { signature: null };
  },

  async claimWinnings(args: ClaimArgs): Promise<{ payout: number; signature: string | null }> {
    // TODO: swap mock for @pm-amm/sdk claimWinnings. Each winning share redeems 1 mUSDC.
    return { payout: args.shares, signature: null };
  },
};

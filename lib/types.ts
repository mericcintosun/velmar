// Shared types for rooms, market actions and API responses. Type-only module:
// no runtime code, so Node (scripts/seed.mjs) can load files that import it.

export type Side = "YES" | "NO";
export type RoomStatus = "trading" | "resolved-yes" | "resolved-no";

export interface Closure {
  number: number;
  closedAt: string;
}

export interface OpenIssue {
  number: number;
  title: string;
  assignee: string | null;
}

export interface Trade {
  at: string;
  trader: string;
  side: Side;
  /** mUSDC spent (devnet play money). */
  amount: number;
}

export interface Room {
  /** owner--repo--milestoneNumber, also the share URL segment. */
  id: string;
  repo: string;
  milestoneNumber: number;
  milestoneTitle: string;
  team: string;
  members: number;
  createdAt: string;
  openedAt: string;
  dueOn: string;
  closedAt: string | null;
  status: RoomStatus;
  /** pm-AMM liquidity scale L, in mUSDC per square-root day. */
  liquidity: number;
  closures: Closure[];
  openIssues: OpenIssue[];
  trades: Trade[];
  source: "seed" | "github";
}

export type AdapterMode = "fake" | "real";

/** The one response shape every route under app/api returns. */
export type ApiResult<T> =
  | { ok: true; mode: AdapterMode; data: T }
  | { ok: false; mode: AdapterMode; error: { code: string; message: string } };

export interface MarketHandle {
  roomId: string;
  marketAddress: string | null;
  signature: string | null;
  simulated: boolean;
}

export interface SwapQuote {
  priceBefore: number;
  priceAfter: number;
  /** Outcome tokens the trader receives (each pays 1 mUSDC if its side wins). */
  shares: number;
  avgPrice: number;
}

export interface FundedWallet {
  address: string;
  balance: number;
  simulated: boolean;
}

export interface CreateMarketArgs {
  roomId: string;
  question: string;
  seedPrice: number;
  /** Unix seconds: the milestone's due date. */
  endTs: number;
  liquidity: number;
}

export interface SwapArgs {
  roomId: string;
  side: Side;
  amount: number;
  price: number;
  liquidity: number;
  msLeft: number;
}

export type SwapResult = SwapQuote & { signature: string | null };

export interface ResolutionArgs {
  roomId: string;
  dueOn: string;
  /** The clock the rule is evaluated at (the frozen seed clock for seed rooms). */
  nowMs: number;
}

export interface ResolutionCheck {
  outcome: Side | null;
  /** When the milestone closed, as reported by the source (GitHub or the simulation). */
  closedAt: string | null;
  detail: string;
}

export interface ResolveArgs {
  roomId: string;
  outcome: Side;
  closedAt: string | null;
}

export interface ClaimArgs {
  roomId: string;
  shares: number;
}

/** Every market action Velmar needs. Fake today, the pm-AMM SDK in Phase 2. */
export interface VelmarAdapter {
  mode: AdapterMode;
  listRooms(): Promise<Room[]>;
  getRoom(id: string): Promise<Room | null>;
  fundWallet(): Promise<FundedWallet>;
  createMarket(args: CreateMarketArgs): Promise<MarketHandle>;
  executeSwap(args: SwapArgs): Promise<SwapResult>;
  checkResolution(args: ResolutionArgs): Promise<ResolutionCheck>;
  resolveMarket(args: ResolveArgs): Promise<{ signature: string | null }>;
  claimWinnings(args: ClaimArgs): Promise<{ payout: number; signature: string | null }>;
}

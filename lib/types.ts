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

export type ErrorCode =
  | "invalid_input"
  | "upstream_timeout"
  | "upstream_error"
  | "parse_failure"
  | "not_configured"
  | "room_not_found"
  | "room_resolved"
  | "insufficient_funds";

/** The one response shape every route under app/api returns. */
export type ApiResult<T> =
  | { ok: true; mode: AdapterMode; data: T }
  | { ok: false; mode: AdapterMode; error: ErrorCode; hint: string };

export interface MarketHandle {
  roomId: string;
  marketAddress: string | null;
  signature: string | null;
  simulated: boolean;
  /** Unix seconds the market ends (null when simulated). */
  endTs: number | null;
  /**
   * Where the opening price came from: the burndown model passed to the program, or the
   * program's own default because it takes no initial price. null when simulated.
   */
  openingPrice: "model" | "program-default" | null;
}

/** A pm-AMM market account as one room sees it, read from devnet. */
export interface MarketState {
  address: string;
  /** YES price, 0 to 1. */
  price: number;
  /** Unix seconds. */
  endTs: number;
  resolved: boolean;
  outcome: Side | null;
  /** Market authority (the creator burner), base58. */
  authority: string;
  /** Collateral mint, base58. */
  mint: string;
  /** Unix seconds the market opened (the account's startTs). */
  startTs: number;
  /** YES opening price from initialPriceBps, 0 to 1 (0.5 when the account says 0, the legacy default). */
  initialPrice: number;
  /** Outcome token mints, base58. */
  yesMint: string;
  noMint: string;
  /** This browser's burner balances, human units. */
  yes: number;
  no: number;
  usdc: number;
}

export interface ReadMarketArgs {
  roomId: string;
  marketAddress: string | null;
}

export interface SwapQuote {
  priceBefore: number;
  priceAfter: number;
  /** Outcome tokens the trader receives (each pays 1 mUSDC if its side wins). */
  shares: number;
  avgPrice: number;
}

export interface ChainQuoteArgs {
  roomId: string;
  marketAddress: string | null;
  /** mUSDC the trader pays, fee included. */
  amount: number;
}

/** A buy's estimate from the market's own on-chain reserves, after the 2% fee. */
export interface ChainSideQuote {
  shares: number;
  priceBefore: number;
  priceAfter: number;
}

/** Per side; a side is null when its quote failed a sanity guard. */
export interface ChainQuotes {
  YES: ChainSideQuote | null;
  NO: ChainSideQuote | null;
}

export interface FundedWallet {
  address: string;
  /** mUSDC, human units. */
  balance: number;
  /** SOL for fees, or null when simulated. */
  sol: number | null;
  /** True when the burner holds too little SOL and the one airdrop attempt failed. */
  needsSol: boolean;
  /** What happened with the faucets, in words (null when nothing to say). */
  hint: string | null;
  simulated: boolean;
}

export interface CreateMarketArgs {
  roomId: string;
  question: string;
  seedPrice: number;
  /** Unix seconds: the milestone's due date, or now + the demo length. */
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
  /** The pm-AMM market for live rooms in real mode. */
  marketAddress?: string | null;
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
  /** GitHub's own issue counts on the milestone (live rooms only). A change means the room re-reads the issues. */
  openIssues?: number;
  closedIssues?: number;
}

export interface ResolveArgs {
  roomId: string;
  outcome: Side;
  closedAt: string | null;
  marketAddress?: string | null;
}

export interface ClaimArgs {
  roomId: string;
  shares: number;
  marketAddress?: string | null;
}

/**
 * Every market action Velmar needs. The fake adapter simulates all of them; the real one
 * calls the pm-AMM on devnet for live GitHub rooms and delegates seed rooms to the fake one.
 */
export interface VelmarAdapter {
  mode: AdapterMode;
  listRooms(): Promise<Room[]>;
  getRoom(id: string): Promise<Room | null>;
  /**
   * Funds this browser's wallet for one room (seed rooms get the simulated wallet).
   * readOnly: only read the balances, no airdrop and no faucet request.
   */
  fundWallet(args?: { roomId?: string; readOnly?: boolean }): Promise<FundedWallet>;
  /** This browser's wallet address for a room, read without funding anything. null when simulated. */
  walletAddress(args: { roomId: string }): Promise<string | null>;
  createMarket(args: CreateMarketArgs): Promise<MarketHandle>;
  executeSwap(args: SwapArgs): Promise<SwapResult>;
  readMarket(args: ReadMarketArgs): Promise<MarketState | null>;
  /** Estimate for both sides from the market's own depth. null when simulated or not quotable. */
  quoteChain(args: ChainQuoteArgs): Promise<ChainQuotes | null>;
  checkResolution(args: ResolutionArgs): Promise<ResolutionCheck>;
  resolveMarket(args: ResolveArgs): Promise<{ signature: string | null }>;
  claimWinnings(args: ClaimArgs): Promise<{ payout: number; signature: string | null }>;
}

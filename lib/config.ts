// The only app module that reads process.env (next.config.ts is the build-time exception).
// Literal `process.env.NAME` access, so Next inlines the values into client bundles.
// Everything here is public: no secret is read or stored by Velmar.

export type AdapterModeSetting = "fake" | "real";

/**
 * Default "real": live GitHub rooms run on the pm-AMM on devnet. ADAPTER_MODE=fake at build time
 * opts out (next.config.ts inlines it). Seed example rooms are simulated in both modes.
 */
export const ADAPTER_MODE: AdapterModeSetting = process.env.ADAPTER_MODE === "fake" ? "fake" : "real";

/** Helius devnet key. Visible in the browser by design: restrict it to your domain in the Helius dashboard. */
export const HELIUS_API_KEY: string = process.env.NEXT_PUBLIC_HELIUS_API_KEY ?? "";

/** Velmar room registry program id, once deployed. Empty: not deployed (it is not, in this build). */
export const VELMAR_PROGRAM_ID: string = process.env.NEXT_PUBLIC_PROGRAM_ID ?? "";

/** Uploaded brand image names, filled by next.config.ts at build time. */
export const BRAND_FILES: string = process.env.NEXT_PUBLIC_BRAND_FILES ?? "";

// ---- Solana devnet (the same pm-AMM program id runs on mainnet with real USDC, so every
// RPC URL below is a devnet URL and assertDevnet() guards each connection) ----

export const CLUSTER = "devnet" as const;
export const PM_AMM_PROGRAM_ID = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
/** Devnet mUSDC, the pm-AMM collateral on devnet. 6 decimals. */
export const MUSDC_MINT = "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";
export const MUSDC_DECIMALS = 6;

export const PUBLIC_DEVNET_RPC = "https://api.devnet.solana.com";
export const HELIUS_DEVNET_RPC_BASE = "https://devnet.helius-rpc.com/?api-key=";

/** PREDICT's devnet mUSDC faucet: one request per wallet per hour. Called from app/api/faucet only. */
export const PREDICT_FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";
/** Where a person gets devnet SOL by hand when the RPC airdrop is refused. */
export const SOLANA_FAUCET_URL = "https://faucet.solana.com/";

/** Below this the burner cannot pay fees and rent for a market: ask for an airdrop once. */
export const MIN_SOL_LAMPORTS = 20_000_000; // 0.02 SOL
export const AIRDROP_LAMPORTS = 500_000_000; // 0.5 SOL, one attempt only
/**
 * Devnet's genesis hash. An RPC that answers getGenesisHash with anything else is the wrong
 * network (wallet state "wrong-network").
 */
export const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrAYG";

/** Solana Explorer on devnet for an address or a transaction signature. */
export const explorerUrl = (kind: "address" | "tx", id: string) => `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;

// No priority fee: @pm-amm/sdk's send.* adds the compute budget and token accounts itself
// and documents no priority fee option, so Velmar passes none.

/** Liquidity the room creator puts into a new market, in human mUSDC. */
export const MARKET_LIQUIDITY_USDC = 50;

// ---- Outbound calls ----

export const OUTBOUND_TIMEOUT_MS = 10_000;
/** Exactly one retry for reads and the faucet. Transactions are never resent blind. */
export const OUTBOUND_RETRIES = 1;

// ---- Market timing ----

/** The pm-AMM rejects markets shorter than this (InvalidMarketDuration). */
export const MIN_MARKET_SECONDS = 300;
/** The pm-AMM rejects markets longer than this: 30 days (InvalidMarketDuration). */
export const MAX_MARKET_SECONDS = 30 * 86_400;
/** "Short demo market" checkbox: the market ends this many seconds after it opens. */
export const DEMO_MARKET_SECONDS = 360;
/** Real rooms re-read the market account (and its history) this often while the tab is visible. */
export const MARKET_POLL_MS = 5_000;
/** Team price history: how many of the market's latest signatures are read, and how many parsed at once. */
export const HISTORY_SIGNATURE_LIMIT = 50;
export const HISTORY_CONCURRENCY = 4;

/**
 * GitHub keyless budget: 60 requests an hour per IP, shared by every tab on that IP.
 * Every live room checks once a minute. The creator's tab on a short demo market checks
 * every 20 s, and the creator's tab checks every 10 s only in the last 2 minutes.
 * A check is one request; a changed issue count adds two (the issue list re-read).
 */
export const GITHUB_POLL_MS = 60_000;
export const GITHUB_DEMO_CREATOR_POLL_MS = 20_000;
export const GITHUB_FINAL_POLL_MS = 10_000;
export const GITHUB_FINAL_WINDOW_MS = 120_000;

/**
 * resolveMarket is authority-only and the program accepts it only after expiry (end_ts),
 * so Velmar never sends a settlement before end_ts.
 */
export const SETTLE_ONLY_AFTER_END = true;

export const LOG_PREFIX = "[core]";

// ---- Derived ----

export function rpcEndpoint(): { url: string; label: string } {
  const r = HELIUS_API_KEY
    ? { url: `${HELIUS_DEVNET_RPC_BASE}${HELIUS_API_KEY}`, label: "Helius devnet RPC" }
    : { url: PUBLIC_DEVNET_RPC, label: "public devnet RPC" };
  assertDevnet(r.url);
  return r;
}

/** Throws on any RPC URL that is not a devnet endpoint. No code path may reach mainnet. */
export function assertDevnet(url: string): void {
  const u = url.toLowerCase();
  if (u.includes("mainnet") || !u.includes("devnet")) {
    throw new Error("Velmar only talks to Solana devnet.");
  }
}

/** One log line per step: ids and durations only, never keys or payloads. */
export function logStep(step: string, fields: Record<string, string | number | boolean | null>): void {
  const parts = Object.entries(fields).map(([k, v]) => `${k}=${v}`);
  console.info(`${LOG_PREFIX} ${step} ${parts.join(" ")}`.trim());
}

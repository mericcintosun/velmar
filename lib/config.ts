// The only app module that reads process.env (next.config.ts is the build-time exception).
// Literal `process.env.NAME` access, so Next inlines the values into client bundles.
// Everything here is public: no secret is read or stored by Velmar.

export type AdapterModeSetting = "fake" | "real";

/** "real" only when ADAPTER_MODE=real at build time (next.config.ts inlines it). Default fake. */
export const ADAPTER_MODE: AdapterModeSetting = process.env.ADAPTER_MODE === "real" ? "real" : "fake";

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
/** Priority fee for the pm-AMM transactions, in micro-lamports per compute unit. */
export const PRIORITY_FEE_MICROLAMPORTS = 10_000;

/** Liquidity the room creator puts into a new market, in human mUSDC. */
export const MARKET_LIQUIDITY_USDC = 50;

// ---- Outbound calls ----

export const OUTBOUND_TIMEOUT_MS = 10_000;
/** Exactly one retry for reads and the faucet. Transactions are never resent blind. */
export const OUTBOUND_RETRIES = 1;

// ---- Market timing ----

/** The pm-AMM rejects markets shorter than this. */
export const MIN_MARKET_SECONDS = 300;
/** "Short demo market" checkbox: the market ends this many seconds after it opens. */
export const DEMO_MARKET_SECONDS = 360;
/** Real rooms re-read the market account this often while the tab is visible. */
export const MARKET_POLL_MS = 5_000;
/** Live rooms read GitHub once a minute (keyless limit 60 an hour), every 10 s near the end. */
export const GITHUB_POLL_MS = 60_000;
export const GITHUB_FINAL_POLL_MS = 10_000;
export const GITHUB_FINAL_WINDOW_MS = 120_000;

/**
 * Research says the pm-AMM creator can settle only once end_ts has passed. Not verified
 * against the IDL in this build (the SDK was not installed), so Velmar never sends a
 * settlement before end_ts. See HANDOFF.md, Open questions.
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

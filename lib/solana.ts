// Solana devnet reads. Real calls from the first commit:
//  - keyed path: Helius devnet RPC when NEXT_PUBLIC_HELIUS_API_KEY is set (hackathon perk),
//  - keyless path: Solana's public devnet RPC otherwise. Same functions, both paths.
// Every RPC URL comes from lib/config.ts and passes assertDevnet: no path reaches mainnet.

import { Connection, PublicKey, type ParsedTransactionWithMeta, type TokenBalance } from "@solana/web3.js";
import {
  DEVNET_GENESIS_HASH,
  HISTORY_CONCURRENCY,
  HISTORY_SIGNATURE_LIMIT,
  OUTBOUND_RETRIES,
  OUTBOUND_TIMEOUT_MS,
  PM_AMM_PROGRAM_ID,
  PUBLIC_DEVNET_RPC,
  VELMAR_PROGRAM_ID,
  assertDevnet,
  rpcEndpoint as configuredEndpoint,
} from "@/lib/config";
import type { TokenRow, TxSummary } from "@/lib/market-history";

/**
 * Set by "Switch to public devnet RPC" (wallet state wrong-network). Memory only, for this
 * tab: a reload goes back to the configured RPC.
 */
let override: { url: string; label: string } | null = null;

/** The RPC this tab talks to: the configured one, or public devnet after a switch. */
export function rpcEndpoint(): { url: string; label: string } {
  return override ?? configuredEndpoint();
}

/**
 * fetch for the RPC connection: the configured timeout on every call and exactly one retry
 * for reads. sendTransaction is never retried here: a send whose status is unknown is
 * checked on chain by the caller before anything is sent again.
 */
const rpcFetch: typeof fetch = async (input, init) => {
  const body = typeof init?.body === "string" ? init.body : "";
  const isSend = body.includes('"sendTransaction"');
  const tries = isSend ? 1 : 1 + OUTBOUND_RETRIES;
  let last: unknown = null;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(input, { ...init, signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS) });
      if (res.status >= 500 && i < tries - 1) continue;
      return res;
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error("RPC request failed");
};

let shared: Connection | null = null;
export function connection(): Connection {
  if (!shared) {
    const url = rpcEndpoint().url;
    assertDevnet(url);
    shared = new Connection(url, { commitment: "confirmed", fetch: rpcFetch, disableRetryOnRateLimit: true });
  }
  return shared;
}

/**
 * Rebuilds the shared Connection on Solana's public devnet RPC. The pm-AMM client in
 * lib/adapter/pm-amm-client.ts compares its connection with connection() on every call, so
 * it is rebuilt on the next use.
 */
export function switchToPublicRpc(): void {
  assertDevnet(PUBLIC_DEVNET_RPC);
  override = { url: PUBLIC_DEVNET_RPC, label: "public devnet RPC" };
  shared = null;
}

/** True when the RPC's genesis hash is devnet's. Anything else is the wrong network. */
export async function isDevnetGenesis(): Promise<boolean> {
  const hash = await connection().getGenesisHash();
  return hash === DEVNET_GENESIS_HASH;
}

// Lives in lib/config.ts so light client components (AddressChip) can link without web3.js.
export { explorerUrl } from "@/lib/config";

// ---- Market history (the team price line) ----

export interface SignatureRow {
  signature: string;
  failed: boolean;
  blockTime: number | null;
}

/** The market account's latest signatures, newest first (one RPC call). */
export async function marketSignatures(marketAddress: string): Promise<SignatureRow[]> {
  const sigs = await connection().getSignaturesForAddress(new PublicKey(marketAddress), { limit: HISTORY_SIGNATURE_LIMIT });
  return sigs.map((s) => ({ signature: s.signature, failed: s.err !== null, blockTime: s.blockTime ?? null }));
}

function rows(list: TokenBalance[] | null | undefined): TokenRow[] {
  return (list ?? []).map((b) => ({
    mint: b.mint,
    owner: b.owner ?? null,
    amount: Number(b.uiTokenAmount.amount) / 10 ** b.uiTokenAmount.decimals,
  }));
}

function summarize(signature: string, tx: ParsedTransactionWithMeta | null): TxSummary | null {
  if (!tx || !tx.meta || tx.meta.err !== null) return null;
  const payer = tx.transaction.message.accountKeys[0]?.pubkey;
  if (!payer) return null;
  return {
    signature,
    blockTime: tx.blockTime ?? null,
    feePayer: payer.toBase58(),
    pre: rows(tx.meta.preTokenBalances),
    post: rows(tx.meta.postTokenBalances),
  };
}

/**
 * Parsed transactions, at most HISTORY_CONCURRENCY in flight (single requests, no JSON-RPC
 * batch). A transaction that failed on chain comes back as null; one the RPC cannot return
 * yet is missing from the map.
 */
export async function parsedSummaries(signatures: string[]): Promise<Map<string, TxSummary | null>> {
  const out = new Map<string, TxSummary | null>();
  const c = connection();
  let next = 0;
  async function worker() {
    while (next < signatures.length) {
      const sig = signatures[next++];
      const tx = await c.getParsedTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
      // Not readable yet: left out, so the next poll asks again. Failed on chain: kept as null.
      if (tx) out.set(sig, summarize(sig, tx));
    }
  }
  await Promise.all(Array.from({ length: Math.min(HISTORY_CONCURRENCY, signatures.length) }, () => worker()));
  return out;
}

export interface ProgramProbe {
  rpc: string;
  slot: number;
  executable: boolean;
  recent: { signature: string; blockTime: number | null; failed: boolean }[];
}

/** Confirms the official pm-AMM program is deployed on devnet and lists its latest transactions. */
export async function probePmAmmProgram(): Promise<ProgramProbe> {
  const c = connection();
  const id = new PublicKey(PM_AMM_PROGRAM_ID);
  const [slot, info, sigs] = await Promise.all([c.getSlot(), c.getAccountInfo(id), c.getSignaturesForAddress(id, { limit: 5 })]);
  if (!info) throw new Error("The pm-AMM program account was not found on devnet.");
  return {
    rpc: rpcEndpoint().label,
    slot,
    executable: info.executable,
    recent: sigs.map((s) => ({ signature: s.signature, blockTime: s.blockTime ?? null, failed: s.err !== null })),
  };
}

/** sha256("owner/repo#number"): the 32-byte seed of a room's PDA in the Velmar program. */
export async function milestoneKey(repo: string, number: number): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${repo}#${number}`));
  return new Uint8Array(digest);
}

export type RoomRecord =
  | { source: "mock"; reason: string }
  | { source: "chain"; address: string; exists: false }
  | {
      source: "chain";
      address: string;
      exists: true;
      creator: string;
      market: string;
      dueTs: number;
      modelBps: number;
      resolved: boolean;
      outcomeYes: boolean;
      closedTs: number;
    };

/**
 * Reads the Velmar room record (contracts/programs/app, PDA ["room", milestone_key]).
 * Mock fallback while NEXT_PUBLIC_PROGRAM_ID is unset, i.e. before `anchor deploy`.
 */
export async function readRoomRecord(repo: string, number: number): Promise<RoomRecord> {
  if (!VELMAR_PROGRAM_ID) {
    return { source: "mock", reason: "Velmar program not deployed yet (NEXT_PUBLIC_PROGRAM_ID is unset)." };
  }
  const programId = new PublicKey(VELMAR_PROGRAM_ID);
  const key = await milestoneKey(repo, number);
  const [pda] = PublicKey.findProgramAddressSync([new TextEncoder().encode("room"), key], programId);
  const info = await connection().getAccountInfo(pda);
  if (!info) return { source: "chain", address: pda.toBase58(), exists: false };
  // Layout: 8 discriminator | creator 32 | market 32 | milestone_key 32 | due_ts i64 | model_bps u16 |
  //         resolved u8 | outcome_yes u8 | closed_ts i64 | bump u8
  const d = info.data;
  const view = new DataView(d.buffer, d.byteOffset, d.byteLength);
  return {
    source: "chain",
    address: pda.toBase58(),
    exists: true,
    creator: new PublicKey(d.subarray(8, 40)).toBase58(),
    market: new PublicKey(d.subarray(40, 72)).toBase58(),
    dueTs: Number(view.getBigInt64(104, true)),
    modelBps: view.getUint16(112, true),
    resolved: d[114] === 1,
    outcomeYes: d[115] === 1,
    closedTs: Number(view.getBigInt64(116, true)),
  };
}

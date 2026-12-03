// The one place room data is kept between polls and reloads. Components never touch
// localStorage or the history RPC calls directly; they call these four functions.
//
// Persistence choice: the step's proof IS the chain. Live market state and its history are
// read from devnet, with no mirror database. Parsed transactions are cached in memory by
// signature (a confirmed transaction never changes), so each poll fetches only new ones.
// localStorage holds the burner key (lib/burner.ts) and the last market address per room.
// Browser only.

import type { TxSummary } from "@/lib/market-history";

const ROOM_KEY = (roomId: string) => `velmar.room.${roomId}.market`;

/** Per market: every summary seen so far, keyed by signature. null = failed or not a token change. */
const cache = new Map<string, Map<string, TxSummary | null>>();

/**
 * The market's recent transactions as balance summaries, oldest first. Reads the latest
 * signatures (one call), then parses only the ones not cached yet. Throws when the RPC
 * fails; callers keep the last result and go on trading.
 */
export async function loadMarketHistory(marketAddress: string): Promise<TxSummary[]> {
  const { marketSignatures, parsedSummaries } = await import("@/lib/solana");
  const known = cache.get(marketAddress) ?? new Map<string, TxSummary | null>();
  cache.set(marketAddress, known);
  const sigs = await marketSignatures(marketAddress);
  const fresh = sigs.filter((s) => !known.has(s.signature));
  for (const s of fresh) if (s.failed) known.set(s.signature, null);
  const toParse = fresh.filter((s) => !s.failed).map((s) => s.signature);
  if (toParse.length > 0) {
    const parsed = await parsedSummaries(toParse);
    for (const [sig, summary] of parsed) known.set(sig, summary);
  }
  const out: TxSummary[] = [];
  for (const v of known.values()) if (v) out.push(v);
  return out.sort((a, b) => (a.blockTime ?? Number.MAX_SAFE_INTEGER) - (b.blockTime ?? Number.MAX_SAFE_INTEGER));
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Remembers the last market this browser opened or visited for a room. */
export function rememberMarket(roomId: string, marketAddress: string): void {
  storage()?.setItem(ROOM_KEY(roomId), marketAddress);
}

/** The last market remembered for a room, or null. */
export function recallMarket(roomId: string): string | null {
  const v = storage()?.getItem(ROOM_KEY(roomId)) ?? null;
  return v && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v) ? v : null;
}

/** Forgets the room's market address. The burner key is kept. */
export function clearRoomMemory(roomId: string): void {
  storage()?.removeItem(ROOM_KEY(roomId));
}

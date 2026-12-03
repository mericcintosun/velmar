// Browser burner wallet for devnet play money. Client only: the secret key lives in this
// browser's localStorage and nowhere else. It is never logged, sent or rendered.

import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, type Connection } from "@solana/web3.js";
import { AIRDROP_LAMPORTS, MIN_SOL_LAMPORTS, MUSDC_DECIMALS, MUSDC_MINT, logStep } from "@/lib/config";
import { AppError } from "@/lib/errors";

const STORAGE_KEY = "velmar.burner.v1";

let cached: Keypair | null = null;
/** One airdrop attempt per page load, never a loop. */
let airdropTried = false;

function isSecretArray(v: unknown): v is number[] {
  return Array.isArray(v) && v.length === 64 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 255);
}

/** Loads this browser's burner keypair, creating and storing one on first use. */
export function loadBurner(): Keypair {
  if (cached) return cached;
  if (typeof window === "undefined" || !window.localStorage) {
    throw new AppError("not_configured", "The burner wallet only exists in a browser.");
  }
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isSecretArray(parsed)) {
        cached = Keypair.fromSecretKey(Uint8Array.from(parsed));
        return cached;
      }
    } catch {
      // Unreadable entry: replaced below.
    }
  }
  const kp = Keypair.generate();
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(kp.secretKey)));
  cached = kp;
  return kp;
}

export function burnerAddress(): string {
  return loadBurner().publicKey.toBase58();
}

/** Decodes the u64 amount of an SPL token account (offset 64, same in Token and Token-2022). */
function tokenAmount(data: Uint8Array): bigint {
  if (data.length < 72) return BigInt(0);
  return new DataView(data.buffer, data.byteOffset, data.byteLength).getBigUint64(64, true);
}

/** Balances of `owner` in several mints, read with one RPC call. Human units. Missing accounts read as 0. */
export async function tokenBalances(conn: Connection, owner: PublicKey, mints: { mint: PublicKey; decimals: number }[]): Promise<number[]> {
  const atas = mints.map((m) => getAssociatedTokenAddressSync(m.mint, owner, true));
  const infos = await conn.getMultipleAccountsInfo(atas);
  return infos.map((info, i) => (info ? Number(tokenAmount(info.data)) / 10 ** mints[i].decimals : 0));
}

export interface BurnerBalances {
  address: string;
  sol: number;
  usdc: number;
}

export async function readBurnerBalances(conn: Connection): Promise<BurnerBalances> {
  const kp = loadBurner();
  const [lamports, [usdc]] = await Promise.all([
    conn.getBalance(kp.publicKey),
    tokenBalances(conn, kp.publicKey, [{ mint: new PublicKey(MUSDC_MINT), decimals: MUSDC_DECIMALS }]),
  ]);
  return { address: kp.publicKey.toBase58(), sol: lamports / LAMPORTS_PER_SOL, usdc };
}

/**
 * Tops up SOL for fees with one requestAirdrop when the burner is below the minimum.
 * Returns whether the burner now has enough SOL. Never retries and never loops.
 */
export async function ensureSol(conn: Connection): Promise<{ ok: boolean; tried: boolean }> {
  const kp = loadBurner();
  const lamports = await conn.getBalance(kp.publicKey);
  if (lamports >= MIN_SOL_LAMPORTS) return { ok: true, tried: false };
  if (airdropTried) return { ok: false, tried: true };
  airdropTried = true;
  const t0 = Date.now();
  try {
    const sig = await conn.requestAirdrop(kp.publicKey, AIRDROP_LAMPORTS);
    const bh = await conn.getLatestBlockhash();
    await conn.confirmTransaction({ signature: sig, ...bh }, "confirmed");
    logStep("airdrop", { ok: true, ms: Date.now() - t0 });
    return { ok: true, tried: true };
  } catch {
    logStep("airdrop", { ok: false, ms: Date.now() - t0 });
    return { ok: false, tried: true };
  }
}

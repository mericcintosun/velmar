// Solana devnet reads. Real calls from the first commit:
//  - keyed path: Helius devnet RPC when NEXT_PUBLIC_HELIUS_API_KEY is set (hackathon perk),
//  - keyless path: Solana's public devnet RPC otherwise. Same functions, both paths.

import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";
import { PM_AMM_PROGRAM_ID } from "@/lib/pm-amm";

const HELIUS_KEY = process.env.NEXT_PUBLIC_HELIUS_API_KEY;
const VELMAR_PROGRAM_ID = process.env.NEXT_PUBLIC_PROGRAM_ID;

export function rpcEndpoint(): { url: string; label: string } {
  if (HELIUS_KEY) return { url: `https://devnet.helius-rpc.com/?api-key=${HELIUS_KEY}`, label: "Helius devnet RPC" };
  return { url: clusterApiUrl("devnet"), label: "public devnet RPC" };
}

let shared: Connection | null = null;
export function connection(): Connection {
  if (!shared) shared = new Connection(rpcEndpoint().url, "confirmed");
  return shared;
}

export const explorerUrl = (kind: "address" | "tx", id: string) => `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;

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

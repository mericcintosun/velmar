// Sends 0.05 devnet SOL from a funder keypair to each burner address, so the recorded demo
// needs no airdrop. Devnet only. The keypair file is read where it lies and never copied.
//
// Usage:
//   node scripts/demo-fund.mjs <funder-keypair.json> <burner address> [<burner address> ...] [--rpc <devnet url>]
// Get the funder's SOL from https://faucet.solana.com/ first (about 0.2 SOL covers both burners
// and fees). Each burner address is shown in the wallet panel of the room.

import { readFileSync } from "node:fs";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";

const AMOUNT_SOL = 0.05;
const DEFAULT_RPC = "https://api.devnet.solana.com";
const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrAYG";

function fail(msg) {
  console.error(`demo-fund: ${msg}`);
  process.exit(1);
}

const args = process.argv.slice(2);
let rpc = DEFAULT_RPC;
const rest = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--rpc") rpc = args[++i] ?? "";
  else rest.push(args[i]);
}
const [keypairPath, ...addresses] = rest;
if (!keypairPath || addresses.length === 0) {
  fail("usage: node scripts/demo-fund.mjs <funder-keypair.json> <burner address> [...] [--rpc <devnet url>]");
}

const lower = rpc.toLowerCase();
if (lower.includes("mainnet") || !lower.includes("devnet")) fail("refusing a non-devnet RPC URL.");

let funder;
try {
  const raw = JSON.parse(readFileSync(keypairPath, "utf8"));
  if (!Array.isArray(raw) || raw.length !== 64) throw new Error("not a 64-byte keypair array");
  funder = Keypair.fromSecretKey(Uint8Array.from(raw));
} catch (e) {
  // The file's contents are never printed.
  fail(`could not load the funder keypair (${e instanceof Error ? e.message : "unknown"}).`);
}

let targets;
try {
  targets = addresses.map((a) => new PublicKey(a));
} catch {
  fail("one of the burner addresses is not a valid Solana address.");
}

const conn = new Connection(rpc, "confirmed");
const genesis = await conn.getGenesisHash();
if (genesis !== DEVNET_GENESIS_HASH) fail("the RPC's genesis hash is not devnet's. Nothing was sent.");

const balance = await conn.getBalance(funder.publicKey);
const need = Math.round(AMOUNT_SOL * LAMPORTS_PER_SOL) * targets.length;
console.log(`demo-fund: funder ${funder.publicKey.toBase58()} holds ${(balance / LAMPORTS_PER_SOL).toFixed(3)} devnet SOL; sending ${AMOUNT_SOL} to ${targets.length} burners.`);
if (balance < need + 10_000 * targets.length) fail("the funder holds too little devnet SOL. Top it up at https://faucet.solana.com/ first.");

for (const to of targets) {
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: to, lamports: Math.round(AMOUNT_SOL * LAMPORTS_PER_SOL) }));
  try {
    const sig = await sendAndConfirmTransaction(conn, tx, [funder], { commitment: "confirmed" });
    console.log(`demo-fund: ${to.toBase58()} <- ${AMOUNT_SOL} SOL, signature ${sig}`);
    console.log(`  https://explorer.solana.com/tx/${sig}?cluster=devnet`);
  } catch (e) {
    // Not resent: check the address on the explorer before running again.
    console.error(`demo-fund: transfer to ${to.toBase58()} failed (${e instanceof Error ? e.message.split("\n")[0] : "unknown"}). Check the explorer before retrying.`);
  }
}

// npm run proof: runs three checks and writes what it actually ran into README.md.
//  (a) devnet: JSON-RPC getAccountInfo and getSignaturesForAddress for the pm-AMM program,
//      with measured latency. A program read proves the program is live on devnet; it does
//      not prove that Velmar created a market.
//  (b) tests: `node --experimental-strip-types --test tests/core.test.mjs` via child_process.
//  (c) lifecycle: a fresh in-memory keypair, one airdrop attempt, the PREDICT mUSDC faucet,
//      then @pm-amm/sdk (CJS build, loaded with createRequire): createMarket (360 s,
//      initialPriceBps 6200, 50 mUSDC), one 5 mUSDC NO swap, and a read of the account.
//      It does not resolve: resolveMarket is accepted only after the market's end.
//      The keypair's secret is never printed or written. Capped at 60 s overall.
// Each block is rewritten between <!-- PROOF:BEGIN name --> and <!-- PROOF:END name -->.
// On failure the block says "Not run in this build: <reason>". Always exits 0.
// This script is the one place outside lib/adapter/pm-amm-client.ts that loads @pm-amm/sdk.

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readmePath = join(root, "README.md");

// Same rule as lib/config.ts: Helius devnet when NEXT_PUBLIC_HELIUS_API_KEY is set (the public
// devnet airdrop answers 410), else the public devnet RPC. Only RPC_LABEL is ever printed, never the key.
const HELIUS_KEY = process.env.NEXT_PUBLIC_HELIUS_API_KEY ?? "";
const RPC = HELIUS_KEY ? `https://devnet.helius-rpc.com/?api-key=${HELIUS_KEY}` : "https://api.devnet.solana.com";
const RPC_LABEL = HELIUS_KEY ? "Helius devnet RPC" : "https://api.devnet.solana.com";
const redact = (s) => (HELIUS_KEY ? s.split(HELIUS_KEY).join("<key>") : s);
const PROGRAM = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
const TIMEOUT_MS = 10_000;
const RETRIES = 1;
const TEST_TIMEOUT_MS = 60_000;

const stamp = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

async function rpc(method, params) {
  let last = null;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    const t0 = performance.now();
    try {
      const res = await fetch(RPC, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const ms = Math.round(performance.now() - t0);
      if (res.status >= 500 && attempt < RETRIES) {
        last = new Error(`HTTP ${res.status}`);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      if (body.error) throw new Error(`RPC error ${body.error.code}`);
      return { result: body.result, ms };
    } catch (e) {
      last = e;
    }
  }
  throw last ?? new Error("no answer");
}

async function devnetBlock() {
  try {
    const info = await rpc("getAccountInfo", [PROGRAM, { encoding: "base64", commitment: "confirmed" }]);
    const sigs = await rpc("getSignaturesForAddress", [PROGRAM, { limit: 5, commitment: "confirmed" }]);
    const acct = info.result?.value;
    if (!acct) return `Not run in this build: the pm-AMM program account was not found on devnet (${stamp()}).`;
    const list = Array.isArray(sigs.result) ? sigs.result : [];
    const newest = list[0];
    const lines = [
      `Checked ${stamp()} against ${RPC_LABEL} by \`npm run proof\`.`,
      "",
      `- \`getAccountInfo\` ${PROGRAM}: executable ${acct.executable}, owner ${acct.owner}, ${info.ms} ms.`,
      `- \`getSignaturesForAddress\` (limit 5): ${list.length} signatures, ${sigs.ms} ms${newest ? `, newest ${newest.signature.slice(0, 16)}... in slot ${newest.slot}` : ""}.`,
      "",
      "This shows the pm-AMM program is live on devnet. It does not show that a Velmar market was created; that is the manual two-browser check in HANDOFF.md.",
    ];
    return lines.join("\n");
  } catch (e) {
    return `Not run in this build: devnet RPC did not answer (${e instanceof Error ? redact(e.message) : "unknown"}, ${stamp()}).`;
  }
}

function testsBlock() {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "tests/core.test.mjs"], {
    cwd: root,
    encoding: "utf8",
    timeout: TEST_TIMEOUT_MS,
  });
  if (r.error) return `Not run in this build: ${r.error.message} (${stamp()}).`;
  const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  const num = (label) => {
    const m = out.match(new RegExp(`^# ${label} (\\d+)`, "m"));
    return m ? Number(m[1]) : null;
  };
  const tests = num("tests");
  const pass = num("pass");
  const fail = num("fail");
  if (tests === null) return `Not run in this build: the test runner printed no summary (exit ${r.status}, Node ${process.version}, ${stamp()}).`;
  return [
    `Ran ${stamp()} with Node ${process.version} by \`npm run proof\`: \`node --experimental-strip-types --test tests/core.test.mjs\`.`,
    "",
    `- ${tests} tests, ${pass ?? 0} passed, ${fail ?? 0} failed, exit code ${r.status}, ${Date.now() - t0} ms.`,
  ].join("\n");
}

// ---- (c) lifecycle ----

const MUSDC_MINT = "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";
const PREDICT_FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";
const LIFECYCLE_CAP_MS = 60_000;
const MARKET_SECONDS = 360;
const INITIAL_PRICE_BPS = 6200;
const LIQUIDITY_USDC = 50;
const SWAP_MICRO = 5_000_000; // 5 mUSDC
const SWAP_MIN_OUT_MICRO = 4_750_000; // a NO buy at ~38% returns ~12.9 NO; 4.75 is a loose floor

/** Short, our own words around a provider message's first line. Never includes key material. */
const why = (e) => (e instanceof Error ? redact(e.message.split("\n")[0]).slice(0, 140) : "unknown error");

async function lifecycleSteps(progress) {
  const require = createRequire(import.meta.url);
  // One copy of each package through require, so PublicKey checks match inside the SDK.
  // bigint-buffer (pulled in by @solana/spl-token) prints a console.warn when its optional
  // native addon was not compiled at install time (no node-gyp toolchain on this machine). Its
  // pure JS path gives the same results, so the note is recorded in the block, not on stderr.
  const warn = console.warn;
  console.warn = (...args) => {
    if (typeof args[0] === "string" && args[0].startsWith("bigint: Failed to load bindings")) {
      progress.bigintPureJs = true;
      return;
    }
    warn(...args);
  };
  let web3, anchor, sdk;
  try {
    web3 = require("@solana/web3.js");
    anchor = require("@anchor-lang/core");
    sdk = require("@pm-amm/sdk");
  } finally {
    console.warn = warn;
  }
  const { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, VersionedTransaction } = web3;

  const conn = new Connection(RPC, "confirmed");
  const kp = Keypair.generate();
  progress.wallet = kp.publicKey.toBase58();
  const mint = new PublicKey(MUSDC_MINT);

  // One airdrop attempt.
  try {
    const sig = await conn.requestAirdrop(kp.publicKey, Math.round(0.5 * LAMPORTS_PER_SOL));
    const bh = await conn.getLatestBlockhash();
    await conn.confirmTransaction({ signature: sig, ...bh }, "confirmed");
    progress.airdrop = sig;
  } catch (e) {
    throw new Error(`the devnet airdrop was refused (${why(e)}), so the fresh keypair has no SOL for fees`);
  }

  // PREDICT faucet: one request.
  const res = await fetch(PREDICT_FAUCET_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: progress.wallet, address: progress.wallet }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  progress.faucetStatus = res.status;
  if (!res.ok) throw new Error(`the PREDICT faucet answered HTTP ${res.status}`);

  const usdcBalance = async () => {
    const r = await conn.getParsedTokenAccountsByOwner(kp.publicKey, { mint });
    return r.value.reduce((s, a) => s + Number(a.account.data.parsed?.info?.tokenAmount?.uiAmount ?? 0), 0);
  };
  let usdc = 0;
  for (let i = 0; i < 6; i++) {
    usdc = await usdcBalance();
    if (usdc >= LIQUIDITY_USDC + SWAP_MICRO / 1e6) break;
    await new Promise((r) => setTimeout(r, 2_000));
  }
  progress.usdc = usdc;
  if (usdc < LIQUIDITY_USDC + SWAP_MICRO / 1e6) {
    throw new Error(`the faucet left ${usdc} mUSDC on the keypair; the run needs ${LIQUIDITY_USDC + SWAP_MICRO / 1e6}`);
  }

  const sign = (tx) => {
    if (tx instanceof VersionedTransaction) tx.sign([kp]);
    else tx.partialSign(kp);
    return tx;
  };
  const wallet = {
    publicKey: kp.publicKey,
    payer: kp,
    signTransaction: async (tx) => sign(tx),
    signAllTransactions: async (txs) => txs.map(sign),
  };
  const provider = new anchor.AnchorProvider(conn, wallet, { commitment: "confirmed", preflightCommitment: "confirmed" });
  const client = sdk.PmAmmClient.fromProvider(provider, new PublicKey(PROGRAM), mint);

  const created = await client.send.createMarket({
    name: "Velmar proof",
    durationSecs: MARKET_SECONDS,
    initialPriceBps: INITIAL_PRICE_BPS,
    depositUsdc: LIQUIDITY_USDC,
    collateralMint: mint,
  });
  progress.market = created.marketPda;
  progress.createSig = created.signature;

  const market = new PublicKey(created.marketPda);
  progress.swapSig = await client.send.swap(market, "usdcToNo", SWAP_MICRO, SWAP_MIN_OUT_MICRO);

  const acc = await client.fetchMarket(market);
  if (!acc) throw new Error("the market account was not found right after it was created");
  progress.readBps = acc.initialPriceBps;
  progress.startTs = Number(acc.startTs.toString());
  progress.endTs = Number(acc.endTs.toString());
  progress.resolved = Boolean(acc.resolved);
}

async function lifecycleBlock() {
  const t0 = performance.now();
  const progress = {};
  let timer;
  const cap = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ capped: true }), LIFECYCLE_CAP_MS);
    timer.unref?.();
  });
  const outcome = await Promise.race([lifecycleSteps(progress).then(() => ({ ok: true }), (e) => ({ ok: false, reason: why(e) })), cap]);
  clearTimeout(timer);
  const ms = Math.round(performance.now() - t0);

  const done = [];
  if (progress.market) done.push(`- \`createMarket\` (${MARKET_SECONDS} s, initialPriceBps ${INITIAL_PRICE_BPS}, ${LIQUIDITY_USDC} mUSDC): market ${progress.market}, signature ${progress.createSig}.`);
  if (progress.swapSig) done.push(`- \`swap\` usdcToNo, 5 mUSDC: signature ${progress.swapSig}.`);

  const bigintNote = progress.bigintPureJs
    ? ["", "Note: bigint-buffer's optional native addon was not compiled on this machine, so its pure JS path was used; results are the same."]
    : [];

  if (!outcome.ok) {
    const reason = outcome.capped ? `the run passed the ${LIFECYCLE_CAP_MS / 1000} s cap` : outcome.reason;
    return [
      `Not run in this build: ${reason} (${stamp()}, ${ms} ms, RPC: ${RPC_LABEL}).`,
      ...(done.length ? ["", "Steps that did complete before it stopped:", "", ...done] : []),
      ...bigintNote,
    ].join("\n");
  }
  return [
    `Ran ${stamp()} against ${RPC_LABEL} by \`npm run proof\`, with a fresh in-memory keypair ${progress.wallet} (its secret is never printed).`,
    "",
    `- Funding: devnet airdrop ${progress.airdrop.slice(0, 16)}..., PREDICT faucet HTTP ${progress.faucetStatus}, ${progress.usdc} mUSDC on the keypair.`,
    ...done,
    `- \`fetchMarket\`: initialPriceBps read back ${progress.readBps}, startTs ${progress.startTs}, endTs ${progress.endTs} (${progress.endTs - progress.startTs} s), resolved ${progress.resolved}.`,
    `- Measured: ${ms} ms for the whole block.`,
    "",
    "Not resolved here: `resolveMarket` is authority-only and accepted only after the market's end, so this block does not wait the 360 s. The browser flow (creator tab settles at the end, winner claims) is the manual check in HANDOFF.md.",
    ...bigintNote,
  ].join("\n");
}

function replaceBlock(text, name, body) {
  const begin = `<!-- PROOF:BEGIN ${name} -->`;
  const end = `<!-- PROOF:END ${name} -->`;
  const i = text.indexOf(begin);
  const j = text.indexOf(end);
  if (i === -1 || j === -1 || j < i) return text;
  return `${text.slice(0, i + begin.length)}\n${body}\n${text.slice(j)}`;
}

const devnet = await devnetBlock();
const tests = testsBlock();
let lifecycle;
try {
  lifecycle = await lifecycleBlock();
} catch (e) {
  lifecycle = `Not run in this build: ${why(e)} (${stamp()}).`;
}
try {
  let readme = readFileSync(readmePath, "utf8");
  readme = replaceBlock(readme, "devnet", devnet);
  readme = replaceBlock(readme, "tests", tests);
  readme = replaceBlock(readme, "lifecycle", lifecycle);
  writeFileSync(readmePath, readme);
  console.log("proof: README.md updated (devnet, tests and lifecycle blocks)");
} catch (e) {
  console.log(`proof: README.md not updated (${e instanceof Error ? e.message : "unknown"})`);
}
process.exit(0);

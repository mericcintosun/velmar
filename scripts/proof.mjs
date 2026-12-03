// npm run proof: runs three checks and writes what it actually ran into README.md.
//  (a) devnet: JSON-RPC getAccountInfo and getSignaturesForAddress for the pm-AMM program,
//      with measured latency. A program read proves the program is live on devnet; it does
//      not prove that Velmar created a market.
//  (b) tests: `node --experimental-strip-types --test tests/core.test.mjs` via child_process.
//  (c) lifecycle: a fresh in-memory keypair, funded with 0.1 devnet SOL from the keypair file
//      named by PROOF_FUNDER_KEYPAIR (local only, devnet genesis hash checked before any send),
//      or, when that variable is unset, by one airdrop attempt. Then the PREDICT mUSDC faucet
//      and @pm-amm/sdk (CJS build, loaded with createRequire): createMarket (310 s, the program
//      minimum is 300; initialPriceBps 6200, 50 mUSDC), one 5 mUSDC NO swap, a wait until the
//      market's end plus 10 s on the devnet clock, resolveMarket "no", a read of `resolved` and
//      the raw `winningSide`, and claimWinnings. Capped at 480 s overall.
//      No transaction with an unknown result is ever sent again: the account is read instead.
//      Neither the fresh keypair's secret nor the funder file's path or contents are printed.
// Each block is rewritten between <!-- PROOF:BEGIN name --> and <!-- PROOF:END name -->.
// The lifecycle block is rewritten after every completed step, so a killed run keeps the
// signatures it earned and names the step it stopped at. Only a run that reaches claim rewrites
// the README `market` block, the README Addresses row "Velmar demo market (devnet)" (the market
// address and its explorer link), the SUBMISSION `devnetproof` block and lib/data/devnet-proof.json;
// any other run leaves an earlier complete record untouched.
// On failure the block says "Not run in this build: <reason>". Always exits 0.
// This script is the one place outside lib/adapter/pm-amm-client.ts that loads @pm-amm/sdk.

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readmePath = join(root, "README.md");
const submissionPath = join(root, "SUBMISSION.md");
const proofJsonPath = join(root, "lib", "data", "devnet-proof.json");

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

// Local proof runs only, devnet only. Never read a default wallet path when this is unset.
const FUNDER_ENV = "PROOF_FUNDER_KEYPAIR";
const FUNDER_PATH = (process.env.PROOF_FUNDER_KEYPAIR ?? "").trim();
const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrAYG";

const stamp = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
const txLink = (sig) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const addressLink = (a) => `https://explorer.solana.com/address/${a}?cluster=devnet`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
      "This shows the pm-AMM program is live on devnet. It does not show that a Velmar market was created; that is the lifecycle block below and the manual two-browser check in HANDOFF.md.",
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
const LIFECYCLE_CAP_MS = 480_000;
const MARKET_SECONDS = 310; // the program minimum is 300
const END_MARGIN_S = 10;
const CHAIN_CLOCK_WAIT_MS = 60_000;
const FUND_SOL = 0.1;
const INITIAL_PRICE_BPS = 6200;
const LIQUIDITY_USDC = 50;
const SWAP_MICRO = 5_000_000; // 5 mUSDC
const SWAP_MIN_OUT_MICRO = 4_750_000; // a NO buy at ~38% returns ~12.9 NO; 4.75 is a loose floor

const PROOF_LABEL =
  "This is a script-run proof market, not a GitHub milestone room: the script chose the NO outcome. It does not show the browser flow or real users.";

/** Short, our own words around a provider message's first line. Never includes key material. */
const why = (e) => (e instanceof Error ? redact(e.message.split("\n")[0]).slice(0, 140) : "unknown error");

/**
 * Loads the funder keypair from the file named by PROOF_FUNDER_KEYPAIR, as scripts/demo-fund.mjs
 * does (a 64 byte array). Errors never echo the path or the file's contents.
 */
function loadFunder(Keypair) {
  let text;
  try {
    text = readFileSync(FUNDER_PATH, "utf8");
  } catch (e) {
    const code = e && typeof e === "object" && "code" in e && typeof e.code === "string" ? e.code : "read error";
    throw new Error(`the file named by ${FUNDER_ENV} could not be read (${code})`);
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(`the file named by ${FUNDER_ENV} is not JSON`);
  }
  if (!Array.isArray(raw) || raw.length !== 64 || !raw.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    throw new Error(`the file named by ${FUNDER_ENV} is not a 64 byte keypair array`);
  }
  try {
    return Keypair.fromSecretKey(Uint8Array.from(raw));
  } catch {
    throw new Error(`the file named by ${FUNDER_ENV} does not hold a valid keypair`);
  }
}

/** The README Addresses row a complete run fills with the proof market's address. */
const MARKET_ROW = /^\| Velmar demo market \(devnet\) \|.*$/m;

function replaceBlock(text, name, body) {
  const begin = `<!-- PROOF:BEGIN ${name} -->`;
  const end = `<!-- PROOF:END ${name} -->`;
  const i = text.indexOf(begin);
  const j = text.indexOf(end);
  if (i === -1 || j === -1 || j < i) return text;
  return `${text.slice(0, i + begin.length)}\n${body}\n${text.slice(j)}`;
}

function rewriteFile(path, blocks) {
  let text = readFileSync(path, "utf8");
  for (const [name, body] of blocks) text = replaceBlock(text, name, body);
  writeFileSync(path, text);
}

/** The lines for every step that has completed so far. */
function stepLines(p) {
  const lines = [];
  if (p.fundSig || p.fundUnknown) {
    const how = p.funded === "funder" ? `${FUND_SOL} SOL from the funder keypair named by ${FUNDER_ENV}` : "devnet airdrop";
    lines.push(
      p.fundSig
        ? `- Funding: ${how}, signature ${txLink(p.fundSig)}${p.fundUnknown ? ` (confirmation not seen; the keypair then read ${p.fundBalance} lamports)` : ""}.`
        : `- Funding: ${how}; the send's result was unknown and was not resent; the keypair then read ${p.fundBalance} lamports.`
    );
  }
  if (p.faucetStatus !== undefined) lines.push(`- PREDICT faucet HTTP ${p.faucetStatus}${p.usdc !== undefined ? `, ${p.usdc} mUSDC on the keypair` : ""}.`);
  if (p.market) {
    lines.push(
      `- \`createMarket\` (${MARKET_SECONDS} s, initialPriceBps ${INITIAL_PRICE_BPS}, ${LIQUIDITY_USDC} mUSDC): market ${addressLink(p.market)}, signature ${txLink(p.createSig)}.`
    );
  }
  if (p.swapSig) lines.push(`- \`swap\` usdcToNo, 5 mUSDC: signature ${txLink(p.swapSig)}.`);
  if (p.endTs !== undefined) {
    lines.push(`- \`fetchMarket\`: initialPriceBps read back ${p.readBps}, startTs ${p.startTs}, endTs ${p.endTs} (${p.endTs - p.startTs} s).`);
  }
  if (p.chainTs !== undefined) lines.push(`- Waited for the market end: devnet block time ${p.chainTs}, endTs ${p.endTs}.`);
  if (p.resolveSig) lines.push(`- \`resolveMarket\` "no": signature ${txLink(p.resolveSig)}.`);
  else if (p.resolveUnknown) lines.push("- `resolveMarket` \"no\": the send's result was unknown and it was not resent; the account read below decides.");
  if (p.resolvedRead !== undefined) {
    lines.push(
      `- Account after resolve: resolved ${p.resolvedRead}, winningSide ${p.winningSideRaw} (raw u8; \`sideFrom\` in lib/adapter/pm-amm-client.ts reads 1 as YES and 2 as NO).`
    );
  }
  if (p.claimSig) lines.push(`- \`claimWinnings\`: signature ${txLink(p.claimSig)}.`);
  return lines;
}

function bigintNote(p) {
  return p.bigintPureJs
    ? ["", "Note: bigint-buffer's optional native addon was not compiled on this machine, so its pure JS path was used; results are the same."]
    : [];
}

function walletLine(p) {
  return p.wallet ? `Fresh in-memory keypair ${p.wallet} (its secret is never printed).` : null;
}

/** Written after each completed step, so a killed run still keeps what it earned. */
function partialBody(p) {
  return [
    `Partial run against ${RPC_LABEL} by \`npm run proof\`, written ${stamp()} after the step "${p.last}". If this line is still here, the run stopped before "${p.next}" finished.`,
    ...(walletLine(p) ? ["", walletLine(p)] : []),
    "",
    ...stepLines(p),
    "",
    PROOF_LABEL,
    ...bigintNote(p),
  ].join("\n");
}

function writePartial(p) {
  if (p.stopped) return;
  try {
    rewriteFile(readmePath, [["lifecycle", partialBody(p)]]);
  } catch {
    // The final write below tries again; a partial write is best effort.
  }
}

/** Marks a step as done, names the next one and rewrites the lifecycle block. */
function mark(p, done, next) {
  p.last = done;
  p.next = next;
  writePartial(p);
}

function stopIfCapped(p) {
  if (p.stopped) throw new Error(`the run passed the ${LIFECYCLE_CAP_MS / 1000} s cap`);
}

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
  const { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, VersionedTransaction } = web3;

  const conn = new Connection(RPC, "confirmed");
  const kp = Keypair.generate();
  progress.wallet = kp.publicKey.toBase58();
  progress.next = "funding";
  const mint = new PublicKey(MUSDC_MINT);

  if (FUNDER_PATH) {
    // Funded path: a devnet keypair the human supplied. Nothing is sent before the genesis check.
    progress.funded = "funder";
    const funder = loadFunder(Keypair);
    const genesis = await conn.getGenesisHash();
    if (genesis !== DEVNET_GENESIS_HASH) throw new Error("the RPC's genesis hash is not devnet's, so nothing was sent");
    const lamports = Math.round(FUND_SOL * LAMPORTS_PER_SOL);
    const funderBalance = await conn.getBalance(funder.publicKey, "confirmed");
    if (funderBalance < lamports + 10_000) {
      throw new Error(`the funder keypair named by ${FUNDER_ENV} holds less than ${FUND_SOL} devnet SOL plus fees; top it up at https://faucet.solana.com/`);
    }
    stopIfCapped(progress);
    const bh = await conn.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: funder.publicKey, blockhash: bh.blockhash, lastValidBlockHeight: bh.lastValidBlockHeight }).add(
      SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: kp.publicKey, lamports })
    );
    tx.sign(funder);
    try {
      progress.fundSig = await conn.sendRawTransaction(tx.serialize());
      await conn.confirmTransaction({ signature: progress.fundSig, ...bh }, "confirmed");
    } catch (e) {
      // Unknown result: never resend. Read the fresh keypair's balance instead.
      progress.fundUnknown = true;
      progress.fundBalance = await conn.getBalance(kp.publicKey, "confirmed");
      if (!(progress.fundBalance > 0)) {
        throw new Error(`the ${FUND_SOL} SOL transfer from the funder did not land (${why(e)}); it was not resent`);
      }
    }
  } else {
    // One airdrop attempt.
    progress.funded = "airdrop";
    try {
      const sig = await conn.requestAirdrop(kp.publicKey, Math.round(0.5 * LAMPORTS_PER_SOL));
      const bh = await conn.getLatestBlockhash();
      await conn.confirmTransaction({ signature: sig, ...bh }, "confirmed");
      progress.fundSig = sig;
    } catch (e) {
      throw new Error(
        `the devnet airdrop was refused (${why(e)}), so the fresh keypair has no SOL for fees; set ${FUNDER_ENV} to a devnet keypair file holding at least 0.2 SOL`
      );
    }
  }
  mark(progress, "funding", "PREDICT faucet");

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
    await sleep(2_000);
  }
  progress.usdc = usdc;
  if (usdc < LIQUIDITY_USDC + SWAP_MICRO / 1e6) {
    throw new Error(`the faucet left ${usdc} mUSDC on the keypair; the run needs ${LIQUIDITY_USDC + SWAP_MICRO / 1e6}`);
  }
  mark(progress, "PREDICT faucet", "createMarket");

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

  stopIfCapped(progress);
  const created = await client.send.createMarket({
    name: "Velmar proof",
    durationSecs: MARKET_SECONDS,
    initialPriceBps: INITIAL_PRICE_BPS,
    depositUsdc: LIQUIDITY_USDC,
    collateralMint: mint,
  });
  progress.market = created.marketPda;
  progress.createSig = created.signature;
  mark(progress, "createMarket", "swap");

  const market = new PublicKey(created.marketPda);
  stopIfCapped(progress);
  progress.swapSig = await client.send.swap(market, "usdcToNo", SWAP_MICRO, SWAP_MIN_OUT_MICRO);
  mark(progress, "swap", "wait for the market end");

  const acc = await client.fetchMarket(market);
  if (!acc) throw new Error("the market account was not found right after it was created");
  progress.readBps = acc.initialPriceBps;
  progress.startTs = Number(acc.startTs.toString());
  progress.endTs = Number(acc.endTs.toString());

  // resolveMarket is accepted only after the market's end: wait on the wall clock, then on the
  // devnet clock, which can lag it.
  const msLeft = (progress.endTs + END_MARGIN_S) * 1000 - Date.now();
  if (msLeft > 0) await sleep(msLeft);
  const clockDeadline = Date.now() + CHAIN_CLOCK_WAIT_MS;
  for (;;) {
    stopIfCapped(progress);
    let t = null;
    try {
      t = await conn.getBlockTime(await conn.getSlot("confirmed"));
    } catch {
      t = null;
    }
    if (t !== null && t > progress.endTs) {
      progress.chainTs = t;
      break;
    }
    if (Date.now() > clockDeadline) throw new Error(`the devnet clock did not pass the market's end within ${CHAIN_CLOCK_WAIT_MS / 1000} s of the wait`);
    await sleep(3_000);
  }
  mark(progress, "wait for the market end", "resolveMarket");

  stopIfCapped(progress);
  try {
    progress.resolveSig = await client.send.resolveMarket(market, "no");
  } catch (e) {
    // Unknown result: never resend. The account read below decides whether to go on.
    progress.resolveUnknown = true;
    progress.resolveError = why(e);
  }
  const after = await client.fetchMarket(market);
  if (!after) throw new Error("the market account could not be read after resolveMarket");
  progress.resolvedRead = Boolean(after.resolved);
  progress.winningSideRaw = after.winningSide;
  if (!progress.resolvedRead) {
    throw new Error(`resolveMarket did not settle the market (${progress.resolveError ?? "the account reads unresolved"}); it was not resent`);
  }
  mark(progress, "resolveMarket", "claimWinnings");

  stopIfCapped(progress);
  try {
    progress.claimSig = await client.send.claimWinnings(market);
  } catch (e) {
    throw new Error(`claimWinnings did not confirm (${why(e)}); it was not resent, check the keypair on the explorer`);
  }
  progress.ranAt = stamp();
  progress.last = "claimWinnings";
  progress.next = null;
}

function lifecycleBody(progress, outcome, ms) {
  const lines = stepLines(progress);
  if (!outcome.ok) {
    const reason = outcome.capped ? `the run passed the ${LIFECYCLE_CAP_MS / 1000} s cap` : outcome.reason;
    const at = progress.next ? ` Stopped at the step "${progress.next}".` : "";
    return [
      `Not run in this build: ${reason} (${stamp()}, ${ms} ms, RPC: ${RPC_LABEL}).${at}`,
      ...(lines.length
        ? ["", ...(walletLine(progress) ? [walletLine(progress), ""] : []), "Steps that did complete before it stopped:", "", ...lines, "", PROOF_LABEL]
        : []),
      ...bigintNote(progress),
    ].join("\n");
  }
  return [
    `Ran ${stamp()} against ${RPC_LABEL} by \`npm run proof\`: create, swap, resolve and claim on devnet. ${walletLine(progress)}`,
    "",
    ...lines,
    `- Measured: ${ms} ms for the whole block.`,
    "",
    PROOF_LABEL,
    ...bigintNote(progress),
  ].join("\n");
}

async function lifecycleBlock(progress) {
  const t0 = performance.now();
  let timer;
  // Not unref'd: the cap must keep its place while the run waits for the market's end.
  const cap = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ capped: true }), LIFECYCLE_CAP_MS);
  });
  const outcome = await Promise.race([lifecycleSteps(progress).then(() => ({ ok: true }), (e) => ({ ok: false, reason: why(e) })), cap]);
  clearTimeout(timer);
  // Anything still running after the cap stops before its next send and writes nothing more.
  progress.stopped = true;
  return { body: lifecycleBody(progress, outcome, Math.round(performance.now() - t0)), ok: outcome.ok === true };
}

/** A full record only: all four signatures were read from the SDK's answers in this run. */
function isComplete(p) {
  return [p.market, p.createSig, p.swapSig, p.resolveSig, p.claimSig].every((v) => typeof v === "string" && v.length > 0);
}

function marketBody(p) {
  return [
    `Velmar market (devnet), recorded ${p.ranAt} by \`npm run proof\`: ${addressLink(p.market)}`,
    "",
    `- Create: ${txLink(p.createSig)}`,
    `- Swap (buy NO, 5 mUSDC): ${txLink(p.swapSig)}`,
    `- Resolve (NO): ${txLink(p.resolveSig)}`,
    `- Claim: ${txLink(p.claimSig)}`,
    "",
    PROOF_LABEL,
  ].join("\n");
}

function devnetProofBody(p) {
  return `Devnet proof: pm-AMM market ${addressLink(p.market)}, recorded ${p.ranAt} by npm run proof. Create ${txLink(p.createSig)}, swap (buy NO) ${txLink(p.swapSig)}, resolve (NO) ${txLink(p.resolveSig)}, claim ${txLink(p.claimSig)}. ${PROOF_LABEL}`;
}

function writeProofJson(p) {
  let liveRoomPath = null;
  try {
    const old = JSON.parse(readFileSync(proofJsonPath, "utf8"));
    // Written back unchanged: only a human sets it, after a real two-browser run.
    if (old && typeof old.liveRoomPath === "string") liveRoomPath = old.liveRoomPath;
  } catch {
    liveRoomPath = null;
  }
  const record = {
    market: p.market,
    createSig: p.createSig,
    swapSig: p.swapSig,
    resolveSig: p.resolveSig,
    claimSig: p.claimSig,
    ranAt: p.ranAt,
    liveRoomPath,
  };
  writeFileSync(proofJsonPath, `${JSON.stringify(record)}\n`);
}

const devnet = await devnetBlock();
const tests = testsBlock();
const progress = {};
let lifecycle;
let complete = false;
try {
  const r = await lifecycleBlock(progress);
  lifecycle = r.body;
  complete = r.ok && isComplete(progress);
} catch (e) {
  progress.stopped = true;
  lifecycle = `Not run in this build: ${why(e)} (${stamp()}).`;
}
try {
  const blocks = [
    ["devnet", devnet],
    ["tests", tests],
    ["lifecycle", lifecycle],
  ];
  if (complete) blocks.push(["market", marketBody(progress)]);
  rewriteFile(readmePath, blocks);
  console.log(`proof: README.md updated (devnet, tests, lifecycle${complete ? " and market" : ""} blocks)`);
  if (complete) {
    // Only a complete run fills the Addresses row; any other run leaves it as it was.
    const text = readFileSync(readmePath, "utf8");
    const row = `| Velmar demo market (devnet) | \`${progress.market}\` (script-run proof market) | [explorer](${addressLink(progress.market)}) |`;
    if (MARKET_ROW.test(text)) {
      writeFileSync(readmePath, text.replace(MARKET_ROW, () => row));
      console.log("proof: README.md Addresses row for the demo market filled");
    } else {
      console.log("proof: README.md Addresses row for the demo market not found, left as it was");
    }
  }
} catch (e) {
  console.log(`proof: README.md not updated (${e instanceof Error ? e.message : "unknown"})`);
}
if (complete) {
  try {
    rewriteFile(submissionPath, [["devnetproof", devnetProofBody(progress)]]);
    console.log("proof: SUBMISSION.md devnetproof block updated");
  } catch (e) {
    console.log(`proof: SUBMISSION.md not updated (${e instanceof Error ? e.message : "unknown"})`);
  }
  try {
    writeProofJson(progress);
    console.log("proof: lib/data/devnet-proof.json updated");
  } catch (e) {
    console.log(`proof: lib/data/devnet-proof.json not updated (${e instanceof Error ? e.message : "unknown"})`);
  }
} else {
  console.log("proof: no full lifecycle in this run; the market, devnetproof and JSON records were left as they were");
}
process.exit(0);

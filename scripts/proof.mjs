// npm run proof: runs two checks and writes what it actually ran into README.md.
//  (a) devnet: JSON-RPC getAccountInfo and getSignaturesForAddress for the pm-AMM program,
//      with measured latency. A program read proves the program is live on devnet; it does
//      not prove that Velmar created a market.
//  (b) tests: `node --experimental-strip-types --test tests/core.test.mjs` via child_process.
// Each block is rewritten between <!-- PROOF:BEGIN name --> and <!-- PROOF:END name -->.
// On failure the block says "Not run in this build: <reason>". Always exits 0.

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readmePath = join(root, "README.md");

const RPC = "https://api.devnet.solana.com";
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
      `Checked ${stamp()} against ${RPC} by \`npm run proof\`.`,
      "",
      `- \`getAccountInfo\` ${PROGRAM}: executable ${acct.executable}, owner ${acct.owner}, ${info.ms} ms.`,
      `- \`getSignaturesForAddress\` (limit 5): ${list.length} signatures, ${sigs.ms} ms${newest ? `, newest ${newest.signature.slice(0, 16)}... in slot ${newest.slot}` : ""}.`,
      "",
      "This shows the pm-AMM program is live on devnet. It does not show that a Velmar market was created; that is the manual two-browser check in HANDOFF.md.",
    ];
    return lines.join("\n");
  } catch (e) {
    return `Not run in this build: devnet RPC did not answer (${e instanceof Error ? e.message : "unknown"}, ${stamp()}).`;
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
try {
  let readme = readFileSync(readmePath, "utf8");
  readme = replaceBlock(readme, "devnet", devnet);
  readme = replaceBlock(readme, "tests", tests);
  writeFileSync(readmePath, readme);
  console.log("proof: README.md updated (devnet and tests blocks)");
} catch (e) {
  console.log(`proof: README.md not updated (${e instanceof Error ? e.message : "unknown"})`);
}
process.exit(0);

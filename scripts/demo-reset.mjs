// npm run demo:reset  (= npm run seed && node scripts/demo-reset.mjs)
// Puts the demo back where a rehearsal starts and says plainly what it does not reset.
// Writes nothing itself: `npm run seed` has already rewritten fixtures/seed.json.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const seedPath = join(root, "fixtures", "seed.json");

let rooms = [];
try {
  const parsed = JSON.parse(readFileSync(seedPath, "utf8"));
  rooms = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.rooms) ? parsed.rooms : [];
} catch (e) {
  console.error(`demo:reset: could not read fixtures/seed.json (${e instanceof Error ? e.message : "unknown"}). Run npm run seed first.`);
  process.exit(1);
}
if (rooms.length === 0) {
  console.error("demo:reset: fixtures/seed.json has no rooms. The seed walkthrough would show empty pages.");
  process.exit(1);
}

const trading = rooms.filter((r) => r && r.status === "trading").length;
const lines = [
  `demo:reset: fixtures/seed.json has ${rooms.length} seed rooms (${trading} trading).`,
  "",
  "Reset:",
  "- Seed rooms: rebuilt from lib/data/seed.ts. Their trades, simulated issue closes and simulated",
  "  milestone close live in the browser tab only, so a reload of the page resets them.",
  "",
  "Not reset, on purpose:",
  "- Devnet markets. A pm-AMM market cannot be deleted. Each live rehearsal opens a new market on",
  "  the milestone's current state, and a room only shows the market in its ?m= link, so old",
  "  markets do not change what is on screen. This step is a no-op for the chain.",
  "- The burner keys in each browser's localStorage (kept, so funded burners stay funded).",
  "- The last market remembered per room in localStorage. Press 'Forget it' on the room page",
  "  to drop it; it is only ever offered as a link, never an automatic redirect.",
  "- GitHub. After a finished live rehearsal, reopen the milestone and the issues you closed",
  "  by hand on github.com before the next run.",
  "",
  "Before recording: fund both burners with node scripts/demo-fund.mjs, open the room in each",
  "browser once so the mUSDC faucet runs, and check the creator holds at least 50 mUSDC.",
];
console.log(lines.join("\n"));

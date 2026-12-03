// Writes fixtures/seed.json from lib/data/seed.ts. Deterministic: the same input
// always yields the same bytes (no wall clock, no random values).
// Run with: npm run seed (node --experimental-strip-types, Node 22.6 or newer).

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FEATURED_ROOM_ID, SEED_NOW, rooms } from "../lib/data/seed.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "fixtures");
const outFile = join(outDir, "seed.json");

const payload = { seedNow: SEED_NOW, featuredRoomId: FEATURED_ROOM_ID, rooms };

mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, `${JSON.stringify(payload, null, 2)}\n`);
console.log(`seed: wrote ${rooms.length} rooms to fixtures/seed.json (clock ${SEED_NOW})`);

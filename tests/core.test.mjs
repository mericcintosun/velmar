// Fixed-input tests for the pure market rules and the GitHub resolution rule.
// Run: npm test  (node --experimental-strip-types --test, Node 22.7 or newer)

import assert from "node:assert/strict";
import { test } from "node:test";
import { outcomeFor } from "../lib/github.ts";
import { marketEndTs, priceToBps, toRawUnits, winningShares } from "../lib/market-core.ts";

const NOW = 1_796_000_000; // fixed unix seconds, no wall clock

test("opening price clamps to 1%..99% in basis points", () => {
  assert.equal(priceToBps(0.4321), 4321);
  assert.equal(priceToBps(0.0004), 100);
  assert.equal(priceToBps(1), 9900);
  assert.equal(priceToBps(Number.NaN), 5000);
});

test("market end: due date, demo length, and a rejected too-short market", () => {
  const dueIso = new Date((NOW + 86_400) * 1000).toISOString();
  assert.deepEqual(marketEndTs({ dueOnIso: dueIso, nowSec: NOW, demo: false, demoSeconds: 360, minSeconds: 300 }), {
    ok: true,
    endTs: NOW + 86_400,
    demo: false,
  });
  assert.deepEqual(marketEndTs({ dueOnIso: dueIso, nowSec: NOW, demo: true, demoSeconds: 360, minSeconds: 300 }), {
    ok: true,
    endTs: NOW + 360,
    demo: true,
  });
  const soon = new Date((NOW + 120) * 1000).toISOString();
  assert.deepEqual(marketEndTs({ dueOnIso: soon, nowSec: NOW, demo: false, demoSeconds: 360, minSeconds: 300 }), {
    ok: false,
    secondsAhead: 120,
    minSeconds: 300,
  });
});

test("human mUSDC to raw 6-decimal units", () => {
  assert.equal(toRawUnits(20, 6), 20_000_000);
  assert.equal(toRawUnits(0.1, 6), 100_000);
  assert.equal(toRawUnits(-5, 6), 0);
});

test("winning shares follow the outcome", () => {
  const bal = { yes: 31.5, no: 12 };
  assert.equal(winningShares("YES", bal), 31.5);
  assert.equal(winningShares("NO", bal), 12);
  assert.equal(winningShares(null, bal), 0);
});

test("outcomeFor: YES on time, NO late, NO past due, open before due", () => {
  const due = "2026-12-15T00:00:00Z";
  const before = Date.parse("2026-12-10T00:00:00Z");
  const after = Date.parse("2026-12-16T00:00:00Z");
  assert.equal(outcomeFor("closed", "2026-12-14T12:00:00Z", due, after), "YES");
  assert.equal(outcomeFor("closed", "2026-12-15T00:00:01Z", due, after), "NO");
  assert.equal(outcomeFor("open", null, due, after), "NO");
  assert.equal(outcomeFor("open", null, due, before), null);
});

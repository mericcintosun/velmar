// Fixed-input tests for the pure market rules, the GitHub resolution rule and the fill parser.
// Run: npm test  (node --experimental-strip-types --test, Node 22.7 or newer)

import assert from "node:assert/strict";
import { test } from "node:test";
import { outcomeFor } from "../lib/github.ts";
import { daysBefore, firstBreak, pointAt } from "../lib/divergence-read.ts";
import { githubPollMs, marketEndTs, priceToBps, swapMinOut, toRawUnits, winningShares } from "../lib/market-core.ts";
import { fillFromTx, seriesFromFills } from "../lib/market-history.ts";

const NOW = 1_796_000_000; // fixed unix seconds, no wall clock
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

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
    reason: "too-soon",
    secondsAhead: 120,
    minSeconds: 300,
  });
});

test("market end: longer than 30 days is rejected with its own reason, the demo market still opens", () => {
  const MAX = 30 * 86_400;
  const far = new Date((NOW + 45 * 86_400) * 1000).toISOString();
  assert.deepEqual(marketEndTs({ dueOnIso: far, nowSec: NOW, demo: false, demoSeconds: 360, minSeconds: 300, maxSeconds: MAX }), {
    ok: false,
    reason: "too-long",
    secondsAhead: 45 * 86_400,
    maxSeconds: MAX,
  });
  const edge = new Date((NOW + MAX) * 1000).toISOString();
  assert.equal(marketEndTs({ dueOnIso: edge, nowSec: NOW, demo: false, demoSeconds: 360, minSeconds: 300, maxSeconds: MAX }).ok, true);
  assert.deepEqual(marketEndTs({ dueOnIso: far, nowSec: NOW, demo: true, demoSeconds: 360, minSeconds: 300, maxSeconds: MAX }), {
    ok: true,
    endTs: NOW + 360,
    demo: true,
  });
});

test("human mUSDC to raw 6-decimal units", () => {
  assert.equal(toRawUnits(20, 6), 20_000_000);
  assert.equal(toRawUnits(0.1, 6), 100_000);
  assert.equal(toRawUnits(-5, 6), 0);
});

test("swap minOut: the chain quote raises the floor, a bad quote never moves it", () => {
  // Floor: 95% of 20 mUSDC.
  near(swapMinOut(20, null, 0.95), 19);
  near(swapMinOut(20, Number.NaN, 0.95), 19);
  near(swapMinOut(20, -3, 0.95), 19);
  near(swapMinOut(20, 0, 0.95), 19);
  // A cheap side: 60 shares expected after the fee, so 95% of 60.
  near(swapMinOut(20, 60, 0.95), 57);
  // A quote below the floor keeps the floor.
  near(swapMinOut(20, 19.6, 0.95), 19);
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

test("GitHub poll: 60 s for every tab, 20 s for the creator on a demo market, 10 s only in the creator's last 2 minutes", () => {
  const base = { baseMs: 60_000, demoCreatorMs: 20_000, finalMs: 10_000, windowMs: 120_000 };
  const end = NOW * 1000 + 600_000;
  assert.equal(githubPollMs({ ...base, nowMs: NOW * 1000, endMs: end, creator: false, demo: true }), 60_000);
  assert.equal(githubPollMs({ ...base, nowMs: end - 60_000, endMs: end, creator: false, demo: true }), 60_000);
  assert.equal(githubPollMs({ ...base, nowMs: NOW * 1000, endMs: end, creator: true, demo: true }), 20_000);
  assert.equal(githubPollMs({ ...base, nowMs: NOW * 1000, endMs: end, creator: true, demo: false }), 60_000);
  assert.equal(githubPollMs({ ...base, nowMs: end - 60_000, endMs: end, creator: true, demo: true }), 10_000);
});

// ---- Divergence reads for the room scrubber ----

const DAY = 86_400_000;
const T0 = NOW * 1000;
const SERIES = [
  { t: T0, model: 0.4, market: null },
  { t: T0 + DAY, model: 0.42, market: 0.4 },
  { t: T0 + 2 * DAY, model: 0.45, market: 0.36 },
  { t: T0 + 3 * DAY, model: 0.48, market: 0.3 },
  { t: T0 + 4 * DAY, model: 0.5, market: 0.28 },
];

test("pointAt: nearest point with a team price, earlier one on a tie, null without a price", () => {
  assert.equal(pointAt(SERIES, T0).t, T0 + DAY); // the first point has no team price
  assert.equal(pointAt(SERIES, T0 + 2.4 * DAY).t, T0 + 2 * DAY);
  assert.equal(pointAt(SERIES, T0 + 2.5 * DAY).t, T0 + 2 * DAY);
  assert.equal(pointAt(SERIES, T0 + 2.6 * DAY).t, T0 + 3 * DAY);
  assert.equal(pointAt(SERIES, T0 + 99 * DAY).t, T0 + 4 * DAY);
  assert.equal(pointAt([...SERIES].reverse(), T0 + 1.1 * DAY).t, T0 + DAY);
  assert.equal(pointAt([{ t: T0, model: 0.5, market: null }], T0), null);
  assert.equal(pointAt([], T0), null);
});

test("firstBreak: the first point at or past the threshold, null when the gap never got there", () => {
  // Gaps: 2, 9, 18, 22 points. 15 points first reached on day 3.
  assert.equal(firstBreak(SERIES, 0.15).t, T0 + 3 * DAY);
  // Same comparison as the alarm: exactly at the threshold counts.
  assert.equal(firstBreak([{ t: T0, model: 0.5, market: 0.25 }], 0.25).t, T0);
  assert.equal(firstBreak(SERIES, 0.3), null);
  assert.equal(firstBreak([{ t: T0, model: 0.5, market: null }], 0.15), null);
  // A NO buy above the model also counts (absolute gap).
  assert.equal(firstBreak([{ t: T0, model: 0.3, market: 0.5 }], 0.15).t, T0);
});

test("daysBefore: whole days to the due date, never negative", () => {
  assert.equal(daysBefore(T0, T0 + 9.3 * DAY), 9);
  assert.equal(daysBefore(T0, T0 + 0.5 * DAY), 0);
  assert.equal(daysBefore(T0 + 2 * DAY, T0), 0);
});

// ---- Fills from token balance changes (swaps emit no event) ----

const KEYS = { usdcMint: "MUSDC", yesMint: "YESMINT", noMint: "NOMINT", authority: "CREATOR" };
const row = (mint, owner, amount) => ({ mint, owner, amount });

test("fillFromTx: a YES buy pays 2% and the average fill is the YES price", () => {
  const tx = {
    signature: "sigYes",
    blockTime: NOW + 60,
    feePayer: "TRADER",
    pre: [row("MUSDC", "TRADER", 100), row("MUSDC", "VAULT", 500)],
    post: [row("MUSDC", "TRADER", 80), row("YESMINT", "TRADER", 30), row("MUSDC", "VAULT", 519.6)],
  };
  const f = fillFromTx(tx, KEYS);
  assert.ok(f);
  assert.equal(f.side, "YES");
  assert.equal(f.trader, "TRADER");
  assert.equal(f.gross, 20);
  assert.equal(f.shares, 30);
  assert.equal(f.t, (NOW + 60) * 1000);
  near(f.price, (0.98 * 20) / 30);
});

test("fillFromTx: a NO buy turns the NO fill into a YES price", () => {
  const tx = {
    signature: "sigNo",
    blockTime: NOW + 120,
    feePayer: "TRADER",
    pre: [row("MUSDC", "TRADER", 50), row("NOMINT", "TRADER", 5)],
    post: [row("MUSDC", "TRADER", 40), row("NOMINT", "TRADER", 30)],
  };
  const f = fillFromTx(tx, KEYS);
  assert.ok(f);
  assert.equal(f.side, "NO");
  assert.equal(f.gross, 10);
  assert.equal(f.shares, 25);
  near(f.price, 1 - (0.98 * 10) / 25);
});

test("fillFromTx: the creator's buy is grossed up by 0.99 (half the fee comes back to them)", () => {
  const tx = {
    signature: "sigCreator",
    blockTime: NOW + 180,
    feePayer: "CREATOR",
    pre: [row("MUSDC", "CREATOR", 100)],
    post: [row("MUSDC", "CREATOR", 80.2), row("YESMINT", "CREATOR", 40)],
  };
  const f = fillFromTx(tx, KEYS);
  assert.ok(f);
  assert.equal(f.side, "YES");
  assert.equal(f.gross, 20);
  near(f.price, (0.98 * (19.8 / 0.99)) / 40);
});

test("fillFromTx: market creation, deposits and claims are not fills", () => {
  const create = {
    signature: "sigCreate",
    blockTime: NOW,
    feePayer: "CREATOR",
    pre: [row("MUSDC", "CREATOR", 100)],
    post: [row("MUSDC", "CREATOR", 50)],
  };
  const claim = {
    signature: "sigClaim",
    blockTime: NOW + 900,
    feePayer: "TRADER",
    pre: [row("MUSDC", "TRADER", 80), row("YESMINT", "TRADER", 30)],
    post: [row("MUSDC", "TRADER", 110), row("YESMINT", "TRADER", 0)],
  };
  const both = {
    signature: "sigBoth",
    blockTime: NOW + 30,
    feePayer: "TRADER",
    pre: [row("MUSDC", "TRADER", 80)],
    post: [row("MUSDC", "TRADER", 60), row("YESMINT", "TRADER", 10), row("NOMINT", "TRADER", 10)],
  };
  assert.equal(fillFromTx(create, KEYS), null);
  assert.equal(fillFromTx(claim, KEYS), null);
  assert.equal(fillFromTx(both, KEYS), null);
});

test("team series: opening price, one point per fill, then the current price", () => {
  const fills = [
    { signature: "b", t: (NOW + 120) * 1000, trader: "T", side: "NO", gross: 10, shares: 25, price: 0.6 },
    { signature: "a", t: (NOW + 60) * 1000, trader: "T", side: "YES", gross: 20, shares: 30, price: 0.65 },
    { signature: "c", t: null, trader: "T", side: "YES", gross: 5, shares: 8, price: 0.62 },
  ];
  const s = seriesFromFills({ startTs: NOW, initialPrice: 0.62, fills, nowMs: (NOW + 300) * 1000, currentPrice: 0.58 });
  assert.deepEqual(s, [
    { t: NOW * 1000, price: 0.62 },
    { t: (NOW + 60) * 1000, price: 0.65 },
    { t: (NOW + 120) * 1000, price: 0.6 },
    { t: (NOW + 300) * 1000, price: 0.58 },
  ]);
});

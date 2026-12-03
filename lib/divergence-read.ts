// Reads of a divergence series for the room's scrubber (kit signature 2). Pure, with type-only
// imports, so `node --experimental-strip-types --test` loads it directly (tests/core.test.mjs).
// The alarm threshold is passed in by the caller (ALARM_GAP in lib/model.ts).

import type { SeriesPoint } from "./model";

/** A series point that has a team price. */
export type TradedPoint = SeriesPoint & { market: number };

const DAY_MS = 86_400_000;

function traded(series: SeriesPoint[]): TradedPoint[] {
  return series.filter((p): p is TradedPoint => p.market !== null && Number.isFinite(p.market));
}

/**
 * The point with a team price nearest to time t (the earlier one on a tie), or null when no
 * point has a team price yet. The series may be unsorted.
 */
export function pointAt(series: SeriesPoint[], t: number): TradedPoint | null {
  const pts = traded(series).sort((a, b) => a.t - b.t);
  if (pts.length === 0 || !Number.isFinite(t)) return pts.length > 0 ? pts[pts.length - 1] : null;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  // lo is the first point at or after t; compare it with the one before.
  if (lo > 0 && Math.abs(pts[lo - 1].t - t) <= Math.abs(pts[lo].t - t)) return pts[lo - 1];
  return pts[lo];
}

/**
 * The first point (in time) where the team price and the burndown are at least `threshold`
 * apart, or null when they never were. Uses the same comparison as the alarm (>=), so whenever
 * the alarm is on for the latest point this returns a point.
 */
export function firstBreak(series: SeriesPoint[], threshold: number): TradedPoint | null {
  const pts = traded(series).sort((a, b) => a.t - b.t);
  for (const p of pts) {
    if (Math.abs(p.market - p.model) >= threshold) return p;
  }
  return null;
}

/** Whole days from t to the due date (0 when less than a day is left or the date has passed). */
export function daysBefore(t: number, dueMs: number): number {
  if (!Number.isFinite(t) || !Number.isFinite(dueMs)) return 0;
  return Math.max(0, Math.floor((dueMs - t) / DAY_MS));
}

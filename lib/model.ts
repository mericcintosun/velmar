// The burndown model and the price series every chart in Velmar draws.
// Pure math, no browser APIs, safe on the server and in client components.

import type { Room, Side, Trade } from "@/lib/types";
import { clampPrice, quoteSwap } from "@/lib/pm-amm";

export const DAY_MS = 86_400_000;
/** Gap (in probability) at which the divergence alarm fires: 15 points. */
export const ALARM_GAP = 0.15;

/** P(X >= n) for X ~ Poisson(mu). */
export function poissonAtLeast(n: number, mu: number): number {
  if (n <= 0) return 1;
  if (mu <= 0) return 0;
  let term = Math.exp(-mu);
  let cdf = term;
  for (let i = 1; i < n; i++) {
    term *= mu / i;
    cdf += term;
  }
  return Math.min(1, Math.max(0, 1 - cdf));
}

export interface ModelSnapshot {
  closed: number;
  remaining: number;
  total: number;
  /** Issues closed per day since the milestone opened (with a half-issue prior). */
  lambda: number;
  daysLeft: number;
  probability: number;
}

type ModelInput = Pick<Room, "createdAt" | "dueOn" | "closures" | "openIssues">;

/**
 * Closure rate lambda = (closed + 0.5) / (elapsed days + 1).
 * Ship probability = P(at least `remaining` closures before due_on) under Poisson(lambda * daysLeft).
 */
export function modelAt(room: ModelInput, tMs: number): ModelSnapshot {
  const created = Date.parse(room.createdAt);
  const due = Date.parse(room.dueOn);
  const closed = room.closures.filter((c) => Date.parse(c.closedAt) <= tMs).length;
  const total = room.closures.length + room.openIssues.length;
  const remaining = total - closed;
  const elapsedDays = Math.max(0, (tMs - created) / DAY_MS);
  const lambda = (closed + 0.5) / (elapsedDays + 1);
  const daysLeft = Math.max(0, (due - tMs) / DAY_MS);
  const probability = remaining === 0 ? 1 : daysLeft === 0 ? 0 : poissonAtLeast(remaining, lambda * daysLeft);
  return { closed, remaining, total, lambda, daysLeft, probability };
}

/** The market's opening price: the burndown probability at the moment the room opened. */
export function seedPrice(room: Room): number {
  return clampPrice(modelAt(room, Date.parse(room.openedAt)).probability);
}

export interface SeriesPoint {
  t: number;
  model: number;
  /** null before the market opened. */
  market: number | null;
}

export function outcomeOf(room: Room): Side | null {
  return room.status === "resolved-yes" ? "YES" : room.status === "resolved-no" ? "NO" : null;
}

export function seriesEnd(room: Room, asOfMs: number): number {
  let end = Math.min(asOfMs, Date.parse(room.dueOn));
  if (room.closedAt) end = Math.min(end, Date.parse(room.closedAt));
  return end;
}

/** Model and market price over time, replaying every trade through the pm-AMM curve. */
export function buildSeries(room: Room, trades: Trade[], asOfMs: number): SeriesPoint[] {
  const start = Date.parse(room.createdAt);
  const opened = Date.parse(room.openedAt);
  const due = Date.parse(room.dueOn);
  const end = Math.max(seriesEnd(room, asOfMs), start + 60_000);

  const times = new Set<number>();
  const steps = 90;
  for (let i = 0; i <= steps; i++) times.add(Math.round(start + ((end - start) * i) / steps));
  times.add(opened);
  for (const tr of trades) times.add(Date.parse(tr.at));
  const grid = [...times].filter((t) => t >= start && t <= end).sort((a, b) => a - b);

  const ordered = [...trades].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  let price: number | null = null;
  let k = 0;

  const points = grid.map((t) => {
    if (price === null && t >= opened) price = seedPrice(room);
    while (price !== null && k < ordered.length && Date.parse(ordered[k].at) <= t) {
      const tr = ordered[k];
      price = quoteSwap({ price, liquidity: room.liquidity, msLeft: due - Date.parse(tr.at), side: tr.side, amount: tr.amount }).priceAfter;
      k++;
    }
    return { t, model: modelAt(room, t).probability, market: price } as SeriesPoint;
  });

  const outcome = outcomeOf(room);
  if (outcome && points.length > 0) {
    const v = outcome === "YES" ? 1 : 0;
    points[points.length - 1] = { t: points[points.length - 1].t, model: v, market: v };
  }
  return points;
}

export interface RoomSnapshot {
  model: number;
  market: number;
  gap: number;
  alarm: boolean;
  headline: string;
}

export function divergence(model: number, market: number): RoomSnapshot {
  const gap = market - model;
  const alarm = Math.abs(gap) >= ALARM_GAP;
  const headline = !alarm
    ? "The team and the burndown agree within 15 points."
    : gap < 0
      ? "The team is pricing a risk the burndown does not see."
      : "The team is more confident than the closure rate supports.";
  return { model, market, gap, alarm, headline };
}

export function snapshot(room: Room, asOfMs: number, extraTrades: Trade[] = []): RoomSnapshot & { series: SeriesPoint[] } {
  const series = buildSeries(room, [...room.trades, ...extraTrades], asOfMs);
  const last = series[series.length - 1];
  const model = last ? last.model : modelAt(room, asOfMs).probability;
  const market = last?.market ?? seedPrice(room);
  return { ...divergence(model, market), series };
}

const dayFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });

export const fmtDay = (v: string | number) => dayFmt.format(new Date(v));
export const fmtTime = (v: string | number) => `${timeFmt.format(new Date(v))} UTC`;
export const pct = (p: number) => `${Math.round(p * 100)}%`;
export const points = (gap: number) => `${Math.round(Math.abs(gap) * 100)}`;

export function questionFor(room: Pick<Room, "milestoneTitle" | "dueOn">): string {
  return `Will ${room.milestoneTitle} ship by ${fmtDay(room.dueOn)}?`;
}

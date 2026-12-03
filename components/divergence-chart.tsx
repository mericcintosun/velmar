"use client";

import * as d3 from "d3";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { daysBefore, firstBreak, pointAt, type TradedPoint } from "@/lib/divergence-read";
import { fmtDay, fmtTime, pct, points, type SeriesPoint } from "@/lib/model";

const W = 720;
const H = 300;
const M = { top: 18, right: 92, bottom: 32, left: 44 };

/** Turns on the scrubber (kit signature 2). Rooms pass it; the landing chart does not. */
export interface ScrubOptions {
  /** The milestone's due date (ISO), for "N days before the due date". */
  dueOn: string;
  /** Gap at which the alarm fires (ALARM_GAP in lib/model.ts). */
  threshold: number;
}

/**
 * Burndown model vs team price on one SVG. d3 does the scales, shapes and the pointer lookup,
 * React renders, Motion draws the lines (pathLength) once the page has hydrated. Server HTML
 * ships the finished chart and the latest point's sentence, so it reads fine with JavaScript off.
 * Always placed on a terracotta block: cream for the model, cream-yellow for the market.
 */
export function DivergenceChart({
  series,
  drawKey,
  title,
  summary,
  scrub,
}: {
  series: SeriesPoint[];
  drawKey: string;
  title: string;
  summary: string;
  scrub?: ScrubOptions;
}) {
  const reduce = useReducedMotion();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const animate = hydrated && !reduce;
  const svgRef = useRef<SVGSVGElement>(null);
  /** The time the crosshair sits on; null means the latest point. */
  const [scrubT, setScrubT] = useState<number | null>(null);
  useEffect(() => setScrubT(null), [drawKey]);

  const geo = useMemo(() => {
    const [t0, t1] = d3.extent(series, (d) => d.t);
    const x = d3
      .scaleUtc()
      .domain([t0 ?? 0, t1 ?? 1])
      .range([M.left, W - M.right]);
    const y = d3
      .scaleLinear()
      .domain([0, 1])
      .range([H - M.bottom, M.top]);
    const traded = series.filter((d) => d.market !== null);
    const model = d3
      .line<SeriesPoint>()
      .x((d) => x(d.t))
      .y((d) => y(d.model))
      .curve(d3.curveMonotoneX)(series);
    const market = d3
      .line<SeriesPoint>()
      .x((d) => x(d.t))
      .y((d) => y(d.market ?? 0))
      .curve(d3.curveStepAfter)(traded);
    const gap = d3
      .area<SeriesPoint>()
      .x((d) => x(d.t))
      .y0((d) => y(d.model))
      .y1((d) => y(d.market ?? d.model))
      .curve(d3.curveStepAfter)(traded);
    const last = series[series.length - 1];
    const opened = traded[0];
    let modelY = last ? y(last.model) : 0;
    let marketY = last && last.market !== null ? y(last.market) : modelY;
    if (Math.abs(modelY - marketY) < 16) {
      const mid = (modelY + marketY) / 2;
      const up = last && last.market !== null && last.market > last.model;
      modelY = up ? mid + 9 : mid - 9;
      marketY = up ? mid - 9 : mid + 9;
    }
    const sorted = (traded as TradedPoint[]).slice().sort((a, b) => a.t - b.t);
    const span = sorted.length > 1 ? sorted[sorted.length - 1].t - sorted[0].t : 0;
    return {
      x,
      y,
      model: model ?? "",
      market: market ?? "",
      gap: gap ?? "",
      xTicks: x.ticks(5),
      fmt: d3.utcFormat("%b %d"),
      last,
      openedX: opened ? x(opened.t) : null,
      modelY,
      marketY,
      sorted,
      // Short demo markets span minutes: name the time, not only the day.
      when: span < 2 * 86_400_000 ? (t: number) => fmtTime(t) : (t: number) => fmtDay(t),
    };
  }, [series]);

  const active = scrub ? (scrubT === null ? (geo.sorted[geo.sorted.length - 1] ?? null) : pointAt(series, scrubT)) : null;
  const activeIndex = active ? Math.max(0, geo.sorted.findIndex((p) => p.t === active.t)) : 0;
  const broke = scrub ? firstBreak(series, scrub.threshold) : null;

  function moveTo(e: PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!scrub || !svg || geo.sorted.length === 0) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const t = geo.x.invert(((e.clientX - rect.left) * W) / rect.width).getTime();
    const i = d3.bisector((d: TradedPoint) => d.t).center(geo.sorted, t);
    const p = geo.sorted[Math.min(geo.sorted.length - 1, Math.max(0, i))];
    if (p) setScrubT(p.t);
  }

  // pathLength rewrites stroke-dasharray, so the dashed model line is revealed by a
  // growing clip instead; the solid market line draws with pathLength.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const clipId = `model-clip-${uid}`;
  const rangeId = `scrub-${uid}`;

  return (
    <figure className="w-full">
      <div className="overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[32rem]"
          role="img"
          aria-label={title}
          onPointerMove={scrub ? moveTo : undefined}
          onPointerDown={scrub ? moveTo : undefined}
        >
          <title>{title}</title>
          <defs>
            <clipPath id={clipId}>
              {animate ? (
                <motion.rect
                  key={drawKey}
                  x={0}
                  y={0}
                  height={H}
                  initial={{ width: 0 }}
                  animate={{ width: W }}
                  transition={{ duration: 0.9, ease: "easeOut" }}
                />
              ) : (
                <rect x={0} y={0} width={W} height={H} />
              )}
            </clipPath>
          </defs>
          {[0.25, 0.5, 0.75].map((v) => (
            <g key={v}>
              <line x1={M.left} x2={W - M.right} y1={geo.y(v)} y2={geo.y(v)} stroke="var(--color-line)" strokeWidth={1} />
              <text x={M.left - 8} y={geo.y(v) + 4} textAnchor="end" fontSize={11} fill="var(--color-ink)">
                {Math.round(v * 100)}%
              </text>
            </g>
          ))}
          <line x1={M.left} x2={W - M.right} y1={H - M.bottom} y2={H - M.bottom} stroke="var(--color-line)" strokeWidth={1.5} />
          {geo.xTicks.map((t) => (
            <text key={t.getTime()} x={geo.x(t)} y={H - M.bottom + 18} textAnchor="middle" fontSize={11} fill="var(--color-ink)">
              {geo.fmt(t)}
            </text>
          ))}
          {geo.openedX !== null && (
            <g>
              <line x1={geo.openedX} x2={geo.openedX} y1={M.top} y2={H - M.bottom} stroke="var(--color-line)" strokeDasharray="2 4" />
              <text x={geo.openedX + 6} y={M.top + 10} fontSize={11} fill="var(--color-ink)">
                market opens
              </text>
            </g>
          )}
          <path d={geo.gap} fill="var(--color-primary)" fillOpacity={0.18} />
          <path
            d={geo.model}
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth={2.5}
            strokeDasharray="6 5"
            strokeLinejoin="round"
            clipPath={`url(#${clipId})`}
          />
          {animate ? (
            <motion.path
              key={drawKey}
              d={geo.market}
              fill="none"
              stroke="var(--color-primary)"
              strokeWidth={3.5}
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, ease: "easeOut", delay: 0.25 }}
            />
          ) : (
            <path d={geo.market} fill="none" stroke="var(--color-primary)" strokeWidth={3.5} strokeLinejoin="round" />
          )}
          {broke && (
            <g aria-hidden="true">
              <circle cx={geo.x(broke.t)} cy={geo.y(broke.market)} r={7} fill="var(--color-primary)" stroke="var(--color-on-accent)" strokeWidth={2} />
              {animate && (
                <motion.circle
                  key={`${drawKey}-${broke.t}`}
                  cx={geo.x(broke.t)}
                  cy={geo.y(broke.market)}
                  r={13}
                  fill="none"
                  stroke="var(--color-primary)"
                  strokeWidth={2}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.38, ease: "easeOut" }}
                />
              )}
              <text x={geo.x(broke.t)} y={geo.y(broke.market) + 26} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--color-primary)">
                first break
              </text>
            </g>
          )}
          {active && (
            <g aria-hidden="true" pointerEvents="none">
              <line x1={geo.x(active.t)} x2={geo.x(active.t)} y1={M.top} y2={H - M.bottom} stroke="var(--color-ink)" strokeWidth={1} />
              <circle cx={geo.x(active.t)} cy={geo.y(active.model)} r={5} fill="var(--color-ink)" />
              <circle cx={geo.x(active.t)} cy={geo.y(active.market)} r={5} fill="var(--color-primary)" stroke="var(--color-on-accent)" strokeWidth={1.5} />
            </g>
          )}
          {geo.last && (
            <g fontSize={12} fontWeight={600}>
              <text x={W - M.right + 8} y={geo.modelY + 4} fill="var(--color-ink)">
                burndown {Math.round(geo.last.model * 100)}%
              </text>
              {geo.last.market !== null && (
                <text x={W - M.right + 8} y={geo.marketY + 4} fill="var(--color-primary)">
                  team {Math.round(geo.last.market * 100)}%
                </text>
              )}
            </g>
          )}
        </svg>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
      {scrub && (
        <div className="mt-3 space-y-2 text-sm leading-relaxed">
          {active ? (
            <>
              <label htmlFor={rangeId} className="block font-semibold">
                Move the crosshair along the team line
              </label>
              <input
                id={rangeId}
                type="range"
                min={0}
                max={Math.max(0, geo.sorted.length - 1)}
                step={1}
                value={activeIndex}
                onChange={(e) => {
                  const p = geo.sorted[Number(e.target.value)];
                  if (p) setScrubT(p.t);
                }}
                aria-valuetext={`${geo.when(active.t)}: burndown ${pct(active.model)}, team ${pct(active.market)}`}
                className="block h-11 w-full cursor-pointer accent-primary"
              />
              <p aria-live="polite">
                On {geo.when(active.t)} the burndown said {pct(active.model)} and the team {pct(active.market)}: a {points(active.market - active.model)}{" "}
                point gap.
              </p>
              <p>
                {broke
                  ? `The team first broke from the burndown on ${geo.when(broke.t)}, ${breakDays(daysBefore(broke.t, Date.parse(scrub.dueOn)))} before the due date.`
                  : `The team and the burndown have stayed inside ${Math.round(scrub.threshold * 100)} points so far.`}
              </p>
            </>
          ) : (
            <p>The crosshair appears after the first price. Buy YES or NO to draw the team line.</p>
          )}
        </div>
      )}
    </figure>
  );
}

function breakDays(n: number): string {
  if (n <= 0) return "less than a day";
  return n === 1 ? "1 day" : `${n} days`;
}

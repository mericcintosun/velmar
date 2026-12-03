"use client";

import * as d3 from "d3";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { daysBefore, firstBreak, pointAt, type TradedPoint } from "@/lib/divergence-read";
import { fmtDay, fmtTime, pct, points, type SeriesPoint } from "@/lib/model";

/** Full layout (server HTML and any figure 520px or wider) and the phone layout. */
const FULL = { W: 720, H: 300, M: { top: 18, right: 92, bottom: 32, left: 44 }, ticks: 5 };
const COMPACT = { W: 360, H: 280, M: { top: 18, right: 14, bottom: 30, left: 36 }, ticks: 3 };
const COMPACT_BELOW = 520;
/** Gap view: team price minus burndown, fixed at -50 to +50 points and clamped. */
const GAP_DOMAIN: [number, number] = [-0.5, 0.5];
const MORPH = { duration: 0.38, ease: "easeOut" as const };

type View = "both" | "gap";

/** "+23" or "-23": the team price minus the burndown, in points. */
const signed = (g: number) => `${g < 0 ? "-" : "+"}${points(g)}`;

/** Turns on the scrubber and the Gap view (kit signatures 2 and 3). Rooms pass it; the landing chart does not. */
export interface ScrubOptions {
  /** The milestone's due date (ISO), for "N days before the due date". */
  dueOn: string;
  /** Gap at which the alarm fires (ALARM_GAP in lib/model.ts). */
  threshold: number;
}

/**
 * Burndown model vs team price on one SVG. d3 does the scales, shapes and the pointer lookup,
 * React renders, Motion draws the lines (pathLength) once the page has hydrated and morphs the
 * paths between the two views. Server HTML ships the finished full-width chart and the latest
 * point's sentence, so it reads fine with JavaScript off. Below 520px the figure switches to a
 * compact viewBox with the end labels as an HTML legend.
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
  const figRef = useRef<HTMLElement>(null);
  /** The time the crosshair sits on; null means the latest point. */
  const [scrubT, setScrubT] = useState<number | null>(null);
  useEffect(() => setScrubT(null), [drawKey]);
  const [view, setView] = useState<View>("both");
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const el = figRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w > 0) setCompact(w < COMPACT_BELOW);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const tradedCount = series.filter((d) => d.market !== null).length;
  const canGap = !!scrub && tradedCount > 0;
  const gapView = canGap && view === "gap";

  const geo = useMemo(() => {
    const { W, H, M, ticks } = compact ? COMPACT : FULL;
    const [t0, t1] = d3.extent(series, (d) => d.t);
    const x = d3
      .scaleUtc()
      .domain([t0 ?? 0, t1 ?? 1])
      .range([M.left, W - M.right]);
    const yP = d3
      .scaleLinear()
      .domain([0, 1])
      .range([H - M.bottom, M.top]);
    const yG = d3
      .scaleLinear()
      .domain(GAP_DOMAIN)
      .range([H - M.bottom, M.top])
      .clamp(true);
    // Both views keep the same points and the same curve types, so the paths interpolate.
    const yModel = (d: SeriesPoint) => (gapView ? yG(0) : yP(d.model));
    const yTeam = (d: SeriesPoint) => (gapView ? yG((d.market ?? d.model) - d.model) : yP(d.market ?? d.model));
    const traded = series.filter((d) => d.market !== null);
    const model = d3.line<SeriesPoint>().x((d) => x(d.t)).y(yModel).curve(d3.curveMonotoneX)(series);
    const market = d3.line<SeriesPoint>().x((d) => x(d.t)).y(yTeam).curve(d3.curveStepAfter)(traded);
    const gap = d3.area<SeriesPoint>().x((d) => x(d.t)).y0(yModel).y1(yTeam).curve(d3.curveStepAfter)(traded);
    const last = series[series.length - 1];
    const opened = traded[0];
    let modelY = last ? yModel(last) : 0;
    let marketY = last && last.market !== null ? yTeam(last) : modelY;
    if (Math.abs(modelY - marketY) < 16) {
      const mid = (modelY + marketY) / 2;
      const up = marketY < modelY;
      modelY = up ? mid + 9 : mid - 9;
      marketY = up ? mid - 9 : mid + 9;
    }
    const sorted = (traded as TradedPoint[]).slice().sort((a, b) => a.t - b.t);
    const span = sorted.length > 1 ? sorted[sorted.length - 1].t - sorted[0].t : 0;
    const yTicks = gapView
      ? [-0.25, 0, 0.25].map((v) => ({ v, y: yG(v), label: v === 0 ? "0" : signed(v) }))
      : [0.25, 0.5, 0.75].map((v) => ({ v, y: yP(v), label: `${Math.round(v * 100)}%` }));
    return {
      W,
      H,
      M,
      x,
      yG,
      yModel,
      yTeam,
      model: model ?? "",
      market: market ?? "",
      gap: gap ?? "",
      yTicks,
      xTicks: x.ticks(ticks),
      fmt: d3.utcFormat("%b %d"),
      last,
      openedX: opened ? x(opened.t) : null,
      modelY,
      marketY,
      sorted,
      // Short demo markets span minutes: name the time, not only the day.
      when: span < 2 * 86_400_000 ? (t: number) => fmtTime(t) : (t: number) => fmtDay(t),
    };
  }, [series, compact, gapView]);

  const active = scrub ? (scrubT === null ? (geo.sorted[geo.sorted.length - 1] ?? null) : pointAt(series, scrubT)) : null;
  const activeIndex = active ? Math.max(0, geo.sorted.findIndex((p) => p.t === active.t)) : 0;
  const lastIndex = Math.max(0, geo.sorted.length - 1);
  const broke = scrub ? firstBreak(series, scrub.threshold) : null;

  function moveTo(e: PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!scrub || !svg || geo.sorted.length === 0) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const t = geo.x.invert(((e.clientX - rect.left) * geo.W) / rect.width).getTime();
    const i = d3.bisector((d: TradedPoint) => d.t).center(geo.sorted, t);
    const p = geo.sorted[Math.min(geo.sorted.length - 1, Math.max(0, i))];
    if (p) setScrubT(p.t);
  }

  // pathLength rewrites stroke-dasharray, so the dashed model line is revealed by a
  // growing clip instead; the solid market line draws with pathLength.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const clipId = `model-clip-${uid}`;
  const rangeId = `scrub-${uid}`;
  const shapeKey = `${drawKey}-${compact ? "c" : "f"}`;
  const thresholdPts = scrub ? Math.round(scrub.threshold * 100) : 0;
  const lastGap = geo.last && geo.last.market !== null ? geo.last.market - geo.last.model : null;
  const modelLabel = geo.last ? (gapView ? "burndown at 0" : `burndown ${Math.round(geo.last.model * 100)}%`) : "";
  const teamLabel =
    geo.last && geo.last.market !== null && lastGap !== null
      ? gapView
        ? `gap ${signed(lastGap)} points`
        : `team ${Math.round(geo.last.market * 100)}%`
      : null;
  const caption = gapView
    ? `${summary} Gap view: the team price minus the burndown, in points, from -50 to +50${
        lastGap !== null ? `; ${signed(lastGap)} points at the latest point` : ""
      }. Dashed lines mark the ${thresholdPts} point alarm on each side.`
    : summary;
  const openedLabelEnd = geo.openedX !== null && geo.openedX > geo.W - geo.M.right - 90;

  return (
    <figure ref={figRef} className="w-full min-w-0">
      {scrub && (
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Chart view">
          <Button size="sm" variant={!gapView ? "default" : "outline"} aria-pressed={!gapView} onClick={() => setView("both")}>
            Both lines
          </Button>
          <Button size="sm" variant={gapView ? "default" : "outline"} aria-pressed={gapView} disabled={!canGap} onClick={() => setView("gap")}>
            Gap
          </Button>
        </div>
      )}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${geo.W} ${geo.H}`}
        className="block h-auto w-full touch-pan-y"
        role="img"
        aria-label={gapView ? `${title}, gap in points` : title}
        onPointerMove={scrub ? moveTo : undefined}
        onPointerDown={scrub ? moveTo : undefined}
      >
        <title>{gapView ? `${title}, gap in points` : title}</title>
        <defs>
          <clipPath id={clipId}>
            {animate ? (
              <motion.rect
                key={shapeKey}
                x={0}
                y={0}
                height={geo.H}
                initial={{ width: 0 }}
                animate={{ width: geo.W }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
            ) : (
              <rect x={0} y={0} width={geo.W} height={geo.H} />
            )}
          </clipPath>
        </defs>
        {geo.yTicks.map((tick) => (
          <g key={`${gapView ? "g" : "p"}${tick.v}`}>
            <line
              x1={geo.M.left}
              x2={geo.W - geo.M.right}
              y1={tick.y}
              y2={tick.y}
              stroke="var(--color-line)"
              strokeWidth={tick.v === 0 && gapView ? 1.5 : 1}
            />
            <text x={geo.M.left - 8} y={tick.y + 4} textAnchor="end" fontSize={11} fill="var(--color-ink)">
              {tick.label}
            </text>
          </g>
        ))}
        {gapView && (
          <g aria-hidden="true">
            <text x={4} y={geo.M.top - 6} fontSize={10} fill="var(--color-ink)">
              points
            </text>
            {[scrub?.threshold ?? 0, -(scrub?.threshold ?? 0)].map((v) => (
              <line
                key={v}
                x1={geo.M.left}
                x2={geo.W - geo.M.right}
                y1={geo.yG(v)}
                y2={geo.yG(v)}
                stroke="var(--color-primary)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            ))}
          </g>
        )}
        <line x1={geo.M.left} x2={geo.W - geo.M.right} y1={geo.H - geo.M.bottom} y2={geo.H - geo.M.bottom} stroke="var(--color-line)" strokeWidth={1.5} />
        {geo.xTicks.map((t) => (
          <text key={t.getTime()} x={geo.x(t)} y={geo.H - geo.M.bottom + 18} textAnchor="middle" fontSize={11} fill="var(--color-ink)">
            {geo.fmt(t)}
          </text>
        ))}
        {geo.openedX !== null && (
          <g>
            <line x1={geo.openedX} x2={geo.openedX} y1={geo.M.top} y2={geo.H - geo.M.bottom} stroke="var(--color-line)" strokeDasharray="2 4" />
            <text
              x={openedLabelEnd ? geo.openedX - 6 : geo.openedX + 6}
              y={geo.M.top + 10}
              textAnchor={openedLabelEnd ? "end" : "start"}
              fontSize={11}
              fill="var(--color-ink)"
            >
              market opens
            </text>
          </g>
        )}
        {animate ? (
          <motion.path
            key={`area-${shapeKey}`}
            fill="var(--color-primary)"
            fillOpacity={0.22}
            initial={false}
            animate={{ d: geo.gap }}
            transition={MORPH}
          />
        ) : (
          <path d={geo.gap} fill="var(--color-primary)" fillOpacity={0.22} />
        )}
        {animate ? (
          <motion.path
            key={`model-${shapeKey}`}
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth={2.5}
            strokeDasharray="6 5"
            strokeLinejoin="round"
            clipPath={`url(#${clipId})`}
            initial={false}
            animate={{ d: geo.model }}
            transition={MORPH}
          />
        ) : (
          <path
            d={geo.model}
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth={2.5}
            strokeDasharray="6 5"
            strokeLinejoin="round"
            clipPath={`url(#${clipId})`}
          />
        )}
        {animate ? (
          <motion.path
            key={`team-${shapeKey}`}
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth={3.5}
            strokeLinejoin="round"
            initial={{ pathLength: 0, d: geo.market }}
            animate={{ pathLength: 1, d: geo.market }}
            transition={{ pathLength: { duration: 0.9, ease: "easeOut", delay: 0.25 }, d: MORPH }}
          />
        ) : (
          <path d={geo.market} fill="none" stroke="var(--color-primary)" strokeWidth={3.5} strokeLinejoin="round" />
        )}
        {broke && (
          <g aria-hidden="true">
            <circle cx={geo.x(broke.t)} cy={geo.yTeam(broke)} r={7} fill="var(--color-primary)" stroke="var(--color-on-accent)" strokeWidth={2} />
            {animate && (
              <motion.circle
                key={`${shapeKey}-${broke.t}-${gapView ? "g" : "p"}`}
                cx={geo.x(broke.t)}
                cy={geo.yTeam(broke)}
                r={13}
                fill="none"
                stroke="var(--color-primary)"
                strokeWidth={2}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.38, ease: "easeOut" }}
              />
            )}
            <text
              x={geo.x(broke.t)}
              y={Math.min(geo.H - geo.M.bottom - 4, geo.yTeam(broke) + 26)}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--color-primary)"
            >
              first break
            </text>
          </g>
        )}
        {active && (
          <g aria-hidden="true" pointerEvents="none">
            <line x1={geo.x(active.t)} x2={geo.x(active.t)} y1={geo.M.top} y2={geo.H - geo.M.bottom} stroke="var(--color-ink)" strokeWidth={1} />
            <circle cx={geo.x(active.t)} cy={geo.yModel(active)} r={5} fill="var(--color-ink)" />
            <circle cx={geo.x(active.t)} cy={geo.yTeam(active)} r={5} fill="var(--color-primary)" stroke="var(--color-on-accent)" strokeWidth={1.5} />
          </g>
        )}
        {!compact && geo.last && (
          <g fontSize={12} fontWeight={600}>
            <text x={geo.W - geo.M.right + 8} y={geo.modelY + 4} fill="var(--color-ink)">
              {modelLabel}
            </text>
            {teamLabel && (
              <text x={geo.W - geo.M.right + 8} y={geo.marketY + 4} fill="var(--color-primary)">
                {teamLabel}
              </text>
            )}
          </g>
        )}
      </svg>
      {compact && geo.last && (
        <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold" aria-label="Latest values">
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block w-6 border-t-2 border-dashed border-ink" />
            {modelLabel}
          </li>
          {teamLabel && (
            <li className="flex items-center gap-2 text-primary">
              <span aria-hidden="true" className="inline-block h-1 w-6 rounded-sm bg-primary" />
              {teamLabel}
            </li>
          )}
        </ul>
      )}
      <figcaption className="sr-only">{caption}</figcaption>
      {scrub && (
        <div className="mt-3 space-y-2 text-sm leading-relaxed">
          {active ? (
            <>
              <label htmlFor={rangeId} className="block font-semibold">
                Move the crosshair along the team line
              </label>
              <Slider id={rangeId}
                min={0}
                max={lastIndex}
                step={1}
                value={activeIndex}
                onChange={(e) => {
                  const p = geo.sorted[Number(e.target.value)];
                  if (p) setScrubT(p.t);
                }}
                aria-valuetext={`${geo.when(active.t)}: burndown ${pct(active.model)}, team ${pct(active.market)}`}
              />
              <p aria-live="polite">
                {gapView
                  ? `On ${geo.when(active.t)} the team sat ${signed(active.market - active.model)} points from the burndown: burndown ${pct(active.model)}, team ${pct(active.market)}, a ${points(active.market - active.model)} point gap.`
                  : `On ${geo.when(active.t)} the burndown said ${pct(active.model)} and the team ${pct(active.market)}: a ${points(active.market - active.model)} point gap.`}
              </p>
              <p>
                {broke
                  ? `The team first broke from the burndown on ${geo.when(broke.t)}, ${breakDays(daysBefore(broke.t, Date.parse(scrub.dueOn)))} before the due date.`
                  : `The team and the burndown have stayed inside ${thresholdPts} points so far.`}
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

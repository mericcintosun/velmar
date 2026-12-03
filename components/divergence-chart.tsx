"use client";

import * as d3 from "d3";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useState } from "react";
import type { SeriesPoint } from "@/lib/model";

const W = 720;
const H = 300;
const M = { top: 18, right: 92, bottom: 32, left: 44 };

/**
 * Burndown model vs team price on one SVG. d3 does the scales and shapes, React
 * renders, Motion draws the lines (pathLength) once the page has hydrated. Server
 * HTML ships the finished chart, so it reads fine with JavaScript off.
 * Always placed on a terracotta block: cream for the model, cream-yellow for the market.
 */
export function DivergenceChart({ series, drawKey, title, summary }: { series: SeriesPoint[]; drawKey: string; title: string; summary: string }) {
  const reduce = useReducedMotion();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const animate = hydrated && !reduce;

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
    };
  }, [series]);

  // pathLength rewrites stroke-dasharray, so the dashed model line is revealed by a
  // growing clip instead; the solid market line draws with pathLength.
  const clipId = `model-clip-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <figure className="w-full">
      <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[32rem]" role="img" aria-label={title}>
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
    </figure>
  );
}

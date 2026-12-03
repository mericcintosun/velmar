"use client";

import { useState } from "react";
import { DivergenceChart } from "@/components/divergence-chart";
import { Button } from "@/components/ui/button";
import { ALARM_GAP, type SeriesPoint } from "@/lib/model";

export interface LandingRoom {
  id: string;
  title: string;
  repo: string;
  model: number;
  market: number;
  alarm: boolean;
  series: SeriesPoint[];
}

const pct = (p: number) => `${Math.round(p * 100)}%`;

function sentence(r: LandingRoom): string {
  const gap = Math.round(Math.abs(r.market - r.model) * 100);
  const lead = `On ${r.title} the burndown gives ${pct(r.model)} and the team's money says ${pct(r.market)}`;
  if (!r.alarm) return `${lead}: a ${gap}-point gap, within the ${Math.round(ALARM_GAP * 100)}-point band, so no alarm.`;
  return r.market < r.model
    ? `${lead}: a ${gap}-point gap, so the alarm is on. Someone knows about a risk the issue count hides.`
    : `${lead}: a ${gap}-point gap, so the alarm is on. The team expects more closures than the rate shows.`;
}

/** Signature interaction 1: the hero chart, redrawn from seed data for the chosen milestone. */
export function LandingChart({ rooms }: { rooms: LandingRoom[] }) {
  const [activeId, setActiveId] = useState(rooms[0]?.id);
  const active = rooms.find((r) => r.id === activeId) ?? rooms[0];
  if (!active) return null;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a milestone">
        {rooms.map((r) => (
          <Button
            key={r.id}
            size="sm"
            variant={r.id === active.id ? "default" : "outline"}
            aria-pressed={r.id === active.id}
            onClick={() => setActiveId(r.id)}
          >
            {r.title}
          </Button>
        ))}
      </div>
      <DivergenceChart
        series={active.series}
        drawKey={active.id}
        title={`${active.title}: burndown model and team price over time`}
        summary={sentence(active)}
      />
      <p className="max-w-[68ch] text-base leading-relaxed" aria-live="polite">
        {sentence(active)}
      </p>
    </div>
  );
}

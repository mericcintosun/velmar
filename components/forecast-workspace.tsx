"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getAdapter } from "@/lib/adapter";
import { SEED_NOW } from "@/lib/data";
import { fetchMilestone, GithubError, milestoneUrlForRoom, parseMilestoneUrl, roomFromLive, roomIdFor } from "@/lib/github";
import { fmtDay, modelAt, pct, questionFor } from "@/lib/model";
import type { Room } from "@/lib/types";

type Preview = { room: Room; asOf: number; source: "seed" | "github" };
type Phase = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; preview: Preview };

function seedPreview(url: string, rooms: Room[]): Phase | null {
  const ref = parseMilestoneUrl(url);
  const id = ref ? roomIdFor(ref) : null;
  const room = id ? rooms.find((r) => r.id === id) : undefined;
  return room ? { kind: "ready", preview: { room, asOf: Date.parse(SEED_NOW), source: "seed" } } : null;
}

/** The workspace. Seed rooms come from the page (read through the adapter); live milestones are read from GitHub in the browser. */
export function ForecastWorkspace({ initialUrl, rooms }: { initialUrl: string; rooms: Room[] }) {
  const router = useRouter();
  const adapter = getAdapter();
  const examples = rooms.filter((r) => r.status === "trading").slice(0, 4);
  const [url, setUrl] = useState(initialUrl);
  const [phase, setPhase] = useState<Phase>(() => (initialUrl && seedPreview(initialUrl, rooms)) || { kind: "idle" });
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  async function read(target: string) {
    const ref = parseMilestoneUrl(target);
    if (!ref) {
      setPhase({ kind: "error", message: "That is not a milestone link. Expected github.com/owner/repo/milestone/12." });
      return;
    }
    setOpenError(null);
    const seeded = seedPreview(target, rooms);
    if (seeded) {
      setPhase(seeded);
      return;
    }
    setPhase({ kind: "loading" });
    try {
      const now = Date.now();
      const live = await fetchMilestone(ref);
      setPhase({ kind: "ready", preview: { room: roomFromLive(ref, live, now), asOf: now, source: "github" } });
    } catch (e) {
      setPhase({ kind: "error", message: e instanceof GithubError || e instanceof Error ? e.message : "GitHub did not answer." });
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void read(url);
  }

  async function open(p: Preview) {
    setOpening(true);
    setOpenError(null);
    const m = modelAt(p.room, p.asOf);
    try {
      await adapter.createMarket({
        roomId: p.room.id,
        question: questionFor(p.room),
        seedPrice: m.probability,
        endTs: Math.floor(Date.parse(p.room.dueOn) / 1000),
        liquidity: p.room.liquidity,
      });
      router.push(`/forecast/${p.room.id}`);
    } catch (e) {
      setOpening(false);
      setOpenError(e instanceof Error ? `The market did not open: ${e.message}` : "The market did not open. Try again.");
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Paste a GitHub milestone</CardTitle>
          <CardDescription>
            Any public repository works. Velmar reads the milestone and its issues with two keyless GitHub requests.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="milestone-url" className="sr-only">
              Milestone URL
            </label>
            <Input
              id="milestone-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/owner/repo/milestone/12"
              autoComplete="off"
            />
            <Button type="submit" variant="ink" disabled={phase.kind === "loading"}>
              {phase.kind === "loading" ? "Reading..." : "Read milestone"}
            </Button>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-deep">Seed examples:</span>
            {examples.map((r) => (
              <Button
                key={r.id}
                size="sm"
                variant="onCard"
                onClick={() => {
                  const u = milestoneUrlForRoom(r);
                  setUrl(u);
                  void read(u);
                }}
              >
                {r.milestoneTitle}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {phase.kind === "idle" && (
        <p className="max-w-[68ch] rounded-md border border-line p-4">
          Nothing loaded yet. Paste a milestone link above or pick a seed example.
        </p>
      )}
      {phase.kind === "loading" && (
        <p className="max-w-[68ch] rounded-md border border-line p-4">Reading the milestone and its issues from GitHub...</p>
      )}
      {phase.kind === "error" && <p className="max-w-[68ch] rounded-md bg-bad p-4 text-on-accent">{phase.message}</p>}
      {phase.kind === "ready" && (
        <PreviewCard
          preview={phase.preview}
          opening={opening}
          simulated={adapter.mode === "fake"}
          onOpen={() => void open(phase.preview)}
        />
      )}
      {openError && (
        <p className="max-w-[68ch] rounded-md bg-bad p-4 text-on-accent" role="alert">
          {openError}
        </p>
      )}
    </div>
  );
}

function PreviewCard({ preview, opening, simulated, onOpen }: { preview: Preview; opening: boolean; simulated: boolean; onOpen: () => void }) {
  const { room, asOf, source } = preview;
  const m = modelAt(room, asOf);
  const resolved = room.status !== "trading";
  return (
    <Card className="velmar-enter">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="onCard">{room.repo}</Badge>
          <Badge variant={source === "github" ? "ok" : "warn"}>{source === "github" ? "read live from GitHub" : "seed example"}</Badge>
        </div>
        <CardTitle className="text-2xl">{questionFor(room)}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="font-display text-6xl font-semibold">{pct(m.probability)}</p>
        <p className="max-w-[68ch] leading-relaxed">
          {room.closures.length} issues closed since {fmtDay(room.createdAt)} gives a closure rate of {m.lambda.toFixed(2)} a day. With{" "}
          {m.remaining} still open and {m.daysLeft.toFixed(1)} days to {fmtDay(room.dueOn)}, a Poisson burndown puts the chance of
          closing all of them at {pct(m.probability)}. That becomes the market&apos;s opening price.
        </p>
        {resolved && (
          <p className="rounded-md bg-warn p-3">
            This milestone is already settled on GitHub. Its room opens read-only with the final outcome.
          </p>
        )}
      </CardContent>
      <CardFooter className="flex-wrap">
        <Button size="lg" variant="ink" onClick={onOpen} disabled={opening}>
          {opening ? "Opening the room..." : resolved ? "Open the settled room" : `Open the market at ${pct(m.probability)}`}
        </Button>
        {simulated && (
          <span className="text-sm text-deep">
            Simulated market: opening it sends no devnet transaction yet. The price still follows the pm-AMM curve.
          </span>
        )}
      </CardFooter>
    </Card>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { LandingChart, type LandingRoom } from "@/components/landing-chart";
import { SceneSlot } from "@/components/scene-slot";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { getAdapter } from "@/lib/adapter";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import { ALARM_GAP, points, snapshot } from "@/lib/model";
import { BURNER_START_BALANCE } from "@/lib/pm-amm";
import type { Room } from "@/lib/types";

export const metadata: Metadata = {
  title: { absolute: "Velmar: will the milestone ship on time?" },
};

const asOf = Date.parse(SEED_NOW);
const CHART_ROOM_IDS = [FEATURED_ROOM_ID, "fernwood-oss--loam--22", "quillstack--quill--9"];

export default async function Home() {
  const rooms = await getAdapter().listRooms();
  const byId = new Map(rooms.map((r) => [r.id, r] as const));

  const chartRooms: LandingRoom[] = CHART_ROOM_IDS.map((id) => byId.get(id))
    .filter((r): r is Room => r !== undefined)
    .map((r) => {
      const s = snapshot(r, asOf);
      return { id: r.id, title: r.milestoneTitle, repo: r.repo, model: s.model, market: s.market, alarm: s.alarm, series: s.series };
    });

  const ladder = rooms
    .filter((r) => r.status === "trading")
    .map((r) => ({ room: r, snap: snapshot(r, asOf) }))
    .sort((a, b) => Math.abs(b.snap.gap) - Math.abs(a.snap.gap));

  const featured = byId.get(FEATURED_ROOM_ID);

  return (
    <div className="velmar-bands">
      <section className="bg-ground">
        <div className="velmar-enter mx-auto max-w-5xl space-y-10 px-5 py-20">
          <h1 className="max-w-[18ch] text-5xl font-semibold leading-[1.05] md:text-7xl">
            Will the release ship on time? Ask the team&apos;s money, not the standup.
          </h1>
          <SceneSlot
            n={1}
            alt="A cream milestone board on a terracotta wall, most issue cards crossed off, a split yellow and cream pennant waiting at the finish post"
            width={960}
            height={640}
            className="rounded-md"
          />
        </div>
      </section>

      <section className="bg-surface">
        <div className="velmar-enter mx-auto max-w-5xl space-y-8 px-5 py-20">
          <h2 className="max-w-[30ch] text-3xl font-semibold leading-tight md:text-5xl">
            Velmar fits a closure rate to the milestone&apos;s closed issues, opens a pm-AMM market at the burndown&apos;s odds, and lets
            the team&apos;s trades move it.
          </h2>
          {chartRooms.length > 0 ? (
            <LandingChart rooms={chartRooms} />
          ) : (
            <EmptyState message="No rooms to chart yet. Open one from the workspace." ctaLabel="Forecast a milestone" ctaHref="/forecast" />
          )}
        </div>
      </section>

      <section className="bg-deep">
        <div className="velmar-enter mx-auto max-w-5xl space-y-8 px-5 py-20">
          <h2 className="max-w-[30ch] text-3xl font-semibold leading-tight md:text-5xl">
            When price and burndown drift {Math.round(ALARM_GAP * 100)} points apart, the manager hears it this week, not in the last week of the sprint.
          </h2>
          {ladder.length === 0 && (
            <EmptyState message="No rooms are trading right now, so there is no gap to rank." ctaLabel="Open a room" ctaHref="/forecast" />
          )}
          <ol className="space-y-5" aria-label="Open rooms ranked by gap between burndown and team price">
            {ladder.map(({ room, snap }) => (
              <li key={room.id}>
                <Link href={`/forecast/${room.id}`} className="group block space-y-2">
                  <span className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold underline-offset-4 group-hover:underline">{room.milestoneTitle}</span>
                    <span className="text-sm">
                      {snap.alarm ? `alarm, ${points(snap.gap)} points` : `${points(snap.gap)} points apart`}
                    </span>
                  </span>
                  <span className="relative block h-3 rounded-md bg-surface">
                    <span
                      className="absolute top-1/2 h-5 w-1 -translate-y-1/2 bg-ink"
                      style={{ left: `calc(${(snap.model * 100).toFixed(1)}% - 2px)` }}
                      title="burndown model"
                    />
                    <span
                      className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-sm bg-primary"
                      style={{ left: `calc(${(snap.market * 100).toFixed(1)}% - 8px)` }}
                      title="team price"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="text-sm">Cream tick: burndown model. Yellow square: the team&apos;s price. Left is 0%, right is 100%.</p>
        </div>
      </section>

      <section className="bg-ground">
        <div className="velmar-enter mx-auto max-w-5xl space-y-10 px-5 py-20">
          <h2 className="max-w-[30ch] text-3xl font-semibold leading-tight md:text-5xl">
            Teammates join from an invite link with a burner wallet and {BURNER_START_BALANCE} play mUSDC, so a 20 mUSDC opinion costs a fraction of a cent
            in Solana fees.
          </h2>
          <SceneSlot
            n={2}
            alt="Two phones side by side on a terracotta table, one tapping a cream-yellow YES button and the other a cream NO button, small coins passing between them"
            width={960}
            height={640}
            className="rounded-md"
          />
        </div>
      </section>

      <section className="bg-surface">
        <div className="velmar-enter mx-auto max-w-5xl space-y-10 px-5 py-20">
          <h2 className="max-w-[30ch] text-3xl font-semibold leading-tight md:text-5xl">
            Close the milestone on GitHub and the market settles itself on Solana at its end time, with nobody pressing a button.
          </h2>
          <SceneSlot
            n={3}
            alt="A closed milestone card with a full progress bar on the left and a round cream-yellow seal stamped RESOLVED YES on the right"
            width={960}
            height={640}
            className="rounded-md"
          />
        </div>
      </section>

      <section className="bg-primary text-on-accent">
        <div className="velmar-enter mx-auto max-w-5xl space-y-8 px-5 py-20">
          <h2 className="max-w-[26ch] text-3xl font-semibold leading-tight md:text-5xl">
            Open the {featured ? featured.milestoneTitle : "example"} room and take a side before the standup does.
          </h2>
          <Button asChild size="lg" variant="ink">
            <Link href={`/forecast?example=${FEATURED_ROOM_ID}`}>Open the example room</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}

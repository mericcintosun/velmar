import type { Metadata } from "next";
import Link from "next/link";
import { AddressChip } from "@/components/address-chip";
import { LandingChart, type LandingRoom } from "@/components/landing-chart";
import { SceneSlot } from "@/components/scene-slot";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { getAdapter } from "@/lib/adapter";
import { explorerUrl } from "@/lib/config";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import devnetProofJson from "@/lib/data/devnet-proof.json";
import { ALARM_GAP, pct, points, snapshot } from "@/lib/model";
import { PM_AMM_PROGRAM_ID } from "@/lib/pm-amm";
import type { Room } from "@/lib/types";

/** Written by `npm run proof` after a full devnet lifecycle; `liveRoomPath` only by a human. */
interface DevnetProof {
  market: string | null;
  createSig: string | null;
  swapSig: string | null;
  resolveSig: string | null;
  claimSig: string | null;
  ranAt: string | null;
  liveRoomPath: string | null;
}
const devnetProof: DevnetProof = devnetProofJson as DevnetProof;
const LINK = "inline-flex min-h-11 items-center font-semibold underline underline-offset-4";

export const metadata: Metadata = {
  title: { absolute: "Velmar: will it ship on time?" },
};

const asOf = Date.parse(SEED_NOW);
const CHART_ROOM_IDS = [FEATURED_ROOM_ID, "fernwood-oss--loam--22", "quillstack--quill--9"];
const EXAMPLE_HREF = `/forecast?example=${FEATURED_ROOM_ID}`;
const BAND = "velmar-enter mx-auto max-w-5xl space-y-8 px-5 py-16";
const H2 = "max-w-[34ch] text-3xl font-semibold leading-tight md:text-4xl";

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

  return (
    <div className="velmar-bands">
      <section className="bg-ground">
        <div className="velmar-enter mx-auto max-w-5xl space-y-6 px-5 py-10">
          <h1 className="max-w-[20ch] text-4xl font-semibold leading-[1.05] md:text-6xl">Will the release ship on time?</h1>
          {chartRooms.length > 0 ? (
            <LandingChart rooms={chartRooms} />
          ) : (
            <EmptyState message="No rooms to chart yet. Open one from the workspace." ctaLabel="Forecast a milestone" ctaHref="/forecast" />
          )}
          {typeof devnetProof.resolveSig === "string" && devnetProof.resolveSig.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span>
                The charts above replay sample rooms. A real pm-AMM market on Solana devnet, settled by Velmar&apos;s proof script:{" "}
                <a href={explorerUrl("tx", devnetProof.resolveSig)} target="_blank" rel="noopener noreferrer" className={LINK}>
                  view the transaction
                </a>
              </span>
              <AddressChip address={PM_AMM_PROGRAM_ID} label="pm-AMM program" tone="block" />
              {typeof devnetProof.liveRoomPath === "string" && devnetProof.liveRoomPath.startsWith("/forecast/") && (
                <Link href={devnetProof.liveRoomPath} className={LINK}>
                  See a live room
                </Link>
              )}
            </p>
          )}
          <Button asChild size="lg">
            <Link href={EXAMPLE_HREF}>Open the example room</Link>
          </Button>
        </div>
      </section>

      <section className="bg-surface">
        <div className={BAND}>
          <h2 className={H2}>The burndown sets the opening price, and the team&apos;s trades move it.</h2>
          <SceneSlot n={1} alt="A cream card of falling issue bars on the left, a cream-yellow arrow, and a cream price card with a dashed and a solid line heading to a split yellow and cream pennant" width={1200} height={500} className="rounded-md" />
        </div>
      </section>

      <section className="bg-deep">
        <div className={BAND}>
          <h2 className={H2}>
            A {Math.round(ALARM_GAP * 100)} point gap rings the alarm this week, not in the last one.
          </h2>
          {ladder.length === 0 && (
            <EmptyState message="No rooms are trading right now, so there is no gap to rank." ctaLabel="Open a room" ctaHref="/forecast" />
          )}
          <ol className="space-y-4" aria-label="Open rooms ranked by gap between burndown and team price">
            {ladder.map(({ room, snap }) => (
              <li key={room.id}>
                <Link
                  href={`/forecast/${room.id}`}
                  className="block space-y-2 rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="font-semibold">{room.milestoneTitle}</span>
                    <span className="text-sm">
                      burndown {pct(snap.model)}, team {pct(snap.market)}
                      {snap.alarm ? `, alarm at ${points(snap.gap)} points` : `, ${points(snap.gap)} points apart`}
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
                  <span className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">Open room</span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="text-sm">Cream tick: burndown model. Yellow square: the team&apos;s price. Left is 0%, right is 100%.</p>
        </div>
      </section>

      <section className="bg-ground">
        <div className={BAND}>
          <h2 className={H2}>Teammates trade play mUSDC from a burner wallet, at a fraction of a cent in fees.</h2>
          <SceneSlot n={2} alt="Two terracotta phones with cream screens, one with a lit cream-yellow up arrow button and the other a lit black down arrow button, with yellow coins arcing between them" width={960} height={640} className="rounded-md" />
        </div>
      </section>

      <section className="bg-surface">
        <div className={BAND}>
          <h2 className={H2}>Close the milestone and the market settles itself at its end time.</h2>
          <SceneSlot n={3} alt="A cream milestone card with every box ticked and a full bar, a cream-yellow arrow to a round yellow seal with a black check mark, and a stack of yellow coins beside it" width={960} height={540} className="rounded-md" />
        </div>
      </section>

      <section className="bg-primary text-on-accent">
        <div className={BAND}>
          <h2 className={H2}>Ask the team&apos;s money, not the standup.</h2>
          <Button asChild size="lg" variant="ink">
            <Link href={EXAMPLE_HREF}>Open the example room</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}

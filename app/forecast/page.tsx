import type { Metadata } from "next";
import Link from "next/link";
import { ForecastWorkspace } from "@/components/forecast-workspace";
import { EmptyState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdapter } from "@/lib/adapter";
import { SEED_NOW } from "@/lib/data";
import { milestoneUrlForRoom } from "@/lib/github";
import { pct, questionFor, snapshot } from "@/lib/model";

export const metadata: Metadata = {
  title: "Forecast a milestone",
  description: "Paste a GitHub milestone, see its burndown probability, and open a pm-AMM room for the team.",
};

export default async function ForecastPage({ searchParams }: { searchParams: Promise<{ example?: string }> }) {
  const { example } = await searchParams;
  const rooms = await getAdapter().listRooms();
  const exampleRoom = example ? rooms.find((r) => r.id === example) : undefined;
  const initialUrl = exampleRoom ? milestoneUrlForRoom(exampleRoom) : "";
  const asOf = Date.parse(SEED_NOW);

  return (
    <div className="mx-auto max-w-6xl space-y-14 px-5 py-14">
      <div className="space-y-4">
        <h1 className="text-4xl font-semibold md:text-5xl">Forecast a milestone</h1>
        <p className="max-w-[68ch] text-lg leading-relaxed">
          One link in, one question out: will this milestone close before its due date? The burndown sets the opening price, the team
          trades it, GitHub settles it.
        </p>
      </div>

      <ForecastWorkspace initialUrl={initialUrl} rooms={rooms} />

      <section className="space-y-6" aria-labelledby="rooms-heading">
        <h2 id="rooms-heading" className="text-3xl font-semibold">
          Rooms already trading
        </h2>
        {rooms.length === 0 && (
          <EmptyState message="No rooms yet. Paste a milestone link above to open the first one." ctaLabel="See how a room works" ctaHref="/how" />
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {rooms.map((r) => {
            const s = snapshot(r, asOf);
            return (
              <Link key={r.id} href={`/forecast/${r.id}`} className="block min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Card className="h-full transition-colors hover:bg-primary">
                  <CardHeader>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="onCard">{r.team}</Badge>
                      {r.status === "trading" ? (
                        s.alarm ? <Badge variant="bad">alarm</Badge> : <Badge variant="ok">in step</Badge>
                      ) : (
                        <Badge variant="block">{r.status === "resolved-yes" ? "resolved YES" : "resolved NO"}</Badge>
                      )}
                    </div>
                    <CardTitle>{questionFor(r)}</CardTitle>
                    <CardDescription>{r.repo}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm">
                      Burndown {pct(s.model)}, team {pct(s.market)}, {r.trades.length} trades from {r.members} people.
                    </p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

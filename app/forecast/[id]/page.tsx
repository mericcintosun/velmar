import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RoomView } from "@/components/room-view";
import { ErrorState } from "@/components/states";
import { getAdapter } from "@/lib/adapter";
import { FALLBACK_ROOM_HREF } from "@/lib/adapter/real";
import { parseRoomId } from "@/lib/github";
import { questionFor } from "@/lib/model";
import { marketAddressSchema } from "@/lib/schemas";

type Params = Promise<{ id: string }>;
type Search = Promise<{ m?: string | string[] }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const room = await getAdapter().getRoom(id);
  const ref = parseRoomId(id);
  const title = room ? questionFor(room) : ref ? `${ref.owner}/${ref.repo} milestone #${ref.number}` : "Room not found";
  return { title, description: "A Velmar prediction room: burndown model versus the team's price, settled by GitHub." };
}

export default async function RoomPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { id } = await params;
  const { m } = await searchParams;
  const room = await getAdapter().getRoom(id);
  const ref = parseRoomId(id);
  if (!room && !ref) notFound();
  const rawMarket = typeof m === "string" ? m : null;
  const parsedMarket = rawMarket ? marketAddressSchema.safeParse(rawMarket) : null;
  const marketAddress = parsedMarket?.success ? parsedMarket.data : null;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-5 py-12">
      <Link href="/forecast" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">
        All rooms
      </Link>
      <h1 className="max-w-[24ch] text-4xl font-semibold leading-tight md:text-5xl">
        {room ? questionFor(room) : `Will ${ref?.owner}/${ref?.repo} milestone #${ref?.number} ship on time?`}
      </h1>
      <p className="max-w-[68ch] text-lg leading-relaxed">The burndown&apos;s odds against the team&apos;s price, with the gap that raises the alarm.</p>
      {rawMarket && !marketAddress && (
        <ErrorState
          message="The market address in this link is not a Solana address. The room below opens without a market."
          retryLabel="Open the room link without it"
          retryHref={`/forecast/${id}`}
        >
          <Link href={FALLBACK_ROOM_HREF} className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the simulated example room instead
          </Link>
        </ErrorState>
      )}
      {/* Live (non-seed) rooms are read from GitHub in the browser by RoomView, never on the server. */}
      <RoomView roomId={id} seedRoom={room} marketAddress={marketAddress} />
    </div>
  );
}

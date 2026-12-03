import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RoomView } from "@/components/room-view";
import { getAdapter } from "@/lib/adapter";
import { parseRoomId } from "@/lib/github";
import { questionFor } from "@/lib/model";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const room = await getAdapter().getRoom(id);
  const ref = parseRoomId(id);
  const title = room ? questionFor(room) : ref ? `${ref.owner}/${ref.repo} milestone #${ref.number}` : "Room not found";
  return { title, description: "A Velmar prediction room: burndown model versus the team's price, settled by GitHub." };
}

export default async function RoomPage({ params }: { params: Params }) {
  const { id } = await params;
  const room = await getAdapter().getRoom(id);
  const ref = parseRoomId(id);
  if (!room && !ref) notFound();

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-5 py-12">
      <Link href="/forecast" className="text-sm underline underline-offset-4">
        All rooms
      </Link>
      <h1 className="max-w-[24ch] text-4xl font-semibold leading-tight md:text-5xl">
        {room ? questionFor(room) : `Will ${ref?.owner}/${ref?.repo} milestone #${ref?.number} ship on time?`}
      </h1>
      {/* Live (non-seed) rooms are read from GitHub in the browser by RoomView, never on the server. */}
      <RoomView roomId={id} seedRoom={room} />
    </div>
  );
}

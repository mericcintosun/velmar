import { RoomSkeleton } from "@/components/states";

export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <RoomSkeleton />
    </div>
  );
}

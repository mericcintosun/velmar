import type { NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapter";
import { apiCaught, apiFail, apiOk } from "@/lib/api";
import type { ApiResult, Room } from "@/lib/types";

/** GET /api/rooms/<owner--repo--number>: one room, 404 when the adapter does not know it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse<ApiResult<Room>>> {
  const { id } = await params;
  try {
    const room = await getAdapter().getRoom(id);
    if (!room) return apiFail<Room>("room_not_found", `No room with id ${id}.`, 404);
    return apiOk(room);
  } catch (e) {
    return apiCaught<Room>(e);
  }
}

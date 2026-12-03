import type { NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapter";
import { apiCaught, apiFail, apiOk } from "@/lib/api";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import { modelAt, type ModelSnapshot } from "@/lib/model";
import type { ApiResult, Room } from "@/lib/types";

type Preview = { room: Room; asOf: string; model: ModelSnapshot };

/** GET /api/preview?room=<id>: the room plus its burndown model at the frozen seed clock. */
export async function GET(req: Request): Promise<NextResponse<ApiResult<Preview>>> {
  const id = new URL(req.url).searchParams.get("room") || FEATURED_ROOM_ID;
  try {
    const room = await getAdapter().getRoom(id);
    if (!room) return apiFail<Preview>("room_not_found", `No room with id ${id}.`, 404);
    return apiOk({ room, asOf: SEED_NOW, model: modelAt(room, Date.parse(SEED_NOW)) });
  } catch (e) {
    return apiCaught<Preview>(e);
  }
}

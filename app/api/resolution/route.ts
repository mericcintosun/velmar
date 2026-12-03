import type { NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapter";
import { apiCaught, apiFail, apiOk, readBody } from "@/lib/api";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import type { ApiResult, ResolutionCheck } from "@/lib/types";

/**
 * POST /api/resolution { roomId? }: has the milestone closed, and on which side of its due date?
 * Empty body: the featured room at the frozen seed clock.
 */
export async function POST(req: Request): Promise<NextResponse<ApiResult<ResolutionCheck>>> {
  const body = await readBody(req);
  const id = typeof body.roomId === "string" && body.roomId ? body.roomId : FEATURED_ROOM_ID;
  try {
    const adapter = getAdapter();
    const room = await adapter.getRoom(id);
    if (!room) return apiFail<ResolutionCheck>("room_not_found", `No room with id ${id}.`, 404);
    const check = await adapter.checkResolution({ roomId: room.id, dueOn: room.dueOn, nowMs: Date.parse(SEED_NOW) });
    return apiOk(check);
  } catch (e) {
    return apiCaught<ResolutionCheck>(e);
  }
}

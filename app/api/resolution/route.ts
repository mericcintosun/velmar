import type { NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapter";
import { apiCaught, apiFail, apiOk, parseBody } from "@/lib/api";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import { resolutionBodySchema } from "@/lib/schemas";
import type { ApiResult, ResolutionCheck } from "@/lib/types";

/**
 * POST /api/resolution { roomId? }: has the milestone closed, and on which side of its due date?
 * Empty body: the featured room at the frozen seed clock. Seed rooms only: GitHub is never
 * read on the server.
 */
export async function POST(req: Request): Promise<NextResponse<ApiResult<ResolutionCheck>>> {
  const parsed = await parseBody(req, resolutionBodySchema);
  if (!parsed.ok) return apiFail<ResolutionCheck>("invalid_input", parsed.fail);
  const id = parsed.data.roomId ?? FEATURED_ROOM_ID;
  try {
    const adapter = getAdapter();
    const room = await adapter.getRoom(id);
    if (!room) return apiFail<ResolutionCheck>("room_not_found", `No seed room with id ${id}.`);
    const check = await adapter.checkResolution({ roomId: room.id, dueOn: room.dueOn, nowMs: Date.parse(SEED_NOW) });
    return apiOk(check);
  } catch (e) {
    return apiCaught<ResolutionCheck>(e);
  }
}

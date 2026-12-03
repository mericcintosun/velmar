import type { NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapter";
import { apiCaught, apiFail, apiOk, parseBody } from "@/lib/api";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import { modelAt, questionFor } from "@/lib/model";
import { marketBodySchema } from "@/lib/schemas";
import type { ApiResult, MarketHandle } from "@/lib/types";

/**
 * POST /api/market { roomId? }: opens the room's market at the burndown probability.
 * Empty body: the featured room at the frozen seed clock. Seed rooms only: live rooms open
 * their market in the browser, signed by the creator's burner wallet.
 */
export async function POST(req: Request): Promise<NextResponse<ApiResult<MarketHandle>>> {
  const parsed = await parseBody(req, marketBodySchema);
  if (!parsed.ok) return apiFail<MarketHandle>("invalid_input", parsed.fail);
  const id = parsed.data.roomId ?? FEATURED_ROOM_ID;
  try {
    const adapter = getAdapter();
    const room = await adapter.getRoom(id);
    if (!room) return apiFail<MarketHandle>("room_not_found", `No seed room with id ${id}. Live rooms open from /forecast in the browser.`);
    const handle = await adapter.createMarket({
      roomId: room.id,
      question: questionFor(room),
      seedPrice: modelAt(room, Date.parse(SEED_NOW)).probability,
      endTs: Math.floor(Date.parse(room.dueOn) / 1000),
      liquidity: room.liquidity,
    });
    return apiOk(handle);
  } catch (e) {
    return apiCaught<MarketHandle>(e);
  }
}

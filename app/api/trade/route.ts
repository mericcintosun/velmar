import type { NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapter";
import { apiCaught, apiFail, apiOk, parseBody } from "@/lib/api";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import { snapshot } from "@/lib/model";
import { tradeBodySchema } from "@/lib/schemas";
import type { ApiResult, SwapResult } from "@/lib/types";

/**
 * POST /api/trade { roomId?, side?, amount? }: one swap against the room's current team price.
 * Empty body: 20 mUSDC of NO on the featured room at the frozen seed clock. Seed rooms only.
 */
export async function POST(req: Request): Promise<NextResponse<ApiResult<SwapResult>>> {
  const parsed = await parseBody(req, tradeBodySchema);
  if (!parsed.ok) return apiFail<SwapResult>("invalid_input", parsed.fail);
  const { side, amount } = parsed.data;
  const id = parsed.data.roomId ?? FEATURED_ROOM_ID;
  try {
    const adapter = getAdapter();
    const room = await adapter.getRoom(id);
    if (!room) return apiFail<SwapResult>("room_not_found", `No seed room with id ${id}. Live rooms trade in the browser.`);
    if (room.status !== "trading") return apiFail<SwapResult>("room_resolved", "This room is already resolved.");
    const asOf = Date.parse(SEED_NOW);
    const result = await adapter.executeSwap({
      roomId: room.id,
      side,
      amount,
      price: snapshot(room, asOf).market,
      liquidity: room.liquidity,
      msLeft: Date.parse(room.dueOn) - asOf,
    });
    return apiOk(result);
  } catch (e) {
    return apiCaught<SwapResult>(e);
  }
}

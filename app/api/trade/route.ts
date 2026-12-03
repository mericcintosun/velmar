import type { NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapter";
import { apiCaught, apiFail, apiOk, readBody } from "@/lib/api";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import { snapshot } from "@/lib/model";
import { MAX_TRADE } from "@/lib/pm-amm";
import type { ApiResult, Side, SwapResult } from "@/lib/types";

/**
 * POST /api/trade { roomId?, side?, amount? }: one swap against the room's current team price.
 * Empty body: 20 mUSDC of NO on the featured room at the frozen seed clock.
 */
export async function POST(req: Request): Promise<NextResponse<ApiResult<SwapResult>>> {
  const body = await readBody(req);
  const id = typeof body.roomId === "string" && body.roomId ? body.roomId : FEATURED_ROOM_ID;
  const side: Side = body.side === "YES" ? "YES" : "NO";
  const amount = typeof body.amount === "number" ? body.amount : 20;
  if (!(amount > 0 && amount <= MAX_TRADE)) {
    return apiFail<SwapResult>("bad_amount", `Amount must be above 0 and at most ${MAX_TRADE} mUSDC.`, 400);
  }
  try {
    const adapter = getAdapter();
    const room = await adapter.getRoom(id);
    if (!room) return apiFail<SwapResult>("room_not_found", `No room with id ${id}.`, 404);
    if (room.status !== "trading") return apiFail<SwapResult>("room_resolved", "This room is already resolved.", 409);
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

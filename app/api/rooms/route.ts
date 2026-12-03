import type { NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapter";
import { apiCaught, apiOk } from "@/lib/api";
import type { ApiResult, Room } from "@/lib/types";

/** GET /api/rooms: every room the adapter knows (the seed rooms in fake mode). */
export async function GET(): Promise<NextResponse<ApiResult<Room[]>>> {
  try {
    const rooms = await getAdapter().listRooms();
    return apiOk(rooms);
  } catch (e) {
    return apiCaught<Room[]>(e);
  }
}

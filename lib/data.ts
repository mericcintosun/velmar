// Barrel: keeps every existing `@/lib/data` import valid. The seed lives in
// lib/data/seed.ts and the types in lib/types.ts. Pages and components read rooms
// through getAdapter() in lib/adapter/index.ts, not from here.

export * from "./data/seed";
export type { Closure, OpenIssue, Room, RoomStatus, Side, Trade } from "./types";

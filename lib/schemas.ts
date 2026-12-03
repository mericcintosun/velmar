// Request body schemas. Every POST route parses its body with one of these before any other
// logic. Empty bodies keep their Phase 1 defaults (the featured room at the seed clock).

import { z } from "zod";
import { MAX_TRADE } from "@/lib/pm-amm";

const ROOM_ID = /^[\w.-]+?--[\w.-]+--\d+$/;
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const roomIdSchema = z.string().regex(ROOM_ID, "Room ids look like owner--repo--number.");
export const base58AddressSchema = z.string().regex(BASE58, "A Solana address is 32 to 44 base58 characters.");

export const faucetBodySchema = z.object({ wallet: base58AddressSchema }).strict();

export const marketBodySchema = z.object({ roomId: roomIdSchema.optional() }).strict();

export const tradeBodySchema = z
  .object({
    roomId: roomIdSchema.optional(),
    side: z.enum(["YES", "NO"]).default("NO"),
    amount: z.number().positive().max(MAX_TRADE).default(20),
  })
  .strict();

export const resolutionBodySchema = z.object({ roomId: roomIdSchema.optional() }).strict();

/** The `?m=` query on a room page: a market account address. */
export const marketAddressSchema = base58AddressSchema;

export type FaucetBody = z.infer<typeof faucetBodySchema>;
export type TradeBody = z.infer<typeof tradeBodySchema>;

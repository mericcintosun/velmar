// The adapter seam. Pages, components and API routes call getAdapter() for rooms and
// market actions; they never import a mock or the real adapter directly.
//
// ADAPTER_MODE comes from lib/config.ts (inlined at build time by next.config.ts), so server
// code and client components agree on the mode. Anything other than "real" means fake.
// This is the only place that branches on the mode to pick an adapter.

import { fakeAdapter } from "@/lib/adapter/fake";
import { realAdapter } from "@/lib/adapter/real";
import { ADAPTER_MODE } from "@/lib/config";
import type { AdapterMode, VelmarAdapter } from "@/lib/types";

export type { AdapterMode, VelmarAdapter };

export function adapterMode(): AdapterMode {
  return ADAPTER_MODE;
}

export function getAdapter(): VelmarAdapter {
  return adapterMode() === "real" ? realAdapter : fakeAdapter;
}

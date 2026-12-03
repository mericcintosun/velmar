// The adapter seam. Pages, components and API routes call getAdapter() for rooms and
// market actions; they never import a mock directly.
//
// ADAPTER_MODE is inlined at build time by next.config.ts (`env`), so server code and
// client components agree on the mode. Anything other than "real" means fake.

import { fakeAdapter } from "@/lib/adapter/fake";
import { realAdapter } from "@/lib/adapter/real";
import type { AdapterMode, VelmarAdapter } from "@/lib/types";

export type { AdapterMode, VelmarAdapter };

export function adapterMode(): AdapterMode {
  return process.env.ADAPTER_MODE === "real" ? "real" : "fake";
}

export function getAdapter(): VelmarAdapter {
  return adapterMode() === "real" ? realAdapter : fakeAdapter;
}

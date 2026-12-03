// Real adapter: @pm-amm/sdk on devnet program GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y,
// the PREDICT burner kit and the Velmar room registry. Selected by ADAPTER_MODE=real.
// Not built yet: every method throws until Phase 2 fills it in.

import type { VelmarAdapter } from "@/lib/types";

function notYet(): never {
  throw new Error("Real adapter lands in Phase 2");
}

export const realAdapter: VelmarAdapter = {
  mode: "real",
  async listRooms() {
    return notYet();
  },
  async getRoom() {
    return notYet();
  },
  async fundWallet() {
    return notYet();
  },
  async createMarket() {
    return notYet();
  },
  async executeSwap() {
    return notYet();
  },
  async checkResolution() {
    return notYet();
  },
  async resolveMarket() {
    return notYet();
  },
  async claimWinnings() {
    return notYet();
  },
};

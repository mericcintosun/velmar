// The burner wallet's states for live rooms and live market opening. Pure, no runtime imports.
// components/wallet-panel.tsx renders one named branch per state.
//
//   disconnected   no burner funded yet; a button sets it up
//   connecting     reading balances and asking the faucet
//   wrong-network  the RPC's genesis hash is not devnet's; a button switches to public devnet
//   idle           funded and ready
//   tx-pending     a transaction is on its way; every submit control is disabled
//   tx-confirmed   the last transaction confirmed on devnet
//   tx-rejected    the person pressed Cancel on the in-app confirmation; nothing was sent
//   tx-failed      program or RPC error; the room says whether it re-read the market

export type WalletState =
  | "disconnected"
  | "connecting"
  | "wrong-network"
  | "idle"
  | "tx-pending"
  | "tx-confirmed"
  | "tx-rejected"
  | "tx-failed";

export const WALLET_STATES: readonly WalletState[] = [
  "disconnected",
  "connecting",
  "wrong-network",
  "idle",
  "tx-pending",
  "tx-confirmed",
  "tx-rejected",
  "tx-failed",
];

/** States in which a new transaction may be started (after the inline confirmation). */
export function canSubmit(state: WalletState): boolean {
  return state === "idle" || state === "tx-confirmed" || state === "tx-rejected" || state === "tx-failed";
}

/** A burner with any mUSDC or SOL has been set up before; an empty one has not. */
export function initialStateFor(balances: { usdc: number; sol: number | null }): WalletState {
  return balances.usdc > 0 || (balances.sol ?? 0) > 0 ? "idle" : "disconnected";
}

export const TX_REJECTED_COPY = "You cancelled. Nothing was sent.";

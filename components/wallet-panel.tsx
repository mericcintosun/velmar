"use client";

// The burner wallet for live rooms and live market opening: one hook that owns the state
// machine (lib/wallet-state.ts) and one panel with a named branch per state. Seed rooms and
// fake mode never render it; they keep the one-click simulated flow.

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AddressChip } from "@/components/address-chip";
import { Button } from "@/components/ui/button";
import { getAdapter } from "@/lib/adapter";
import { FALLBACK_ROOM_HREF } from "@/lib/adapter/real";
import { PM_AMM_PROGRAM_ID, SOLANA_FAUCET_URL, explorerUrl } from "@/lib/config";
import { hintOf } from "@/lib/errors";
import { shortAddress } from "@/lib/market-history";
import type { FundedWallet } from "@/lib/types";
import { TX_REJECTED_COPY, initialStateFor, type WalletState } from "@/lib/wallet-state";

export interface BurnerWallet {
  state: WalletState;
  wallet: FundedWallet | null;
  /** Words for the current state (faucet hint, failure hint). */
  detail: string | null;
  lastSignature: string | null;
  setup: () => Promise<void>;
  refresh: () => Promise<void>;
  switchRpc: () => Promise<void>;
  begin: () => void;
  confirmed: (signature: string | null) => void;
  rejected: () => void;
  failed: (hint: string, reread: boolean) => void;
}

/** Wallet state machine for one room. With enabled false it stays idle and reads nothing. */
export function useBurnerWallet(roomId: string | null, enabled: boolean): BurnerWallet {
  const [state, setState] = useState<WalletState>(enabled ? "connecting" : "idle");
  const [wallet, setWallet] = useState<FundedWallet | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [lastSignature, setLastSignature] = useState<string | null>(null);

  /** Network check, then balances only (no faucet): tells a funded burner from a new one. */
  const inspect = useCallback(async () => {
    if (!enabled || !roomId) return;
    setState("connecting");
    setDetail(null);
    try {
      const { isDevnetGenesis } = await import("@/lib/solana");
      if (!(await isDevnetGenesis())) {
        setState("wrong-network");
        return;
      }
      const w = await getAdapter().fundWallet({ roomId, readOnly: true });
      setWallet(w);
      setState(initialStateFor({ usdc: w.balance, sol: w.sol }));
    } catch (e) {
      setDetail(`The balances could not be read: ${hintOf(e)}`);
      setState("disconnected");
    }
  }, [enabled, roomId]);

  useEffect(() => {
    void inspect();
  }, [inspect]);

  /** Airdrop attempt plus the mUSDC faucet, then balances. */
  const setup = useCallback(async () => {
    if (!enabled || !roomId) return;
    setState("connecting");
    setDetail(null);
    try {
      const w = await getAdapter().fundWallet({ roomId });
      setWallet(w);
      setDetail(w.hint);
      setState(w.balance > 0 && !w.needsSol ? "idle" : "disconnected");
    } catch (e) {
      setDetail(`The wallet was not funded: ${hintOf(e)}`);
      setState("disconnected");
    }
  }, [enabled, roomId]);

  /** Re-reads balances without asking any faucet; keeps the current state. */
  const refresh = useCallback(async () => {
    if (!enabled || !roomId) return;
    try {
      setWallet(await getAdapter().fundWallet({ roomId, readOnly: true }));
    } catch (e) {
      setDetail(`The balances could not be read: ${hintOf(e)}`);
    }
  }, [enabled, roomId]);

  const switchRpc = useCallback(async () => {
    const { switchToPublicRpc } = await import("@/lib/solana");
    switchToPublicRpc();
    await inspect();
  }, [inspect]);

  const begin = useCallback(() => {
    setDetail(null);
    setState("tx-pending");
  }, []);
  const confirmed = useCallback((signature: string | null) => {
    setLastSignature(signature);
    setState("tx-confirmed");
  }, []);
  const rejected = useCallback(() => {
    setDetail(null);
    setState("tx-rejected");
  }, []);
  const failed = useCallback((hint: string, reread: boolean) => {
    setDetail(`${hint} ${reread ? "The room re-read the market from devnet before re-enabling the buttons." : "The room could not re-read the market yet; check the explorer before trying again."}`);
    setState("tx-failed");
  }, []);

  return { state, wallet, detail, lastSignature, setup, refresh, switchRpc, begin, confirmed, rejected, failed };
}

/** Burner wallet details: address, balances, and what to do when SOL is missing. */
export function WalletNote({ wallet, onCheck }: { wallet: FundedWallet; onCheck: () => void }) {
  return (
    <div className="space-y-2">
      <p>
        <AddressChip address={wallet.address} label="Burner wallet" tone="card" /> holds {wallet.balance.toFixed(1)} mUSDC and{" "}
        {(wallet.sol ?? 0).toFixed(3)} devnet SOL. Its key stays in this browser, unencrypted in localStorage: devnet play money only.
      </p>
      {wallet.needsSol && (
        <p>
          The devnet airdrop was refused. Send a little devnet SOL to the address above from{" "}
          <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={SOLANA_FAUCET_URL} target="_blank" rel="noopener noreferrer">
            faucet.solana.com
          </a>
          , then check again.
        </p>
      )}
      <Button size="sm" variant="outline" onClick={onCheck}>
        Check balance again
      </Button>
    </div>
  );
}

/** One named branch per wallet state. */
export function WalletPanel({ burner, balanceOverride }: { burner: BurnerWallet; balanceOverride?: number | null }) {
  const { state, detail, lastSignature } = burner;
  const wallet = burner.wallet && balanceOverride != null ? { ...burner.wallet, balance: balanceOverride } : burner.wallet;
  const note = wallet ? <WalletNote wallet={wallet} onCheck={() => void burner.refresh()} /> : null;

  let body: ReactNode;
  switch (state) {
    case "disconnected":
      body = (
        <>
          <p>No burner wallet is funded in this browser yet. Setting it up asks for one devnet SOL airdrop and the PREDICT mUSDC faucet.</p>
          {detail && <p>{detail}</p>}
          {wallet && wallet.needsSol && note}
          <Button size="sm" variant="outline" onClick={() => void burner.setup()}>
            Set up the burner wallet
          </Button>
        </>
      );
      break;
    case "connecting":
      body = <p role="status">Reading the burner&apos;s balances and asking the faucet...</p>;
      break;
    case "wrong-network":
      body = (
        <>
          <p>This RPC is not Solana devnet: its genesis hash does not match. Nothing was sent.</p>
          <Button size="sm" variant="outline" onClick={() => void burner.switchRpc()}>
            Switch to public devnet RPC
          </Button>
        </>
      );
      break;
    case "idle":
      body = (
        <>
          {detail && <p>{detail}</p>}
          {note}
        </>
      );
      break;
    case "tx-pending":
      body = <p role="status">Sending to Solana devnet. The buttons stay off until it confirms or fails.</p>;
      break;
    case "tx-confirmed":
      body = (
        <>
          <p>
            Confirmed on devnet.
            {lastSignature && (
              <>
                {" "}
                <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={explorerUrl("tx", lastSignature)} target="_blank" rel="noopener noreferrer">
                  See it on the explorer
                </a>
                .
              </>
            )}
          </p>
          {note}
        </>
      );
      break;
    case "tx-rejected":
      body = (
        <>
          <p>{TX_REJECTED_COPY}</p>
          {note}
        </>
      );
      break;
    case "tx-failed":
      body = (
        <>
          <p>{detail ?? "The transaction did not go through."}</p>
          <p>
            <Link href={FALLBACK_ROOM_HREF} className="inline-flex min-h-11 items-center underline underline-offset-4">
              Open the simulated example room instead
            </Link>
          </p>
          {note}
        </>
      );
      break;
    default: {
      const unreachable: never = state;
      body = unreachable;
    }
  }

  return (
    <div className="max-w-[68ch] space-y-2 rounded-md border border-line p-4 text-sm leading-relaxed" aria-live="polite">
      {body}
    </div>
  );
}

/**
 * The in-app confirmation a burner needs (it has no wallet popup). One sentence names the action,
 * the amount, the signer and the destination program, with the program's address beside it.
 */
export function ConfirmStep({
  what,
  address,
  onConfirm,
  onCancel,
  disabled,
  note,
}: {
  what: string;
  address: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  disabled: boolean;
  /** One more sentence, for what happens later without asking (automatic settlement). */
  note?: string;
}) {
  return (
    <div className="max-w-[68ch] space-y-3 rounded-md bg-primary p-4 text-sm text-on-accent" role="group" aria-label="Confirm the devnet transaction">
      <p className="font-semibold">
        {what}: one transaction to the pm-AMM program on Solana devnet{address ? `, signed by burner ${shortAddress(address)}` : ""}.
      </p>
      <p>
        <AddressChip address={PM_AMM_PROGRAM_ID} label="pm-AMM program:" tone="card" />
      </p>
      <p>No token approval or delegate is requested; only the amount above leaves the burner.</p>
      {note && <p>{note}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ink" onClick={onConfirm} disabled={disabled}>
          Confirm
        </Button>
        <Button size="sm" variant="onCard" onClick={onCancel} disabled={disabled}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

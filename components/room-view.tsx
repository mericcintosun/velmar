"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AddressChip } from "@/components/address-chip";
import { DevnetProbe } from "@/components/devnet-probe";
import { DivergenceChart } from "@/components/divergence-chart";
import { EmptyState, ErrorState, RoomSkeleton } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Input } from "@/components/ui/input";
import { useRoomData } from "@/components/use-room-data";
import { ConfirmStep, WalletPanel, useBurnerWallet } from "@/components/wallet-panel";
import { getAdapter } from "@/lib/adapter";
import { closeIssues, simulateMilestoneClose } from "@/lib/adapter/fake";
import { FALLBACK_ROOM_HREF } from "@/lib/adapter/real";
import {
  GITHUB_DEMO_CREATOR_POLL_MS,
  GITHUB_FINAL_POLL_MS,
  GITHUB_POLL_MS,
  MARKET_POLL_MS,
  PM_AMM_PROGRAM_ID,
  SETTLE_ONLY_AFTER_END,
} from "@/lib/config";
import { SEED_NOW } from "@/lib/data";
import { hintOf } from "@/lib/errors";
import { milestoneUrlForRoom } from "@/lib/github";
import { marketLabel, winningShares } from "@/lib/market-core";
import { SWAP_FEE_SHARE, shortAddress } from "@/lib/market-history";
import { ALARM_GAP, divergence, fmtDay, fmtTime, modelAt, outcomeOf, pct, points, questionFor, snapshot, type SeriesPoint } from "@/lib/model";
import { MAX_TRADE, quoteSwap } from "@/lib/pm-amm";
import { explorerUrl } from "@/lib/solana";
import { clearRoomMemory, recallMarket } from "@/lib/store";
import type { ChainQuotes, Room, RoomStatus, Side, Trade } from "@/lib/types";
import { canSubmit } from "@/lib/wallet-state";
import { runOnce } from "@/lib/write-guard";

const adapter = getAdapter();
/** Seed rooms: how often the room asks the adapter whether the milestone closed. */
const SEED_POLL_MS = 3_000;
/** Settlement attempts before the room stops and shows a retry: the first, plus one after a fresh chain read. */
const MAX_SETTLE_ATTEMPTS = 2;
/** setTimeout cannot wait longer than about 24 days; longer waits re-arm. */
const MAX_TIMER_MS = 2_000_000_000;

interface Wallet {
  address: string;
  balance: number;
  yes: number;
  no: number;
  simulated: boolean;
}

interface SentTx {
  label: string;
  signature: string;
}

export function RoomView({ roomId, seedRoom, marketAddress = null }: { roomId: string; seedRoom: Room | null; marketAddress?: string | null }) {
  const data = useRoomData({ roomId, seedRoom, marketAddress });
  const { room, setRoom, asOf, onChain, hasMarket, market, githubClose, isCreator, demoMarket, refreshMarket, refreshHistory } = data;
  const burner = useBurnerWallet(roomId, hasMarket);

  const [localTrades, setLocalTrades] = useState<Trade[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [amount, setAmount] = useState("20");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pendingTrade, setPendingTrade] = useState<{ side: Side; amount: number } | null>(null);
  /** Set when the simulated GitHub close happened; cleared once the room notices it. */
  const [closePending, setClosePending] = useState<string | null>(null);
  const [sent, setSent] = useState<SentTx[]>([]);
  const [settleTick, setSettleTick] = useState(0);
  const [settleFailures, setSettleFailures] = useState(0);
  const [settleError, setSettleError] = useState<string | null>(null);
  const [remembered, setRemembered] = useState<string | null>(null);
  const settleAttempts = useRef(0);
  const checking = useRef(false);

  const addSent = useCallback((label: string, signature: string | null) => {
    if (signature) setSent((prev) => (prev.some((s) => s.signature === signature) ? prev : [...prev, { label, signature }]));
  }, []);

  // Simulated wallet (seed rooms and fake mode). A live market uses the burner panel instead.
  useEffect(() => {
    if (onChain) return;
    let alive = true;
    adapter
      .fundWallet({ roomId })
      .then((w) => alive && setWallet({ address: w.address, balance: w.balance, simulated: w.simulated, yes: 0, no: 0 }))
      .catch((e: unknown) => alive && setNote(`The wallet was not funded: ${hintOf(e)}`));
    return () => {
      alive = false;
    };
  }, [onChain, roomId]);

  // A room link without ?m=: offer the last market this browser opened for it (never a redirect).
  useEffect(() => {
    if (onChain && !marketAddress) setRemembered(recallMarket(roomId));
  }, [onChain, marketAddress, roomId]);

  const marketResolved = market?.resolved ?? false;
  const marketEnd = market?.endTs ?? null;
  const marketPrice = market?.price ?? null;

  // Live markets: the trade estimate from the market's own depth, re-read when the amount or the
  // price changes. Null keeps the local-curve estimate and says so.
  const [chainQuote, setChainQuote] = useState<ChainQuotes | null>(null);
  useEffect(() => {
    const value = Number(amount);
    if (!hasMarket || !marketAddress || marketResolved || marketPrice === null || !Number.isFinite(value) || value <= 0 || value > MAX_TRADE) {
      setChainQuote(null);
      return;
    }
    let alive = true;
    const address: string = marketAddress;
    const id = window.setTimeout(() => {
      adapter
        .quoteChain({ roomId, marketAddress: address, amount: value })
        .then((q) => alive && setChainQuote(q))
        .catch(() => alive && setChainQuote(null));
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [hasMarket, marketAddress, marketResolved, marketPrice, amount, roomId]);

  // Settlement: only the creator's burner (the market authority, compared with this browser's
  // burner address read on its own, not with the funding result) sends it, only once the
  // pm-AMM allows it, and never twice at once. resolveMarket reads the chain first.
  useEffect(() => {
    const outcome: Side | null = githubClose?.outcome ?? null;
    if (!hasMarket || !marketAddress || marketResolved || !outcome || !githubClose || marketEnd === null || !isCreator) return;
    const waitMs = SETTLE_ONLY_AFTER_END ? marketEnd * 1000 - Date.now() : 0;
    if (waitMs > 0) {
      const id = window.setTimeout(() => setSettleTick((t) => t + 1), Math.min(waitMs + 1_500, MAX_TIMER_MS));
      return () => window.clearTimeout(id);
    }
    if (settleAttempts.current >= MAX_SETTLE_ATTEMPTS) return;
    void runOnce(`settle:${marketAddress}`, async () => {
      settleAttempts.current += 1;
      try {
        const res = await adapter.resolveMarket({ roomId, outcome, closedAt: githubClose.closedAt, marketAddress });
        addSent(`Settled ${outcome}`, res.signature);
        setSettleError(null);
        setNote(`${githubClose.detail} The room settled the market ${outcome} by itself. Nobody pressed a button.`);
      } catch (e) {
        setSettleError(hintOf(e));
        setSettleFailures((n) => n + 1);
        if (settleAttempts.current < MAX_SETTLE_ATTEMPTS) window.setTimeout(() => setSettleTick((t) => t + 1), MARKET_POLL_MS);
      } finally {
        await refreshMarket();
      }
    });
  }, [hasMarket, marketAddress, marketResolved, githubClose, marketEnd, isCreator, roomId, settleTick, addSent, refreshMarket]);

  /** Not a settle button: re-reads the market and lets the automatic settlement try again. It never picks an outcome. */
  async function retrySettlement() {
    await refreshMarket();
    settleAttempts.current = 0;
    setSettleFailures(0);
    setSettleError(null);
    setSettleTick((t) => t + 1);
  }

  const end = asOf + localTrades.length * 60_000;

  // The room as the screen shows it. With a live market, resolved status comes from the chain.
  const viewRoom = useMemo<Room | null>(() => {
    if (!room) return null;
    if (!hasMarket) return room;
    const status: RoomStatus = market?.resolved ? (market.outcome === "NO" ? "resolved-no" : "resolved-yes") : "trading";
    return { ...room, status, trades: [] };
  }, [room, hasMarket, market]);

  const snap = useMemo(() => {
    if (!viewRoom) return null;
    if (!hasMarket) return snapshot(viewRoom, end, localTrades);
    const base = snapshot(viewRoom, end, []);
    if (!market) return base;
    // Model line from the burndown; team line from the market's devnet history.
    const series: SeriesPoint[] = [
      ...base.series.map((p) => ({ ...p, market: null })),
      ...data.teamSeries.map((p) => ({ t: p.t, model: modelAt(viewRoom, p.t).probability, market: p.price })),
    ].sort((a, b) => a.t - b.t);
    const model = modelAt(viewRoom, end).probability;
    return { ...divergence(model, market.price), series };
  }, [viewRoom, hasMarket, end, localTrades, market, data.teamSeries]);

  // Applies an outcome the room has observed, for simulated markets. Only ever called from a
  // resolution check, never from a button: nobody presses settle.
  const resolveWith = useCallback(
    async (roomIdToResolve: string, outcome: Side, closedAt: string | null, detail: string) => {
      try {
        const res = await adapter.resolveMarket({ roomId: roomIdToResolve, outcome, closedAt });
        setRoom((prev) =>
          prev && prev.id === roomIdToResolve ? { ...prev, status: outcome === "YES" ? "resolved-yes" : "resolved-no", closedAt } : prev
        );
        setClosePending(null);
        setNote(`${detail} The room resolved ${outcome} by itself${res.signature ? "" : " (simulated, no transaction)"}.`);
      } catch (e) {
        setNote(`The room could not resolve: ${hintOf(e)}`);
      }
    },
    [setRoom]
  );

  // Live room on a simulated market (fake mode): the GitHub poll in useRoomData found the outcome.
  const roomStatus = room?.status ?? null;
  const roomSource = room?.source ?? null;
  useEffect(() => {
    if (onChain || roomSource !== "github" || roomStatus !== "trading" || !githubClose?.outcome) return;
    void resolveWith(roomId, githubClose.outcome, githubClose.closedAt, githubClose.detail);
  }, [onChain, roomSource, roomStatus, githubClose, roomId, resolveWith]);

  // Seed rooms: ask the adapter every 3 seconds whether the milestone closed. The
  // simulated close button only records a close time; this poll is what settles the room.
  useEffect(() => {
    if (!room || room.source !== "seed" || room.status !== "trading") return;
    const target = { roomId: room.id, dueOn: room.dueOn, nowMs: end };
    const id = window.setInterval(() => {
      if (checking.current) return;
      checking.current = true;
      adapter
        .checkResolution(target)
        .then((r) => (r.outcome ? resolveWith(target.roomId, r.outcome, r.closedAt, r.detail) : undefined))
        .catch((e: unknown) => setNote(`Resolution check failed: ${hintOf(e)}`))
        .finally(() => {
          checking.current = false;
        });
    }, SEED_POLL_MS);
    return () => window.clearInterval(id);
  }, [room, end, resolveWith]);

  if (data.loadError) {
    return (
      <ErrorState title="GitHub read failed" message={data.loadError} onRetry={data.retryLoad}>
        <Link href={FALLBACK_ROOM_HREF} className="inline-flex min-h-11 items-center underline underline-offset-4">
          Open the simulated example room instead
        </Link>
      </ErrorState>
    );
  }
  if (!room || !viewRoom || !snap) {
    return <RoomSkeleton label="Reading the milestone and its issues from GitHub..." />;
  }

  const label = marketLabel(adapter.mode, room.source);
  const noMarket = onChain && !marketAddress;
  const outcome = outcomeOf(viewRoom);
  const marketLoaded = market !== null;
  const trading = outcome === null && !noMarket && !data.mismatch && (!hasMarket || (marketLoaded && Date.now() / 1000 < (marketEnd ?? 0)));
  const shownWallet: Wallet | null = hasMarket
    ? market && data.walletAddress
      ? { address: data.walletAddress, balance: market.usdc, yes: market.yes, no: market.no, simulated: false }
      : null
    : wallet;
  const amt = Number(amount);
  const nextAt = end + 60_000;
  const msLeft = hasMarket && marketEnd !== null ? marketEnd * 1000 - Date.now() : Date.parse(room.dueOn) - nextAt;
  const validAmount = Number.isFinite(amt) && amt > 0 && amt <= MAX_TRADE && !!shownWallet && amt <= shownWallet.balance;
  // Live markets: the 2% fee comes off the amount before it reaches the curve.
  const curveAmount = validAmount ? (hasMarket ? amt * (1 - SWAP_FEE_SHARE) : amt) : 0;
  const quote = (side: Side) => quoteSwap({ price: snap.market, liquidity: room.liquidity, msLeft, side, amount: curveAmount });
  const chainYes = hasMarket ? (chainQuote?.YES ?? null) : null;
  const chainNo = hasMarket ? (chainQuote?.NO ?? null) : null;
  const winning = hasMarket
    ? market?.resolved
      ? winningShares(market.outcome, market)
      : 0
    : shownWallet && outcome
      ? outcome === "YES"
        ? shownWallet.yes
        : shownWallet.no
      : 0;
  const allTrades = [...room.trades, ...localTrades].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const walletReady = !hasMarket || canSubmit(burner.state);
  const submitOff = !trading || !validAmount || busy || !walletReady || pendingTrade !== null;

  /** Seed rooms and fake mode: one click, simulated. Live markets: an inline confirmation first. */
  function requestTrade(side: Side) {
    if (submitOff) return;
    if (hasMarket) setPendingTrade({ side, amount: amt });
    else void tradeSimulated(side, amt);
  }

  async function tradeSimulated(side: Side, value: number) {
    if (!room || !snap || !shownWallet) return;
    setBusy(true);
    try {
      const res = await adapter.executeSwap({ roomId: room.id, side, amount: value, price: snap.market, liquidity: room.liquidity, msLeft });
      setLocalTrades((prev) => [...prev, { at: new Date(nextAt).toISOString(), trader: "you", side, amount: value }]);
      setWallet({
        ...shownWallet,
        balance: shownWallet.balance - value,
        yes: shownWallet.yes + (side === "YES" ? res.shares : 0),
        no: shownWallet.no + (side === "NO" ? res.shares : 0),
      });
      setNote(`Bought ${res.shares.toFixed(1)} ${side} for ${value} mUSDC. Price moved ${pct(res.priceBefore)} to ${pct(res.priceAfter)}.`);
    } catch (e) {
      setNote(`The trade did not go through: ${hintOf(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function confirmTrade() {
    const pick = pendingTrade;
    if (!room || !snap || !pick || !marketAddress) return;
    setPendingTrade(null);
    await runOnce(`swap:${marketAddress}`, async () => {
      setBusy(true);
      burner.begin();
      try {
        const res = await adapter.executeSwap({
          roomId: room.id,
          side: pick.side,
          amount: pick.amount,
          price: snap.market,
          liquidity: room.liquidity,
          msLeft,
          marketAddress,
        });
        await Promise.all([refreshMarket(), refreshHistory()]);
        burner.confirmed(res.signature);
        setNote(`Bought ${res.shares.toFixed(1)} ${pick.side} for ${pick.amount} mUSDC. Price moved ${pct(res.priceBefore)} to ${pct(res.priceAfter)}.`);
      } catch (e) {
        // Status unknown: re-read the market and its history before the buttons come back.
        const [reread] = await Promise.all([refreshMarket(), refreshHistory()]);
        burner.failed(`The trade did not go through: ${hintOf(e)}`, reread);
      } finally {
        setBusy(false);
      }
    });
  }

  function cancelTrade() {
    setPendingTrade(null);
    burner.rejected();
  }

  async function claim() {
    if (!room || !shownWallet || winning <= 0) return;
    if (!hasMarket) {
      setBusy(true);
      try {
        const res = await adapter.claimWinnings({ roomId: room.id, shares: winning });
        setWallet({ ...shownWallet, balance: shownWallet.balance + res.payout, yes: 0, no: 0 });
        setNote(`Claimed ${res.payout.toFixed(1)} mUSDC (simulated, no transaction).`);
      } catch (e) {
        setNote(`The claim did not go through: ${hintOf(e)}`);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!marketAddress) return;
    await runOnce(`claim:${marketAddress}`, async () => {
      setBusy(true);
      burner.begin();
      try {
        const res = await adapter.claimWinnings({ roomId: room.id, shares: winning, marketAddress });
        addSent(`Claimed ${res.payout.toFixed(1)} mUSDC`, res.signature);
        await refreshMarket();
        burner.confirmed(res.signature);
        setNote(`Claimed ${res.payout.toFixed(1)} mUSDC.`);
      } catch (e) {
        const reread = await refreshMarket();
        burner.failed(`The claim did not go through: ${hintOf(e)}`, reread);
      } finally {
        setBusy(false);
      }
    });
  }

  function simulateCloseTwoIssues() {
    if (!room || room.openIssues.length === 0) return;
    const at = new Date(end).toISOString();
    const next = closeIssues(room, 2, at);
    const closed = room.openIssues.slice(0, 2).map((i) => `#${i.number}`);
    const before = modelAt(room, end).probability;
    const after = modelAt(next, end).probability;
    setRoom(() => next);
    setNote(`Simulated: ${closed.join(" and ")} closed at ${fmtTime(at)}. The burndown model moved ${pct(before)} to ${pct(after)}.`);
  }

  function simulateCloseMilestone() {
    if (!room) return;
    const at = new Date(end).toISOString();
    simulateMilestoneClose(room.id, at);
    setClosePending(at);
    setNote(null);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setNote(`Copy failed. The room link is ${window.location.href}`);
    }
  }

  function forgetMarket() {
    clearRoomMemory(roomId);
    setRemembered(null);
  }

  const summary = `${room.milestoneTitle}: burndown model ${pct(snap.model)}, team price ${pct(snap.market)}, gap ${points(snap.gap)} points. ${snap.headline}`;
  const ruleEnd = hasMarket && marketEnd !== null && demoMarket ? fmtTime(marketEnd * 1000) : fmtDay(room.dueOn);
  const badgeText = outcome
    ? `resolved ${outcome}`
    : noMarket
      ? "no market open"
      : hasMarket && marketEnd !== null
        ? Date.now() / 1000 < marketEnd
          ? `trading until ${fmtTime(marketEnd * 1000)}`
          : "market ended, settling"
        : `trading until ${fmtDay(room.dueOn)}`;
  const pollWords = `This tab checks GitHub every ${GITHUB_POLL_MS / 1000} seconds${
    isCreator && demoMarket ? `, every ${GITHUB_DEMO_CREATOR_POLL_MS / 1000} seconds on this short demo market` : ""
  }${isCreator ? `, and every ${GITHUB_FINAL_POLL_MS / 1000} seconds in the last two minutes` : ""}, while it is visible.`;
  const settleStuck = hasMarket && !marketResolved && settleFailures >= MAX_SETTLE_ATTEMPTS;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={outcome === null ? "default" : outcome === "YES" ? "ok" : "bad"}>{badgeText}</Badge>
        <Badge variant="outline">{room.source === "seed" ? "seed room" : "live from GitHub"}</Badge>
        <a className="inline-flex min-h-11 items-center break-all text-sm underline underline-offset-4" href={milestoneUrlForRoom(room)} target="_blank" rel="noopener noreferrer">
          {room.repo} milestone #{room.milestoneNumber}
        </a>
        <Button size="sm" variant="outline" onClick={() => void copyLink()}>
          {copied ? "Link copied" : "Copy room link"}
        </Button>
      </div>

      {/* The chart panel is the first thing under the badges, on every screen size. */}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="min-w-0 space-y-5 rounded-md bg-surface p-5" aria-label="Divergence panel">
          <div className="flex flex-wrap gap-10">
            <div>
              <p className="text-sm">Burndown model</p>
              <p className="font-display text-5xl font-semibold">{pct(snap.model)}</p>
            </div>
            <div>
              <p className="text-sm">{hasMarket ? "Team price on devnet" : "Team price"}</p>
              <p className="font-display text-5xl font-semibold text-primary">{noMarket ? "none" : pct(snap.market)}</p>
            </div>
          </div>
          <DivergenceChart
            series={snap.series}
            drawKey={`${room.id}-${localTrades.length}-${room.closures.length}-${viewRoom.status}-${data.fills.length}`}
            title={`${room.milestoneTitle} divergence chart`}
            summary={summary}
            scrub={{ dueOn: room.dueOn, threshold: ALARM_GAP }}
          />
          {hasMarket && (
            <p className="text-sm">Team line: the opening price, each trade&apos;s average fill price, and the current market price, read from devnet.</p>
          )}
          {data.historyError && (
            <p className="rounded-md bg-warn p-3 text-sm text-on-accent" role="status">
              {data.historyError}
            </p>
          )}
          <p className={snap.alarm ? "rounded-md bg-bad p-3 text-on-accent" : "rounded-md bg-ok p-3 text-on-accent"} role="status">
            {snap.alarm ? `Divergence alarm, ${points(snap.gap)} points: ` : ""}
            {snap.headline}
          </p>
        </section>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Take a side</CardTitle>
              <CardDescription className="break-all">
                {shownWallet
                  ? hasMarket
                    ? `Burner ${shortAddress(shownWallet.address)} holds ${shownWallet.balance.toFixed(1)} mUSDC, ${shownWallet.yes.toFixed(1)} YES, ${shownWallet.no.toFixed(1)} NO on this market.`
                    : `Wallet ${shownWallet.address}${shownWallet.simulated ? " (simulated)" : ""} holds ${shownWallet.balance.toFixed(1)} mUSDC, ${shownWallet.yes.toFixed(1)} YES, ${shownWallet.no.toFixed(1)} NO.`
                  : noMarket
                    ? "Trading opens once a market exists for this room."
                    : hasMarket
                      ? "Reading this browser's burner balances from devnet..."
                      : "Funding a wallet with play mUSDC..."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <label htmlFor="trade-amount" className="text-sm font-semibold">
                Amount in mUSDC (max {MAX_TRADE} per trade)
              </label>
              <Input id="trade-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!trading || burner.state === "tx-pending"} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="ink" disabled={submitOff} onClick={() => requestTrade("YES")}>
                  Buy YES
                </Button>
                <Button variant="onCard" disabled={submitOff} onClick={() => requestTrade("NO")}>
                  Buy NO
                </Button>
              </div>
              {pendingTrade && (
                <ConfirmStep
                  what={`Buy ${pendingTrade.side} for ${pendingTrade.amount} mUSDC (2% fee included)`}
                  address={data.walletAddress}
                  onConfirm={() => void confirmTrade()}
                  onCancel={cancelTrade}
                  disabled={burner.state === "tx-pending"}
                />
              )}
              {trading && validAmount && (
                <div className="space-y-2 text-sm text-deep">
                  <p>
                    {chainYes && chainNo
                      ? `Estimate: YES: ${chainYes.shares.toFixed(1)} shares, price to ${pct(chainYes.priceAfter)}. NO: ${chainNo.shares.toFixed(1)} shares, price to ${pct(chainNo.priceAfter)}.`
                      : `Estimate: YES: ${quote("YES").shares.toFixed(1)} shares, price to ${pct(quote("YES").priceAfter)}. NO: ${quote("NO").shares.toFixed(1)} shares, price to ${pct(quote("NO").priceAfter)}.`}
                  </p>
                  <Disclosure tone="card" summary="How this estimate is made">
                    <p>
                      {chainYes && chainNo
                        ? "Estimate from this market's own reserves on devnet, after the 2% fee. The swap refuses to fill below 95% of this."
                        : hasMarket
                          ? "Estimate from the local pm-AMM curve after the 2% fee, using this room's local liquidity (not the chain's depth)."
                          : "Estimate from the pm-AMM curve with this room's liquidity and the time left to the due date."}
                    </p>
                  </Disclosure>
                </div>
              )}
              {trading && !validAmount && <p className="text-sm text-deep">Enter between 1 and {MAX_TRADE} mUSDC, within your balance.</p>}
              {hasMarket && <WalletPanel burner={burner} balanceOverride={market?.usdc ?? null} />}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Resolution</CardTitle>
              <CardDescription>
                YES once the milestone is closed on GitHub by {ruleEnd}, even with issues left open. NO once that time passes.
                {hasMarket && SETTLE_ONLY_AFTER_END && marketEnd !== null && ` The pm-AMM accepts the settlement from ${fmtTime(marketEnd * 1000)}.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {room.source === "github" && outcome === null && !githubClose && (!hasMarket || marketLoaded) && (
                <div className="space-y-2">
                  <Button size="sm" variant="onCard" onClick={() => void data.checkGithubNow()}>
                    Check GitHub now
                  </Button>
                  {hasMarket && <p className="text-sm text-deep">The room settles the market by itself. There is no settle button.</p>}
                  <Disclosure tone="card" summary="How often this room checks GitHub" className="text-sm">
                    <p>{pollWords} Each check also reads the issues again when GitHub&apos;s counts change.</p>
                  </Disclosure>
                </div>
              )}
              {data.issuesNote && (
                <p className="rounded-md bg-primary p-3 text-sm text-on-accent" role="status">
                  {data.issuesNote}
                </p>
              )}
              {data.ghNote && outcome === null && !githubClose && <p className="text-sm text-deep">{data.ghNote}</p>}
              {hasMarket && !marketResolved && githubClose?.outcome && !settleStuck && (
                <p className="rounded-md bg-warn p-3 text-sm text-on-accent" role="status">
                  {githubClose.outcome === "YES" ? "Milestone closed on GitHub." : githubClose.detail}
                  {marketEnd !== null && SETTLE_ONLY_AFTER_END && Date.now() / 1000 < marketEnd
                    ? ` The pm-AMM allows settlement from ${fmtTime(marketEnd * 1000)}; the room settles ${githubClose.outcome} then.`
                    : ` Settling ${githubClose.outcome} on devnet...`}
                  {!isCreator && " The browser that opened the market sends the settlement; this tab reads the chain."}
                  {settleError && ` Last attempt: ${settleError}`}
                </p>
              )}
              {settleStuck && (
                <ErrorState
                  title="Automatic settlement stopped after two attempts"
                  message={`${settleError ?? "The settlement did not go through."} Retrying re-reads the market and lets the room try again with the outcome GitHub reported. It does not choose an outcome.`}
                  retryLabel="Re-read the market and retry"
                  onRetry={() => void retrySettlement()}
                >
                  <Link href={FALLBACK_ROOM_HREF} className="inline-flex min-h-11 items-center underline underline-offset-4">
                    Open the simulated example room instead
                  </Link>
                </ErrorState>
              )}
              {trading && room.source === "seed" && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="onCard" disabled={room.openIssues.length === 0 || busy} onClick={simulateCloseTwoIssues}>
                      Simulate: close two issues
                    </Button>
                    <Button size="sm" variant="onCard" disabled={closePending !== null} onClick={simulateCloseMilestone}>
                      Simulate: close the milestone on GitHub
                    </Button>
                  </div>
                  <p className="text-sm text-deep">
                    The room checks for a close every {SEED_POLL_MS / 1000} seconds and settles itself. There is no settle button.
                  </p>
                </div>
              )}
              {trading && closePending && (
                <p className="rounded-md bg-warn p-3 text-sm" role="status">
                  Milestone closed. Waiting for the room to notice...
                </p>
              )}
              {outcome !== null && (
                <p className="text-sm">
                  {hasMarket
                    ? `Settled ${outcome} on devnet${githubClose?.closedAt ? ` after the milestone closed ${fmtTime(githubClose.closedAt)}` : ""}.`
                    : `Settled ${outcome} ${room.closedAt ? `after the milestone closed ${fmtTime(room.closedAt)}` : `when ${fmtDay(room.dueOn)} passed with work still open`}.`}
                </p>
              )}
              {winning > 0 && (
                <div className="space-y-2">
                  <p className="text-sm">
                    {hasMarket
                      ? `Claim sends one devnet transaction to the pm-AMM program and pays about ${winning.toFixed(1)} mUSDC to this burner.`
                      : `Claim pays ${winning.toFixed(1)} mUSDC into this tab's simulated wallet. No transaction.`}
                  </p>
                  {hasMarket && <AddressChip address={PM_AMM_PROGRAM_ID} label="pm-AMM program:" tone="card" />}
                  <Button variant="ink" disabled={busy || !walletReady} onClick={() => void claim()}>
                    Claim {winning.toFixed(1)} mUSDC
                  </Button>
                </div>
              )}
              {note && (
                <p className="rounded-md bg-warn p-3 text-sm" aria-live="polite">
                  {note}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {!onChain && (
        <p className="max-w-[68ch] rounded-md border border-line p-3 text-sm leading-relaxed">
          {label}
          {room.source === "seed" && ` Its clock starts at ${fmtTime(SEED_NOW)} and now reads ${fmtTime(end)}.`}
          {room.source === "seed" && adapter.mode === "real" && (
            <>
              {" "}
              <Link href="/forecast" className="underline underline-offset-4">
                Paste a public GitHub milestone
              </Link>{" "}
              to open a live room on the devnet pm-AMM.
            </>
          )}
        </p>
      )}
      {noMarket && (
        <EmptyState message={`${label}. No market is open for this room link yet. Open one from the workspace by pasting this milestone, then share the link it gives you.`} ctaLabel="Open one from the workspace" ctaHref="/forecast">
          {remembered && (
            <>
              <Link href={`/forecast/${roomId}?m=${remembered}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                Last market opened from this browser
              </Link>
              <Button size="sm" variant="ghost" onClick={forgetMarket}>
                Forget it
              </Button>
            </>
          )}
        </EmptyState>
      )}
      {hasMarket && marketAddress && (
        <div className="max-w-[68ch] space-y-2 rounded-md border border-line p-3 text-sm leading-relaxed">
          <p>
            {label}. <AddressChip address={marketAddress} label="Market" />
            {marketEnd !== null ? ` Ends ${fmtTime(marketEnd * 1000)}.` : ""}
          </p>
          {market && (
            <p>
              <AddressChip address={market.authority} label="Market creator, the only wallet that can settle it:" />{" "}
              <span className="font-semibold">{isCreator ? "this browser" : "not this browser"}</span>. Anyone can open a market and send its
              link, so check that the creator is someone on your team.
            </p>
          )}
          {demoMarket && marketEnd !== null && (
            <p>
              Short demo market: it ends at {fmtTime(marketEnd * 1000)}, before the milestone&apos;s due date {fmtDay(room.dueOn)}. YES means the
              milestone closed on GitHub before {fmtTime(marketEnd * 1000)}.
            </p>
          )}
          {!marketLoaded && !data.marketError && !data.mismatch && <p role="status">Reading the market account from devnet...</p>}
          <Disclosure summary="Polling and the pm-AMM program">
            <p>
              Prices, balances and trades are read from devnet every {MARKET_POLL_MS / 1000} seconds while this tab is visible.
            </p>
            <p>
              <AddressChip address={PM_AMM_PROGRAM_ID} label="pm-AMM program:" />
            </p>
          </Disclosure>
        </div>
      )}
      {data.mismatch && (
        <ErrorState title="Wrong market for this room" message={data.mismatch} retryLabel="Read the market again" onRetry={() => void refreshMarket()}>
          <Link href={FALLBACK_ROOM_HREF} className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the simulated example room instead
          </Link>
        </ErrorState>
      )}
      {data.marketError && (
        <ErrorState title="Devnet market read failed" message={data.marketError} retryLabel="Read the market again" onRetry={() => void refreshMarket()}>
          <Link href={FALLBACK_ROOM_HREF} className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the simulated example room instead
          </Link>
        </ErrorState>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Still open</CardTitle>
            <CardDescription>
              {room.openIssues.length === 0
                ? "Every issue in this milestone is closed."
                : `${room.openIssues.length} issues stand between the team and ${fmtDay(room.dueOn)}.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {room.openIssues.map((i) => (
                <li key={i.number}>
                  <span className="font-semibold">#{i.number}</span> {i.title}
                  <span className="text-deep"> {i.assignee ? `(${i.assignee})` : "(unassigned)"}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        {hasMarket ? (
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Transactions</CardTitle>
              <CardDescription>
                {data.fills.length === 0
                  ? "No trades on this market yet. Every browser reads the same list from devnet."
                  : `${data.fills.length} trades read from the market's devnet history, the same in every browser.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.fills.length === 0 && sent.length === 0 && (
                <EmptyState
                  tone="card"
                  message="Nobody has traded yet. Send the team the room link."
                  ctaLabel={copied ? "Link copied" : "Copy the room link"}
                  onCta={() => void copyLink()}
                />
              )}
              <ul className="space-y-2 text-sm">
                {[...data.fills].reverse().map((f) => (
                  <li key={f.signature} className="break-all">
                    {shortAddress(f.trader)} bought {f.side} for {f.gross.toFixed(2)} mUSDC at {pct(f.side === "YES" ? f.price : 1 - f.price)}
                    {f.t !== null ? `, ${fmtTime(f.t)}` : ""}:{" "}
                    <a className="inline-flex min-h-11 items-center underline underline-offset-2" href={explorerUrl("tx", f.signature)} target="_blank" rel="noopener noreferrer">
                      {f.signature.slice(0, 10)}...
                    </a>
                  </li>
                ))}
                {sent.map((s) => (
                  <li key={s.signature} className="break-all">
                    {s.label}:{" "}
                    <a className="inline-flex min-h-11 items-center underline underline-offset-2" href={explorerUrl("tx", s.signature)} target="_blank" rel="noopener noreferrer">
                      {s.signature.slice(0, 10)}...
                    </a>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : (
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Trades</CardTitle>
              <CardDescription>
                {allTrades.length === 0 ? "No trades yet. Share the room link with the team." : `${allTrades.length} trades through the pm-AMM curve.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {allTrades.length === 0 && (
                <EmptyState
                  tone="card"
                  message="Nobody has traded yet. Send the team the room link."
                  ctaLabel={copied ? "Link copied" : "Copy the room link"}
                  onCta={() => void copyLink()}
                />
              )}
              <ul className="space-y-2 text-sm">
                {allTrades.slice(0, 8).map((t, i) => (
                  <li key={`${t.at}-${i}`}>
                    <span className="font-semibold">{t.trader}</span> bought {t.side} for {t.amount} mUSDC
                    <span className="text-deep"> {fmtTime(t.at)}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        <div className="min-w-0">
          <DevnetProbe repo={room.repo} milestoneNumber={room.milestoneNumber} />
        </div>
      </div>
      <p className="sr-only">{questionFor(room)}</p>
    </div>
  );
}

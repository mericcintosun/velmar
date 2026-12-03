"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DevnetProbe } from "@/components/devnet-probe";
import { DivergenceChart } from "@/components/divergence-chart";
import { WalletNote } from "@/components/forecast-workspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getAdapter } from "@/lib/adapter";
import { closeIssues, simulateMilestoneClose } from "@/lib/adapter/fake";
import {
  GITHUB_FINAL_POLL_MS,
  GITHUB_FINAL_WINDOW_MS,
  GITHUB_POLL_MS,
  MARKET_POLL_MS,
  MUSDC_MINT,
  SETTLE_ONLY_AFTER_END,
} from "@/lib/config";
import { SEED_NOW } from "@/lib/data";
import { hintOf } from "@/lib/errors";
import { checkResolution as checkGithubResolution, fetchMilestone, milestoneUrlForRoom, outcomeFor, parseRoomId, roomFromLive } from "@/lib/github";
import { githubPollMs, marketLabel, ruleDeadlineIso, winningShares } from "@/lib/market-core";
import { divergence, fmtDay, fmtTime, modelAt, outcomeOf, pct, points, questionFor, snapshot, type SeriesPoint } from "@/lib/model";
import { MAX_TRADE, quoteSwap } from "@/lib/pm-amm";
import { explorerUrl } from "@/lib/solana";
import type { FundedWallet, MarketState, ResolutionCheck, Room, RoomStatus, Side, Trade } from "@/lib/types";

const adapter = getAdapter();
/** Seed rooms: how often the room asks the adapter whether the milestone closed. */
const SEED_POLL_MS = 3_000;
/** Settlement attempts per page load: the first, plus one after a fresh chain read. Never a loop. */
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
  const ref = useMemo(() => parseRoomId(roomId), [roomId]);
  const [room, setRoom] = useState<Room | null>(seedRoom);
  const [asOf, setAsOf] = useState(() => Date.parse(SEED_NOW));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [localTrades, setLocalTrades] = useState<Trade[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [funded, setFunded] = useState<FundedWallet | null>(null);
  const [amount, setAmount] = useState("20");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  /** Set when the simulated GitHub close happened; cleared once the room notices it. */
  const [closePending, setClosePending] = useState<string | null>(null);
  const checking = useRef(false);

  // ---- Real pm-AMM market state (live GitHub rooms in real mode) ----
  const onChain = adapter.mode === "real" && !seedRoom;
  const hasMarket = onChain && !!marketAddress;
  const [market, setMarket] = useState<MarketState | null>(null);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState<string | null>(null);
  const [pricePoints, setPricePoints] = useState<{ t: number; price: number }[]>([]);
  /** What GitHub says, once the milestone closed or the deadline passed; the chain is settled from it. */
  const [githubClose, setGithubClose] = useState<ResolutionCheck | null>(null);
  const [sent, setSent] = useState<SentTx[]>([]);
  const [ghTick, setGhTick] = useState(0);
  const [settleTick, setSettleTick] = useState(0);
  const settling = useRef(false);
  const settleAttempts = useRef(0);
  const dueRef = useRef<string | null>(seedRoom?.dueOn ?? null);

  const addSent = useCallback((label: string, signature: string | null) => {
    if (signature) setSent((prev) => [...prev, { label, signature }]);
  }, []);

  // Live rooms: read the milestone from GitHub in the browser on arrival.
  useEffect(() => {
    if (seedRoom || !ref) return;
    const controller = new AbortController();
    const now = Date.now();
    fetchMilestone(ref, controller.signal)
      .then((live) => {
        const r = roomFromLive(ref, live, now);
        dueRef.current = r.dueOn;
        setRoom(r);
        setAsOf(now);
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setLoadError(hintOf(e));
      });
    return () => controller.abort();
  }, [seedRoom, ref]);

  // Wallet: the simulated label for seed rooms and fake mode, the burner for a live market.
  const fund = useCallback(async () => {
    try {
      const w = await adapter.fundWallet({ roomId });
      setFunded(w);
      setWallet({ address: w.address, balance: w.balance, simulated: w.simulated, yes: 0, no: 0 });
    } catch (e) {
      setNote(`The wallet was not funded: ${hintOf(e)}`);
    }
  }, [roomId]);

  useEffect(() => {
    if (onChain && !marketAddress) return;
    void fund();
  }, [onChain, marketAddress, fund]);

  // One read of the market account and this burner's balances.
  const refreshMarket = useCallback(async () => {
    if (!hasMarket) return;
    try {
      const m = await adapter.readMarket({ roomId, marketAddress });
      const now = Date.now();
      if (!m) {
        setMismatch("No pm-AMM market exists at the address in this link on devnet.");
        return;
      }
      const due = dueRef.current;
      if (m.mint !== MUSDC_MINT) {
        setMismatch("This link points at a different market: its collateral is not devnet mUSDC.");
      } else if (due && m.endTs > Math.floor(Date.parse(due) / 1000)) {
        setMismatch("This link points at a different market: it ends after this milestone's due date.");
      } else {
        setMismatch(null);
      }
      setMarket(m);
      setMarketError(null);
      setAsOf(now);
      setPricePoints((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.price === m.price && now - last.t < 60_000) return prev;
        return [...prev, { t: now, price: m.price }].slice(-200);
      });
    } catch (e) {
      setMarketError(`Devnet read failed: ${hintOf(e)} The room tries again in ${MARKET_POLL_MS / 1000} seconds.`);
    }
  }, [hasMarket, roomId, marketAddress]);

  // Poll the market every 5 seconds while the tab is visible. Cleared on hidden and on unmount.
  useEffect(() => {
    if (!hasMarket) return;
    let id: number | null = null;
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const start = () => {
      if (id !== null) return;
      void refreshMarket();
      id = window.setInterval(() => void refreshMarket(), MARKET_POLL_MS);
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hasMarket, refreshMarket]);

  const marketLoaded = market !== null;
  const marketResolved = market?.resolved ?? false;
  const marketEnd = market?.endTs ?? null;
  const marketAuthority = market?.authority ?? null;
  const deadlineIso = room ? (hasMarket ? ruleDeadlineIso(room.dueOn, marketEnd) : room.dueOn) : null;

  // After a reload: the milestone may already be closed on GitHub while the chain is not
  // settled yet. The GitHub read on arrival already says so; no extra request needed.
  useEffect(() => {
    if (!hasMarket || !room || !marketLoaded || marketResolved || githubClose || !deadlineIso) return;
    const outcome = outcomeFor(room.closedAt ? "closed" : "open", room.closedAt, deadlineIso, Date.now());
    if (outcome) {
      setGithubClose({
        outcome,
        closedAt: room.closedAt,
        detail: room.closedAt ? `Milestone closed on GitHub ${fmtTime(room.closedAt)}.` : "The deadline passed with the milestone still open.",
      });
    }
  }, [hasMarket, room, marketLoaded, marketResolved, githubClose, deadlineIso]);

  // GitHub poll for a live market: every 60 s, every 10 s in the last 2 minutes before the end.
  useEffect(() => {
    if (!hasMarket || !marketLoaded || marketResolved || githubClose || !deadlineIso || !ref) return;
    const delay = githubPollMs(Date.now(), Date.parse(deadlineIso), GITHUB_POLL_MS, GITHUB_FINAL_POLL_MS, GITHUB_FINAL_WINDOW_MS);
    const id = window.setTimeout(() => {
      if (document.visibilityState !== "visible") {
        setGhTick((t) => t + 1);
        return;
      }
      adapter
        .checkResolution({ roomId, dueOn: deadlineIso, nowMs: Date.now() })
        .then((r) => {
          if (r.outcome) setGithubClose(r);
          else setNote(r.detail);
        })
        .catch((e: unknown) => setNote(hintOf(e)))
        .finally(() => setGhTick((t) => t + 1));
    }, delay);
    return () => window.clearTimeout(id);
  }, [hasMarket, marketLoaded, marketResolved, githubClose, deadlineIso, ref, roomId, ghTick]);

  // Settlement: only the creator's burner (the market authority) sends it, and only once the
  // pm-AMM allows it. Every attempt reads the chain first (inside resolveMarket).
  useEffect(() => {
    const closeOutcome: Side | null = githubClose ? githubClose.outcome : null;
    if (!hasMarket || marketResolved || !githubClose || !closeOutcome || marketEnd === null || !funded || marketAuthority !== funded.address) return;
    const waitMs = SETTLE_ONLY_AFTER_END ? marketEnd * 1000 - Date.now() : 0;
    if (waitMs > 0) {
      const id = window.setTimeout(() => setSettleTick((t) => t + 1), Math.min(waitMs + 1_500, MAX_TIMER_MS));
      return () => window.clearTimeout(id);
    }
    if (settling.current || settleAttempts.current >= MAX_SETTLE_ATTEMPTS) return;
    settling.current = true;
    settleAttempts.current += 1;
    const outcome: Side = closeOutcome;
    adapter
      .resolveMarket({ roomId, outcome, closedAt: githubClose.closedAt, marketAddress })
      .then((res) => {
        addSent(`Settled ${outcome}`, res.signature);
        setNote(`${githubClose.detail} The room settled the market ${outcome} by itself. Nobody pressed a button.`);
      })
      .catch((e: unknown) => {
        setNote(`Settlement did not go through: ${hintOf(e)}`);
        if (settleAttempts.current < MAX_SETTLE_ATTEMPTS) window.setTimeout(() => setSettleTick((t) => t + 1), MARKET_POLL_MS);
      })
      .finally(() => {
        settling.current = false;
        void refreshMarket();
      });
  }, [hasMarket, marketResolved, githubClose, marketEnd, marketAuthority, funded, roomId, marketAddress, settleTick, addSent, refreshMarket]);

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
    // Model line from the burndown; team line from the prices this tab has polled from devnet.
    const series: SeriesPoint[] = [
      ...base.series.map((p) => ({ ...p, market: null })),
      ...pricePoints.map((p) => ({ t: p.t, model: modelAt(viewRoom, p.t).probability, market: p.price })),
    ].sort((a, b) => a.t - b.t);
    const model = modelAt(viewRoom, end).probability;
    return { ...divergence(model, market.price), series };
  }, [viewRoom, hasMarket, end, localTrades, market, pricePoints]);

  // Applies an outcome the room has observed, for simulated markets. Only ever called from a
  // resolution check, never from a button: nobody presses settle.
  const resolveWith = useCallback(async (roomIdToResolve: string, outcome: Side, closedAt: string | null, detail: string) => {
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
  }, []);

  // Live rooms with a simulated market (fake mode): one GitHub read.
  const checkGithub = useCallback(async () => {
    if (!room || room.source !== "github" || !ref || checking.current) return;
    checking.current = true;
    try {
      const r = await checkGithubResolution(ref, room.dueOn, Date.now());
      if (r.outcome) await resolveWith(room.id, r.outcome, r.closedAt, r.detail);
      else setNote(r.detail);
    } catch (e) {
      setNote(hintOf(e));
    } finally {
      checking.current = false;
    }
  }, [room, ref, resolveWith]);

  // "Check GitHub now" on a live devnet market: records the close; the settle effect does the rest.
  const checkGithubForMarket = useCallback(async () => {
    if (!deadlineIso) return;
    try {
      const r = await adapter.checkResolution({ roomId, dueOn: deadlineIso, nowMs: Date.now() });
      if (r.outcome) setGithubClose(r);
      else setNote(r.detail);
    } catch (e) {
      setNote(hintOf(e));
    }
  }, [roomId, deadlineIso]);

  // Live rooms in fake mode: poll GitHub once a minute while the tab is visible and the room trades.
  useEffect(() => {
    if (onChain || !room || room.source !== "github" || room.status !== "trading") return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void checkGithub();
    }, GITHUB_POLL_MS);
    return () => window.clearInterval(id);
  }, [onChain, room, checkGithub]);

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

  if (loadError) {
    return <p className="max-w-[68ch] rounded-md bg-bad p-4 text-on-accent">{loadError}</p>;
  }
  if (!room || !viewRoom || !snap) {
    return <p className="max-w-[68ch] rounded-md border border-line p-4">Reading the milestone and its issues from GitHub...</p>;
  }

  const label = marketLabel(adapter.mode, room.source);
  const noMarket = onChain && !marketAddress;
  const outcome = outcomeOf(viewRoom);
  const trading = outcome === null && !noMarket && !mismatch && (!hasMarket || (marketLoaded && Date.now() / 1000 < (marketEnd ?? 0)));
  const shownWallet: Wallet | null = hasMarket
    ? funded
      ? { address: funded.address, balance: market?.usdc ?? funded.balance, yes: market?.yes ?? 0, no: market?.no ?? 0, simulated: false }
      : null
    : wallet;
  const amt = Number(amount);
  const nextAt = end + 60_000;
  const msLeft = hasMarket && marketEnd !== null ? marketEnd * 1000 - Date.now() : Date.parse(room.dueOn) - nextAt;
  const validAmount = Number.isFinite(amt) && amt > 0 && amt <= MAX_TRADE && !!shownWallet && amt <= shownWallet.balance;
  const quote = (side: Side) => quoteSwap({ price: snap.market, liquidity: room.liquidity, msLeft, side, amount: validAmount ? amt : 0 });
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
  const demoMarket = hasMarket && marketEnd !== null && marketEnd < Math.floor(Date.parse(room.dueOn) / 1000);
  const isCreator = !!funded && !!marketAuthority && funded.address === marketAuthority;

  async function trade(side: Side) {
    if (!room || !snap || !shownWallet || !validAmount) return;
    setBusy(true);
    try {
      const res = await adapter.executeSwap({
        roomId: room.id,
        side,
        amount: amt,
        price: snap.market,
        liquidity: room.liquidity,
        msLeft,
        marketAddress,
      });
      if (hasMarket) {
        addSent(`Bought ${side} for ${amt} mUSDC`, res.signature);
        await refreshMarket();
      } else {
        setLocalTrades((prev) => [...prev, { at: new Date(nextAt).toISOString(), trader: "you", side, amount: amt }]);
        setWallet({
          ...shownWallet,
          balance: shownWallet.balance - amt,
          yes: shownWallet.yes + (side === "YES" ? res.shares : 0),
          no: shownWallet.no + (side === "NO" ? res.shares : 0),
        });
      }
      setNote(`Bought ${res.shares.toFixed(1)} ${side} for ${amt} mUSDC. Price moved ${pct(res.priceBefore)} to ${pct(res.priceAfter)}.`);
    } catch (e) {
      setNote(`The trade did not go through: ${hintOf(e)}`);
      // A trade whose status is unknown is checked on chain before anything else is sent.
      if (hasMarket) await refreshMarket();
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    if (!room || !shownWallet || winning <= 0) return;
    setBusy(true);
    try {
      const res = await adapter.claimWinnings({ roomId: room.id, shares: winning, marketAddress });
      if (hasMarket) {
        addSent(`Claimed ${res.payout.toFixed(1)} mUSDC`, res.signature);
        await refreshMarket();
      } else {
        setWallet({ ...shownWallet, balance: shownWallet.balance + res.payout, yes: 0, no: 0 });
      }
      setNote(`Claimed ${res.payout.toFixed(1)} mUSDC${res.signature ? "" : " (simulated, no transaction)"}.`);
    } catch (e) {
      setNote(`The claim did not go through: ${hintOf(e)}`);
      if (hasMarket) await refreshMarket();
    } finally {
      setBusy(false);
    }
  }

  function simulateCloseTwoIssues() {
    if (!room || room.openIssues.length === 0) return;
    const at = new Date(end).toISOString();
    const next = closeIssues(room, 2, at);
    const closed = room.openIssues.slice(0, 2).map((i) => `#${i.number}`);
    const before = modelAt(room, end).probability;
    const after = modelAt(next, end).probability;
    setRoom(next);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={outcome === null ? "default" : outcome === "YES" ? "ok" : "bad"}>{badgeText}</Badge>
        <Badge variant="outline">{room.source === "seed" ? "seed room" : "live from GitHub"}</Badge>
        <a className="break-all text-sm underline underline-offset-4" href={milestoneUrlForRoom(room)} target="_blank" rel="noreferrer">
          {room.repo} milestone #{room.milestoneNumber}
        </a>
        <Button size="sm" variant="outline" onClick={() => void copyLink()}>
          {copied ? "Link copied" : "Copy room link"}
        </Button>
      </div>

      {!onChain && (
        <p className="max-w-[68ch] rounded-md border border-line p-3 text-sm leading-relaxed">
          {label} Trades stay in this browser tab.
          {room.source === "seed" && ` Seed clock frozen at ${fmtTime(SEED_NOW)}; this tab's room clock reads ${fmtTime(end)}.`}
        </p>
      )}
      {noMarket && (
        <p className="max-w-[68ch] rounded-md border border-line p-3 text-sm leading-relaxed">
          {label}. No market is open for this room link yet.{" "}
          <Link href="/forecast" className="underline underline-offset-4">
            Open one from the workspace
          </Link>{" "}
          by pasting this milestone, then share the link it gives you.
        </p>
      )}
      {hasMarket && marketAddress && (
        <div className="max-w-[68ch] space-y-1 rounded-md border border-line p-3 text-sm leading-relaxed">
          <p className="break-all">
            {label}. Market{" "}
            <a className="underline underline-offset-4" href={explorerUrl("address", marketAddress)} target="_blank" rel="noreferrer">
              {marketAddress}
            </a>
            {marketEnd !== null ? `, ends ${fmtTime(marketEnd * 1000)}.` : "."} Prices and balances are read from devnet every{" "}
            {MARKET_POLL_MS / 1000} seconds while this tab is visible.
          </p>
          {demoMarket && marketEnd !== null && (
            <p>
              Short demo market: it ends at {fmtTime(marketEnd * 1000)}, before the milestone&apos;s due date {fmtDay(room.dueOn)}. YES means the
              milestone closed on GitHub before {fmtTime(marketEnd * 1000)}.
            </p>
          )}
          {!marketLoaded && !marketError && !mismatch && <p>Reading the market account from devnet...</p>}
        </div>
      )}
      {mismatch && (
        <p className="max-w-[68ch] rounded-md bg-bad p-3 text-sm text-on-accent" role="alert">
          {mismatch}
        </p>
      )}
      {marketError && (
        <p className="max-w-[68ch] rounded-md bg-warn p-3 text-sm text-on-accent" role="status">
          {marketError}
        </p>
      )}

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
            drawKey={`${room.id}-${localTrades.length}-${room.closures.length}-${viewRoom.status}-${sent.length}`}
            title={`${room.milestoneTitle} divergence chart`}
            summary={summary}
          />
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
                  ? `Wallet ${shownWallet.address}${shownWallet.simulated ? " (simulated)" : " (burner, key kept in this browser)"} holds ${shownWallet.balance.toFixed(1)} mUSDC, ${shownWallet.yes.toFixed(1)} YES, ${shownWallet.no.toFixed(1)} NO.`
                  : noMarket
                    ? "Trading opens once a market exists for this room."
                    : "Funding a wallet with play mUSDC..."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <label htmlFor="trade-amount" className="text-sm font-semibold">
                Amount in mUSDC (max {MAX_TRADE} per trade)
              </label>
              <Input id="trade-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!trading} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="ink" disabled={!trading || !validAmount || busy} onClick={() => void trade("YES")}>
                  Buy YES
                </Button>
                <Button variant="onCard" disabled={!trading || !validAmount || busy} onClick={() => void trade("NO")}>
                  Buy NO
                </Button>
              </div>
              {trading && validAmount && (
                <p className="text-sm text-deep">
                  {hasMarket ? "Estimate from the local pm-AMM curve: " : ""}
                  YES: {quote("YES").shares.toFixed(1)} shares, price to {pct(quote("YES").priceAfter)}. NO: {quote("NO").shares.toFixed(1)} shares,
                  price to {pct(quote("NO").priceAfter)}.
                </p>
              )}
              {trading && !validAmount && <p className="text-sm text-deep">Enter between 1 and {MAX_TRADE} mUSDC, within your balance.</p>}
              {hasMarket && funded && !funded.simulated && <WalletNote wallet={{ ...funded, balance: shownWallet?.balance ?? funded.balance }} onCheck={() => void fund().then(refreshMarket)} />}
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
              {trading && room.source === "github" && !hasMarket && (
                <div className="space-y-2">
                  <Button size="sm" variant="onCard" onClick={() => void checkGithub()}>
                    Check GitHub now
                  </Button>
                  <p className="text-sm text-deep">This tab also checks GitHub once a minute while it is visible.</p>
                </div>
              )}
              {hasMarket && marketLoaded && !marketResolved && !githubClose && (
                <div className="space-y-2">
                  <Button size="sm" variant="onCard" onClick={() => void checkGithubForMarket()}>
                    Check GitHub now
                  </Button>
                  <p className="text-sm text-deep">
                    This tab checks GitHub once a minute, every {GITHUB_FINAL_POLL_MS / 1000} seconds in the last two minutes, and settles
                    the market by itself. There is no settle button.
                  </p>
                </div>
              )}
              {hasMarket && !marketResolved && githubClose?.outcome && (
                <p className="rounded-md bg-warn p-3 text-sm text-on-accent" role="status">
                  {githubClose.outcome === "YES" ? "Milestone closed on GitHub." : githubClose.detail}
                  {marketEnd !== null && SETTLE_ONLY_AFTER_END && Date.now() / 1000 < marketEnd
                    ? ` The pm-AMM allows settlement from ${fmtTime(marketEnd * 1000)}; the room settles ${githubClose.outcome} then.`
                    : ` Settling ${githubClose.outcome} on devnet...`}
                  {!isCreator && " The browser that opened the market sends the settlement; this tab reads the chain."}
                </p>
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
                <Button variant="ink" disabled={busy} onClick={() => void claim()}>
                  Claim {winning.toFixed(1)} mUSDC
                </Button>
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
                {sent.length === 0
                  ? "Nothing sent from this tab yet. Every trade in the market is on its explorer page."
                  : `${sent.length} devnet transactions sent from this tab.`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {sent.map((s) => (
                  <li key={s.signature} className="break-all">
                    {s.label}:{" "}
                    <a className="underline underline-offset-2" href={explorerUrl("tx", s.signature)} target="_blank" rel="noreferrer">
                      {s.signature.slice(0, 12)}...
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
            <CardContent>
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

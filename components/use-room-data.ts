"use client";

// Every read a room needs, in one hook: the GitHub milestone, the pm-AMM market account, its
// devnet history, and the polls. Each read starts on its own; none waits on another's state.
//  - GitHub milestone: once on arrival (retry on demand), then re-read only when GitHub's
//    issue counts change.
//  - Market account and history: one visible-tab interval runs both side by side.
//  - GitHub poll: one self-scheduling loop that reads the latest deadline from a ref.
// Funding and the faucet are not here: the market read never waits on them.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getAdapter } from "@/lib/adapter";
import {
  GITHUB_DEMO_CREATOR_POLL_MS,
  GITHUB_FINAL_POLL_MS,
  GITHUB_FINAL_WINDOW_MS,
  GITHUB_POLL_MS,
  MARKET_POLL_MS,
  MUSDC_MINT,
} from "@/lib/config";
import { SEED_NOW } from "@/lib/data";
import { hintOf } from "@/lib/errors";
import { checkResolution as checkGithubResolution, fetchMilestone, outcomeFor, parseRoomId, roomFromLive, type MilestoneRef } from "@/lib/github";
import { githubPollMs, ruleDeadlineIso } from "@/lib/market-core";
import { fillsFrom, seriesFromFills, type Fill, type PricePoint, type TxSummary } from "@/lib/market-history";
import { fmtTime, modelAt, pct } from "@/lib/model";
import { loadMarketHistory, rememberMarket } from "@/lib/store";
import type { MarketState, ResolutionCheck, Room } from "@/lib/types";

const adapter = getAdapter();

export interface RoomData {
  ref: MilestoneRef | null;
  room: Room | null;
  setRoom: (update: (prev: Room | null) => Room | null) => void;
  asOf: number;
  loadError: string | null;
  retryLoad: () => void;
  /** Real mode, live room: the market lives on devnet. */
  onChain: boolean;
  hasMarket: boolean;
  market: MarketState | null;
  marketError: string | null;
  mismatch: string | null;
  refreshMarket: () => Promise<boolean>;
  refreshHistory: () => Promise<boolean>;
  historyError: string | null;
  fills: Fill[];
  teamSeries: PricePoint[];
  deadlineIso: string | null;
  githubClose: ResolutionCheck | null;
  ghNote: string | null;
  /** Set when GitHub's issue counts changed and the room re-read the issues. */
  issuesNote: string | null;
  checkGithubNow: () => Promise<void>;
  /** This browser's burner address, read without funding. null when simulated or unknown. */
  walletAddress: string | null;
  isCreator: boolean;
  demoMarket: boolean;
}

export function useRoomData({ roomId, seedRoom, marketAddress }: { roomId: string; seedRoom: Room | null; marketAddress: string | null }): RoomData {
  const ref = useMemo(() => parseRoomId(roomId), [roomId]);
  const onChain = adapter.mode === "real" && !seedRoom;
  const hasMarket = onChain && !!marketAddress;
  const live = !seedRoom;

  const [room, setRoomState] = useState<Room | null>(seedRoom);
  const [asOf, setAsOf] = useState(() => Date.parse(SEED_NOW));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const counts = useRef<{ open: number; closed: number } | null>(null);
  const roomRef = useRef<Room | null>(seedRoom);

  const [market, setMarket] = useState<MarketState | null>(null);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [marketMissing, setMarketMissing] = useState(false);
  const [txs, setTxs] = useState<TxSummary[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [polledClose, setPolledClose] = useState<ResolutionCheck | null>(null);
  const [ghNote, setGhNote] = useState<string | null>(null);
  const [issuesNote, setIssuesNote] = useState<string | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);

  const setRoom = useCallback((update: (prev: Room | null) => Room | null) => {
    setRoomState((prev) => {
      const next = update(prev);
      roomRef.current = next;
      return next;
    });
  }, []);

  // ---- GitHub milestone, read in the browser on arrival ----
  useEffect(() => {
    if (!live || !ref) return;
    const controller = new AbortController();
    const now = Date.now();
    setLoadError(null);
    fetchMilestone(ref, controller.signal)
      .then((m) => {
        counts.current = { open: m.openCount, closed: m.closedCount };
        const r = roomFromLive(ref, m, now);
        roomRef.current = r;
        setRoomState(r);
        setAsOf(now);
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setLoadError(hintOf(e));
      });
    return () => controller.abort();
  }, [live, ref, loadKey]);

  const retryLoad = useCallback(() => setLoadKey((k) => k + 1), []);

  // ---- This browser's burner address, independent of funding ----
  useEffect(() => {
    if (!onChain) return;
    let alive = true;
    adapter
      .walletAddress({ roomId })
      .then((a) => alive && setWalletAddress(a))
      .catch(() => alive && setWalletAddress(null));
    return () => {
      alive = false;
    };
  }, [onChain, roomId]);

  // ---- Market account ----
  const refreshMarket = useCallback(async (): Promise<boolean> => {
    if (!hasMarket || !marketAddress) return false;
    try {
      const m = await adapter.readMarket({ roomId, marketAddress });
      if (!m) {
        setMarketMissing(true);
        return false;
      }
      setMarketMissing(false);
      setMarket(m);
      setMarketError(null);
      setAsOf(Date.now());
      if (m.mint === MUSDC_MINT) rememberMarket(roomId, marketAddress);
      return true;
    } catch (e) {
      setMarketError(`Devnet read failed: ${hintOf(e)} The room tries again in ${MARKET_POLL_MS / 1000} seconds.`);
      return false;
    }
  }, [hasMarket, roomId, marketAddress]);

  // ---- Market history (the team line). A failure keeps the last series. ----
  const refreshHistory = useCallback(async (): Promise<boolean> => {
    if (!hasMarket || !marketAddress) return false;
    try {
      setTxs(await loadMarketHistory(marketAddress));
      setHistoryError(null);
      return true;
    } catch (e) {
      setHistoryError(`The trade history could not be read this time (${hintOf(e)}). The line keeps its last points; trading is not affected.`);
      return false;
    }
  }, [hasMarket, marketAddress]);

  // Market and history every MARKET_POLL_MS while the tab is visible; cleared on hidden and unmount.
  useEffect(() => {
    if (!hasMarket) return;
    let id: number | null = null;
    const tick = () => {
      void refreshMarket();
      void refreshHistory();
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const start = () => {
      if (id !== null) return;
      tick();
      id = window.setInterval(tick, MARKET_POLL_MS);
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hasMarket, refreshMarket, refreshHistory]);

  // ---- Derived values ----
  const marketEnd = market?.endTs ?? null;
  const deadlineIso = room ? (hasMarket ? ruleDeadlineIso(room.dueOn, marketEnd) : room.dueOn) : null;
  const demoMarket = hasMarket && marketEnd !== null && !!room && marketEnd < Math.floor(Date.parse(room.dueOn) / 1000);
  const isCreator = !!walletAddress && !!market && market.authority === walletAddress;

  const mismatch = useMemo(() => {
    if (!hasMarket) return null;
    if (marketMissing) return "No pm-AMM market exists at the address in this link on devnet.";
    if (!market) return null;
    if (market.mint !== MUSDC_MINT) return "This link points at a different market: its collateral is not devnet mUSDC.";
    if (room && market.endTs > Math.floor(Date.parse(room.dueOn) / 1000)) {
      return "This link points at a different market: it ends after this milestone's due date.";
    }
    return null;
  }, [hasMarket, marketMissing, market, room]);

  // After a reload the GitHub read may already say the milestone closed while the chain is
  // unsettled. Derived from data already read; no extra request.
  const closeFromRoom = useMemo<ResolutionCheck | null>(() => {
    if (!hasMarket || !room || !market || market.resolved || !deadlineIso) return null;
    const outcome = outcomeFor(room.closedAt ? "closed" : "open", room.closedAt, deadlineIso, asOf);
    if (!outcome) return null;
    return {
      outcome,
      closedAt: room.closedAt,
      detail: room.closedAt ? `Milestone closed on GitHub ${fmtTime(room.closedAt)}.` : "The deadline passed with the milestone still open.",
    };
  }, [hasMarket, room, market, deadlineIso, asOf]);

  const githubClose = polledClose ?? closeFromRoom;

  const fills = useMemo(
    () => (market ? fillsFrom(txs, { usdcMint: market.mint, yesMint: market.yesMint, noMint: market.noMint, authority: market.authority }) : []),
    [txs, market]
  );
  const teamSeries = useMemo(
    () => (market ? seriesFromFills({ startTs: market.startTs, initialPrice: market.initialPrice, fills, nowMs: asOf, currentPrice: market.price }) : []),
    [market, fills, asOf]
  );

  // ---- GitHub poll (live rooms) ----
  const poll = useRef({ deadlineIso: null as string | null, creator: false, demo: false, done: false });
  useEffect(() => {
    poll.current = {
      deadlineIso,
      creator: isCreator,
      demo: demoMarket,
      done: !room || room.status !== "trading" || !!githubClose || !!market?.resolved || (hasMarket && !market),
    };
  });

  const checking = useRef(false);

  /** GitHub's issue counts changed: read the issues once and rebuild the room. */
  const reloadIssues = useCallback(async (target: MilestoneRef) => {
    const now = Date.now();
    const before = roomRef.current;
    const m = await fetchMilestone(target);
    counts.current = { open: m.openCount, closed: m.closedCount };
    const next = roomFromLive(target, m, now);
    const kept: Room = before ? { ...next, openedAt: before.openedAt, status: before.status === "trading" ? next.status : before.status } : next;
    roomRef.current = kept;
    setRoomState(kept);
    setAsOf(now);
    if (before) {
      const p0 = modelAt(before, now).probability;
      const p1 = modelAt(kept, now).probability;
      const more = Math.max(0, kept.closures.length - before.closures.length);
      setIssuesNote(`GitHub: ${more} more issues closed, ${kept.openIssues.length} still open. The burndown model moved ${pct(p0)} to ${pct(p1)}.`);
    }
  }, []);

  const checkOnce = useCallback(async () => {
    const deadline = poll.current.deadlineIso;
    if (!ref || !deadline || checking.current) return;
    checking.current = true;
    try {
      const r = await checkGithubResolution(ref, deadline, Date.now());
      const c = counts.current;
      if (r.openIssues !== undefined && r.closedIssues !== undefined && (!c || c.open !== r.openIssues || c.closed !== r.closedIssues)) {
        await reloadIssues(ref);
      }
      if (r.outcome) setPolledClose(r);
      else setGhNote(r.detail);
    } catch (e) {
      setGhNote(hintOf(e));
    } finally {
      checking.current = false;
    }
  }, [ref, reloadIssues]);

  useEffect(() => {
    if (!live || !ref) return;
    let timer: number | null = null;
    let cancelled = false;
    const schedule = () => {
      if (cancelled) return;
      const p = poll.current;
      const delay = githubPollMs({
        nowMs: Date.now(),
        endMs: p.deadlineIso ? Date.parse(p.deadlineIso) : null,
        creator: p.creator,
        demo: p.demo,
        baseMs: GITHUB_POLL_MS,
        demoCreatorMs: GITHUB_DEMO_CREATOR_POLL_MS,
        finalMs: GITHUB_FINAL_POLL_MS,
        windowMs: GITHUB_FINAL_WINDOW_MS,
      });
      timer = window.setTimeout(() => void tick(), delay);
    };
    const tick = async () => {
      if (cancelled) return;
      if (!poll.current.done && document.visibilityState === "visible") await checkOnce();
      schedule();
    };
    schedule();
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [live, ref, checkOnce]);

  const checkGithubNow = useCallback(async () => {
    await checkOnce();
  }, [checkOnce]);

  return {
    ref,
    room,
    setRoom,
    asOf,
    loadError,
    retryLoad,
    onChain,
    hasMarket,
    market,
    marketError,
    mismatch,
    refreshMarket,
    refreshHistory,
    historyError,
    fills,
    teamSeries,
    deadlineIso,
    githubClose,
    ghNote,
    issuesNote,
    checkGithubNow,
    walletAddress,
    isCreator,
    demoMarket,
  };
}

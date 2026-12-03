"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DevnetProbe } from "@/components/devnet-probe";
import { DivergenceChart } from "@/components/divergence-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getAdapter } from "@/lib/adapter";
import { closeIssues, simulateMilestoneClose } from "@/lib/adapter/fake";
import { SEED_NOW } from "@/lib/data";
import { checkResolution as checkGithubResolution, fetchMilestone, milestoneUrlForRoom, parseRoomId, roomFromLive } from "@/lib/github";
import { fmtDay, fmtTime, modelAt, outcomeOf, pct, points, questionFor, snapshot } from "@/lib/model";
import { MAX_TRADE, quoteSwap } from "@/lib/pm-amm";
import type { Room, Side, Trade } from "@/lib/types";

const adapter = getAdapter();
/** Seed rooms: how often the room asks the adapter whether the milestone closed. */
const SEED_POLL_MS = 3_000;
/** Live rooms: GitHub's keyless limit is 60 requests an hour, so once a minute. */
const LIVE_POLL_MS = 60_000;

interface Wallet {
  address: string;
  balance: number;
  yes: number;
  no: number;
  simulated: boolean;
}

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function RoomView({ roomId, seedRoom }: { roomId: string; seedRoom: Room | null }) {
  const ref = useMemo(() => parseRoomId(roomId), [roomId]);
  const [room, setRoom] = useState<Room | null>(seedRoom);
  const [asOf, setAsOf] = useState(() => Date.parse(SEED_NOW));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [localTrades, setLocalTrades] = useState<Trade[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [amount, setAmount] = useState("20");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  /** Set when the simulated GitHub close happened; cleared once the room notices it. */
  const [closePending, setClosePending] = useState<string | null>(null);
  const checking = useRef(false);

  // Live rooms: read the milestone from GitHub in the browser on arrival.
  useEffect(() => {
    if (seedRoom || !ref) return;
    const controller = new AbortController();
    const now = Date.now();
    fetchMilestone(ref, controller.signal)
      .then((live) => {
        setRoom(roomFromLive(ref, live, now));
        setAsOf(now);
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(e, "GitHub did not answer."));
      });
    return () => controller.abort();
  }, [seedRoom, ref]);

  // Wallet funded with play mUSDC (adapter: fundWallet).
  useEffect(() => {
    let live = true;
    adapter
      .fundWallet()
      .then((w) => {
        if (live) setWallet({ address: w.address, balance: w.balance, simulated: w.simulated, yes: 0, no: 0 });
      })
      .catch((e: unknown) => {
        if (live) setNote(`The wallet was not funded: ${errorText(e, "the adapter did not answer.")}`);
      });
    return () => {
      live = false;
    };
  }, []);

  const end = asOf + localTrades.length * 60_000;
  const snap = useMemo(() => (room ? snapshot(room, end, localTrades) : null), [room, end, localTrades]);

  // Applies an outcome the room has observed. Only ever called from a resolution check,
  // never from a button: nobody presses settle.
  const resolveWith = useCallback(async (roomIdToResolve: string, outcome: Side, closedAt: string | null, detail: string) => {
    try {
      const res = await adapter.resolveMarket({ roomId: roomIdToResolve, outcome, closedAt });
      setRoom((prev) =>
        prev && prev.id === roomIdToResolve ? { ...prev, status: outcome === "YES" ? "resolved-yes" : "resolved-no", closedAt } : prev
      );
      setClosePending(null);
      setNote(`${detail} The room resolved ${outcome} by itself${res.signature ? "" : " (simulated, no transaction)"}.`);
    } catch (e) {
      setNote(`The room could not resolve: ${errorText(e, "the adapter did not answer.")}`);
    }
  }, []);

  // Live rooms: one GitHub read. GitHub's own closedAt goes to resolveWith.
  const checkGithub = useCallback(async () => {
    if (!room || room.source !== "github" || !ref || checking.current) return;
    checking.current = true;
    try {
      const r = await checkGithubResolution(ref, room.dueOn, Date.now());
      if (r.outcome) await resolveWith(room.id, r.outcome, r.closedAt, r.detail);
      else setNote(r.detail);
    } catch (e) {
      setNote(errorText(e, "GitHub did not answer."));
    } finally {
      checking.current = false;
    }
  }, [room, ref, resolveWith]);

  // Live rooms: poll GitHub once a minute while the tab is visible and the room trades.
  useEffect(() => {
    if (!room || room.source !== "github" || room.status !== "trading") return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void checkGithub();
    }, LIVE_POLL_MS);
    return () => window.clearInterval(id);
  }, [room, checkGithub]);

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
        .catch((e: unknown) => setNote(`Resolution check failed: ${errorText(e, "the adapter did not answer.")}`))
        .finally(() => {
          checking.current = false;
        });
    }, SEED_POLL_MS);
    return () => window.clearInterval(id);
  }, [room, end, resolveWith]);

  if (loadError) {
    return <p className="max-w-[68ch] rounded-md bg-bad p-4 text-on-accent">{loadError}</p>;
  }
  if (!room || !snap) {
    return <p className="max-w-[68ch] rounded-md border border-line p-4">Reading the milestone and its issues from GitHub...</p>;
  }

  const outcome = outcomeOf(room);
  const trading = outcome === null;
  const simulated = adapter.mode === "fake";
  const amt = Number(amount);
  const nextAt = end + 60_000;
  const msLeft = Date.parse(room.dueOn) - nextAt;
  const validAmount = Number.isFinite(amt) && amt > 0 && amt <= MAX_TRADE && !!wallet && amt <= wallet.balance;
  const quote = (side: Side) => quoteSwap({ price: snap.market, liquidity: room.liquidity, msLeft, side, amount: validAmount ? amt : 0 });
  const winning = wallet && outcome ? (outcome === "YES" ? wallet.yes : wallet.no) : 0;
  const allTrades = [...room.trades, ...localTrades].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  async function trade(side: Side) {
    if (!room || !snap || !wallet || !validAmount) return;
    setBusy(true);
    try {
      const res = await adapter.executeSwap({ roomId: room.id, side, amount: amt, price: snap.market, liquidity: room.liquidity, msLeft });
      setLocalTrades((prev) => [...prev, { at: new Date(nextAt).toISOString(), trader: "you", side, amount: amt }]);
      setWallet({
        ...wallet,
        balance: wallet.balance - amt,
        yes: wallet.yes + (side === "YES" ? res.shares : 0),
        no: wallet.no + (side === "NO" ? res.shares : 0),
      });
      setNote(`Bought ${res.shares.toFixed(1)} ${side} for ${amt} mUSDC. Price moved ${pct(res.priceBefore)} to ${pct(res.priceAfter)}.`);
    } catch (e) {
      setNote(`The trade did not go through: ${errorText(e, "the adapter did not answer.")}`);
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    if (!room || !wallet || winning <= 0) return;
    setBusy(true);
    try {
      const res = await adapter.claimWinnings({ roomId: room.id, shares: winning });
      setWallet({ ...wallet, balance: wallet.balance + res.payout, yes: 0, no: 0 });
      setNote(`Claimed ${res.payout.toFixed(1)} mUSDC${res.signature ? "" : " (simulated, no transaction)"}.`);
    } catch (e) {
      setNote(`The claim did not go through: ${errorText(e, "the adapter did not answer.")}`);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={trading ? "default" : outcome === "YES" ? "ok" : "bad"}>
          {trading ? `trading until ${fmtDay(room.dueOn)}` : `resolved ${outcome}`}
        </Badge>
        <Badge variant="outline">{room.source === "seed" ? "seed room" : "live from GitHub"}</Badge>
        <a className="break-all text-sm underline underline-offset-4" href={milestoneUrlForRoom(room)} target="_blank" rel="noreferrer">
          {room.repo} milestone #{room.milestoneNumber}
        </a>
        <Button size="sm" variant="outline" onClick={() => void copyLink()}>
          {copied ? "Link copied" : "Copy room link"}
        </Button>
      </div>

      {simulated && (
        <p className="max-w-[68ch] rounded-md border border-line p-3 text-sm leading-relaxed">
          Simulated market: no devnet transaction yet. Trades stay in this browser tab.
          {room.source === "seed" && ` Seed clock frozen at ${fmtTime(SEED_NOW)}; this tab's room clock reads ${fmtTime(end)}.`}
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
              <p className="text-sm">Team price</p>
              <p className="font-display text-5xl font-semibold text-primary">{pct(snap.market)}</p>
            </div>
          </div>
          <DivergenceChart
            series={snap.series}
            drawKey={`${room.id}-${localTrades.length}-${room.closures.length}-${room.status}`}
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
                {wallet
                  ? `Wallet ${wallet.address}${wallet.simulated ? " (simulated)" : ""} holds ${wallet.balance.toFixed(1)} mUSDC, ${wallet.yes.toFixed(1)} YES, ${wallet.no.toFixed(1)} NO.`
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
                  YES: {quote("YES").shares.toFixed(1)} shares, price to {pct(quote("YES").priceAfter)}. NO: {quote("NO").shares.toFixed(1)} shares,
                  price to {pct(quote("NO").priceAfter)}.
                </p>
              )}
              {trading && !validAmount && <p className="text-sm text-deep">Enter between 1 and {MAX_TRADE} mUSDC, within your balance.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Resolution</CardTitle>
              <CardDescription>
                YES once the milestone is closed on GitHub by {fmtDay(room.dueOn)}, even with issues left open. NO once that date passes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {trading && room.source === "github" && (
                <div className="space-y-2">
                  <Button size="sm" variant="onCard" onClick={() => void checkGithub()}>
                    Check GitHub now
                  </Button>
                  <p className="text-sm text-deep">This tab also checks GitHub once a minute while it is visible.</p>
                </div>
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
              {!trading && (
                <p className="text-sm">
                  Settled {outcome} {room.closedAt ? `after the milestone closed ${fmtTime(room.closedAt)}` : `when ${fmtDay(room.dueOn)} passed with work still open`}.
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
        <div className="min-w-0">
          <DevnetProbe repo={room.repo} milestoneNumber={room.milestoneNumber} />
        </div>
      </div>
      <p className="sr-only">{questionFor(room)}</p>
    </div>
  );
}

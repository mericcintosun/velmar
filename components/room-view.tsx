"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DevnetProbe } from "@/components/devnet-probe";
import { DivergenceChart } from "@/components/divergence-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SEED_NOW, type Room, type Side, type Trade } from "@/lib/data";
import { checkResolution, fetchMilestone, milestoneUrlForRoom, parseRoomId, roomFromLive } from "@/lib/github";
import { fmtDay, fmtTime, modelAt, outcomeOf, pct, points, questionFor, snapshot } from "@/lib/model";
import { claimWinnings, executeSwap, fundBurner, MAX_TRADE, quoteSwap, resolveMarket } from "@/lib/pm-amm";

interface Wallet {
  address: string;
  balance: number;
  yes: number;
  no: number;
}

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

  // Live rooms: read the milestone from GitHub on arrival.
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
        if (!controller.signal.aborted) setLoadError(e instanceof Error ? e.message : "GitHub did not answer.");
      });
    return () => controller.abort();
  }, [seedRoom, ref]);

  // Burner wallet funded with play mUSDC (adapter: fundBurner).
  useEffect(() => {
    fundBurner().then((w) => setWallet({ ...w, yes: 0, no: 0 }));
  }, []);

  const end = asOf + localTrades.length * 60_000;
  const snap = useMemo(() => (room ? snapshot(room, end, localTrades) : null), [room, end, localTrades]);

  const resolveWith = useCallback(
    async (outcome: Side, closedAt: string | null, detail: string) => {
      if (!room) return;
      await resolveMarket({ roomId: room.id, outcome, closedAt });
      setRoom({ ...room, status: outcome === "YES" ? "resolved-yes" : "resolved-no", closedAt });
      setNote(`${detail} Market resolved ${outcome}.`);
    },
    [room]
  );

  const check = useCallback(async () => {
    if (!room) return;
    if (room.source === "seed" || !ref) {
      const m = modelAt(room, end);
      setNote(`Seed room: the milestone is still open with ${m.remaining} issues left, so there is nothing to resolve yet.`);
      return;
    }
    try {
      const r = await checkResolution(ref, room.dueOn, Date.now());
      if (r.outcome) await resolveWith(r.outcome, r.outcome === "YES" ? new Date().toISOString() : null, r.detail);
      else setNote(r.detail);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "GitHub did not answer.");
    }
  }, [room, ref, end, resolveWith]);

  // Creator tab: poll GitHub once a minute while the room trades (keyless limit is 60 an hour).
  useEffect(() => {
    if (!room || room.source !== "github" || room.status !== "trading") return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, 60_000);
    return () => window.clearInterval(id);
  }, [room, check]);

  if (loadError) {
    return <p className="max-w-[68ch] rounded-md bg-bad p-4 text-on-accent">{loadError}</p>;
  }
  if (!room || !snap) {
    return <p className="max-w-[68ch] rounded-md border border-line p-4">Reading the milestone and its issues from GitHub...</p>;
  }

  const outcome = outcomeOf(room);
  const trading = outcome === null;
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
    const res = await executeSwap({ roomId: room.id, side, amount: amt, price: snap.market, liquidity: room.liquidity, msLeft });
    setLocalTrades((prev) => [...prev, { at: new Date(nextAt).toISOString(), trader: "you", side, amount: amt }]);
    setWallet({
      ...wallet,
      balance: wallet.balance - amt,
      yes: wallet.yes + (side === "YES" ? res.shares : 0),
      no: wallet.no + (side === "NO" ? res.shares : 0),
    });
    setNote(`Bought ${res.shares.toFixed(1)} ${side} for ${amt} mUSDC. Price moved ${pct(res.priceBefore)} to ${pct(res.priceAfter)}.`);
    setBusy(false);
  }

  async function claim() {
    if (!room || !wallet || winning <= 0) return;
    const res = await claimWinnings({ roomId: room.id, shares: winning });
    setWallet({ ...wallet, balance: wallet.balance + res.payout, yes: 0, no: 0 });
    setNote(`Claimed ${res.payout.toFixed(1)} mUSDC.`);
  }

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  const summary = `${room.milestoneTitle}: burndown model ${pct(snap.model)}, team price ${pct(snap.market)}, gap ${points(snap.gap)} points. ${snap.headline}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={trading ? "default" : outcome === "YES" ? "ok" : "bad"}>
          {trading ? `trading until ${fmtDay(room.dueOn)}` : `resolved ${outcome}`}
        </Badge>
        <Badge variant="outline">{room.source === "seed" ? "seed room" : "live from GitHub"}</Badge>
        <a className="text-sm underline underline-offset-4" href={milestoneUrlForRoom(room)} target="_blank" rel="noreferrer">
          {room.repo} milestone #{room.milestoneNumber}
        </a>
        <Button size="sm" variant="outline" onClick={() => void copyLink()}>
          {copied ? "Link copied" : "Copy room link"}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="space-y-5 rounded-md bg-surface p-5" aria-label="Divergence panel">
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
          <DivergenceChart series={snap.series} drawKey={`${room.id}-${localTrades.length}-${room.status}`} title={`${room.milestoneTitle} divergence chart`} summary={summary} />
          <p className={snap.alarm ? "rounded-md bg-bad p-3 text-on-accent" : "rounded-md bg-ok p-3 text-on-accent"} role="status">
            {snap.alarm ? `Divergence alarm, ${points(snap.gap)} points: ` : ""}
            {snap.headline}
          </p>
        </section>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Take a side</CardTitle>
              <CardDescription>
                {wallet
                  ? `Burner ${wallet.address}... holds ${wallet.balance.toFixed(1)} mUSDC, ${wallet.yes.toFixed(1)} YES, ${wallet.no.toFixed(1)} NO.`
                  : "Funding a burner wallet with play mUSDC..."}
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
              <CardDescription>YES if the milestone closes on GitHub by {fmtDay(room.dueOn)}. NO once that date passes.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {trading ? (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="onCard" onClick={() => void check()}>
                    Check GitHub now
                  </Button>
                  {room.source === "seed" && (
                    <Button size="sm" variant="onCard" onClick={() => void resolveWith("YES", new Date(end).toISOString(), "Rehearsal: the milestone was closed by hand.")}>
                      Rehearse the close
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-sm">
                  Settled {outcome} {room.closedAt ? `after the milestone closed ${fmtTime(room.closedAt)}` : `when ${fmtDay(room.dueOn)} passed with work still open`}.
                </p>
              )}
              {winning > 0 && (
                <Button variant="ink" onClick={() => void claim()}>
                  Claim {winning.toFixed(1)} mUSDC
                </Button>
              )}
              {note && <p className="rounded-md bg-warn p-3 text-sm">{note}</p>}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Still open</CardTitle>
            <CardDescription>{room.openIssues.length === 0 ? "Every issue in this milestone is closed." : `${room.openIssues.length} issues stand between the team and ${fmtDay(room.dueOn)}.`}</CardDescription>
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
        <Card>
          <CardHeader>
            <CardTitle>Trades</CardTitle>
            <CardDescription>{allTrades.length === 0 ? "No trades yet. Share the room link with the team." : `${allTrades.length} trades through the pm-AMM curve.`}</CardDescription>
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
        <DevnetProbe repo={room.repo} milestoneNumber={room.milestoneNumber} />
      </div>
      <p className="sr-only">{questionFor(room)}</p>
    </div>
  );
}

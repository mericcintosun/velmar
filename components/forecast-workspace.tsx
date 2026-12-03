"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getAdapter } from "@/lib/adapter";
import { DEMO_MARKET_SECONDS, MARKET_LIQUIDITY_USDC, MIN_MARKET_SECONDS, SOLANA_FAUCET_URL } from "@/lib/config";
import { SEED_NOW } from "@/lib/data";
import { hintOf } from "@/lib/errors";
import { fetchMilestone, GithubError, milestoneUrlForRoom, parseMilestoneUrl, roomFromLive, roomIdFor } from "@/lib/github";
import { clampProbability, marketEndTs, marketLabel } from "@/lib/market-core";
import { fmtDay, fmtTime, modelAt, pct, questionFor } from "@/lib/model";
import type { FundedWallet, Room } from "@/lib/types";

type Preview = { room: Room; asOf: number; source: "seed" | "github" };
type Phase = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; preview: Preview };

function seedPreview(url: string, rooms: Room[]): Phase | null {
  const ref = parseMilestoneUrl(url);
  const id = ref ? roomIdFor(ref) : null;
  const room = id ? rooms.find((r) => r.id === id) : undefined;
  return room ? { kind: "ready", preview: { room, asOf: Date.parse(SEED_NOW), source: "seed" } } : null;
}

/** The workspace. Seed rooms come from the page (read through the adapter); live milestones are read from GitHub in the browser. */
export function ForecastWorkspace({ initialUrl, rooms }: { initialUrl: string; rooms: Room[] }) {
  const router = useRouter();
  const adapter = getAdapter();
  const examples = rooms.filter((r) => r.status === "trading").slice(0, 4);
  const [url, setUrl] = useState(initialUrl);
  const [phase, setPhase] = useState<Phase>(() => (initialUrl && seedPreview(initialUrl, rooms)) || { kind: "idle" });
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const [demoMarket, setDemoMarket] = useState(false);
  const [wallet, setWallet] = useState<FundedWallet | null>(null);

  async function read(target: string) {
    const ref = parseMilestoneUrl(target);
    if (!ref) {
      setPhase({ kind: "error", message: "That is not a milestone link. Expected github.com/owner/repo/milestone/12." });
      return;
    }
    setOpenError(null);
    const seeded = seedPreview(target, rooms);
    if (seeded) {
      setPhase(seeded);
      return;
    }
    setPhase({ kind: "loading" });
    try {
      const now = Date.now();
      const live = await fetchMilestone(ref);
      setPhase({ kind: "ready", preview: { room: roomFromLive(ref, live, now), asOf: now, source: "github" } });
    } catch (e) {
      setPhase({ kind: "error", message: e instanceof GithubError || e instanceof Error ? e.message : "GitHub did not answer." });
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void read(url);
  }

  const realLive = (p: Preview) => adapter.mode === "real" && p.source === "github";

  async function checkWallet(roomId: string) {
    setOpenError(null);
    try {
      setWallet(await adapter.fundWallet({ roomId }));
    } catch (e) {
      setOpenError(`The wallet was not funded: ${hintOf(e)}`);
    }
  }

  async function open(p: Preview) {
    setOpening(true);
    setOpenError(null);
    const m = modelAt(p.room, p.asOf);
    const live = realLive(p);
    // A settled live milestone gets no new market: its room opens read-only.
    if (live && p.room.status !== "trading") {
      router.push(`/forecast/${p.room.id}`);
      return;
    }
    let endTs = Math.floor(Date.parse(p.room.dueOn) / 1000);
    if (live) {
      const end = marketEndTs({
        dueOnIso: p.room.dueOn,
        nowSec: Date.now() / 1000,
        demo: demoMarket,
        demoSeconds: DEMO_MARKET_SECONDS,
        minSeconds: MIN_MARKET_SECONDS,
      });
      if (!end.ok) {
        setOpening(false);
        setOpenError(
          `The due date is ${Math.max(0, Math.round(end.secondsAhead / 60))} minutes away; a pm-AMM market needs at least ${end.minSeconds / 60}. Tick the short demo market instead.`
        );
        return;
      }
      endTs = end.endTs;
    }
    try {
      if (live) {
        const w = await adapter.fundWallet({ roomId: p.room.id });
        setWallet(w);
        if (w.needsSol || w.balance < MARKET_LIQUIDITY_USDC) {
          setOpening(false);
          setOpenError(
            w.needsSol
              ? "The burner wallet needs devnet SOL for fees before it can open a market. See the funding note below."
              : `Opening a market puts ${MARKET_LIQUIDITY_USDC} mUSDC of liquidity in; this wallet holds ${w.balance.toFixed(1)}. ${w.hint ?? ""}`.trim()
          );
          return;
        }
      }
      const handle = await adapter.createMarket({
        roomId: p.room.id,
        question: questionFor(p.room),
        seedPrice: clampProbability(m.probability),
        endTs,
        liquidity: p.room.liquidity,
      });
      router.push(handle.marketAddress ? `/forecast/${p.room.id}?m=${handle.marketAddress}` : `/forecast/${p.room.id}`);
    } catch (e) {
      setOpening(false);
      setOpenError(`The market did not open: ${hintOf(e)}`);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Paste a GitHub milestone</CardTitle>
          <CardDescription>
            Any public repository works. Velmar reads the milestone and its issues with two keyless GitHub requests.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="milestone-url" className="sr-only">
              Milestone URL
            </label>
            <Input
              id="milestone-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/owner/repo/milestone/12"
              autoComplete="off"
            />
            <Button type="submit" variant="ink" disabled={phase.kind === "loading"}>
              {phase.kind === "loading" ? "Reading..." : "Read milestone"}
            </Button>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-deep">Seed examples:</span>
            {examples.map((r) => (
              <Button
                key={r.id}
                size="sm"
                variant="onCard"
                onClick={() => {
                  const u = milestoneUrlForRoom(r);
                  setUrl(u);
                  void read(u);
                }}
              >
                {r.milestoneTitle}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {phase.kind === "idle" && (
        <p className="max-w-[68ch] rounded-md border border-line p-4">
          Nothing loaded yet. Paste a milestone link above or pick a seed example.
        </p>
      )}
      {phase.kind === "loading" && (
        <p className="max-w-[68ch] rounded-md border border-line p-4">Reading the milestone and its issues from GitHub...</p>
      )}
      {phase.kind === "error" && <p className="max-w-[68ch] rounded-md bg-bad p-4 text-on-accent">{phase.message}</p>}
      {phase.kind === "ready" && (
        <PreviewCard
          preview={phase.preview}
          opening={opening}
          label={marketLabel(adapter.mode, phase.preview.source)}
          realLive={realLive(phase.preview)}
          demoMarket={demoMarket}
          onDemoMarket={setDemoMarket}
          onOpen={() => void open(phase.preview)}
        />
      )}
      {openError && (
        <p className="max-w-[68ch] rounded-md bg-bad p-4 text-on-accent" role="alert">
          {openError}
        </p>
      )}
      {wallet && !wallet.simulated && (
        <WalletNote wallet={wallet} onCheck={() => phase.kind === "ready" && void checkWallet(phase.preview.room.id)} />
      )}
    </div>
  );
}

/** Burner wallet state for live rooms: address, balances, and what to do when SOL is missing. */
export function WalletNote({ wallet, onCheck }: { wallet: FundedWallet; onCheck: () => void }) {
  return (
    <div className="max-w-[68ch] space-y-2 rounded-md border border-line p-4 text-sm leading-relaxed">
      <p className="break-all">
        Burner wallet {wallet.address} holds {wallet.balance.toFixed(1)} mUSDC and {(wallet.sol ?? 0).toFixed(3)} devnet SOL. Its key stays in
        this browser.
      </p>
      {wallet.hint && <p>{wallet.hint}</p>}
      {wallet.needsSol && (
        <p>
          The devnet airdrop was refused. Send a little devnet SOL to the address above from{" "}
          <a className="underline underline-offset-4" href={SOLANA_FAUCET_URL} target="_blank" rel="noreferrer">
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

function PreviewCard({
  preview,
  opening,
  label,
  realLive,
  demoMarket,
  onDemoMarket,
  onOpen,
}: {
  preview: Preview;
  opening: boolean;
  label: string;
  realLive: boolean;
  demoMarket: boolean;
  onDemoMarket: (v: boolean) => void;
  onOpen: () => void;
}) {
  const { room, asOf, source } = preview;
  const m = modelAt(room, asOf);
  const resolved = room.status !== "trading";
  const demoEnd = asOf + DEMO_MARKET_SECONDS * 1000;
  return (
    <Card className="velmar-enter">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="onCard">{room.repo}</Badge>
          <Badge variant={source === "github" ? "ok" : "warn"}>{source === "github" ? "read live from GitHub" : "seed example"}</Badge>
        </div>
        <CardTitle className="text-2xl">{questionFor(room)}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="font-display text-6xl font-semibold">{pct(m.probability)}</p>
        <p className="max-w-[68ch] leading-relaxed">
          {room.closures.length} issues closed since {fmtDay(room.createdAt)} gives a closure rate of {m.lambda.toFixed(2)} a day. With{" "}
          {m.remaining} still open and {m.daysLeft.toFixed(1)} days to {fmtDay(room.dueOn)}, a Poisson burndown puts the chance of
          closing all of them at {pct(m.probability)}. That becomes the market&apos;s opening price.
        </p>
        {resolved && (
          <p className="rounded-md bg-warn p-3">
            This milestone is already settled on GitHub. Its room opens read-only with the final outcome.
          </p>
        )}
      </CardContent>
      <CardFooter className="flex-wrap gap-3">
        {realLive && !resolved && (
          <label className="flex w-full items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={demoMarket} onChange={(e) => onDemoMarket(e.target.checked)} />
            <span>
              Short demo market (ends in {DEMO_MARKET_SECONDS / 60} minutes). The market then ends near {fmtTime(demoEnd)} instead of{" "}
              {fmtDay(room.dueOn)}, and YES means the milestone closed before that end.
            </span>
          </label>
        )}
        <Button size="lg" variant="ink" onClick={onOpen} disabled={opening}>
          {opening ? "Opening the room..." : resolved ? "Open the settled room" : `Open the market at ${pct(clampProbability(m.probability))}`}
        </Button>
        <span className="text-sm text-deep">
          {realLive
            ? `${label}: opening sends a devnet transaction from this browser's burner wallet and puts ${MARKET_LIQUIDITY_USDC} mUSDC of liquidity in.`
            : `${label} The price still follows the pm-AMM curve.`}
        </span>
      </CardFooter>
    </Card>
  );
}

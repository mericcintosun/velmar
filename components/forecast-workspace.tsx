"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { SceneSlot } from "@/components/scene-slot";
import { EmptyState, ErrorState, Skeleton, SkeletonBlock } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ConfirmStep, WalletPanel, useBurnerWallet } from "@/components/wallet-panel";
import { getAdapter } from "@/lib/adapter";
import { FALLBACK_ROOM_HREF } from "@/lib/adapter/real";
import { DEMO_MARKET_SECONDS, MARKET_LIQUIDITY_USDC, MAX_MARKET_SECONDS, MIN_MARKET_SECONDS } from "@/lib/config";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import { hintOf } from "@/lib/errors";
import { fetchMilestone, GithubError, milestoneUrlForRoom, parseMilestoneUrl, roomFromLive, roomIdFor } from "@/lib/github";
import { clampProbability, marketEndTs, marketLabel } from "@/lib/market-core";
import { fmtDay, fmtTime, modelAt, pct, questionFor } from "@/lib/model";
import { recallMarket, rememberMarket } from "@/lib/store";
import type { Room } from "@/lib/types";
import { canSubmit } from "@/lib/wallet-state";
import { runOnce } from "@/lib/write-guard";

type Preview = { room: Room; asOf: number; source: "seed" | "github" };
type Phase = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; preview: Preview };
type PendingOpen = { preview: Preview; endTs: number; price: number };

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
  const featured = rooms.find((r) => r.id === FEATURED_ROOM_ID) ?? examples[0];
  const [url, setUrl] = useState(initialUrl);
  const [lastRead, setLastRead] = useState(initialUrl);
  const [phase, setPhase] = useState<Phase>(() => (initialUrl && seedPreview(initialUrl, rooms)) || { kind: "idle" });
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const [demoMarket, setDemoMarket] = useState(false);
  const [pendingOpen, setPendingOpen] = useState<PendingOpen | null>(null);

  const realLive = (p: Preview) => adapter.mode === "real" && p.source === "github";
  const liveRoomId = phase.kind === "ready" && realLive(phase.preview) ? phase.preview.room.id : null;
  const burner = useBurnerWallet(liveRoomId, liveRoomId !== null);

  async function read(target: string) {
    setLastRead(target);
    setPendingOpen(null);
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

  function loadExample() {
    if (!featured) return;
    const u = milestoneUrlForRoom(featured);
    setUrl(u);
    void read(u);
  }

  /** A market this browser already opened for the room, still open on devnet: go there instead of opening a second one. */
  async function existingMarket(roomId: string): Promise<string | null> {
    const prev = recallMarket(roomId);
    if (!prev) return null;
    try {
      const [m, me] = await Promise.all([adapter.readMarket({ roomId, marketAddress: prev }), adapter.walletAddress({ roomId })]);
      if (m && !m.resolved && me && m.authority === me && Date.now() / 1000 < m.endTs) return prev;
    } catch {
      // Unreadable: treat as gone and open a new one.
    }
    return null;
  }

  async function open(p: Preview) {
    setOpenError(null);
    const m = modelAt(p.room, p.asOf);
    const price = clampProbability(m.probability);
    const live = realLive(p);
    // A settled live milestone gets no new market: its room opens read-only.
    if (live && p.room.status !== "trading") {
      router.push(`/forecast/${p.room.id}`);
      return;
    }
    if (!live) {
      // Seed rooms and fake mode: one click, simulated.
      await runOnce(`open:${p.room.id}`, async () => {
        setOpening(true);
        try {
          const handle = await adapter.createMarket({
            roomId: p.room.id,
            question: questionFor(p.room),
            seedPrice: price,
            endTs: Math.floor(Date.parse(p.room.dueOn) / 1000),
            liquidity: p.room.liquidity,
          });
          router.push(handle.marketAddress ? `/forecast/${p.room.id}?m=${handle.marketAddress}` : `/forecast/${p.room.id}`);
        } catch (e) {
          setOpening(false);
          setOpenError(`The market did not open: ${hintOf(e)}`);
        }
      });
      return;
    }
    const end = marketEndTs({
      dueOnIso: p.room.dueOn,
      nowSec: Date.now() / 1000,
      demo: demoMarket,
      demoSeconds: DEMO_MARKET_SECONDS,
      minSeconds: MIN_MARKET_SECONDS,
      maxSeconds: MAX_MARKET_SECONDS,
    });
    if (!end.ok) {
      setOpenError(
        end.reason === "too-long"
          ? `The due date is ${Math.round(end.secondsAhead / 86_400)} days away; a pm-AMM market can last at most ${end.maxSeconds / 86_400} days. Tick the short demo market instead.`
          : `The due date is ${Math.max(0, Math.round(end.secondsAhead / 60))} minutes away; a pm-AMM market needs at least ${end.minSeconds / 60}. Tick the short demo market instead.`
      );
      return;
    }
    const already = await existingMarket(p.room.id);
    if (already) {
      router.push(`/forecast/${p.room.id}?m=${already}`);
      return;
    }
    if (!burner.wallet || burner.wallet.balance < MARKET_LIQUIDITY_USDC) {
      setOpenError(
        `Opening a market puts ${MARKET_LIQUIDITY_USDC} mUSDC of liquidity in; this burner holds ${(burner.wallet?.balance ?? 0).toFixed(1)}. Set up the wallet below, or wait for the faucet and check the balance again.`
      );
      return;
    }
    setPendingOpen({ preview: p, endTs: end.endTs, price });
  }

  async function confirmOpen() {
    const pick = pendingOpen;
    if (!pick) return;
    setPendingOpen(null);
    const { preview, endTs, price } = pick;
    await runOnce(`open:${preview.room.id}`, async () => {
      setOpening(true);
      burner.begin();
      try {
        const handle = await adapter.createMarket({
          roomId: preview.room.id,
          question: questionFor(preview.room),
          seedPrice: price,
          endTs,
          liquidity: preview.room.liquidity,
        });
        burner.confirmed(handle.signature);
        if (handle.marketAddress) rememberMarket(preview.room.id, handle.marketAddress);
        router.push(handle.marketAddress ? `/forecast/${preview.room.id}?m=${handle.marketAddress}` : `/forecast/${preview.room.id}`);
      } catch (e) {
        setOpening(false);
        // A create with unknown status: look for the market this browser may have opened before re-enabling.
        const found = await existingMarket(preview.room.id);
        burner.failed(`The market did not open: ${hintOf(e)}`, true);
        setOpenError(
          found
            ? `The market did not report back, but this browser has an open market for the room: /forecast/${preview.room.id}?m=${found}`
            : `The market did not open: ${hintOf(e)}`
        );
      }
    });
  }

  function cancelOpen() {
    setPendingOpen(null);
    burner.rejected();
  }

  const openBlocked = liveRoomId !== null && !canSubmit(burner.state);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Paste a GitHub milestone</CardTitle>
          <CardDescription>
            Any public repository works. Your browser reads the milestone and its issues with two keyless requests to api.github.com;
            the link is not sent to Velmar&apos;s server.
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
        <div className="space-y-4">
          {featured ? (
            <EmptyState message="Nothing loaded yet. Paste a milestone link, or load the example room." ctaLabel="Load the example" onCta={loadExample} />
          ) : (
            <EmptyState message="Nothing loaded yet, and there are no seed examples in this build. Paste a milestone link above." ctaLabel="See how it works" ctaHref="/how" />
          )}
          <SceneSlot n={5} alt="An empty cream board with four dashed card slots on a terracotta wall, a cream-yellow chain link hanging above it and a small pennant pinned in the corner" width={720} height={640} className="max-w-sm rounded-md" />
        </div>
      )}
      {phase.kind === "loading" && (
        <Skeleton label="Reading the milestone and its issues from GitHub...">
          <SkeletonBlock className="h-56 w-full" />
        </Skeleton>
      )}
      {phase.kind === "error" && (
        <ErrorState title="The milestone could not be read" message={phase.message} onRetry={() => void read(lastRead || url)}>
          <Link href={FALLBACK_ROOM_HREF} className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the simulated example room instead
          </Link>
        </ErrorState>
      )}
      {phase.kind === "ready" && (
        <PreviewCard
          preview={phase.preview}
          opening={opening}
          blocked={openBlocked || pendingOpen !== null}
          label={marketLabel(adapter.mode, phase.preview.source)}
          realLive={realLive(phase.preview)}
          demoMarket={demoMarket}
          onDemoMarket={setDemoMarket}
          onOpen={() => void open(phase.preview)}
        />
      )}
      {pendingOpen && (
        <ConfirmStep
          what={`Open a pm-AMM market at ${pct(pendingOpen.price)} with ${MARKET_LIQUIDITY_USDC} mUSDC of liquidity, ending ${fmtTime(pendingOpen.endTs * 1000)}`}
          address={burner.wallet?.address ?? null}
          note="This burner becomes the market creator. Once the milestone's outcome is known and the market has ended, this tab will later settle the market by itself, without asking again, with the outcome GitHub reports."
          onConfirm={() => void confirmOpen()}
          onCancel={cancelOpen}
          disabled={burner.state === "tx-pending"}
        />
      )}
      {openError && (
        <ErrorState
          title="The market is not open"
          message={openError}
          retryLabel="Try again"
          onRetry={() => phase.kind === "ready" && void open(phase.preview)}
        >
          <Link href={FALLBACK_ROOM_HREF} className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the simulated example room instead
          </Link>
        </ErrorState>
      )}
      {liveRoomId && <WalletPanel burner={burner} />}
    </div>
  );
}

function PreviewCard({
  preview,
  opening,
  blocked,
  label,
  realLive,
  demoMarket,
  onDemoMarket,
  onOpen,
}: {
  preview: Preview;
  opening: boolean;
  blocked: boolean;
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
          <label className="flex min-h-11 w-full cursor-pointer items-start gap-3 py-2 text-sm">
            <Checkbox checked={demoMarket} onChange={(e) => onDemoMarket(e.target.checked)} />
            <span>
              Short demo market (ends in {DEMO_MARKET_SECONDS / 60} minutes). The market then ends near {fmtTime(demoEnd)} instead of{" "}
              {fmtDay(room.dueOn)}, and YES means the milestone closed before that end. Needed when the due date is under{" "}
              {MIN_MARKET_SECONDS / 60} minutes or over {MAX_MARKET_SECONDS / 86_400} days away.
            </span>
          </label>
        )}
        <Button size="lg" variant="ink" onClick={onOpen} disabled={opening || (realLive && !resolved && blocked)}>
          {opening ? "Opening the room..." : resolved ? "Open the settled room" : `Open the market at ${pct(clampProbability(m.probability))}`}
        </Button>
        <span className="text-sm text-deep">
          {realLive
            ? `${label}: opening asks you to confirm, then sends a devnet transaction from this browser's burner wallet and puts ${MARKET_LIQUIDITY_USDC} mUSDC of liquidity in.`
            : `${label} The price still follows the pm-AMM curve.`}
        </span>
      </CardFooter>
    </Card>
  );
}

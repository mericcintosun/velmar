import type { Metadata } from "next";
import Link from "next/link";
import { AddressChip } from "@/components/address-chip";
import { DevnetProbe } from "@/components/devnet-probe";
import { SceneSlot } from "@/components/scene-slot";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { getAdapter } from "@/lib/adapter";
import { GITHUB_DEMO_CREATOR_POLL_MS, GITHUB_FINAL_POLL_MS, GITHUB_POLL_MS } from "@/lib/config";
import { FEATURED_ROOM_ID, SEED_NOW } from "@/lib/data";
import { fmtDay, modelAt, pct } from "@/lib/model";
import { LIVE_MARKET_LABEL, SIMULATED_MARKET_LABEL } from "@/lib/market-core";
import { BURNER_START_BALANCE, MAX_TRADE, PM_AMM_PROGRAM_ID, quoteSwap } from "@/lib/pm-amm";

export const metadata: Metadata = {
  title: "Method",
  description: "How Velmar prices a milestone deadline: a Poisson burndown, a pm-AMM market on Solana, and resolution from GitHub.",
};

const HOUR = 3_600_000;
const horizons = [
  { label: "9 days before due", ms: 9 * 24 * HOUR },
  { label: "1 day before due", ms: 24 * HOUR },
  { label: "1 hour before due", ms: HOUR },
];

export default async function HowPage() {
  const adapter = getAdapter();
  const live = adapter.mode === "real";
  const room = await adapter.getRoom(FEATURED_ROOM_ID);
  const m = room ? modelAt(room, Date.parse(SEED_NOW)) : null;
  const moves = horizons.map((h) => ({
    ...h,
    q: quoteSwap({ price: 0.5, liquidity: 40, msLeft: h.ms, side: "YES", amount: 20 }),
  }));
  const first = moves[0];
  const lastMove = moves[moves.length - 1];

  return (
    <div className="mx-auto max-w-5xl space-y-12 px-5 py-14">
      <div className="space-y-3">
        <h1 className="text-4xl font-semibold leading-tight md:text-5xl">How Velmar prices a deadline</h1>
        <p className="max-w-[68ch] text-lg leading-relaxed">
          GitHub says what is left, a Poisson model turns it into odds, and a pm-AMM market lets the team disagree in public.
        </p>
      </div>

      <SceneSlot n={4} alt="A falling staircase of cream issue blocks on a terracotta wall, its dashed path meeting a split yellow and cream pennant planted on the due date" width={960} height={480} className="rounded-md" />

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>The burndown model</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed">
            <p className="max-w-[68ch]">The closure rate so far and the open issues left give the Poisson chance of closing them all by the due date.</p>
            {room && m && (
              <p className="rounded-md bg-primary p-3">
                {room.milestoneTitle} on {fmtDay(SEED_NOW)}: {m.closed} closed, {m.remaining} open, lambda {m.lambda.toFixed(2)} a day,{" "}
                {m.daysLeft.toFixed(1)} days left. Model: {pct(m.probability)}.
              </p>
            )}
            <Disclosure tone="card" summary="How lambda is computed">
              <p>
                Velmar counts the issues closed since the milestone was created and divides by the days elapsed (with half an issue and one
                day of prior, so a fresh milestone does not read as zero). That rate, lambda, times the days left gives the expected number
                of closures before the due date. The chance of shipping is the Poisson probability of at least as many closures as there are
                open issues. It seeds the opening price and draws the dashed line.
              </p>
            </Disclosure>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Why the pm-AMM</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed">
            <p className="max-w-[68ch]">The pm-AMM thins its depth as the due date nears, so the same trade moves the price more when insiders know most.</p>
            {first && lastMove && (
              <p className="rounded-md bg-primary p-3">
                A 20 mUSDC YES buy at 50% moves the price to {pct(first.q.priceAfter)} {first.label} and to {pct(lastMove.q.priceAfter)}{" "}
                {lastMove.label}.
              </p>
            )}
            <Disclosure tone="card" summary="The price move table and the reasoning">
              <p>
                In a deadline market the information arrives late: the last two days decide most milestones. The pm-AMM scales its liquidity
                with the square root of the time left, so the pool hands out less depth exactly when insiders know the most. LMSR and a
                constant-product pool keep the same depth until the end and bleed to whoever closes the last issue.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <caption className="pb-2 text-left font-semibold">A 20 mUSDC YES buy at 50%, liquidity L = 40</caption>
                  <thead>
                    <tr className="border-b border-deep">
                      <th scope="col" className="py-1 font-semibold">When</th>
                      <th scope="col" className="py-1 font-semibold">Price after</th>
                      <th scope="col" className="py-1 font-semibold">Shares</th>
                    </tr>
                  </thead>
                  <tbody>
                    {moves.map((row) => (
                      <tr key={row.label} className="border-b border-line">
                        <td className="py-1">{row.label}</td>
                        <td className="py-1">{pct(row.q.priceAfter)}</td>
                        <td className="py-1">{row.q.shares.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>Computed live by lib/pm-amm.ts from the pm-AMM invariant.</p>
            </Disclosure>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Why Solana</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed">
            <p className="max-w-[68ch]">A trade costs a fraction of a cent and settlement is a public transaction the whole team can audit.</p>
            <p>
              Markets run on the official pm-AMM program: <AddressChip address={PM_AMM_PROGRAM_ID} tone="card" />
            </p>
            <Disclosure tone="card" summary="Why that matters, and the Velmar program">
              <p>
                A room lives on teammates making dozens of 5 to 20 mUSDC trades from burner wallets opened by an invite link. That loop only
                works when a trade costs a fraction of a cent and confirms before the standup ends. Settlement is a transaction anyone on the
                team can audit, not a row in the manager&apos;s spreadsheet.
              </p>
              <p>
                A small Velmar Anchor program is written to record each room (its milestone, due date, opening model price and the GitHub
                outcome). It is not deployed or called in this build.
              </p>
            </Disclosure>
          </CardContent>
        </Card>

        <DevnetProbe />
      </div>

      <section className="space-y-4" aria-labelledby="limits-heading">
        <h2 id="limits-heading" className="text-2xl font-semibold md:text-3xl">
          Limits we state up front
        </h2>
        <div className="space-y-3">
          <Disclosure summary="Insider risk: play money, capped trades">
            <p>
              Betting on your own deadline invites an obvious game: slow down and collect on NO. Velmar runs on devnet mUSDC and caps each
              trade at {MAX_TRADE} mUSDC. The simulated wallet (seed rooms, and every room in a simulated build) starts with{" "}
              {BURNER_START_BALANCE} mUSDC; a live burner holds whatever the PREDICT devnet faucet sends it. It is a signal tool for a team, not a payroll bonus.
            </p>
            <p>
              Insider risk: the people who can close the issues are the people trading. Velmar treats that as the signal, not a payout: the
              price measures what the people doing the work believe, it runs on play mUSDC, and the alarm fires on the gap, not on
              anyone&apos;s position. Position limits per wallet and barring a milestone&apos;s assignees from buying NO are next.
            </p>
          </Disclosure>
          <Disclosure summary="Resolution depends on the creator's tab, for now">
            <p>
              The creator&apos;s browser polls GitHub and signs the pm-AMM settlement with its burner wallet; only that wallet is the market
              authority. Anyone in the room can press Check GitHub now, and every tab reads the settled result from the chain. Velmar sends
              the settlement only once the market&apos;s end time has passed, so a milestone that closes early settles at the end time. A
              mainnet version moves this to a keeper or a multisig.
            </p>
          </Disclosure>
          {live ? (
            <Disclosure summary="Which rooms are real and which are simulated">
              <p>
                Rooms for a live GitHub milestone: {LIVE_MARKET_LABEL}. Opening the market, trades, settlement and claims are devnet
                transactions signed by a burner wallet kept in your browser, funded from the PREDICT mUSDC faucet. The example rooms have no
                GitHub milestone, so each one says: {SIMULATED_MARKET_LABEL} Their issue closes and milestone close are simulated too. The Velmar room registry program is not deployed or called.
              </p>
            </Disclosure>
          ) : (
            <Disclosure summary="Market actions are simulated in this build">
              <p>
                {SIMULATED_MARKET_LABEL} Opening a market, trades, resolution and claims run through the fake adapter: the pm-AMM curve
                prices every trade, and trades stay in the browser tab. On seed rooms the issue closes and the milestone close are
                simulated too; the room still notices the close on its own through the same resolution poll a live room uses.
              </p>
            </Disclosure>
          )}
          <Disclosure summary="GitHub's keyless limit is 60 requests an hour">
            <p>
              Reading a milestone costs two requests, and a check costs one. A live room checks every {GITHUB_POLL_MS / 1000} seconds while
              the tab is visible. Only the creator&apos;s tab goes faster: every {GITHUB_DEMO_CREATOR_POLL_MS / 1000} seconds on a short demo
              market, every {GITHUB_FINAL_POLL_MS / 1000} seconds in the last two minutes. The issue list is read again only when
              GitHub&apos;s issue counts change. Seed rooms never call GitHub.
            </p>
          </Disclosure>
        </div>
      </section>

      <Button asChild size="lg">
        <Link href={`/forecast?example=${FEATURED_ROOM_ID}`}>Open the example room</Link>
      </Button>
    </div>
  );
}

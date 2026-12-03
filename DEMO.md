# DEMO: Velmar in 90 seconds

**Problem:** At standup everyone says the release is on track, and the real risk shows up in the final week.

**Trigger:** An engineering manager pastes the GitHub milestone they track and opens a market on "will it ship by the due date?".

**Wow moment:** The milestone closes on GitHub, and the room settles its market by itself and the winner can claim. Nobody presses a settle button.

**Closing line:** "The burndown told us what the issue count says. The team's money told us what they actually think. GitHub settled it."

**Start route:** `/`

## Steps (seed walkthrough, the insurance path)

Works in both modes with no network beyond the page itself. Run `npm run demo:reset` first; a reload of a seed room resets it. Every seed room says "Example room with recorded sample history; its trades are priced on the pm-AMM curve in this tab, with no devnet transaction." on screen.

1. **`/`** (`app/page.tsx`): the first screen is the question and the hero chart; click Loam or Quill to redraw it, read the sentence under it. If a devnet proof has been recorded, a link to its settlement transaction sits under the chart. Click "Open the example room".
2. **`/forecast?example=tidepool-labs--harbor--14`** (`app/forecast/page.tsx`): the Harbor milestone is preloaded and the burndown model probability is shown. Click "Open the market at N%", where N is the number on screen. The room is opened (simulated for seed rooms).
3. **`/forecast/[id]`** (`app/forecast/[id]/page.tsx`): the room opens with the simulated market notice and the frozen seed clock. Click "Copy room link" and say "this is what the team gets".
4. **Same route:** a teammate buys 20 mUSDC of NO. The team price drops below the burndown model and the divergence alarm shows, with the gap in points on screen.
5. **`/forecast/[id]`** (`components/divergence-chart.tsx`, `lib/divergence-read.ts`): drag across the divergence chart, or move the "Move the crosshair along the team line" slider under it. The crosshair and its two markers follow, and the sentence under the chart reads "On <date> the burndown said X% and the team Y%: a Z point gap." The line below it reads "The team first broke from the burndown on <date>, N days before the due date.", and that point is marked "first break" on the chart. Say: "The team saw the risk on that date, N days before the due date, and here is the point on the chart." Then press **Gap** above the chart: the two lines morph into one line of the gap in points around zero, with dashed lines at plus and minus 15 points, and the sentence names the gap with its sign. Press **Both lines** to go back.
6. **Same route:** click "Simulate: close two issues". Two issues leave the "Still open" list, the dashed burndown line jumps, the model number rises. Buy YES.
7. **Same route:** click "Simulate: close the milestone on GitHub". The room shows "Milestone closed. Waiting for the room to notice..." and, within one 3 second poll, resolves YES by itself. Click "Claim".
8. **`/how`** (`app/how/page.tsx`): why the pm-AMM (the price-move table shrinks as the due date nears), why Solana, and the limits we state up front.

## Live devnet variant (`ADAPTER_MODE=real`, the default)

Needs a public repository you can close a milestone in (with at least four open issues), two browser profiles, and a little devnet SOL for each burner (`node scripts/demo-fund.mjs`, see HANDOFF.md checklist). Before recording, open the room once in each profile and press "Set up the burner wallet" so the mUSDC faucet has run; the recording then shows no faucet and no signup.

Each step names the file that runs it for real and the fallback if the live path fails. Every live failure shows a retry and a link "Open the simulated example room instead", which goes to the seed walkthrough above (`/forecast/tidepool-labs--harbor--14`, `components/room-view.tsx` on `lib/adapter/fake.ts`). No devnet transaction is ever faked for a live room.

1. **`/forecast`** (real: `components/forecast-workspace.tsx`, `lib/adapter/real.ts` `createMarket`; fallback: `lib/adapter/fake.ts` via the example link): paste the milestone URL. The preview reads it from GitHub and says "pm-AMM on Solana devnet". Tick "Short demo market (ends in 6 minutes)" unless the due date is between 5 minutes and 30 days away and you want to wait for it. Click "Open the market at N%". An inline step says "Open a pm-AMM market at N% with 50 mUSDC of liquidity, ending <time>: one transaction to the pm-AMM program on Solana devnet", shows the program address with an explorer link, and says this tab will later settle the market by itself, without asking again: click Confirm (Cancel says "You cancelled. Nothing was sent."). The page moves to `/forecast/<id>?m=<market address>`. If this browser already has an open market for the room, it goes there instead of opening a second one.
2. **Room** (real: `components/use-room-data.ts` market read; fallback: same link): the notice shows the market address (copy button and explorer link), its end time in words, and "Market creator, the only wallet that can settle it:" with the creator's address and "this browser". Click "Copy room link" (the link keeps `?m=`).
3. **Second profile** (real: `lib/adapter/real.ts` `executeSwap`, `lib/store.ts` `loadMarketHistory`; fallback: same link): open the link, enter 20, click "Buy NO", then Confirm on the inline step (side, amount, devnet). Within one 5 second poll the team price moves on both screens and the trade appears under "Transactions" in both, read from the market's devnet history; the alarm shows if the gap passes 15 points. Reload both: the line and the list come back from the chain.
4. **`/forecast/[id]?m=<market address>`** (real: `components/divergence-chart.tsx` over the devnet team line; fallback: step 5 of the seed walkthrough in the example room): drag across the chart or move the slider. The sentence reads "On <time> the burndown said X% and the team Y%: a Z point gap." If the NO buy pushed the gap past 15 points, the next line reads "The team first broke from the burndown on <time>, N days before the due date." and the point is marked on the chart; otherwise it reads "The team and the burndown have stayed inside 15 points so far." A short demo market names times, not days.
5. **GitHub, issues** (real: `lib/github.ts` `checkResolution` counts, then `fetchMilestone`; fallback: "Simulate: close two issues" in the example room): close two issues on GitHub. Within one GitHub poll the room re-reads the issues, the "Still open" list shrinks and the model line moves. "Check GitHub now" does the same at once.
6. **GitHub, milestone, then the market end** (real: settlement effect in `components/room-view.tsx`, `lib/adapter/real.ts` `resolveMarket` and `claimWinnings`; fallback: "Simulate: close the milestone on GitHub" in the example room): close the milestone. Within one GitHub poll the room shows "Milestone closed on GitHub. The pm-AMM allows settlement from <time>." At the market end the creator's tab sends the settlement by itself; both rooms read it from the chain and flip to resolved YES. The YES holder clicks "Claim". Each transaction has an explorer link under "Transactions".

The pm-AMM accepts a settlement only from the market's creator and only after its end time, so the room flips at the end time, not seconds after the close. The short demo market keeps that wait under 6 minutes. Polls: every tab checks GitHub once a minute; the creator's tab every 20 seconds on a short demo market and every 10 seconds in the last two minutes.

Use the numbers on screen when narrating; they come from the data and the pm-AMM curve, so they are not written here.

## What is simulated today

- **Seed rooms, in both modes:** opening, trades, resolution and claims go through `lib/adapter/fake.ts` with no transaction. Trades stay in the browser tab; a reload drops them. The "Simulate:" buttons stand in for closing issues and the milestone on GitHub; the resolution poller is real code reading the simulated close.
- **Every room in fake mode:** the same simulated market. A live milestone is still read from GitHub, and the room still resolves itself from GitHub's answer.
- **Live rooms in real mode:** nothing in the market is simulated. The team line and the Transactions list are rebuilt from the market's devnet history. Written against `@pm-amm/sdk` 0.2.0 as installed and not yet run in the browser against devnet; the human check in HANDOFF.md confirms it. Still unverified: the settled side's encoding (`winningSide`, assumed 1 = YES, 2 = NO), and the fixed-point scale of the market's reserves behind the chain quote (`quoteChain`). A quote that fails its guards falls back to the 95% floor, and the screen then says it uses the room's local liquidity, not the chain's depth.
- **Not done in any mode:** the Velmar registry program (`open_room`, `record_outcome`) is not deployed or called.

Real in both modes: keyless GitHub reads for any pasted public milestone, the Solana devnet probe on the room page and `/how`, the Poisson model and the pm-AMM math.

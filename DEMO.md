# DEMO: Velmar in 90 seconds

**Problem:** At standup everyone says the release is on track, and the real risk shows up in the final week.

**Trigger:** An engineering manager pastes the GitHub milestone they track and opens a market on "will it ship by the due date?".

**Wow moment:** The milestone closes on GitHub, and the room settles its market by itself and the winner can claim. Nobody presses a settle button.

**Closing line:** "The burndown told us what the issue count says. The team's money told us what they actually think. GitHub settled it."

**Start route:** `/`

## Steps (seed walkthrough, the insurance path)

Works in both modes with no network beyond the page itself. Every seed room says "Sample data, simulated market: no devnet transaction." on screen.

1. **`/`** (`app/page.tsx`): read the problem in the first band, glance at the hero chart. Click "Open the example room".
2. **`/forecast?example=tidepool-labs--harbor--14`** (`app/forecast/page.tsx`): the Harbor milestone is preloaded and the burndown model probability is shown. Click "Open the market at N%", where N is the number on screen. The room is opened (simulated for seed rooms).
3. **`/forecast/[id]`** (`app/forecast/[id]/page.tsx`): the room opens with the simulated market notice and the frozen seed clock. Click "Copy room link" and say "this is what the team gets".
4. **Same route:** a teammate buys 20 mUSDC of NO. The team price drops below the burndown model and the divergence alarm shows, with the gap in points on screen.
5. **Same route:** click "Simulate: close two issues". Two issues leave the "Still open" list, the dashed burndown line jumps, the model number rises. Buy YES.
6. **Same route:** click "Simulate: close the milestone on GitHub". The room shows "Milestone closed. Waiting for the room to notice..." and, within one 3 second poll, resolves YES by itself. Click "Claim".
7. **`/how`** (`app/how/page.tsx`): why the pm-AMM (the price-move table shrinks as the due date nears), why Solana, and the limits we state up front.

## Live devnet variant (`ADAPTER_MODE=real`)

Needs a public repository you can close a milestone in, two browser profiles, and a little devnet SOL for each burner (see HANDOFF.md checklist).

1. **`/forecast`**: paste the milestone URL. The preview reads it from GitHub and says "pm-AMM on Solana devnet". Tick "Short demo market (ends in 6 minutes)" unless the due date is more than 5 minutes away and you want to wait for it. Click "Open the market at N%". The burner wallet is funded (mUSDC faucet, one SOL airdrop attempt); the creator's burner opens the market and the page moves to `/forecast/<id>?m=<market address>`.
2. **Room:** the notice shows the market address as an explorer link and its end time in words. Click "Copy room link" (the link keeps `?m=`).
3. **Second profile:** open the link. It gets its own burner and mUSDC, buys 20 mUSDC of NO. Within one 5 second poll the team price moves on both screens; the alarm shows if the gap passes 15 points.
4. **GitHub:** close the milestone. Within one GitHub poll (every 10 seconds in the last two minutes before the end) the room shows "Milestone closed on GitHub. The pm-AMM allows settlement from <time>."
5. **At the market end:** the creator's tab sends the settlement by itself; both rooms read it from the chain and flip to resolved YES. The YES holder clicks "Claim". Each transaction has an explorer link under "Transactions".

Velmar settles only after the market's end time (research says the pm-AMM rejects an earlier settlement; not yet checked against the IDL), so the room flips at the end time, not seconds after the close. The short demo market keeps that wait under 6 minutes.

Use the numbers on screen when narrating; they come from the data and the pm-AMM curve, so they are not written here.

## What is simulated today

- **Seed rooms, in both modes:** opening, trades, resolution and claims go through `lib/adapter/fake.ts` with no transaction. Trades stay in the browser tab; a reload drops them. The "Simulate:" buttons stand in for closing issues and the milestone on GitHub; the resolution poller is real code reading the simulated close.
- **Every room in fake mode (the default):** the same simulated market. A live milestone is still read from GitHub, and the room still resolves itself from GitHub's answer.
- **Live rooms in real mode:** nothing in the market is simulated. Written against the researched `@pm-amm/sdk` API and not yet run against devnet; the human check in HANDOFF.md confirms it.
- **Not done in any mode:** the team price line is not rebuilt from chain history (it shows prices this tab polled), and the Velmar registry program (`open_room`, `record_outcome`) is not deployed or called.

Real in both modes: keyless GitHub reads for any pasted public milestone, the Solana devnet probe on the room page and `/how`, the Poisson model and the pm-AMM math.

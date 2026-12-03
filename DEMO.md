# DEMO: Velmar in 90 seconds

**Problem:** At standup everyone says the release is on track, and the real risk shows up in the final week.

**Trigger:** An engineering manager pastes the GitHub milestone they track and opens a market on "will it ship by the due date?".

**Wow moment:** The milestone closes, and a few seconds later the room flips to resolved YES and the winner can claim. Nobody presses a settle button.

**Closing line:** "The burndown told us what the issue count says. The team's money told us what they actually think. GitHub settled it."

**Start route:** `/`

## Steps

1. **`/`** (`app/page.tsx`): read the problem in the first band, glance at the hero chart. Click "Open the example room".
2. **`/forecast?example=tidepool-labs--harbor--14`** (`app/forecast/page.tsx`): the Harbor milestone is preloaded and the burndown model probability is shown. Click "Open the market at N%", where N is the number on screen. The room is opened (`RoomOpened` in the contract, simulated in this build).
3. **`/forecast/[id]`** (`app/forecast/[id]/page.tsx`): the room opens with the simulated market notice and the frozen seed clock. Click "Copy room link" and say "this is what the team gets".
4. **Same route:** a teammate buys 20 mUSDC of NO. The team price drops below the burndown model and the divergence alarm shows, with the gap in points on screen.
5. **Same route:** click "Simulate: close two issues". Two issues leave the "Still open" list, the dashed burndown line jumps, the model number rises. Buy YES.
6. **Same route:** click "Simulate: close the milestone on GitHub". The room shows "Milestone closed. Waiting for the room to notice..." and, within one 3 second poll, resolves YES by itself. The outcome is recorded (`OutcomeRecorded` in the contract, simulated in this build). Click "Claim".
7. **`/how`** (`app/how/page.tsx`): why the pm-AMM (the price-move table shrinks as the due date nears), why Solana, and the limits we state up front.

Use the numbers on screen when narrating; they come from the seed data and the pm-AMM curve, so they are not written here.

## What is simulated today

- **Market:** opening the market makes no devnet transaction. `lib/adapter/fake.ts` returns `simulated: true`.
- **Trades:** priced by the real pm-AMM curve in `lib/pm-amm.ts`, but kept in the browser tab's React state. No transaction, no persistence; a reload drops them.
- **Teammates:** a second browser that opens the copied link does not see the first browser's trades yet. Step 4 is played from the same tab.
- **Issue closes and the milestone close:** the two "Simulate:" buttons change the seed room locally. The resolution poller is real code (it calls `checkResolution` every 3 seconds and applies the `outcomeFor` rule from `lib/github.ts`), but on seed rooms it reads the simulated close, not GitHub.
- **Claim:** pays out the winning shares into the tab's local wallet label `demo-wallet`, no transaction.

Real today: keyless GitHub reads for any pasted public milestone, the Solana devnet probe on the room page and `/how`, the Poisson model and the pm-AMM math.

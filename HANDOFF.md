# HANDOFF: Velmar

You are picking up a running Next.js 15 scaffold. Read this file, then IDENTITY.md, then start on the Mission in order.

## 1. Context

**Product:** Velmar. A "will it ship on time?" market for a team's GitHub milestone: priced from a burndown model, corrected by the team's own trades, settled automatically when the milestone closes.

**Pitch:** An engineering manager pastes the link of the milestone they track, and a prediction room opens for "Will this release ship by December 15?". Teammates click the invite link, each gets play money, and they take small YES or NO positions. The screen shows two numbers side by side: the chance computed from the issue list, and the chance the team prices with its own money. When the gap gets large, the manager gets an alert: the team has priced a risk nobody raised in the meeting. When the milestone closes, the room settles itself and the people who called it right collect.

**Hackathon:** Perps and Prediction Markets (Solana Foundation), online, solo entries allowed. https://hackathons.solana.com/hackathons/perps-and-prediction-markets

**Deadline:** 8 December 2026, 4:00 pm ET (21:00 UTC).

**Target tracks:** Main track (6 places, $9,900 to $7,100, judged across all submissions), Best use of the pm-AMM by PREDICT Spark ($1,000 investment, not a grant), Helius free RPC perk (infrastructure only).

**Judging, verbatim:** "could this be a real product that people will actually use?" and "Judges look for a real user and problem, a working end-to-end demo, a reason it belongs on Solana, and quality of execution." Only work done during the hackathon is scored.

**Verified submission requirements:**
- Register first, then submit with Submit Project before the deadline.
- At least one link: GitHub, live demo or video.
- Teammates are invited from the submission form.
- If building on an existing project, state what was added during the hackathon.
- List the open source components used (README already does).
- pm-AMM bounty: the pm-AMM must be a core part of the product (not a side feature, not a mock), public repo with working code, and a short demo. Its heaviest criterion is on-chain traction (users, trades, volume, fees). Unverified: whether the form has a bounty checkbox; ask in the Spark Telegram (t.me/sparkdotfun/4496).

## 2. Current state

Identity: see IDENTITY.md (direction D20, structure S2, archetype L5, kit K5)

### Routes

| Route | File | What it shows |
| --- | --- | --- |
| `/` | `app/page.tsx` | Six L5 bands (ground, surface, deep, ground, surface, accent CTA band). Hero chart switcher in band 2 |
| `/forecast` | `app/forecast/page.tsx` | Workspace: paste a milestone URL, model preview, open the room. Example preloaded via `?example=<room id>`. Seed room list below |
| `/forecast/[id]` | `app/forecast/[id]/page.tsx` | One room, shareable (`owner--repo--number`). Seed rooms render through `getAdapter()`; any other valid id is read live from GitHub in the browser. Has a Copy room link control, the simulated market notice and the two "Simulate:" demo buttons |
| `/how` | `app/how/page.tsx` | Method and sponsor tech: Poisson model, why pm-AMM (live price-move table), why Solana, live devnet probe, folded limits |

Navigation: the header has two links (Rooms -> `/forecast`, Method -> `/how`) plus the CTA (Open the example room -> `/forecast?example=tidepool-labs--harbor--14`). Room pages are reached from the landing gap ladder and the `/forecast` list.

### File map

- `lib/types.ts`: every shared type: `Side`, `RoomStatus`, `Closure`, `OpenIssue`, `Trade`, `Room`, `MarketHandle`, `SwapQuote`, `AdapterMode`, `ApiResult<T>`, the adapter argument types and the `VelmarAdapter` interface.
- `lib/data/seed.ts`: `SEED_NOW` (2026-12-03 15:00 UTC), `FEATURED_ROOM_ID`, 8 seed rooms (6 trading, 1 resolved YES, 1 resolved NO), `getRoom`. Uses only `import type`, so Node loads it directly.
- `lib/data.ts`: re-export barrel of `./data/seed` and the room types, so old `@/lib/data` imports still work. Pages and components must not import `rooms` or `getRoom` from it; they go through the adapter.
- `lib/adapter/index.ts`: `getAdapter()` and `adapterMode()`; real only when `ADAPTER_MODE === "real"`.
- `lib/adapter/fake.ts`: the fake adapter (all nine members), plus `closeIssues` (pure) and `simulateMilestoneClose` for the demo buttons. Wallet label `demo-wallet`.
- `lib/adapter/real.ts`: pm-AMM on devnet for live GitHub rooms (Phase 2); seed rooms delegate to the fake adapter. `lib/adapter/pm-amm-client.ts` is the only `@pm-amm/sdk` importer.
- `lib/config.ts` (all env and constants), `lib/errors.ts`, `lib/schemas.ts` (zod), `lib/market-core.ts` (pure rules, tested), `lib/burner.ts` (browser keypair), `app/api/faucet/route.ts`.
- `lib/api.ts`: `apiOk`, `apiFail`, `apiCaught`, `readBody` for route handlers (server only).
- `app/api/rooms`, `app/api/rooms/[id]`, `app/api/preview` (GET); `app/api/market`, `app/api/trade`, `app/api/resolution` (POST, empty body answers for the featured room at `SEED_NOW`).
- `lib/model.ts`: Poisson burndown (`modelAt`), `buildSeries` (replays trades through the pm-AMM curve), `divergence` (15-point alarm), formatters.
- `lib/pm-amm.ts`: pm-AMM math and constants only (`quoteSwap`, `reserves`, `liquidityAt`, `MAX_TRADE`, `BURNER_START_BALANCE`, `PM_AMM_PROGRAM_ID`).
- `lib/github.ts`: keyless GitHub reads (`fetchMilestone`, `checkResolution` now also returns GitHub's `closedAt`), `outcomeFor`, URL and room id parsing, `roomFromLive`.
- `lib/solana.ts`: Helius or public devnet `Connection`, `probePmAmmProgram`, `readRoomRecord` for the Velmar program.
- `lib/og-tokens.ts`: identity hex values for `app/opengraph-image.tsx`.
- `components/divergence-chart.tsx`: d3 + Motion SVG chart, inside an `overflow-x-auto` wrapper (`min-w-[32rem]`).
- `components/landing-chart.tsx`: signature interaction 1 (room switcher + redraw + composed sentence).
- `components/forecast-workspace.tsx` (receives seed rooms as a prop), `components/room-view.tsx` (demo path), `components/devnet-probe.tsx`.
- `components/main-nav.tsx`: header links with `aria-current` and an underline on the active one.
- `components/ui/*`: button, card, badge, input, disclosure.
- Loading states: `app/loading.tsx`, `app/forecast/loading.tsx`, `app/forecast/[id]/loading.tsx`, `app/how/loading.tsx`. `app/error.tsx`, `app/not-found.tsx`.
- `scripts/seed.mjs`: writes `fixtures/seed.json` (`npm run seed`).
- `contracts/`: Anchor program `velmar` (`open_room` emits `RoomOpened`, `record_outcome` emits `OutcomeRecorded`).
- Docs: `DEMO.md` (90-second script), `CLAUDE.md` (commands and guardrails).
- Brand: `public/logo.svg`, `app/icon.svg`, `app/opengraph-image.tsx`, `public/illustrations/scene-1..3.svg`.

### Real vs mocked

Real now:
- GitHub milestone and issue reads from the browser (`fetchMilestone`, `checkResolution` in `lib/github.ts`), and the 60 second visible-tab resolution poll on live rooms.
- Devnet reads of the pm-AMM program account and its recent signatures (`probePmAmmProgram`), Helius when `NEXT_PUBLIC_HELIUS_API_KEY` is set.
- Velmar room record read (`readRoomRecord`) once `NEXT_PUBLIC_PROGRAM_ID` is set.
- pm-AMM pricing math and the Poisson model.
- The resolution path's code: a 3 second poll calls `adapter.checkResolution`, which applies `outcomeFor`, and only that poll calls `resolveWith`.

Mocked (each one method in `lib/adapter/fake.ts`, marked `TODO: swap mock for ...`):
- `createMarket`: returns `simulated: true`, no market PDA.
- `executeSwap`: returns the local `quoteSwap`, no transaction.
- `resolveMarket`, `claimWinnings`: no transaction.
- `fundWallet`: fixed label `demo-wallet` and 100 mUSDC, no keypair, no faucet call.
- `checkResolution` (seed rooms): reads the close recorded by "Simulate: close the milestone on GitHub" instead of GitHub.
- "Simulate: close two issues" edits the seed room in React state.
- Trades made in the browser live in React state only; a reload drops them, and a second browser does not see them.

### Kit status (K5 dataviz)

- Shipped: signature 1, the hero chart drawn from seed data with d3 scales and shapes, entering by `pathLength` line draw, on `/` (band 2). The room buttons redraw it for Harbor, Loam and Quill.
- Shipped (Phase 4): signature 2, the crosshair scrubber on `DivergenceChart` in rooms (pointer and range input), rewriting "On <date> the burndown said X% and the team Y%: a Z point gap." and naming the first break.
- Remaining: signature 3, an animated switch between "probability" and "open issues left" views of the same room, with interpolated shapes.

### One-mark proof (app/layout.tsx)

```tsx
<Link href="/" className="flex items-center gap-2 font-display text-xl font-semibold">
  <BrandMark />
  Velmar
</Link>
```

## Phase 4 (pm-AMM depth, the break-away scrubber, phone-ready demo path, security pass)

### Goal

Quote live swaps from the market's own depth, ship kit signature 2 ("when did the team break away"), make the demo path usable on a phone, add share metadata and bounty docs, and run the contract, wallet and web security pass.

### Status

Written by reading and editing files only. Nothing was installed, built, run, tested or sent to devnet in this session. All six slices are written; nothing was cut.

- S1: `quoteChain` in `lib/adapter/pm-amm-client.ts`; `swapMinOut` in `lib/market-core.ts`; `real.ts` `executeSwap` sets `minOut = max(95% of amount, 95% of the chain quote)`; new adapter method `quoteChain` (fake returns null); the room shows the chain estimate when both sides pass the guards, else the old local-liquidity sentence.
- S2: `lib/divergence-read.ts` (`pointAt`, `firstBreak`, `daysBefore`); `DivergenceChart` gets a `scrub` prop (rooms only; the landing chart does not pass it, so signature 1 and its single sentence are unchanged): crosshair with two markers moved by pointer (`d3.bisector(...).center`) and by a 44px range input, an `aria-live` sentence, the break line, a "first break" marker in the accent token with a Motion ring (not under reduced motion). DEMO seed step 5 and live step 4 added.
- S3: `main-nav.tsx` below-md disclosure; button sizes and input at 44px; text links on the demo path `min-h-11`; new `components/address-chip.tsx` used for the market, the market creator, the burner (`WalletNote`), the pm-AMM program (room, `/how`, devnet probe, Confirm step, Claim, footer) and the mUSDC mint (footer).
- S4: root metadata (title, template, description of 140 characters, `metadataBase`, `openGraph`, `twitter.card`); README bounty table and quotes; Helius line; `.farm-live.json` optional env; `DELIVERY.md`; honesty fix on the 100 mUSDC start balance (README, `/how`, landing); landing band 3 names engineering managers and open source maintainers.
- S5: `outcome_allowed` in `lib.rs` with ten unit tests; `open_room` comment; `contracts/README.md` trust model.
- S6: Confirm sentences name the program, open-market Confirm discloses automatic settlement, Claim has its sentence, market creator line, footer "About and security", `rel="noopener noreferrer"` everywhere, workspace form names api.github.com, `SECURITY.md`.

### Decisions

- **Chain quote units.** Confirmed from the shipped `math.js`: `estimateSwapOutput` output for a buy is the full share count (`amountIn + reserve before - reserve after`, the minted pair plus the swap leg), and `llms.txt` says it is fee-unaware. `lEff` is not stored; it follows from the reserves alone (`y = lEff (uΦ(u) + φ(u))`, u from the same bisection the price uses), so no time unit is guessed. The collateral docs confirm YES/NO mints share the collateral's decimals. NOT confirmed: the reserves' fixed-point scale. The code reads them with the SDK's `i80f48ToNumber` (scale 2^48, micro-units, the format the SDK documents for `lZero`), then applies two guards before the quote may raise `minOut`: max(reserves) must fit inside the market vault's mUSDC balance, and shares must lie between the net amount and net amount / price. If the true scale is plain micro-units, the depth reads tiny and the quote is about the net amount, which is below the 95% floor; if it is larger than 2^48, the vault guard rejects it. Either way a wrong scale cannot raise `minOut`. Depth is scaled by `sqrt((end - now - 30 s) / (end - lastAccrualTs))` because L_eff decays between the last accrual and the swap.
- `explorerUrl` moved to `lib/config.ts` (re-exported from `lib/solana.ts`) so `AddressChip` in the shared footer does not pull web3.js into every page.
- The scrubber names a time instead of a day when the team line spans under two days (short demo markets).
- `firstBreak` uses the alarm's own comparison (`>=` ALARM_GAP), so whenever the alarm is on for the latest point the break line has a date. That is why the seed walkthrough's step 4 (alarm on after the 20 mUSDC NO buy) guarantees step 5 shows a break date. Whether the break date is the step 4 trade or an earlier seed trade was not computed (no commands); DEMO.md says "<date>" and names no number.
- Contract: `ClosedInFuture`, `ClosedOnTime` and `BadCloseTime` are appended to `VelmarError`, so the existing error code numbers do not move. A NO outcome now also needs no close on or before the due date (it used to accept NO with an on-time close once the due date passed).
- No new dependency, route or env variable name. `NEXT_PUBLIC_HELIUS_API_KEY` was already in `.env.example`.

### Parked findings

| Severity | Finding | Shortest fix path |
| --- | --- | --- |
| medium | `open_room` is permissionless and its PDA is seeded by `milestone_key` alone: a stranger can register a team's milestone first and own its record. | Add `creator.key()` to the seeds in `OpenRoom` and `RecordOutcome`, and to the PDA derivation in `readRoomRecord` (`lib/solana.ts`). Changes the PDA, so it needs approval (ask-first rule). |
| medium | A room link's `?m=` is trusted once mint and end time match: anyone can open a market, send its link, and settle it as they like. Now visible on screen ("Market creator, the only wallet that can settle it:" plus "this browser" / "not this browser"). | The real binding is the registry record: deploy the Velmar program, call `open_room` with the market, and have the room accept `?m=` only when the record's market and creator match. |
| medium | The chain quote's reserve scale (I80F48) is inferred, not documented. Guarded so it can only fall back to the floor. | Read one live market's raw `reserveYes`, `reserveNo`, `lZero` next to its vault balance during the first live run; if raw values are plain micro-units, drop `i80f48ToNumber` in `quoteChain`. |
| low | `/api/faucet` asks PREDICT's faucet for mUSDC for any address a caller sends. The faucet's own hourly limit per wallet is the backstop. | Require a signed nonce from the burner, or rate-limit per IP in the route. |
| low | The burner secret sits unencrypted in localStorage (devnet only, said on screen in the wallet note and in `SECURITY.md`). | Acceptable for devnet play money; a mainnet version needs a real wallet. |

### Token flow (Velmar program, `contracts/`)

- Deposits: none. The program holds no funds and has no token accounts.
- Withdrawals: none.
- `transferFrom` or any token transfer: none.
- Reentrancy, approvals, return values and a pause switch have no surface: no CPI, no token program call. The program is not deployed, so there is no redeploy.

### Clean fronts (greps run with the Grep tool in this session)

- `window.solana|signMessage|wallet-adapter|eth_requestAccounts|eth_sign|personal_sign` in `app/ components/ lib/ scripts/`: no hits. There is no browser wallet extension in this app; the signer is a devnet burner.
- `approve|Approve|delegate` in `node_modules/@pm-amm/sdk/dist/index.js`: no hits.
- Auto-actions: `requestAirdrop` is only reached through `fundWallet` without `readOnly`, which only `useBurnerWallet().setup` calls, from the "Set up the burner wallet" click. The mount effects call `fundWallet({ readOnly: true })` (live) or the fake adapter (seed and simulated). The one automatic send is settlement by the creator's tab after the market end, now disclosed in the open-market Confirm step.
- `target="_blank"`: every hit carries `rel="noopener noreferrer"` (room view, wallet panel, devnet probe, address chip, footer).
- `http://`: only `http://localhost:3000` in docs and SVG `xmlns` attributes. `sk-`, `PRIVATE_KEY`, 64-hex strings: no hits outside `node_modules`.
- `NEXT_PUBLIC_` values: the Helius key (public by design, restrict it to the domain), the Velmar program id, brand file names. All public.
- Tripwire hex lists, `fade-up|float-y|glow-pulse|caret-blink|pulse-dot|--delay|--d:|backdrop-blur|/85`, `console.log`, `useSearchParams`, `d3.select` in `app/ components/ lib/ public/`: no hits. Raw hex in `.ts`/`.tsx` only in `lib/og-tokens.ts`.
- Em dash, en dash and double hyphen in the edited code and docs: no hits.

### Wallet scanner

No extension connect, sign or approve exists, so no wallet-scanner warning is expected. Unverified until a human opens the live URL with a wallet extension installed. If one appears, record it under "Note for the builder's demo video".

### Failed attempts

None run (no commands available in this session).

### Files changed

New: `lib/divergence-read.ts`, `components/address-chip.tsx`, `DELIVERY.md`, `SECURITY.md`.

Changed: `lib/adapter/pm-amm-client.ts`, `lib/adapter/real.ts`, `lib/adapter/fake.ts`, `lib/types.ts`, `lib/market-core.ts`, `lib/config.ts`, `lib/solana.ts`, `components/divergence-chart.tsx`, `components/room-view.tsx`, `components/main-nav.tsx`, `components/ui/button.tsx`, `components/ui/input.tsx`, `components/wallet-panel.tsx`, `components/forecast-workspace.tsx`, `components/devnet-probe.tsx`, `app/layout.tsx`, `app/page.tsx`, `app/how/page.tsx`, `app/error.tsx`, `app/forecast/[id]/page.tsx`, `tests/core.test.mjs`, `contracts/programs/app/src/lib.rs`, `contracts/README.md`, `.farm-live.json`, `README.md`, `DEMO.md`, `CLAUDE.md`, `HANDOFF.md`, `.farm-commits.json`.

### Commands run

None.

### Open questions

1. Reserve scale for `quoteChain` (see Parked findings).
2. `winningSide` encoding, still from Phase 3.
3. Whether the break date in seed step 5 is the step 4 trade or an earlier seed point: read it off the screen on the first run.

### Manual checklist (human)

1. `npm install`, `npm run build` (zero TypeScript errors), `npm test` (new cases: `swapMinOut`, `pointAt`, `firstBreak`, `daysBefore`), `npm run proof`.
2. `cd contracts && cargo test` (ten `outcome_allowed` tests).
3. Seed walkthrough on the live URL in a private window, no console errors, at 360, 768 and 1280px: no horizontal page scroll, the Menu button opens and closes, the scrubber works by drag and by the slider on touch, step 5 shows a break date.
4. View source on `/`: absolute `og:image` URL that loads; Lighthouse performance and accessibility 80 or above; https only.
5. Fresh browser profile: no wallet popup, nothing sent before a click.
6. One live devnet run (about 0.2 devnet SOL first, `node scripts/demo-fund.mjs`): check that the room shows "Estimate from this market's own reserves" (the chain quote passed its guards) and that a 20 mUSDC swap fills; note the raw reserves and vault balance for open question 1; check the settled side on the explorer.
7. Repeat the tripwire greps; do the actions in `DELIVERY.md` at submission time.

### Next best step

Run the manual checklist, then kit signature 3 (probability / open issues switch) in Phase 5.

## Phase 3 (the whole demo path on real data)

### Goal

Every step of DEMO.md "Live devnet variant" runs on real data and survives a reload: the team price line comes from the market's devnet history, closing issues on GitHub moves the model line, every write is guarded, and the seed walkthrough stays as the labeled fallback.

### Status

Written by reading and editing files only. Nothing was installed, built, run, tested or sent to devnet in this session, and nothing on chain has been executed by this app yet. All five slices are written; none was cut.

- S1 history: `lib/market-history.ts` (pure `fillFromTx`, `fillsFrom`, `seriesFromFills`), `lib/solana.ts` (`marketSignatures` limit 50, `parsedSummaries` at most 4 at a time, failed transactions skipped), `lib/store.ts` (`loadMarketHistory` caches parsed transactions by signature and fetches only new ones). `ChainMarket` and `MarketState` carry `startTs`, `initialPrice`, `yesMint`, `noMint`. The room's team line and Transactions list come from history; `pricePoints` is gone.
- S2 gaps and guards: `MAX_MARKET_SECONDS` (30 days) in `lib/config.ts`, `marketEndTs` returns `reason: "too-long"`; issue counts through `checkResolution` re-read the issues when they change; poll plan 60 s, creator 20 s on a demo market, creator 10 s in the last 2 minutes; settlement compares `market.authority` with `adapter.walletAddress()`; settlement ErrorState after two failures; 2% fee off the quote; `runOnce` in `lib/write-guard.ts`; recall before create; history re-read after an unknown swap; faucet `idempotencyKey`; `FALLBACK_ROOM_HREF`; seed issue renamed.
- S3 wallet: `lib/wallet-state.ts`, `components/wallet-panel.tsx` (`useBurnerWallet`, `WalletPanel` with eight `case` branches and a `never` check, `ConfirmStep`, `WalletNote` moved here).
- S4 states: `components/states.tsx`, the four loading files, `app/error.tsx`, `useRoomData` in `components/use-room-data.ts`, `next/image` in `scene-slot.tsx` and `brand-mark.tsx`.
- S5: `scripts/demo-reset.mjs`, `scripts/demo-fund.mjs`, the `lifecycle` block in `scripts/proof.mjs`, docs.

### Decisions

- **Persistence: "the step's proof IS the chain".** Live market state and history are read from devnet, with no mirror database. Seed rooms use the seed constants in memory. `localStorage` holds only the burner key and the last market address per room (`velmar.room.<id>.market`, through `lib/store.ts`). Rejected: KV (no shared mutable state outside the chain), Postgres (no relational reads). No migrations, no schema push, no store secret, no new `NEXT_PUBLIC_` variable, no new env key. `.farm-live.json` stays `{ "requiredEnv": [], "optionalEnv": [] }`.
- `demo:reset` is a no-op for the chain: a market cannot be deleted, each rehearsal opens a new market on the milestone's current state, and a room shows only the market in its `?m=` link, so old markets do not change what is on screen. Seed rooms reset on reload. GitHub has to be reopened by hand.
- Fills: the fee payer's pre and post token balances. Buy = mUSDC down and exactly one of YES or NO up. Gross = mUSDC spent, divided by 0.99 when the trader is the market authority (half the fee returns to them). YES price = `0.98 * gross / shares` for a YES buy, `1 - 0.98 * gross / shares` for a NO buy, clamped to 0..1. Series: opening point (`startTs`, `initialPrice`), one point per fill, then the current account price.
- The store caches transaction summaries (balances) rather than fills, because the mints and authority needed to read a fill come from the market account; fills are derived in `useRoomData` from both. A transaction the RPC cannot return yet is not cached, so the next poll asks again.
- History runs inside the existing visible-tab 5 s market interval, beside the market read, never after it. A history failure keeps the last series and shows a note; trading is not blocked.
- GitHub poll: one self-scheduling loop that reads the deadline, creator and demo flags from a ref, so no effect chains off another fetch. Non-creator tabs stay at 60 s because they read settlement from the chain.
- Issue refresh: `ResolutionCheck` carries GitHub's `openIssues` and `closedIssues` counters; a change triggers one `fetchMilestone` and a rebuilt room (opening time kept). The counters include pull requests, so a merged PR can also trigger a re-read (2 requests).
- Wallet states for a burner: `disconnected` (no mUSDC and no SOL read, button to set up), `connecting`, `wrong-network` (genesis hash check; the switch rebuilds the shared `Connection` and the SDK client is rebuilt on its next call because it compares connections), `idle`, `tx-pending` (submit disabled), `tx-confirmed`, `tx-rejected` ("You cancelled. Nothing was sent."), `tx-failed` (hint plus whether the market was re-read, plus the fallback link). The RPC switch lives in memory for the tab; a reload returns to the configured RPC.
- Faucet idempotency: in-memory `Map` keyed by `wallet|idempotencyKey` (client key `wallet:UTC hour`). Pending and successful answers are shared, failed ones dropped. Per serverless instance only; the faucet's own hourly limit is the backstop.
- `lib/github.ts` got its own 10 s timeout and one retry for GET reads (constants repeated there because the test runner cannot resolve `@/`). `GithubError` now sets its `name`, so `toVelmarError` passes its hint through.
- `demo:fund` is not an npm script (only `demo:reset` was approved); run `node scripts/demo-fund.mjs` directly.

### Failed attempts

None run (no commands available in this session).

### Files changed

New: `lib/market-history.ts`, `lib/store.ts`, `lib/write-guard.ts`, `lib/wallet-state.ts`, `components/wallet-panel.tsx`, `components/states.tsx`, `components/use-room-data.ts`, `scripts/demo-reset.mjs`, `scripts/demo-fund.mjs`.

Changed: `lib/types.ts`, `lib/config.ts`, `lib/market-core.ts`, `lib/solana.ts`, `lib/github.ts`, `lib/schemas.ts`, `lib/data/seed.ts`, `lib/adapter/real.ts`, `lib/adapter/fake.ts`, `lib/adapter/pm-amm-client.ts`, `app/api/faucet/route.ts`, `app/page.tsx`, `app/error.tsx`, `app/loading.tsx`, `app/forecast/page.tsx`, `app/forecast/loading.tsx`, `app/forecast/[id]/page.tsx`, `app/forecast/[id]/loading.tsx`, `app/how/page.tsx`, `app/how/loading.tsx`, `components/room-view.tsx`, `components/forecast-workspace.tsx`, `components/devnet-probe.tsx`, `components/scene-slot.tsx`, `components/brand-mark.tsx`, `tests/core.test.mjs`, `scripts/proof.mjs`, `package.json`, `README.md`, `DEMO.md`, `CLAUDE.md`, `HANDOFF.md`, `.farm-commits.json`.

### Commands run

None.

### Open questions

1. **`winningSide` encoding** (assumed 1 = YES, 2 = NO in `pm-amm-client.ts` `sideFrom`). The first live settlement verifies it: the settled side on screen must match the explorer.
2. **Quote depth.** The live trade estimate applies the 2% fee, then uses the room's local liquidity (`room.liquidity`, 40) on the local curve, not the chain's `lZero`/reserves. It is labeled an estimate; the fill is read back from the chain.
3. **No priority fee.** The SDK documents none; a congested devnet may need resends by hand (the app never resends blind).
4. **Faucet idempotency is per serverless instance.** Two instances can each forward one request; the faucet's hourly limit stops the second.
5. **Buffer polyfill.** The SDK says browsers need one. Next usually provides it; check the console for `Buffer is not defined` on the first live run.
6. **PREDICT faucet amount** and body field name are still unconfirmed; the proof lifecycle block records the faucet's HTTP status and the mUSDC that arrived.
7. **History window.** Only the latest 50 signatures are read per poll; older trades stay in the in-memory cache once seen, but a fresh tab on a market with more than 50 transactions starts the line from the 50 most recent.

### Manual checklist (human)

1. `npm install`, `npm run build` (zero TypeScript errors), `npm test`, `npm run proof` (check the lifecycle block: market address, `initialPriceBps` read back 6200).
2. `npm run demo:reset`, then the seed walkthrough three times in a row: identical results, no step over 5 seconds.
3. Hold about 0.2 devnet SOL in a funder keypair (https://faucet.solana.com/). Open the live room in two browser profiles, copy each burner address from the wallet panel, run `node scripts/demo-fund.mjs <funder.json> <addr A> <addr B>`. Press "Set up the burner wallet" in each (mUSDC faucet, once per wallet per hour; each new market takes 50 mUSDC, so check the creator's balance before repeat runs).
4. On the live URL with `ADAPTER_MODE=real` (confirm the room says "pm-AMM on Solana devnet"): open a short demo market (Confirm), cancel one trade (expect "You cancelled. Nothing was sent."), confirm one trade, reload both profiles (line and Transactions list come back), close two issues on GitHub (model line moves within one poll), close the milestone, wait for the end, watch the creator's tab settle by itself, claim. Check the settled side on the explorer (verifies `winningSide`).
5. Space live reruns out: they share GitHub's 60 requests an hour per IP.
6. Console: look for a `Buffer` error. Exercise `wrong-network` with a temporary local edit (for example a Helius key pointing at another cluster) and press "Switch to public devnet RPC".
7. After a finished run, reopen the milestone and the closed issues on GitHub by hand.
8. Repeat the tripwire greps from the Phase 3 spec.

### Next best step

Run the manual checklist above end to end once, record the explorer links, and fix whatever the first live run shows (most likely the `winningSide` encoding, the faucet body, or the Buffer polyfill). Then kit signatures 2 and 3.

## Phase 2 (real pm-AMM market on devnet)

### Goal

Make the pm-AMM market lifecycle (create, swap, resolve, claim) real on Solana devnet, program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, mUSDC mint `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`, for live GitHub rooms. DEMO.md step 6 becomes real for a live room: the milestone closes on GitHub, the room settles its market with nobody pressing a button, the winner claims.

### Open questions (read first)

**Corrected in Phase 3** (checked against the installed `@pm-amm/sdk` 0.2.0 and `@anchor-lang/core` 1.2.2; items 1 to 4, 8 and 10 below predate the repair round):
- 1: `resolveMarket` is authority-only and allowed only after expiry. `SETTLE_ONLY_AFTER_END = true` stays; it is no longer a guess.
- 2: `send.createMarket` takes `initialPriceBps`, and the market account has `startTs`, `initialPriceBps`, `yesMint`, `noMint`. `OPENING_PRICE` stays `"model"`.
- 3: the SDK calls in `lib/adapter/pm-amm-client.ts` match `dist/index.d.ts`. Still unverified: the `winningSide` u8 encoding (assumed 1 = YES, 2 = NO).
- 4: pinned to `@pm-amm/sdk` `^0.2.0` and `@anchor-lang/core` `^1.2.2`.
- 8: no priority fee option is documented; `PRIORITY_FEE_MICROLAMPORTS` was removed from `lib/config.ts`. `send.*` adds the compute budget and token accounts itself.
- 10: the seed issue is now "Benchmark suite for range scans".
- Also: a market lasts 5 minutes to 30 days (`InvalidMarketDuration`); swaps emit no event; a USDC buy pays 2%, half to the DAO and half to the market creator.
- The Decisions lines "The chart's team line is the prices this tab has polled" and "GitHub poll for a live market: 60 s, 10 s within 2 minutes" are replaced by Phase 3 (history from chain; new poll plan).

1. **Early resolution is assumed NOT allowed.** Research says the creator resolves only after `end_ts`. `@pm-amm/sdk` was not in `node_modules` during this session, so the IDL could not be read. Velmar therefore never sends a settlement before the market end (`SETTLE_ONLY_AFTER_END = true` in `lib/config.ts`). After the milestone closes, the room shows "Milestone closed on GitHub. The pm-AMM allows settlement from <time>." and the creator's tab settles at that time. README, DEMO.md, `/how` and the landing band no longer say "within seconds of the close". If the IDL turns out to allow early settlement, set the flag to `false` and restore the faster wording.
2. **Initial price parameter not verified.** `lib/adapter/pm-amm-client.ts` passes `initialPrice` (the burndown probability, clamped to 0.01..0.99) to `send.createMarket`. If the build reports that the field does not exist: drop it from the call and set `OPENING_PRICE = "program-default"` in the same file. `MarketHandle.openingPrice` carries that value, but the UI does not show it yet; add one line to the room notice ("opened at the program's default price") when you flip it. The labelled opening swap alternative was not built.
3. **Every SDK name is a guess.** The block comment at the top of `lib/adapter/pm-amm-client.ts` lists each assumed import, constructor, method, argument and account field. The repair round should read `node_modules/@pm-amm/sdk` (`package.json`, `.d.ts`, IDL) and correct that file only; nothing else imports the SDK. If a call cannot be typed, make that function throw `new AppError("not_configured", "<honest hint>")`; seed rooms keep the fake path.
4. **Dependency versions need pinning.** `@pm-amm/sdk` and `@anchor-lang/core` are `latest`; `@solana/spl-token` `^0.4.0`, `zod` `^3.23.8`. Whether `@pm-amm/sdk` is published on npm was not verified; if `npm install` fails on it, that is the cut-protocol case: remove the two packages and make `pm-amm-client.ts` functions throw `not_configured`.
5. **PREDICT faucet body.** `app/api/faucet/route.ts` sends `{ wallet, address }` because the expected field name was not readable. Check the faucet's answer on the first run.
6. **Outcome token decimals and program.** Balances assume YES/NO mints use 6 decimals and the classic SPL Token program (associated token addresses). If they are Token-2022, pass the program id to `getAssociatedTokenAddressSync` in `lib/burner.ts`.
7. **Faucet amount vs liquidity.** Opening a market puts `MARKET_LIQUIDITY_USDC = 50` mUSDC in. If the faucet gives less, lower it in `lib/config.ts`.
8. **Priority fee.** `PRIORITY_FEE_MICROLAMPORTS` is defined in `lib/config.ts` but not passed to the SDK, because no option name was known.
9. **Buffer polyfill.** Not added. If the browser console says `Buffer is not defined` when the SDK loads, add the `buffer` package and set `globalThis.Buffer` as the first import of `pm-amm-client.ts`.
10. Still open from Phase 1: the seed issue title "Benchmark harness for range scans" uses a banned word.

### Status

Written by reading and editing files only. Nothing was installed, built, run or sent to devnet in this session. Every on-chain call is **written, not executed**.

- Real (in real mode, live GitHub rooms): `fundWallet` (burner keypair in localStorage, one devnet airdrop attempt, PREDICT mUSDC faucet through `POST /api/faucet`), `createMarket`, `executeSwap`, `readMarket`, `checkResolution` (GitHub in the browser), `resolveMarket` (creator burner only, after the market end, chain read first), `claimWinnings`.
- Still fixtures: every seed room in both modes (all methods delegate to `fakeAdapter`), and every room in fake mode. `listRooms` and `getRoom` return the seed rooms in both modes (live rooms are read from GitHub in the browser).
- No `notYet()` left in `lib/adapter/real.ts`.
- `requiredEnv` is empty because devnet reads, the faucet and browser burner signing need no server secret. `.farm-live.json` lists no env names (`requiredEnv: []`, `optionalEnv: []`).

### Decisions

- `lib/config.ts` is the only app module reading `process.env`. It also holds the program id, mint, faucet URL, RPC URLs, timeouts, market timing and the `[core]` log helper. `assertDevnet` rejects any RPC URL that is not a devnet URL.
- RPC calls go through a custom `fetch` in `lib/solana.ts`: 10 s timeout, one retry for reads, never a retry for `sendTransaction`. web3.js rate-limit retries are off. Before any settlement or claim the adapter reads the market account, so a transaction with an unknown status is never sent twice; failed swaps re-read the market before the next trade. Settlement is attempted at most twice per page load.
- `real.ts` loads `pm-amm-client.ts`, `burner.ts` and `solana.ts` with `await import()` inside methods.
- The market address travels as `?m=` on the room URL. The room checks the market's mint (must be devnet mUSDC) and end time (must not be after the milestone's due date); otherwise it says the link points at a different market.
- With a market, the room polls `readMarket` every 5 s while visible (interval cleared on hidden and unmount). Team price, balances and resolved status come from the chain; local trades are not replayed on top. The chart's team line is the prices this tab has polled.
- Resolved status for a live market comes from the chain. On load, the GitHub read already tells whether the milestone closed; if the chain is unresolved, the room settles it (after a reload too).
- GitHub poll for a live market: 60 s, 10 s within 2 minutes of the YES deadline. The YES deadline is the market end for a short demo market, otherwise `due_on`.
- Swap slippage: `minOut` is 95% of the amount in raw units (a buy of N mUSDC returns at least about N shares below a price of 1), so the SDK's math module is not needed for the bound. The quote on screen is the local curve from the fresh on-chain price.
- Failures are `{ ok: false, mode, error: ErrorCode, hint }`. `lib/errors.ts` maps anything thrown to our own hints; provider text never passes through.
- The market label follows `adapter.mode` and the room source: "pm-AMM on Solana devnet" or "Sample data, simulated market: no devnet transaction." (`lib/market-core.ts`).

### Failed attempts

None run. The SDK could not be read (not in `node_modules`), so the SDK calls are typed guesses; see Open questions 3.

### Files changed

New: `lib/config.ts`, `lib/errors.ts`, `lib/schemas.ts`, `lib/market-core.ts`, `lib/burner.ts`, `lib/adapter/pm-amm-client.ts`, `app/api/faucet/route.ts`, `tests/core.test.mjs`, `scripts/proof.mjs`, `.farm-live.json`, `.farm-commits.json`.

Changed: `lib/types.ts`, `lib/api.ts`, `lib/solana.ts`, `lib/pm-amm.ts`, `lib/brand-files.ts`, `lib/adapter/index.ts`, `lib/adapter/fake.ts`, `lib/adapter/real.ts`, `app/api/market/route.ts`, `app/api/trade/route.ts`, `app/api/resolution/route.ts`, `app/forecast/[id]/page.tsx`, `app/layout.tsx`, `app/how/page.tsx`, `app/page.tsx` (one headline sentence), `components/forecast-workspace.tsx`, `components/room-view.tsx`, `package.json`, `.env.example`, `.gitignore`, `README.md`, `DEMO.md`, `CLAUDE.md`, `HANDOFF.md`.

### Commands run

None.

### Manual checklist (human)

1. `npm view @pm-amm/sdk`; then `npm install`, `npm run build`, `npm test` (Node 22.7+), `npm run proof`.
2. Set `ADAPTER_MODE=real` on Vercel. Optional: `NEXT_PUBLIC_HELIUS_API_KEY` (it is visible in the browser, so restrict it to the Vercel domain in the Helius dashboard).
3. Hold about 0.1 devnet SOL from https://faucet.solana.com/. Open `/forecast` in two browser profiles; each shows its burner address. If the airdrop is refused, send about 0.05 SOL to each and press "Check balance again". mUSDC comes from the PREDICT faucet, once per wallet per hour.
4. Check whether GitHub accepts a time for milestone due dates, or only a date. Either way, use "Short demo market (ends in 6 minutes)".
5. Profile A: paste a public milestone you control, tick the short demo market, open it. Save the explorer link. Copy the room link.
6. Profile B: open the link, buy 20 mUSDC of NO. Both screens move within one 5 s poll.
7. Close the milestone on GitHub before the market end. Profile A shows the settlement time, then settles YES by itself; profile B flips from the chain. The YES holder claims. Save every explorer link.

### Next best step

Repair round: read `node_modules/@pm-amm/sdk` and correct `lib/adapter/pm-amm-client.ts` (names, argument shapes, account fields, initial price, whether settlement before `end_ts` is allowed). Then run the manual checklist.

## Phase 1 (walking skeleton, demo contract and adapter seam)

### Goal

Make the whole 90-second demo in `DEMO.md` clickable end to end with fake market data, behind one adapter seam that Phase 2 fills with the pm-AMM SDK.

### Status

Done by reading and editing files only; nothing was built or run in this session. Slices 1 to 6 are written: `DEMO.md` and `CLAUDE.md`, typed core and adapter seam, six API stubs, the demo path in the room, shell and states, contract events and README corrections. `npm run build` is unverified until the runner runs it.

### Decisions

- GitHub reads stay in the browser (keyless limit is per IP; Vercel's shared IPs would exhaust it). The API routes never call GitHub.
- `lib/data.ts` is a barrel over `lib/data/seed.ts` and `lib/types.ts`, so older imports keep resolving.
- `ADAPTER_MODE` is inlined at build time by `next.config.ts` (`env`), so server and client agree. Changing it needs a rebuild.
- The simulated milestone close is kept in a module-level `Map` in `lib/adapter/fake.ts` (memory only, per tab or server instance). The button only records the close; the 3 second poll is the only path to `resolveWith`. The close survives client-side navigation inside the tab, and a reload clears it.
- Seed rooms poll the adapter every 3 seconds; live rooms keep the 60 second GitHub poll. The seed poll evaluates `outcomeFor` at the room's frozen clock, not the wall clock.
- `/api/preview` without `?room=` answers for the featured room.
- The seed issue title "Benchmark harness for range scans" (Loam #529) is kept, because the spec says to move the seed unchanged. See Open questions.

### Failed attempts

None.

### Files changed

New: `DEMO.md`, `CLAUDE.md`, `lib/types.ts`, `lib/data/seed.ts`, `lib/adapter/index.ts`, `lib/adapter/fake.ts`, `lib/adapter/real.ts`, `lib/api.ts`, `lib/og-tokens.ts`, `app/api/rooms/route.ts`, `app/api/rooms/[id]/route.ts`, `app/api/preview/route.ts`, `app/api/market/route.ts`, `app/api/trade/route.ts`, `app/api/resolution/route.ts`, `components/main-nav.tsx`, `app/loading.tsx`, `app/forecast/loading.tsx`, `app/forecast/[id]/loading.tsx`, `app/how/loading.tsx`, `scripts/seed.mjs`.

Changed: `lib/data.ts`, `lib/pm-amm.ts`, `lib/github.ts`, `lib/model.ts`, `next.config.ts`, `.env.example`, `package.json` (seed script only), `app/page.tsx`, `app/forecast/page.tsx`, `app/forecast/[id]/page.tsx`, `app/how/page.tsx`, `app/layout.tsx`, `app/error.tsx`, `app/not-found.tsx`, `app/opengraph-image.tsx`, `components/room-view.tsx`, `components/forecast-workspace.tsx`, `components/divergence-chart.tsx`, `components/devnet-probe.tsx`, `contracts/programs/app/src/lib.rs`, `contracts/README.md`, `README.md`, `HANDOFF.md`.

### Commands run

None. The runner runs `npm install`, `npm run build`, the commits and the deploy. Human checks: `npm run seed` twice gives an identical `fixtures/seed.json`, and `cd contracts && anchor keys sync && anchor build` succeeds.

### Open questions

- `.gitignore` has `.farm-*`, which would also ignore the `.farm-live.json` Phase 2 writes. Decide whether it should be committed and add `!.farm-live.json` if so.
- `npm run seed` loads `lib/data/seed.ts` from an `.mjs` file with `--experimental-strip-types`. Node 22.6 may need `--experimental-detect-module` to treat the `.ts` file as ESM (it is on by default from 22.7). If 22.6 fails, require 22.7 or add the flag.
- The seed issue title "Benchmark harness for range scans" uses a word on the copy ban list. Rename it (for example "Benchmark suite for range scans") or keep it as a real issue title?
- Any new dependency (`@pm-amm/sdk`, `@solana/spl-token`, Anchor client) needs approval before Phase 2 adds it.

### Next best step

Validate `@pm-amm/sdk` against program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` (Mission item 1) and fill `lib/adapter/real.ts`.

## 3. Mission (in order)

Items 1 to 5 belong to Phase 2 and later. Where they say "replace `createMarket` in `lib/pm-amm.ts`" or "behind `fundBurner`", read `lib/adapter/real.ts` and `fundWallet`.

1. **Validate the pm-AMM SDK in Node (1.5 h).** Clone the quickstart from github.com/sparkfun-labs/pm-amm, run createMarket, swap, resolveMarket and claimWinnings once on devnet as a `.cjs` script. Find the exact name of the custom initial price parameter (not verified yet). Check the 300 second minimum market duration. Get the Helius key in the meantime.
2. **Milestone -> market for real (2 h).** Add `@pm-amm/sdk` (plus `@solana/spl-token` and the Anchor client it needs) to package.json and replace `createMarket` in `lib/pm-amm.ts`: `endTs = due_on`, initial price = `modelAt(...).probability`. Done on screen: on `/forecast`, paste a real milestone URL, see the model, press Open the market, land on `/forecast/<id>` with a devnet explorer link to the market. Also call `open_room` on the Velmar program and show the record in the devnet card.
3. **Team trading room (2.5 h).** Bring in the PREDICT burner kit (`burner.ts`, `useBurnerWallet.ts`) behind `fundBurner`, call the mUSDC faucet POST, replace `executeSwap` with the SDK swap using `pm-amm-helpers.ts` quotes. Store the market address in the room URL or a query param so a teammate's browser finds it. Done: a second browser opens the link, gets funded, buys 20 mUSDC of NO, and the price moves on both screens within one poll.
4. **Divergence panel on chain data (3 h).** Rebuild the team price series from the market PDA history (`getSignaturesForAddress` + parsed swaps) through Helius, poll every 5 to 10 s, stop polling when the tab is hidden. Ship kit signature 2 (crosshair sentence) here. Done: model holds while the market drops and the red alarm appears with no reload.
5. **Auto resolution and claim (2 h).** Replace `resolveMarket` and `claimWinnings` with SDK calls signed by the creator burner; call `record_outcome` on the Velmar program. Poll GitHub every 60 s, every 10 s in the last 2 minutes before `due_on` (keyless limit is 60 requests an hour). Done: close the milestone on GitHub and the room flips to resolved YES within seconds, the YES holder's Claim button pays out.
6. **Wow rehearsal (1 h, schedule it on 7 December).** Create a demo repo with a milestone of 4 issues due 6 minutes out. Run the full 90-second script twice: paste URL, open market, teammate buys NO, alarm fires, close two issues (model jumps), close the milestone, market resolves YES, claim. Record the video after the second clean run.
7. **Frontend phase polish (as time allows).** Kit signature 3, deploy the Anchor program (`cd contracts && anchor keys sync && anchor build && anchor deploy --provider.cluster devnet`, then set `NEXT_PUBLIC_PROGRAM_ID` on Vercel), uploaded brand images.
8. **Traction (last half day).** Send the invite link to 3 to 5 open source maintainers with active milestones. Report wallet and trade counts honestly in the submission.

## 4. Constraints

- Stack: Next.js 15 App Router, TypeScript strict, Tailwind v4 (no tailwind.config), shadcn primitives in `components/ui/`, deploys to Vercel (no custom server, no filesystem writes at runtime).
- IDENTITY.md is law for every color, font, route, layout and animation. Colors only through tokens in `app/globals.css`; no raw hex in components. Playfair Display on every h1 and h2, Figtree for body. Radius soft (0.375rem). No shadows, no gradients. Landing stays L5 bands: no columns or cards inside bands.
- Kit rules: d3 does math only, React renders SVG, never `d3.select`. Every kit import sits in a `"use client"` file. Server HTML must stay readable with JavaScript off. Honor `prefers-reduced-motion`.
- Copy: English, human tone, no em dashes or en dashes, none of the marketing filler words on the banned list in the scaffold brief. Numbers in copy come from data, never hardcoded.
- Honesty: anything simulated says so on screen until it is real.
- Scope: if something threatens the 8 December deadline, cut scope (signature 3, Slack, calibration) before cutting the end-to-end demo.
- Keep `npm run build` passing after every change. Commit in small slices.

## 5. Definition of done

- Deployed on Vercel at https://velmar.vercel.app with `NEXT_PUBLIC_HELIUS_API_KEY` set.
- README demo link live; video link added to the submission form.
- The 90-second flow works end to end on devnet: milestone URL -> model price -> market opened -> teammate trade -> divergence alarm -> milestone closed on GitHub -> market resolved -> claim.
- Wow moment (close on GitHub, market resolves with nobody pressing a button) rehearsed twice.
- Submission states what was built during the hackathon, lists open source components, and enters the pm-AMM bounty.

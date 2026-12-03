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
- Remaining: signature 2, a hover crosshair on `DivergenceChart` that rewrites a sentence ("on Dec 1 the burndown said 48% and the team 39%").
- Remaining: signature 3, an animated switch between "probability" and "open issues left" views of the same room, with interpolated shapes.

### One-mark proof (app/layout.tsx)

```tsx
<Link href="/" className="flex items-center gap-2 font-display text-xl font-semibold">
  <BrandMark />
  Velmar
</Link>
```

## Phase 2 (real pm-AMM market on devnet)

### Goal

Make the pm-AMM market lifecycle (create, swap, resolve, claim) real on Solana devnet, program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, mUSDC mint `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`, for live GitHub rooms. DEMO.md step 6 becomes real for a live room: the milestone closes on GitHub, the room settles its market with nobody pressing a button, the winner claims.

### Open questions (read first)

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

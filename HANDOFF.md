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
- `lib/adapter/real.ts`: every method throws `Real adapter lands in Phase 2`.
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

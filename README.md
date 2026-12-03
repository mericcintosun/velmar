# Velmar

Velmar opens a "will it ship on time?" market on a team's GitHub milestone: the burndown sets the opening price, the team's trades on a Solana pm-AMM correct it, and the market settles itself once the milestone closes and the market's end time arrives. Standups say "on track" until the last week; the team's money says what people actually think, early enough to act on it.

**Live demo:** https://velmar-seven.vercel.app. Click "Open the example room", then follow the seed walkthrough in `DEMO.md` (step 5 is the crosshair and the Gap view, step 7 is the room settling itself).

**What the live site runs:** `ADAPTER_MODE` defaults to `real` (`lib/config.ts`). A public GitHub milestone pasted at `/forecast` takes the devnet path, where a burner wallet in the browser sends pm-AMM transactions. The Proof section below records what has actually run on devnet. The example rooms (Harbor, Loam, Lantern and the rest) have no real milestone; their trades are priced on the pm-AMM curve in the tab, with no devnet transaction. The footer names the current mode on every page; read it there after any redeploy. A burner still needs a little devnet SOL for fees, because the public devnet airdrop answers 410 (see "How it works, and the status of this build" below).

## Try it in 60 seconds

1. Open https://velmar-seven.vercel.app. The first screen is the burndown and team price chart for Harbor v2.4.0; press Loam or Quill to redraw it.
2. Click "Open the example room", then "Open the market at N%".
3. In the room, enter 20 and click "Buy NO". The team price drops and the divergence alarm shows the gap in points.
4. Drag across the chart, or move the slider under it: the sentence names the date, both percentages and the gap. Press **Gap**: the two lines morph into the gap in points around zero.
5. Click "Simulate: close the milestone on GitHub". Within one 3 second poll the room resolves YES by itself. Click "Claim".

## How it fits together

```mermaid
flowchart LR
  Landing["app/page.tsx"] ==> Adapter
  Workspace["app/forecast/page.tsx"] ==> Adapter
  Room["app/forecast/[id]/page.tsx"] ==> RoomData["useRoomData<br/>components/use-room-data.ts"]
  Method["app/how/page.tsx"] ==> Adapter
  RoomData ==> Adapter["getAdapter()<br/>lib/adapter/index.ts"]
  RoomData ==> GitHub["lib/github.ts<br/>keyless api.github.com"]
  RoomData ==> Store["lib/store.ts<br/>history and room memory"]
  Store ==> Solana["lib/solana.ts<br/>devnet RPC, Helius when set"]
  Adapter ==> Fake["lib/adapter/fake.ts<br/>simulated market"]
  Adapter ==> Real["lib/adapter/real.ts<br/>ADAPTER_MODE=real"]
  Real ==> Client["lib/adapter/pm-amm-client.ts<br/>@pm-amm/sdk"]
  Real ==> Faucet["/api/faucet<br/>PREDICT mUSDC faucet"]
  Client ==> Solana
```

## Quickstart

```bash
npm install
cp .env.example .env.local
npm run dev
npm test
npm run proof
```

Every variable in `.env.example` is optional and `ADAPTER_MODE` defaults to `real` (set `ADAPTER_MODE=fake` to simulate every room). `npm run dev` serves http://localhost:3000. `npm test` runs `node:test` over the pure modules (Node 22.7 or newer). `npm run proof` reads the pm-AMM program on devnet, runs the tests and tries one create, swap, resolve and claim (set `PROOF_FUNDER_KEYPAIR` to a local devnet keypair file holding at least 0.2 SOL, because the public airdrop answers 410; allow about 9 minutes), and writes the results into the blocks below. `npm run seed` and `npm run demo:reset` rebuild `fixtures/seed.json` for the seed walkthrough. There is no database, so there are no migrations.

### Proof

Written by `npm run proof`; it states only what it ran.

<!-- PROOF:BEGIN devnet -->
Checked 2026-12-03T17:19:43Z against https://api.devnet.solana.com by `npm run proof`.

- `getAccountInfo` GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y: executable true, owner BPFLoaderUpgradeab1e11111111111111111111111, 256 ms.
- `getSignaturesForAddress` (limit 5): 5 signatures, 51 ms, newest 2cZi3cFZJR54rF8i... in slot 529096702.

This shows the pm-AMM program is live on devnet. It does not show that a Velmar market was created; that is the lifecycle block below and the manual two-browser check in HANDOFF.md.
<!-- PROOF:END devnet -->

<!-- PROOF:BEGIN tests -->
Ran 2026-12-03T17:19:43Z with Node v22.23.3 by `npm run proof`: `node --experimental-strip-types --test tests/core.test.mjs`.

- 16 tests, 16 passed, 0 failed, exit code 0, 323 ms.
<!-- PROOF:END tests -->

<!-- PROOF:BEGIN lifecycle -->
Not run in this build: the devnet airdrop was refused (410 Gone:  {"jsonrpc":"2.0","error":{"code": 410, "message":"The RPC faucet is closed on this cluster. Reque (2026-12-03T17:19:44Z, 494 ms, RPC: https://api.devnet.solana.com). Stopped at the step "funding".

Note: bigint-buffer's optional native addon was not compiled on this machine, so its pure JS path was used; results are the same.
<!-- PROOF:END lifecycle -->

## Addresses

| What | Value | Link |
| --- | --- | --- |
| Live demo | https://velmar-seven.vercel.app | https://velmar-seven.vercel.app |
| pm-AMM program (third party: $PREDICT, devnet) | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` | [explorer](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) |
| mUSDC mint (third party: $PREDICT devnet play money) | `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` | [explorer](https://explorer.solana.com/address/3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ?cluster=devnet) |
| Velmar room registry program (`contracts/`) | not deployed (not part of the live flow; rooms are pm-AMM markets) | none |
| Velmar demo market (devnet) | not recorded yet | none |

<!-- PROOF:BEGIN market -->
Not run in this build: no full devnet lifecycle has been recorded yet.

The settlement link under the hero chart on `/` (commit 094fc5d) is not there yet: the page shows it only after a full proof run records a resolve signature in `lib/data/devnet-proof.json`.
<!-- PROOF:END market -->

Wallet permissions and what the burner signs are listed in `SECURITY.md`.

## Built during the hackathon

The first commit is a starter template; Velmar's model, integrations and screens were added in the commits after it. That first commit, [22533f9](https://github.com/mericcintosun/velmar/commit/22533f97e7ee6dbe1c040fdca568e306b1a55202) (2026-12-03 15:05 UTC, "chore: warm-start template"), is the starter template. The starter template (28 files) holds configuration files, UI primitives (`components/ui/`), placeholder pages (`app/`), `IDENTITY.md` and an Anchor program stub (`contracts/`). Every other file was added in later commits, and Velmar's work in those starter paths is in later commits too. Product work follows from 15:20 UTC the same day, up to [bc4a9df](https://github.com/mericcintosun/velmar/commit/bc4a9df) (2026-12-03 16:55 UTC), the last commit before the first jury fix round. Commits were created by an automated build runner that replays a per-phase commit plan (`.farm-commits.json`) after each build, so several share a timestamp.

All of the work below is dated 3 December 2026, in four stages:

- Model and tests (`lib/model.ts`, `lib/pm-amm.ts`, `tests/core.test.mjs`): the Poisson burndown model, the pm-AMM curve and trade replay, `node:test` cases ([b779320](https://github.com/mericcintosun/velmar/commit/b779320), [11762d9](https://github.com/mericcintosun/velmar/commit/11762d9)).
- pm-AMM adapter (`lib/adapter/pm-amm-client.ts`, `lib/adapter/real.ts`, `lib/burner.ts`, `lib/github.ts`): create, swap with a minimum output, settle and claim on devnet, the browser burner wallet, keyless GitHub reads and automatic resolution ([3674936](https://github.com/mericcintosun/velmar/commit/3674936), [6323609](https://github.com/mericcintosun/velmar/commit/6323609)).
- Room and chart (`components/room-view.tsx`, `components/divergence-chart.tsx`, `app/page.tsx`): the room, the divergence chart with its crosshair and Gap view, the landing bands ([1af23fe](https://github.com/mericcintosun/velmar/commit/1af23fe), [8516f01](https://github.com/mericcintosun/velmar/commit/8516f01), [8a79876](https://github.com/mericcintosun/velmar/commit/8a79876)).
- QA and devnet default (`lib/config.ts`): the live-site error pass and `ADAPTER_MODE` defaulting to `real` ([efd12a0](https://github.com/mericcintosun/velmar/commit/efd12a0), [bc4a9df](https://github.com/mericcintosun/velmar/commit/bc4a9df)).

Also in the repository: an optional room registry Anchor program in `contracts/` (unit tests written, not deployed, not used by the live app).

## Bounty

| Bounty | Prize | Slots | Required tech | Code file | DEMO step |
| --- | --- | --- | --- | --- | --- |
| 1st Place | $9,900 | 1 | Solana | app/forecast/[id]/page.tsx, components/room-view.tsx | Seed walkthrough steps 1 to 8 |
| Best use of the pm-AMM by PREDICT Spark | $1,000 | 1 | $PREDICT pm-AMM, Solana | lib/adapter/pm-amm-client.ts | Live devnet variant steps 1, 2, 3, 4 and 6 |
| Free Helius RPC for All Hackathon Participants | 1 month of Helius Developer plan | not stated | Helius | lib/solana.ts | Live devnet variant step 3 |

The pm-AMM bounty asks, verbatim: "The pm-AMM must be a core part of the product, not a side feature or a mock" and "Working code with a public repo and a short demo". Its prize is a $1,000 investment in the winning project (not a grant).

In Velmar the pm-AMM is the market: deleting `lib/adapter/pm-amm-client.ts` breaks the live variant's open, trade, settle and claim steps (`lib/adapter/real.ts` loads it for `createMarket`, `executeSwap`, `quoteChain`, `readMarket`, `resolveMarket` and `claimWinnings`), and a live room's team line and Transactions list come from that market's devnet history.

Helius: with `NEXT_PUBLIC_HELIUS_API_KEY` set, every devnet read and send in `lib/solana.ts` goes through Helius devnet; without it, the public devnet RPC. This README does not claim the live site uses Helius; that depends on the key being set on Vercel.

## Why the pm-AMM

A deadline market gets its information late: the last two days decide most milestones. The pm-AMM prices YES as `Phi((y - x) / (L * sqrt(T - t)))`, so its liquidity shrinks with the square root of the time left, and the pool stops handing out depth exactly when insiders know the most. LMSR and a constant-product pool keep the same depth until the end and bleed to whoever closes the last issue. The market's end time is the milestone's due date (the program allows 5 minutes to 30 days, so later due dates use the short demo market), and it opens at the burndown probability through the SDK's `initialPriceBps`, clamped to 1% to 99%. `lib/pm-amm.ts` implements the same curve for quotes and for the simulated seed rooms; `/how` shows how much a 20 mUSDC buy moves the price 9 days, 1 day and 1 hour before the due date.

## How it works, and the status of this build

Paste a milestone link. Velmar reads the milestone and its issues from the public GitHub API in the browser (no key), fits a closure rate, lambda, to the closed issues' `closed_at` times, and takes the Poisson probability that all N open issues close before `due_on`. On the seed room Harbor v2.4.0 that is 14 closed, 8 open and 9.3 days left. That probability opens a pm-AMM market. Teammates open the invite link and buy YES or NO in trades of up to 50 mUSDC. When the team price and the burndown drift 15 points apart, the room raises an alarm.

With `ADAPTER_MODE=real` (the default), rooms for a live GitHub milestone run on the pm-AMM program on Solana devnet: opening the market, swaps, settlement and claims are devnet transactions signed by a burner keypair kept in the browser's localStorage, funded with mUSDC from PREDICT's devnet faucet (through `POST /api/faucet`) and with SOL from one devnet airdrop attempt. On 3 December 2026 the public devnet airdrop answered 410, so a burner may need SOL sent to it (`node scripts/demo-fund.mjs <funder-keypair.json> <burner address>`, or https://faucet.solana.com/). Opening a market and every trade ask for an in-app Confirm first. The market address travels in the room link (`?m=`), and prices, balances and settled status are read from the chain every 5 seconds while the tab is visible. The creator's tab settles the market by itself once GitHub reports the outcome and the market's end time has passed; nobody presses a settle button.

Each live trade is quoted from the market's own reserves (`quoteChain` in `lib/adapter/pm-amm-client.ts`), and the swap refuses to fill below the larger of 95% of the amount and 95% of that quote. The reserves' fixed-point scale is not documented by the SDK, so a quote is used only if it passes two guards; otherwise the floor applies and the screen says so. The browser flow is written against `@pm-amm/sdk` 0.2.0 as installed and has not yet been run against devnet; HANDOFF.md lists the manual check.

Simulated, and labeled "Example room with recorded sample history; its trades are priced on the pm-AMM curve in this tab, with no devnet transaction." on screen: every room in fake mode, and the seed rooms in both modes, because they have no GitHub milestone. Their "Simulate:" buttons stand in for closing issues and the milestone on GitHub. Not done: the Velmar room registry program in `contracts/` is not deployed and not called.

Live market state and its history are read from devnet; there is no database and no mirror of the chain. Seed rooms are constants in `lib/data/seed.ts`. The browser's localStorage holds the burner key and the last market address opened per room, through `lib/store.ts` only.

Routes: `/` the story and the hero chart; `/forecast` paste a milestone or load a seed example; `/forecast/<owner>--<repo>--<number>` one shareable room with the crosshair and the Gap view; `/how` the model, why pm-AMM, why Solana, and the limits.

## Open source components

Next.js 15, React 19, TypeScript 5, Tailwind CSS 4, d3 7 (scales and shapes), Motion 14 (line draw and the Gap morph), zod 3, `@solana/web3.js` 1, `@solana/spl-token` 0.4, `@pm-amm/sdk` 0.2, `@anchor-lang/core` 1 (the SDK's Anchor client), class-variance-authority, tailwind-merge, clsx, Radix Slot, lucide-react, and `anchor-lang` 0.30.1 in `contracts/`. Fonts: Playfair Display and Figtree through `next/font/google`. Hosted on Vercel. The pm-AMM math follows the Paradigm paper "pm-AMM: A Uniform AMM for Prediction Markets" (2024).

## What we would build next

- Deploy the Velmar room registry and call `open_room` and `record_outcome` next to the pm-AMM calls.
- A keeper (or a 2-of-3 multisig) that resolves rooms so settlement no longer depends on the creator's tab.
- A calibration page: once 20 rooms have settled, plot model and team price against what actually shipped.
- A Slack message when the divergence alarm fires.

## AI use

AI coding assistants were used while building Velmar: for scaffolding, boilerplate components, refactors, test drafts, SVG illustration drafts and documentation drafts. Product decisions, the model, the architecture and the final review of every change are the builder's own. The hackathon page states no AI policy.

## License

MIT, see `LICENSE`.

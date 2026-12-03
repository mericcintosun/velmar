# Velmar

A "will it ship on time?" market for your team's GitHub milestone. The burndown sets the opening price, the team's trades correct it, and the market settles itself on Solana once the milestone closes and the market's end time arrives.

> Live demo: https://velmar-seven.vercel.app

## The problem

Engineering managers forecast release dates by asking "are we on track?" at standup. Under social pressure everyone says yes, and the real risk shows up in the final week. Internal prediction markets fix this: Google ran Prophit and Gleangen, JetBrains ran JetPredict, and studies of corporate markets found their prices well calibrated. Those were tools large companies built for themselves. A ten-person team or an open source maintainer has no way to open a market tied to their own GitHub milestone that settles without anyone touching it.

## The solution

Paste a milestone link. Velmar reads the milestone and its issues from the public GitHub API (no key), takes the closed issues' `closed_at` times and fits a closure rate, lambda. The chance that the N open issues all close before `due_on` is the Poisson probability of at least N closures in the days left. On the seed room Harbor v2.4.0 that is 14 closed, 8 open and 9.3 days left.

That probability becomes the opening price of a pm-AMM market whose end time is the milestone's due date. Teammates open the invite link, get a burner wallet funded with devnet play mUSDC (on a live room, whatever PREDICT's devnet faucet sends; in the simulated seed rooms, a simulated wallet that starts at 100 mUSDC), and buy YES or NO in trades of up to 50 mUSDC. The room shows two numbers side by side: what the issue list says and what the team's money says. When they drift 15 points apart, an alarm fires: someone is pricing a risk nobody said out loud.

When the milestone closes on GitHub, the room notices on its own (every live room's tab checks GitHub once a minute; the creator's tab checks every 20 seconds on a short demo market and every 10 seconds in the last two minutes, which keeps a rehearsal inside GitHub's keyless 60 requests an hour) and the creator's tab settles the market on chain. Velmar sends that settlement once the market's end time has passed, so for a live rehearsal there is a "Short demo market" that ends 6 minutes after it opens. Winners claim. Nobody presses a settle button.

### Status of this build

With `ADAPTER_MODE=real`, rooms for a live GitHub milestone run on the pm-AMM program on Solana devnet: opening the market, swaps, settlement and claims are devnet transactions signed by a burner keypair kept in the browser's localStorage, funded with mUSDC from PREDICT's devnet faucet (through `POST /api/faucet`) and with SOL from one devnet airdrop attempt. A burner has no wallet popup, so opening a market and every trade ask for an in-app Confirm or Cancel first. The market address travels in the room link (`?m=`), so a teammate's browser reads the same market; prices, balances and settled status come from the chain every 5 seconds while the tab is visible.

Each live trade is quoted from the market's own depth: `quoteChain` in `lib/adapter/pm-amm-client.ts` reads the reserves fresh, derives the effective liquidity from them, and runs the SDK's `estimateSwapOutput` after the 2% fee. The swap refuses to fill below the larger of 95% of the amount and 95% of that quote. The reserves' fixed-point scale is not documented by the SDK, so a quote is used only if it passes two guards (the reserves fit inside the market's collateral vault, and the shares sit between the net amount and net amount divided by the price); otherwise the floor applies and the screen falls back to the local-curve estimate and says so.

The divergence chart in a room has a crosshair: drag across it, or move the slider under it, and the page says what the burndown and the team said at that point, and when the team first broke 15 points away from the burndown.

The team price line is rebuilt from the market's own devnet history: the opening price, then each trade's average fill price (read from the trader's token balances in each transaction, because pm-AMM swaps emit no event), then the current price. The Transactions list comes from the same history, so it is the same in every browser and after a reload. Issues closed on GitHub move the model line: the room re-reads the issue list when GitHub's issue counts change. The code is written against `@pm-amm/sdk` 0.2.0 as installed; the browser flow has not yet been run against devnet. HANDOFF.md lists the manual check, and `npm run proof` runs one create and swap from Node (block below).

Simulated, and labeled "Sample data, simulated market: no devnet transaction." on screen: every room in fake mode (the default), and the seed rooms in both modes, because they have no GitHub milestone. Their "Simulate:" buttons stand in for closing issues and the milestone on GitHub.

Not done: the Velmar room registry program in `contracts/` is not deployed and not called (`open_room`, `record_outcome`).

### Where the data lives

The step's proof is the chain. Live market state and its history are read from devnet; there is no database and no mirror of the chain. Seed rooms come from constants in `lib/data/seed.ts`, held in memory. The browser's localStorage holds two things: the burner key and the last market address opened per room (offered as a link, never an automatic redirect, with a "Forget it" control). `lib/store.ts` is the only wrapper for history and room memory. We considered a KV store (rejected: no shared mutable state lives outside the chain) and Postgres (rejected: nothing needs relational reads). So there are no migrations, no schema push, no store secret and no new `NEXT_PUBLIC_` variable.

### Reset and funding for a rehearsal

- `npm run demo:reset` rewrites `fixtures/seed.json`, checks it has rooms, and prints what resets. Seed rooms reset on reload. Devnet markets cannot be deleted, and each rehearsal opens a new market on the milestone's current state, so the chain part is a no-op. Reopen the GitHub milestone and its issues by hand after a finished live run.
- `node scripts/demo-fund.mjs <funder-keypair.json> <burner address> [...]` sends 0.05 devnet SOL to each burner (devnet RPC only, prints the signatures, never copies the keypair). mUSDC comes from the faucet when each browser sets up its burner before recording, once per wallet per hour; every new market takes 50 mUSDC.

Real in both modes: keyless GitHub reads from the browser, the Poisson model, the pm-AMM price curve, and the devnet reads on the room page and `/how`.

## How it uses the sponsor tech

- **$PREDICT pm-AMM (core).** Each live room is one pm-AMM market on program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` (devnet, mUSDC mint `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`): `lib/adapter/pm-amm-client.ts` is the only file that imports `@pm-amm/sdk`, and `lib/adapter/real.ts` drives create, swap, settle and claim through it. The market ends at the milestone's due date (the program allows 5 minutes to 30 days, so later due dates use the short demo market) and opens at the burndown probability through the SDK's `initialPriceBps`, clamped to 1% to 99%. A mUSDC buy pays a 2% fee, half to the protocol DAO and half to the market creator. Pricing follows the pm-AMM invariant, YES price `Phi((y - x) / (L * sqrt(T - t)))`; `lib/pm-amm.ts` implements the curve for quotes and for the simulated seed rooms. Liquidity shrinks with the square root of the time left, which suits a deadline market: most of the information arrives in the last two days, and the pool stops handing out depth exactly when insiders know the most.
- **Solana devnet.** Burner wallets, the mUSDC faucet and every market transaction run on devnet; all RPC URLs come from `lib/config.ts` and are checked to be devnet URLs. Every room page also reads the pm-AMM program account and its latest transactions. A small Anchor program (`contracts/`, Anchor 0.30, not deployed or called in this build) is written to record each room's milestone, market, due date, opening model price and GitHub outcome under PDA `["room", sha256("owner/repo#n")]`.
- **Helius RPC.** With `NEXT_PUBLIC_HELIUS_API_KEY` set, the 5 second market and history poll in `lib/solana.ts` (and every other devnet read and send) goes through Helius devnet; without it, the public devnet RPC. The key is visible in the browser, so restrict it to your domain in the Helius dashboard.
- **GitHub REST API.** Keyless, from the browser. Two requests to read a milestone, one per resolution check. Never called from the server.

## Bounty

| Bounty | Prize | Slots | Required tech | Code file | DEMO step |
| --- | --- | --- | --- | --- | --- |
| Best use of the pm-AMM by PREDICT Spark | $1,000 | 1 | $PREDICT pm-AMM, Solana | lib/adapter/pm-amm-client.ts | Live devnet variant steps 1, 2, 3, 4 and 6 |

The bounty asks, verbatim: "The pm-AMM must be a core part of the product, not a side feature or a mock" and "Working code with a public repo and a short demo". The prize is a $1,000 investment in the winning project, not a grant.

In Velmar the pm-AMM is the market: deleting `lib/adapter/pm-amm-client.ts` breaks the live variant's open, trade, settle and claim steps (`lib/adapter/real.ts` loads it for `createMarket`, `executeSwap`, `quoteChain`, `readMarket`, `resolveMarket` and `claimWinnings`), and the room's team line and Transactions list come from that market's devnet history. Program ids, the mint and what the burner signs are listed in `SECURITY.md`.

## Tech stack

Next.js 15 (App Router), TypeScript, Tailwind CSS v4, shadcn-style primitives, d3 (scales and shapes) and Motion (line draw) for charts, zod for request validation, Vercel. Solana client: `@solana/web3.js` 1.x, `@solana/spl-token` 0.4, `@pm-amm/sdk` 0.2 and `@anchor-lang/core` 1.2 (the SDK's Anchor client). Contract crate: `anchor-lang` 0.30.1 in `contracts/`.

Open source components used: Next.js, React, Tailwind CSS, d3, Motion, zod, @solana/web3.js, @solana/spl-token, @pm-amm/sdk, Anchor (`@anchor-lang/core`, `anchor-lang`), class-variance-authority, tailwind-merge, Radix Slot, lucide-react. The pm-AMM math follows the Paradigm paper "pm-AMM: A Uniform AMM for Prediction Markets" (2024).

## Quickstart

```bash
npm install
cp .env.example .env.local   # every variable is optional; ADAPTER_MODE defaults to fake
npm run dev                  # http://localhost:3000
npm run seed                 # writes fixtures/seed.json from lib/data/seed.ts (Node 22.6+)
npm test                     # node:test over lib/market-core.ts, lib/market-history.ts and outcomeFor (Node 22.7+)
npm run proof                # devnet program read, test run and one create + swap, written into the blocks below
npm run demo:reset           # seed walkthrough back to its start, and what is not reset
```

No migrations or schema pushes: there is no database.

API routes (all answer `{ ok, mode, data }` or `{ ok, mode, error, hint }`, POST bodies validated with zod): `GET /api/rooms`, `GET /api/rooms/<id>`, `GET /api/preview?room=<id>`, `POST /api/market`, `POST /api/trade`, `POST /api/resolution` (seed rooms; live rooms act from the browser), and `POST /api/faucet { wallet, idempotencyKey }` (asks PREDICT's devnet faucet for mUSDC; a repeat with the same key gets the first answer back). The 90-second walkthrough is in `DEMO.md`.

### Proof

Written by `npm run proof`; it states only what it ran.

<!-- PROOF:BEGIN devnet -->
Checked 2026-12-03T16:31:43Z against https://api.devnet.solana.com by `npm run proof`.

- `getAccountInfo` GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y: executable true, owner BPFLoaderUpgradeab1e11111111111111111111111, 248 ms.
- `getSignaturesForAddress` (limit 5): 5 signatures, 50 ms, newest 3Z9u87QBtQq1BzL9... in slot 529084828.

This shows the pm-AMM program is live on devnet. It does not show that a Velmar market was created; that is the manual two-browser check in HANDOFF.md.
<!-- PROOF:END devnet -->

<!-- PROOF:BEGIN tests -->
Ran 2026-12-03T16:31:43Z with Node v22.23.3 by `npm run proof`: `node --experimental-strip-types --test tests/core.test.mjs`.

- 16 tests, 16 passed, 0 failed, exit code 0, 262 ms.
<!-- PROOF:END tests -->

<!-- PROOF:BEGIN lifecycle -->
Not run in this build: the devnet airdrop was refused (410 Gone:  {"jsonrpc":"2.0","error":{"code": 410, "message":"The RPC faucet is closed on this cluster. Reque (2026-12-03T16:31:44Z, 456 ms).
<!-- PROOF:END lifecycle -->

- `/` the story, with the burndown vs team chart drawn from the seed rooms
- `/forecast` paste any public milestone URL, or load a seed example
- `/forecast/<owner>--<repo>--<number>` one room, shareable, with the crosshair scrubber on its divergence chart
- `/how` the model, why pm-AMM, why Solana, honest limits

Contract: see `contracts/README.md` (`anchor keys sync && anchor build && anchor deploy --provider.cluster devnet`).

## Built during the hackathon

Everything in this repository was written during the Perps and Prediction Markets hackathon (December 2026): the burndown model, the pm-AMM curve and replay, GitHub and devnet integrations, the room registry program and the UI.

## What we would build next

- Deploy the Velmar room registry and call `open_room` and `record_outcome` next to the pm-AMM calls.
- A keeper (or a 2-of-3 multisig) that resolves rooms so settlement no longer depends on the creator's tab.
- Calibration page: once 20 rooms have settled, plot model and team price against what actually shipped.
- A Slack message when the divergence alarm fires.

## AI use

<!-- Adjust this section to each hackathon's disclosure rules. -->
We used AI coding assistants for scaffolding and boilerplate. Architecture, product decisions, and final code review are our own.

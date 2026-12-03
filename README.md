# Velmar

A "will it ship on time?" market for your team's GitHub milestone. The burndown sets the opening price, the team's trades correct it, and the market settles itself on Solana the moment the milestone closes.

> Live demo: https://velmar.vercel.app

## The problem

Engineering managers forecast release dates by asking "are we on track?" at standup. Under social pressure everyone says yes, and the real risk shows up in the final week. Internal prediction markets fix this: Google ran Prophit and Gleangen, JetBrains ran JetPredict, and studies of corporate markets found their prices well calibrated. Those were tools large companies built for themselves. A ten-person team or an open source maintainer has no way to open a market tied to their own GitHub milestone that settles without anyone touching it.

## The solution

Paste a milestone link. Velmar reads the milestone and its issues from the public GitHub API (no key), takes the closed issues' `closed_at` times and fits a closure rate, lambda. The chance that the N open issues all close before `due_on` is the Poisson probability of at least N closures in the days left. On the seed room Harbor v2.4.0 that is 14 closed, 8 open and 9.3 days left.

That probability becomes the opening price of a pm-AMM market whose end time is the milestone's due date. Teammates open the invite link, get a wallet with 100 mUSDC of play money, and buy YES or NO in trades of up to 50 mUSDC. The room shows two numbers side by side: what the issue list says and what the team's money says. When they drift 15 points apart, an alarm fires: someone is pricing a risk nobody said out loud.

When the milestone closes on GitHub, the room notices on its own (a live room's tab polls GitHub once a minute) and resolves the market. Winners claim. Nobody presses a settle button.

### Status of this build

Real today: keyless GitHub reads from the browser, the Poisson model, the pm-AMM price curve and trade replay, and the live devnet reads on the room page and `/how`.

Simulated today, and labeled as simulated on screen: market creation, trades, resolution and claims run through the fake adapter in `lib/adapter/fake.ts`, with no devnet transaction. Wallets are a fixed local label, not burner keypairs, and there is no faucet call. Trades stay in the browser tab, so a second browser does not see them yet. On-chain settlement is not wired yet; the seed rooms' "Simulate:" buttons stand in for closing issues and the milestone on GitHub. `ADAPTER_MODE=real` selects `lib/adapter/real.ts`, which the next phase fills with the pm-AMM SDK.

## How it uses the sponsor tech

- **$PREDICT pm-AMM (core).** Pricing and liquidity follow the pm-AMM invariant: the YES price is `Phi((y - x) / (L * sqrt(T - t)))`. `lib/pm-amm.ts` implements the curve and replays every trade through it. Liquidity shrinks with the square root of the time left, which suits a deadline market: most of the information arrives in the last two days, and the pool stops handing out depth exactly when insiders know the most. LMSR and constant-product pools keep full depth to the end. `createMarket`, `executeSwap`, `resolveMarket` and `claimWinnings` sit behind one adapter interface (`lib/adapter/index.ts`); the fake adapter prices with the curve today, and the real adapter will call program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`.
- **Solana devnet.** Every room page reads the pm-AMM program account and its latest transactions live (`lib/solana.ts`). A small Anchor program (`contracts/`, not deployed yet) records each room's milestone, market, due date, opening model price and GitHub outcome under PDA `["room", sha256("owner/repo#n")]`, and emits `RoomOpened` and `OutcomeRecorded` events.
- **Helius RPC.** With `NEXT_PUBLIC_HELIUS_API_KEY` set, all reads go through Helius devnet; without it, the public devnet RPC. Same functions on both paths.
- **GitHub REST API.** Keyless, from the browser. Two requests to read a milestone, one per resolution check.

## Tech stack

Next.js 15 (App Router), TypeScript, Tailwind CSS v4, shadcn-style primitives, d3 (scales and shapes) and Motion (line draw) for charts, @solana/web3.js, Anchor 0.30, Vercel.

Open source components used: Next.js, React, Tailwind CSS, d3, Motion, @solana/web3.js, Anchor, class-variance-authority, tailwind-merge, Radix Slot, lucide-react. The pm-AMM math follows the Paradigm paper "pm-AMM: A Uniform AMM for Prediction Markets" (2024).

## Quickstart

```bash
npm install
cp .env.example .env.local   # every variable is optional; ADAPTER_MODE defaults to fake
npm run dev                  # http://localhost:3000
npm run seed                 # writes fixtures/seed.json from lib/data/seed.ts (Node 22.6+)
```

API stubs (all answer `{ ok, mode, data }` or `{ ok, mode, error }`): `GET /api/rooms`, `GET /api/rooms/<id>`, `GET /api/preview?room=<id>`, `POST /api/market`, `POST /api/trade`, `POST /api/resolution`. The 90-second walkthrough is in `DEMO.md`.

- `/` the story, with the burndown vs team chart drawn from the seed rooms
- `/forecast` paste any public milestone URL, or load a seed example
- `/forecast/<owner>--<repo>--<number>` one room, shareable
- `/how` the model, why pm-AMM, why Solana, honest limits

Contract: see `contracts/README.md` (`anchor keys sync && anchor build && anchor deploy --provider.cluster devnet`).

## Built during the hackathon

Everything in this repository was written during the Perps and Prediction Markets hackathon (December 2026): the burndown model, the pm-AMM curve and replay, GitHub and devnet integrations, the room registry program and the UI.

## What we would build next

- Fill `lib/adapter/real.ts` with the pm-AMM SDK so rooms create real devnet markets, trades are real swaps from burner wallets, and the explorer link shows on open.
- A keeper (or a 2-of-3 multisig) that resolves rooms so settlement no longer depends on the creator's tab.
- Calibration page: once 20 rooms have settled, plot model and team price against what actually shipped.
- A Slack message when the divergence alarm fires.

## AI use

<!-- Adjust this section to each hackathon's disclosure rules. -->
We used AI coding assistants for scaffolding and boilerplate. Architecture, product decisions, and final code review are our own.

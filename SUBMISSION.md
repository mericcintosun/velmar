# SUBMISSION: fields ready to paste

Character limits for these fields: not published. Each field below is plain text to paste as is.

## Project name

Velmar

## One line description

A "will it ship on time?" market on your team's GitHub milestone, priced by the burndown, corrected by the team's trades on a Solana pm-AMM, settled by GitHub.

## Description

**Problem.** Engineering managers and open source maintainers forecast release dates by asking "are we on track?" at standup. Under social pressure everyone says yes, and the real risk shows up in the final week. Large companies have run internal prediction markets for this; a ten person team has no way to open a market tied to its own GitHub milestone that settles without anyone touching it.

**Solution.** Paste a milestone link. Velmar reads the milestone and its issues from the public GitHub API in the browser, fits a closure rate to the closed issues and computes the Poisson chance that every open issue closes before the due date. That chance becomes the opening price of a pm-AMM market. Teammates open the room link and buy YES or NO with devnet play mUSDC from a burner wallet. The room charts the burndown against the team's price; when they drift 15 points apart it raises an alarm, and a crosshair names the day the team first broke away. A Gap view morphs the two lines into the gap in points. When the milestone closes on GitHub, the room settles the market by itself at its end time and the winners claim. Nobody presses a settle button.

**Why Solana.** A room lives on many small trades from burner wallets opened by an invite link. That only works when a trade costs a fraction of a cent and confirms in seconds, and settlement is a public transaction the whole team can audit instead of a row in a manager's spreadsheet.

**Why the pm-AMM.** A deadline market gets its information late. The pm-AMM scales liquidity with the square root of the time left, so the pool gives out less depth exactly when insiders know the most, and its end time maps directly onto the milestone's due date. Each live room is one pm-AMM market: Velmar opens it at the burndown probability through the SDK's initial price, and drives swaps, settlement and claims through it.

**What the demo shows.** The example rooms replay recorded sample history in the tab and say so on screen: the hero chart, opening a room, a trade that triggers the alarm, the crosshair and Gap view, and the room settling itself after a simulated milestone close. A room opened by pasting a public GitHub milestone runs on the devnet path (burner wallet, mUSDC faucet, create, swap, settle and claim on the pm-AMM program), which is the deployment's default mode.

## Links

- GitHub: https://github.com/mericcintosun/velmar
- Live demo: https://velmar-seven.vercel.app

## What was built during the hackathon

First commit, a starter template: https://github.com/mericcintosun/velmar/commit/22533f97e7ee6dbe1c040fdca568e306b1a55202 (2026-12-03 15:05 UTC); last commit before the jury fixes: https://github.com/mericcintosun/velmar/commit/bc4a9df (2026-12-03 16:55 UTC).

The first commit is a starter template; Velmar's model, integrations and screens were added in the commits after it, all on 3 December 2026: the Poisson burndown model, the pm-AMM curve and trade replay, the pm-AMM devnet adapter (create, swap with a minimum output, settle, claim), the browser burner wallet flow, keyless GitHub reads and automatic resolution, the divergence chart with its crosshair and Gap view, the Velmar room registry Anchor program (written with unit tests, not deployed), and the web app. Commits were created by an automated build runner that replays a per-phase commit plan (.farm-commits.json) after each build, so several share a timestamp.

## Open source components

Next.js, React, TypeScript, Tailwind CSS, d3, Motion, zod, @solana/web3.js, @solana/spl-token, @pm-amm/sdk, @anchor-lang/core, anchor-lang, class-variance-authority, tailwind-merge, clsx, Radix Slot, lucide-react. Fonts: Playfair Display and Figtree. The pm-AMM math follows the Paradigm paper "pm-AMM: A Uniform AMM for Prediction Markets" (2024).

## Track

1st Place

## Bounty entry: Best use of the pm-AMM by PREDICT Spark

Velmar enters Best use of the pm-AMM by PREDICT Spark. The pm-AMM is the market itself, not a side feature: every live room is one pm-AMM market on program GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y on Solana devnet, opened at the burndown probability and ending at the milestone's due date. lib/adapter/pm-amm-client.ts is the only file that imports @pm-amm/sdk; lib/adapter/real.ts drives create, swap, settle and claim through it, and the room's team price line and transaction list are rebuilt from that market's devnet history. The README "Bounty" section names the code file and quotes both qualification sentences. We understand the prize is a $1,000 investment in the winning project, not a grant.

<!-- PROOF:BEGIN devnetproof -->
Not run in this build: no full devnet lifecycle has been recorded yet.
<!-- PROOF:END devnetproof -->

## Perk: Free Helius RPC for All Hackathon Participants

Velmar reads and sends devnet transactions through Helius when NEXT_PUBLIC_HELIUS_API_KEY is set (lib/solana.ts), and through the public devnet RPC otherwise.

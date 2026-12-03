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
| `/forecast/[id]` | `app/forecast/[id]/page.tsx` | One room, shareable (`owner--repo--number`). Seed rooms render from `lib/data.ts`; any other valid id is read live from GitHub. Has a Copy room link control |
| `/how` | `app/how/page.tsx` | Method and sponsor tech: Poisson model, why pm-AMM (live price-move table), why Solana, live devnet probe, folded limits |

Navigation: the header has two links (Rooms -> `/forecast`, Method -> `/how`) plus the CTA (Open the example room -> `/forecast?example=tidepool-labs--harbor--14`). Room pages are reached from the landing gap ladder and the `/forecast` list.

### File map

- `lib/data.ts`: types (`Room`, `Trade`, `Closure`, `OpenIssue`) and 8 seed rooms (6 trading, 1 resolved YES, 1 resolved NO). `SEED_NOW` freezes the seed clock at 2026-12-03 15:00 UTC so server and client agree.
- `lib/model.ts`: Poisson burndown (`modelAt`), `buildSeries` (replays trades through the pm-AMM curve), `divergence` (15-point alarm), formatters.
- `lib/pm-amm.ts`: pm-AMM math (`quoteSwap`, `reserves`, `liquidityAt`) plus the adapters.
- `lib/github.ts`: keyless GitHub reads (`fetchMilestone`, `checkResolution`), URL and room id parsing, `roomFromLive`.
- `lib/solana.ts`: Helius or public devnet `Connection`, `probePmAmmProgram`, `readRoomRecord` for the Velmar program.
- `components/divergence-chart.tsx`: d3 + Motion SVG chart (model dashed cream, team price solid yellow, gap shaded).
- `components/landing-chart.tsx`: signature interaction 1 (room switcher + redraw + composed sentence).
- `components/forecast-workspace.tsx`, `components/room-view.tsx`, `components/devnet-probe.tsx`: workspace, room, live devnet card.
- `components/ui/*`: button, card, badge, input restyled for clayblock (flat, soft 0.375rem, no shadows); `disclosure.tsx` added.
- `contracts/`: Anchor program `velmar` (room registry: `open_room`, `record_outcome`).
- Brand: `public/logo.svg`, `app/icon.svg`, `app/opengraph-image.tsx`, `public/illustrations/scene-1..3.svg`.

### Real vs mocked

Real now:
- GitHub milestone and issue reads from the browser (`fetchMilestone`, `checkResolution` in `lib/github.ts`).
- Devnet reads of the pm-AMM program account and its recent signatures (`probePmAmmProgram`), Helius when `NEXT_PUBLIC_HELIUS_API_KEY` is set.
- Velmar room record read (`readRoomRecord`) once `NEXT_PUBLIC_PROGRAM_ID` is set.
- pm-AMM pricing math and the Poisson model.

Mocked (each one function in `lib/pm-amm.ts`, marked `TODO: swap mock for ...`):
- `createMarket`: returns `simulated: true`, no market PDA.
- `executeSwap`: returns the local `quoteSwap`, no transaction.
- `resolveMarket`, `claimWinnings`: no transaction.
- `fundBurner`: random local label and 100 mUSDC, no keypair, no faucet call.
- Trades made in the browser live in React state only; a reload drops them.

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

## 3. Mission (in order)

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

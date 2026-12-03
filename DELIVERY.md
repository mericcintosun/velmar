# DELIVERY: what to do for each track at submission time

Main deadline: 8 December 2026, 21:00 UTC (4:00 pm ET). Register first, then use Submit Project before the deadline. Step numbers below refer to `DEMO.md`.

## 1st Place

- entryMode: automatic
- action: Submit the project with at least one link (GitHub repository, live demo at https://velmar.vercel.app, or the video). Every submission is judged for the main placements; there is nothing extra to tick.
- deadline: 8 December 2026, 21:00 UTC
- watch: Seed walkthrough step 5 (the scrubber names the day the team broke from the burndown) and step 7 (the room settles itself).

## Best use of the pm-AMM by PREDICT Spark

- entryMode: unknown
- action: Ask in the Spark Telegram, https://t.me/sparkdotfun/4496, whether the submission form has a checkbox or field for this bounty. If it does, tick it. If it does not, follow whatever the Spark team answers there. The README "Bounty" section names the code file (`lib/adapter/pm-amm-client.ts`) and quotes both qualification sentences. The prize is a $1,000 investment, not a grant, and its heaviest criterion is on-chain traction, so report real wallet and trade counts.
- watch: Live devnet variant step 3 (a real pm-AMM swap from a second browser, read back from devnet).

## Free Helius RPC for All Hackathon Participants

- entryMode: separate-submission
- action: Sign up at https://dashboard.helius.dev, then send the email address used for that signup to @bradyowen on Telegram, as the hackathon page describes. No form URL and no separate deadline are published for this perk; do it well before the main deadline. Then set `NEXT_PUBLIC_HELIUS_API_KEY` on Vercel (restrict the key to the Vercel domain in the Helius dashboard) and redeploy. Do not claim the live site uses Helius until that is done.
- watch: Live devnet variant step 3 (the 5 second market and history poll in `lib/solana.ts` goes through Helius once the key is set).

## Before submitting

1. Confirm the pm-AMM bounty entry (the Telegram answer above, and the checkbox if one exists).
2. Claim the Helius perk (signup plus the Telegram message).
3. Paste the live URL into the form, then open it from the form in a private window and check that it loads.
4. State what was built during the hackathon (README "Built during the hackathon").
5. List the open source components (README "Tech stack").
6. Report real wallet and trade counts from devnet, read from the explorer, not estimated.

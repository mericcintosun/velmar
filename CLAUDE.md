# CLAUDE.md: Velmar

## Commands

- `npm run dev`: local server at http://localhost:3000
- `npm run build`: production build (must stay green, TypeScript strict)
- `npm run seed`: writes `fixtures/seed.json` from `lib/data/seed.ts` (Node 22.6 or newer)
- `npm test`: `node:test` over `lib/market-core.ts`, `lib/market-history.ts`, `lib/divergence-read.ts` and `outcomeFor` (Node 22.7 or newer)
- `cd contracts && cargo test`: unit tests for `outcome_allowed` in the Anchor program
- `npm run proof`: devnet program read, the test run and a create, swap, resolve and claim lifecycle, written into the README PROOF blocks; a run that reaches claim also writes the README `market` block, the SUBMISSION `devnetproof` block and `lib/data/devnet-proof.json` (always exits 0, 480 s cap on the lifecycle). Set `PROOF_FUNDER_KEYPAIR` to a local devnet keypair file (0.2 SOL or more) because the public airdrop answers 410; never set it on Vercel or in `.farm-live.json`
- `npm run demo:reset`: `npm run seed`, then prints what resets (seed rooms) and what does not (devnet markets, burner keys, GitHub state)
- `node scripts/demo-fund.mjs <funder-keypair.json> <burner address> [...]`: 0.05 devnet SOL to each burner, devnet only
- `contracts/` builds separately: `cd contracts && anchor keys sync && anchor build`.

## Stack pitfalls

- Keep exactly one copy of `@solana/web3.js` in the tree; a second copy breaks `PublicKey` checks.
- GitHub reads are keyless and run in the browser: 60 requests an hour per IP. Never move them to an API route or a server component (Vercel's shared IPs would use up the limit).
- Never hand-edit program ids (`declare_id!`, `Anchor.toml`); `anchor keys sync` owns them.
- IDENTITY.md is law for colors, fonts, routes, layout and motion.
- Market actions go through `getAdapter()` in `lib/adapter/index.ts`. The default is `lib/adapter/real.ts`; `ADAPTER_MODE=fake` switches to the fake adapter.
- `process.env` is read only in `lib/config.ts` (plus `next.config.ts` at build time). `@pm-amm/sdk` is imported by app code only in `lib/adapter/pm-amm-client.ts`, loaded with `await import()`. The one exception is `scripts/proof.mjs`, which loads the SDK's CJS build with `createRequire` for the lifecycle proof.
- Devnet only: every RPC URL passes `assertDevnet` in `lib/config.ts`. The same pm-AMM program id runs on mainnet with real USDC.
- The burner secret lives in the browser's localStorage only. Never log it, send it, or give it a `NEXT_PUBLIC_` name.
- `lib/store.ts` is the only wrapper for market history and per-room memory. Components never touch `localStorage` or the history RPC calls directly.
- Every write goes through `runOnce` in `lib/write-guard.ts` (`open:<room>`, `swap:<market>`, `claim:<market>`, `settle:<market>`). Live trades and market opening need the inline Confirm step; settlement never asks.
- Room data enters through `useRoomData` (`components/use-room-data.ts`); the wallet state machine is `useBurnerWallet` in `components/wallet-panel.tsx`.
- Files loaded by `node --experimental-strip-types` (`lib/market-core.ts`, `lib/market-history.ts`, `lib/divergence-read.ts`, `lib/github.ts`, `lib/data/seed.ts`) have no `@/` runtime imports; type-only imports are fine.
- Every button size, input and text link on the demo path is at least 44px tall (`min-h-11`). Long addresses go through `components/address-chip.tsx` (truncated, full value in `title`, copy, explorer link). `explorerUrl` lives in `lib/config.ts` so light client components link without loading web3.js.
- Every `target="_blank"` carries `rel="noopener noreferrer"`. Every transaction the burner sends has one sentence before it naming the action, the amount and the pm-AMM program; the swap's `minOut` comes from `swapMinOut` in `lib/market-core.ts`.
- The pm-AMM swap emits no event; fills are read from token balance changes (`lib/market-history.ts`). A market lasts 5 minutes to 30 days; settlement is authority-only and only after the end.

## Never touch

`node_modules/`, `.next/`

## Guardrails

- No runtime filesystem writes in app code (build-time and seed scripts may write).
- `useSearchParams` only under a `Suspense` boundary.
- No Node-only APIs in edge paths; no custom server, no `output: export`, standard Next build only.
- Every env key read via `process.env` is mirrored in `.env.example` with a placeholder value.

when compacting preserve the list of modified files and test commands

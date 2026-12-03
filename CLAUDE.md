# CLAUDE.md: Velmar

## Commands

- `npm run dev`: local server at http://localhost:3000
- `npm run build`: production build (must stay green, TypeScript strict)
- `npm run seed`: writes `fixtures/seed.json` from `lib/data/seed.ts` (Node 22.6 or newer)
- `npm test`: `node:test` over `lib/market-core.ts` and `outcomeFor` (Node 22.7 or newer)
- `npm run proof`: devnet program read plus the test run, written into the README PROOF blocks (always exits 0)
- `contracts/` builds separately: `cd contracts && anchor keys sync && anchor build`.

## Stack pitfalls

- Keep exactly one copy of `@solana/web3.js` in the tree; a second copy breaks `PublicKey` checks.
- GitHub reads are keyless and run in the browser: 60 requests an hour per IP. Never move them to an API route or a server component (Vercel's shared IPs would use up the limit).
- Never hand-edit program ids (`declare_id!`, `Anchor.toml`); `anchor keys sync` owns them.
- IDENTITY.md is law for colors, fonts, routes, layout and motion.
- Market actions go through `getAdapter()` in `lib/adapter/index.ts`. `ADAPTER_MODE=real` switches to `lib/adapter/real.ts`; anything else is the fake adapter.
- `process.env` is read only in `lib/config.ts` (plus `next.config.ts` at build time). `@pm-amm/sdk` is imported only in `lib/adapter/pm-amm-client.ts`, loaded with `await import()`.
- Devnet only: every RPC URL passes `assertDevnet` in `lib/config.ts`. The same pm-AMM program id runs on mainnet with real USDC.
- The burner secret lives in the browser's localStorage only. Never log it, send it, or give it a `NEXT_PUBLIC_` name.

## Never touch

`node_modules/`, `.next/`

## Guardrails

- No runtime filesystem writes in app code (build-time and seed scripts may write).
- `useSearchParams` only under a `Suspense` boundary.
- No Node-only APIs in edge paths; no custom server, no `output: export`, standard Next build only.
- Every env key read via `process.env` is mirrored in `.env.example` with a placeholder value.

when compacting preserve the list of modified files and test commands

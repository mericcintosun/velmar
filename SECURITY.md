# SECURITY

Velmar is a devnet-only hackathon build. It moves devnet play money (mUSDC) and never touches mainnet. Report a problem by opening an issue on the repository below.

## 1. Program ids, mint and cluster

| What | Value | Where it is set |
| --- | --- | --- |
| Cluster | Solana devnet, genesis hash `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrAYG` | `DEVNET_GENESIS_HASH` in `lib/config.ts` |
| pm-AMM program | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` | `PM_AMM_PROGRAM_ID` in `lib/config.ts` |
| mUSDC mint (collateral, 6 decimals) | `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` | `MUSDC_MINT` in `lib/config.ts` |
| Velmar room registry program | Not deployed. `declare_id!` holds a placeholder until `anchor keys sync`, and `NEXT_PUBLIC_PROGRAM_ID` is unset | `contracts/programs/app/src/lib.rs` |

Every RPC URL passes `assertDevnet` in `lib/config.ts`, and the wallet panel compares the RPC's genesis hash with devnet's before any balance read. The same pm-AMM program id runs on mainnet with real USDC; Velmar never connects there. The site footer ("About and security") shows the same three values with explorer links.

## 2. Wallet permissions

No browser wallet extension is asked for anything: the app has no wallet connect, no message signing and no extension call. Live rooms (`ADAPTER_MODE=real`, a real GitHub milestone) sign with a burner keypair generated in the browser and stored unencrypted in its localStorage. Seed rooms and the default simulated build sign nothing.

What the burner signs, each one a single transaction to the pm-AMM program on devnet:

| Action | Amount | When |
| --- | --- | --- |
| Create a market | 50 mUSDC of liquidity (`MARKET_LIQUIDITY_USDC`) | After the in-app Confirm, which names the price, liquidity, end time and program |
| Swap (buy YES or NO) | The amount typed, at most 50 mUSDC (`MAX_TRADE`), 2% fee included | After the in-app Confirm, which names the side, amount and program |
| Settle the market | No mUSDC moves from the burner | Automatically, only in the tab of the market's creator, only after the market's end time, with the outcome GitHub reported. The Confirm step for opening a market says so in advance |
| Claim winnings | Pays the winning shares out to the burner | After a click on "Claim", with a sentence above it naming the program and the payout |

Requests that are not transactions to the pm-AMM program, both started only by a click on "Set up the burner wallet": one devnet SOL airdrop request for fees, and one request to PREDICT's devnet mUSDC faucet through `POST /api/faucet`. Opening a room only reads balances.

## 3. Bounded amounts

No token approval or delegate is ever requested: the pm-AMM SDK version in use has no approve instruction, and Velmar builds none. Each transaction moves only the stated amount from the burner. A swap also sends a minimum output (`minOut`), so a price that moved too far makes the swap fail instead of filling badly.

## 4. Source

https://github.com/mericcintosun/velmar

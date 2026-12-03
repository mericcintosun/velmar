# Velmar room registry (Anchor)

Markets, swaps and payouts run on the official $PREDICT pm-AMM program
(`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, devnet). This small program
only records the link between a GitHub milestone and its market, plus the
outcome GitHub reported, so anyone on the team can audit the settlement.

```bash
anchor keys sync      # first run: generates target/deploy/velmar-keypair.json and
                      # rewrites the placeholder program id in src/lib.rs and Anchor.toml
anchor build
anchor deploy --provider.cluster devnet
```

Then put the program id in `.env.local` as `NEXT_PUBLIC_PROGRAM_ID`. The room
page reads the record through `readRoomRecord` in `lib/solana.ts`.

DEVNET ONLY. The farm app's contract-deploy step runs `anchor keys sync` before
the build, writes the program id back into `.env.local` and README, and saves the
explorer link.

## Instructions

| Instruction | Signer | What it does |
| --- | --- | --- |
| `open_room(milestone_key, market, due_ts, model_bps)` | creator | Creates PDA `["room", milestone_key]`, stores the pm-AMM market, due date and opening model price |
| `record_outcome(outcome_yes, closed_ts)` | creator | Writes the GitHub outcome once. Any non-zero `closed_ts` must be in the past; YES needs `closed_ts <= due_ts`; NO needs the due date passed and no close on or before it (`outcome_allowed`, unit tested with `cargo test`) |

## Trust model

- The outcome is asserted by the room's creator. `record_outcome` is creator-only (`has_one = creator`), and nothing on chain proves what GitHub said: the program checks the times against the clock and the due date, not against GitHub.
- `open_room` is intentionally permissionless and its PDA is seeded by `milestone_key` alone, so whoever registers a milestone first owns its record. A stranger can register a team's milestone before the team does. The parked fix adds the creator to the seeds (and to `readRoomRecord` in `lib/solana.ts`); it changes the PDA, so it waits for approval.
- The program holds no funds and moves no tokens: no deposits, no withdrawals, no token transfers. It is not deployed in this build.

## Events

| Event | Emitted by | Fields |
| --- | --- | --- |
| `RoomOpened` | `open_room` | `room`, `creator`, `market`, `due_ts`, `model_bps` |
| `OutcomeRecorded` | `record_outcome` | `room`, `outcome_yes`, `closed_ts` |

They match the "room is opened" and "outcome is recorded" steps in `DEMO.md`, so an
indexer (or the room page, through Helius) can follow a room without polling its
account. The account layout is unchanged; `readRoomRecord` keeps working.

`milestone_key` is `sha256("owner/repo#number")`, computed in the browser by
`milestoneKey()` in `lib/solana.ts`.

## Notes

- The crate is named `velmar`; it still lives in `programs/app/` from the
  template. Keep new programs under `programs/`.
- `declare_id!` and `[programs.devnet]` hold the System Program id as a
  PLACEHOLDER. Do not hand-edit them; `anchor keys sync` replaces both.
- `anchor-lang` is pinned to the 0.30 line to match `anchor-cli 0.30.x`.
- Account size: 8 discriminator + 117 bytes of fields (see `Room::SIZE`).

# Contracts (Anchor)

```bash
anchor keys sync      # first run: generates target/deploy/app-keypair.json and
                      # rewrites the placeholder program id in src/lib.rs and Anchor.toml
anchor build
anchor deploy --provider.cluster devnet
```

DEVNET ONLY. The farm app's contract-deploy step runs `anchor keys sync` before
the build, writes the program id back into `.env.local` and README, and saves the
explorer link.

Template notes:

- `declare_id!` in `programs/app/src/lib.rs` and `[programs.devnet]` in
  `Anchor.toml` hold the System Program id as a PLACEHOLDER. Do not hand-edit
  them; `anchor keys sync` replaces both with the real key.
- `anchor-lang` is pinned to the 0.30 line to match the installed `anchor-cli
  0.30.x`; the `init-if-needed` feature is on because `set_record` uses
  `init_if_needed`, and `idl-build` exists because `anchor build` needs it to
  emit the IDL.
- `Cargo.toml` at this level is the workspace root (`programs/*`); keep new
  programs under `programs/`.

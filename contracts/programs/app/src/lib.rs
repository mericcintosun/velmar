// TEMPLATE: rename and reshape for the idea. Signer checks live in the
// account constraints; PDA seeds documented next to each Accounts struct.
use anchor_lang::prelude::*;

// PLACEHOLDER (System Program id): `anchor keys sync` rewrites this line and
// Anchor.toml with the real program key before the first build. Do not hand-edit.
declare_id!("11111111111111111111111111111111");

#[program]
pub mod app {
    use super::*;

    pub fn set_record(ctx: Context<SetRecord>, value: u32) -> Result<()> {
        ctx.accounts.record.value = value;
        Ok(())
    }
}

// PDA seeds: ["record", signer]
#[derive(Accounts)]
pub struct SetRecord<'info> {
    #[account(init_if_needed, payer = signer, space = 8 + 4, seeds = [b"record", signer.key().as_ref()], bump)]
    pub record: Account<'info, Record>,
    #[account(mut)]
    pub signer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct Record {
    pub value: u32,
}

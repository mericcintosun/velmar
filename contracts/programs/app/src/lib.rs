// Velmar room registry. Markets and trades live in the official pm-AMM program;
// this program keeps the auditable link between a GitHub milestone, its pm-AMM
// market and the outcome GitHub reported.
use anchor_lang::prelude::*;

// PLACEHOLDER (System Program id): `anchor keys sync` rewrites this line and
// Anchor.toml with the real program key before the first build. Do not hand-edit.
declare_id!("11111111111111111111111111111111");

#[program]
pub mod velmar {
    use super::*;

    /// Registers a room for one milestone. milestone_key = sha256("owner/repo#number").
    pub fn open_room(
        ctx: Context<OpenRoom>,
        milestone_key: [u8; 32],
        market: Pubkey,
        due_ts: i64,
        model_bps: u16,
    ) -> Result<()> {
        require!(model_bps <= 10_000, VelmarError::BadProbability);
        let now = Clock::get()?.unix_timestamp;
        require!(due_ts > now, VelmarError::DueInPast);

        let room = &mut ctx.accounts.room;
        room.creator = ctx.accounts.creator.key();
        room.market = market;
        room.milestone_key = milestone_key;
        room.due_ts = due_ts;
        room.model_bps = model_bps;
        room.resolved = false;
        room.outcome_yes = false;
        room.closed_ts = 0;
        room.bump = ctx.bumps.room;

        emit!(RoomOpened {
            room: room.key(),
            creator: room.creator,
            market,
            due_ts,
            model_bps,
        });
        Ok(())
    }

    /// Records the GitHub outcome once. YES needs a close time on or before due_ts;
    /// NO needs due_ts to have passed (or a close time after it).
    pub fn record_outcome(ctx: Context<RecordOutcome>, outcome_yes: bool, closed_ts: i64) -> Result<()> {
        let room = &mut ctx.accounts.room;
        require!(!room.resolved, VelmarError::AlreadyResolved);
        if outcome_yes {
            require!(closed_ts > 0 && closed_ts <= room.due_ts, VelmarError::ClosedLate);
        } else {
            let now = Clock::get()?.unix_timestamp;
            require!(now > room.due_ts || closed_ts > room.due_ts, VelmarError::StillOpen);
        }
        room.resolved = true;
        room.outcome_yes = outcome_yes;
        room.closed_ts = closed_ts;

        emit!(OutcomeRecorded {
            room: room.key(),
            outcome_yes,
            closed_ts,
        });
        Ok(())
    }
}

/// Emitted by open_room: the room is opened for a milestone and linked to its pm-AMM market.
#[event]
pub struct RoomOpened {
    pub room: Pubkey,
    pub creator: Pubkey,
    pub market: Pubkey,
    pub due_ts: i64,
    pub model_bps: u16,
}

/// Emitted by record_outcome: the GitHub outcome is recorded for the room.
#[event]
pub struct OutcomeRecorded {
    pub room: Pubkey,
    pub outcome_yes: bool,
    pub closed_ts: i64,
}

// PDA seeds: ["room", milestone_key]
#[derive(Accounts)]
#[instruction(milestone_key: [u8; 32])]
pub struct OpenRoom<'info> {
    #[account(
        init,
        payer = creator,
        space = 8 + Room::SIZE,
        seeds = [b"room", milestone_key.as_ref()],
        bump
    )]
    pub room: Account<'info, Room>,
    #[account(mut)]
    pub creator: Signer<'info>,
    pub system_program: Program<'info, System>,
}

// PDA seeds: ["room", room.milestone_key]; only the creator may record the outcome.
#[derive(Accounts)]
pub struct RecordOutcome<'info> {
    #[account(
        mut,
        seeds = [b"room", room.milestone_key.as_ref()],
        bump = room.bump,
        has_one = creator
    )]
    pub room: Account<'info, Room>,
    pub creator: Signer<'info>,
}

#[account]
pub struct Room {
    pub creator: Pubkey,
    pub market: Pubkey,
    pub milestone_key: [u8; 32],
    pub due_ts: i64,
    pub model_bps: u16,
    pub resolved: bool,
    pub outcome_yes: bool,
    pub closed_ts: i64,
    pub bump: u8,
}

impl Room {
    pub const SIZE: usize = 32 + 32 + 32 + 8 + 2 + 1 + 1 + 8 + 1;
}

#[error_code]
pub enum VelmarError {
    #[msg("Model probability must be between 0 and 10000 basis points")]
    BadProbability,
    #[msg("Due date must be in the future")]
    DueInPast,
    #[msg("Room is already resolved")]
    AlreadyResolved,
    #[msg("A YES outcome needs the milestone closed on or before the due date")]
    ClosedLate,
    #[msg("A NO outcome needs the due date to have passed")]
    StillOpen,
}

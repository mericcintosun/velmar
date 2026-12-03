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
    // Intentionally permissionless: anyone can register a milestone, and the PDA is seeded by
    // milestone_key alone, so the first caller owns that milestone's record and a stranger can
    // squat it before the team does (fix parked in HANDOFF.md: add the creator to the seeds).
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

    /// Records the GitHub outcome once, as asserted by the creator (no GitHub proof on chain).
    /// The rule lives in `outcome_allowed`.
    pub fn record_outcome(ctx: Context<RecordOutcome>, outcome_yes: bool, closed_ts: i64) -> Result<()> {
        let room = &mut ctx.accounts.room;
        require!(!room.resolved, VelmarError::AlreadyResolved);
        let now = Clock::get()?.unix_timestamp;
        if let Err(e) = outcome_allowed(outcome_yes, closed_ts, room.due_ts, now) {
            return Err(e.into());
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

/// The outcome rule, pure so it is unit tested without a validator. closed_ts is the GitHub
/// close time in unix seconds, 0 when the milestone never closed.
/// - Any non-zero closed_ts must already have happened (closed_ts <= now): a future close time
///   could otherwise record YES before the close, or NO before the due date.
/// - YES needs a close on or before due_ts.
/// - NO needs the due date passed (now > due_ts) and no close on or before due_ts.
pub fn outcome_allowed(outcome_yes: bool, closed_ts: i64, due_ts: i64, now: i64) -> std::result::Result<(), VelmarError> {
    if closed_ts < 0 {
        return Err(VelmarError::BadCloseTime);
    }
    if closed_ts != 0 && closed_ts > now {
        return Err(VelmarError::ClosedInFuture);
    }
    if outcome_yes {
        if closed_ts == 0 || closed_ts > due_ts {
            return Err(VelmarError::ClosedLate);
        }
    } else {
        if now <= due_ts {
            return Err(VelmarError::StillOpen);
        }
        if closed_ts != 0 && closed_ts <= due_ts {
            return Err(VelmarError::ClosedOnTime);
        }
    }
    Ok(())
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
    #[msg("The close time is in the future")]
    ClosedInFuture,
    #[msg("A NO outcome cannot carry a close on or before the due date")]
    ClosedOnTime,
    #[msg("The close time must be 0 (never closed) or a positive unix time")]
    BadCloseTime,
}

#[cfg(test)]
mod tests {
    use super::*;

    const DUE: i64 = 1_796_000_000;
    const DAY: i64 = 86_400;

    #[test]
    fn finding_yes_with_future_close_time_is_rejected() {
        // Before the fix: now < closed_ts <= due_ts recorded YES before the milestone closed.
        let now = DUE - 2 * DAY;
        assert!(matches!(outcome_allowed(true, now + DAY, DUE, now), Err(VelmarError::ClosedInFuture)));
    }

    #[test]
    fn finding_no_before_due_with_future_close_time_is_rejected() {
        // Before the fix: closed_ts > due_ts recorded NO while the due date was still ahead.
        let now = DUE - 2 * DAY;
        assert!(matches!(outcome_allowed(false, DUE + DAY, DUE, now), Err(VelmarError::ClosedInFuture)));
    }

    #[test]
    fn yes_closed_on_time_in_the_past_is_allowed() {
        assert!(outcome_allowed(true, DUE - DAY, DUE, DUE - DAY + 60).is_ok());
        assert!(outcome_allowed(true, DUE, DUE, DUE + DAY).is_ok());
    }

    #[test]
    fn yes_closed_after_due_is_rejected() {
        assert!(matches!(outcome_allowed(true, DUE + 60, DUE, DUE + DAY), Err(VelmarError::ClosedLate)));
    }

    #[test]
    fn yes_without_close_time_is_rejected() {
        assert!(matches!(outcome_allowed(true, 0, DUE, DUE + DAY), Err(VelmarError::ClosedLate)));
    }

    #[test]
    fn no_after_due_without_close_is_allowed() {
        assert!(outcome_allowed(false, 0, DUE, DUE + 1).is_ok());
    }

    #[test]
    fn no_after_late_close_is_allowed() {
        assert!(outcome_allowed(false, DUE + 60, DUE, DUE + DAY).is_ok());
    }

    #[test]
    fn no_before_due_without_close_is_rejected() {
        assert!(matches!(outcome_allowed(false, 0, DUE, DUE - 1), Err(VelmarError::StillOpen)));
        assert!(matches!(outcome_allowed(false, 0, DUE, DUE), Err(VelmarError::StillOpen)));
    }

    #[test]
    fn finding_no_with_on_time_close_is_rejected() {
        assert!(matches!(outcome_allowed(false, DUE - DAY, DUE, DUE + DAY), Err(VelmarError::ClosedOnTime)));
    }

    #[test]
    fn negative_close_time_is_rejected() {
        assert!(matches!(outcome_allowed(true, -5, DUE, DUE + DAY), Err(VelmarError::BadCloseTime)));
        assert!(matches!(outcome_allowed(false, -5, DUE, DUE + DAY), Err(VelmarError::BadCloseTime)));
    }
}

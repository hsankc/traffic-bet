use anchor_lang::prelude::*;
use anchor_lang::Lamports;

use crate::{constants::*, error::TrafficBetError, state::*};

#[derive(Accounts)]
pub struct CreateRound<'info> {
    #[account(mut)]
    pub oracle: Signer<'info>,
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump, has_one = oracle @ TrafficBetError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(
        mut,
        constraint = camera.status == CameraStatus::Approved @ TrafficBetError::CameraNotApproved
    )]
    pub camera: Account<'info, Camera>,
    #[account(
        init,
        payer = oracle,
        space = 8 + Round::INIT_SPACE,
        seeds = [ROUND_SEED, &config.round_count.to_le_bytes()],
        bump
    )]
    pub round: Account<'info, Round>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_round(
    ctx: Context<CreateRound>,
    clip_hash: [u8; 32],
    range_lo: u32,
    range_hi: u32,
    bets_close_at: i64,
    window_end_at: i64,
    settle_deadline: i64,
) -> Result<()> {
    require!(range_lo <= range_hi, TrafficBetError::InvalidRange);
    let now = Clock::get()?.unix_timestamp;
    require!(
        now < bets_close_at && bets_close_at < window_end_at && window_end_at < settle_deadline,
        TrafficBetError::InvalidSchedule
    );

    let config = &mut ctx.accounts.config;
    let camera = &mut ctx.accounts.camera;
    camera.rounds = camera
        .rounds
        .checked_add(1)
        .ok_or_else(|| error!(TrafficBetError::MathOverflow))?;
    let round = &mut ctx.accounts.round;
    round.id = config.round_count;
    round.camera = camera.key();
    round.host = camera.host;
    round.clip_hash = clip_hash;
    round.range_lo = range_lo;
    round.range_hi = range_hi;
    round.created_at = now;
    round.bets_close_at = bets_close_at;
    round.window_end_at = window_end_at;
    round.settle_deadline = settle_deadline;
    round.status = RoundStatus::Open;
    round.count = 0;
    round.evidence_hash = [0; 32];
    round.winning_side = None;
    round.pool_under = 0;
    round.pool_range = 0;
    round.pool_over = 0;
    round.fee = 0;
    round.fee_collected = false;
    round.settled_at = 0;
    round.bettors = 0;
    round.bump = ctx.bumps.round;
    config.round_count = config
        .round_count
        .checked_add(1)
        .ok_or_else(|| error!(TrafficBetError::MathOverflow))?;

    emit!(RoundCreated {
        id: round.id,
        camera: round.camera,
        clip_hash,
        range_lo,
        range_hi,
        bets_close_at,
        window_end_at,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct SettleRound<'info> {
    pub oracle: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump, has_one = oracle @ TrafficBetError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [ROUND_SEED, &round.id.to_le_bytes()], bump = round.bump)]
    pub round: Account<'info, Round>,
}

pub fn handle_settle_round(
    ctx: Context<SettleRound>,
    count: u32,
    evidence_hash: [u8; 32],
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let fee_bps = ctx.accounts.config.fee_bps;
    let round = &mut ctx.accounts.round;
    require!(round.status == RoundStatus::Open, TrafficBetError::RoundNotOpen);
    require!(now >= round.window_end_at, TrafficBetError::WindowNotOver);
    require!(now <= round.settle_deadline, TrafficBetError::SettleDeadlinePassed);

    let winning = round.side_for_count(count);
    round.fee = round.fee_for(winning, fee_bps)?;
    round.count = count;
    round.evidence_hash = evidence_hash;
    round.winning_side = Some(winning);
    round.settled_at = now;
    round.status = RoundStatus::Settled;

    emit!(RoundSettled {
        id: round.id,
        count,
        winning_side: winning,
        evidence_hash,
        fee: round.fee,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct VoidRound<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ TrafficBetError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [ROUND_SEED, &round.id.to_le_bytes()], bump = round.bump)]
    pub round: Account<'info, Round>,
}

/// Admin escape hatch: void an open round, or a settled round whose
/// evidence was challenged before payouts opened. Everyone is refunded.
pub fn handle_void_round(ctx: Context<VoidRound>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let challenge_secs = ctx.accounts.config.challenge_secs;
    let round = &mut ctx.accounts.round;
    let allowed = match round.status {
        RoundStatus::Open => true,
        RoundStatus::Settled => now < round.challenge_ends_at(challenge_secs)?,
        RoundStatus::Void => false,
    };
    require!(allowed, TrafficBetError::CannotVoid);
    void(round);
    Ok(())
}

#[derive(Accounts)]
pub struct ExpireRound<'info> {
    #[account(mut, seeds = [ROUND_SEED, &round.id.to_le_bytes()], bump = round.bump)]
    pub round: Account<'info, Round>,
}

/// Anyone can void a round the oracle failed to settle in time.
pub fn handle_expire_round(ctx: Context<ExpireRound>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let round = &mut ctx.accounts.round;
    require!(round.status == RoundStatus::Open, TrafficBetError::RoundNotOpen);
    require!(now > round.settle_deadline, TrafficBetError::DeadlineNotPassed);
    void(round);
    Ok(())
}

fn void(round: &mut Round) {
    round.status = RoundStatus::Void;
    round.winning_side = None;
    round.fee = 0;
    emit!(RoundVoided { id: round.id });
}

#[derive(Accounts)]
pub struct CollectFee<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [ROUND_SEED, &round.id.to_le_bytes()], bump = round.bump)]
    pub round: Account<'info, Round>,
    #[account(mut, address = round.camera)]
    pub camera: Account<'info, Camera>,
    /// CHECK: only receives lamports; must be the round's camera host.
    #[account(mut, address = round.host)]
    pub host: UncheckedAccount<'info>,
    /// CHECK: only receives lamports; must be the configured treasury.
    #[account(mut, address = config.treasury)]
    pub treasury: UncheckedAccount<'info>,
}

/// Splits the fee between the camera host and the treasury once payouts
/// are final. Anyone can call it.
pub fn handle_collect_fee(ctx: Context<CollectFee>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let challenge_secs = ctx.accounts.config.challenge_secs;
    let host_share_bps = ctx.accounts.config.host_share_bps;
    let round = &mut ctx.accounts.round;
    require!(round.status == RoundStatus::Settled, TrafficBetError::NoFeeToCollect);
    require!(
        now >= round.challenge_ends_at(challenge_secs)?,
        TrafficBetError::ChallengeWindowActive
    );
    require!(!round.fee_collected && round.fee > 0, TrafficBetError::NoFeeToCollect);
    let fee = round.fee;
    let host_amount = bps_of(fee, host_share_bps)?;
    let treasury_amount = fee
        .checked_sub(host_amount)
        .ok_or_else(|| error!(TrafficBetError::MathOverflow))?;
    round.fee_collected = true;
    round.sub_lamports(fee)?;
    ctx.accounts.host.add_lamports(host_amount)?;
    ctx.accounts.treasury.add_lamports(treasury_amount)?;
    let camera = &mut ctx.accounts.camera;
    camera.earned = camera
        .earned
        .checked_add(host_amount)
        .ok_or_else(|| error!(TrafficBetError::MathOverflow))?;
    emit!(FeeCollected {
        round_id: round.id,
        host_amount,
        treasury_amount,
    });
    Ok(())
}

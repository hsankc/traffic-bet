use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};
use anchor_lang::Lamports;

use crate::{constants::*, error::TrafficBetError, state::*};

#[derive(Accounts)]
pub struct PlaceBet<'info> {
    #[account(mut)]
    pub bettor: Signer<'info>,
    #[account(
        mut,
        seeds = [ROUND_SEED, &round.id.to_le_bytes()],
        bump = round.bump,
        constraint = round.host != bettor.key() @ TrafficBetError::HostCannotBet
    )]
    pub round: Account<'info, Round>,
    #[account(
        init,
        payer = bettor,
        space = 8 + Bet::INIT_SPACE,
        seeds = [BET_SEED, round.key().as_ref(), bettor.key().as_ref()],
        bump
    )]
    pub bet: Account<'info, Bet>,
    pub system_program: Program<'info, System>,
}

pub fn handle_place_bet(ctx: Context<PlaceBet>, side: Side, amount: u64) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    {
        let round = &ctx.accounts.round;
        require!(round.status == RoundStatus::Open, TrafficBetError::RoundNotOpen);
        require!(now < round.bets_close_at, TrafficBetError::BettingClosed);
    }
    require!(amount >= MIN_BET_LAMPORTS, TrafficBetError::BetTooSmall);

    transfer(
        CpiContext::new(
            anchor_lang::system_program::ID,
            Transfer {
                from: ctx.accounts.bettor.to_account_info(),
                to: ctx.accounts.round.to_account_info(),
            },
        ),
        amount,
    )?;

    let round = &mut ctx.accounts.round;
    match side {
        Side::Under => {
            round.pool_under = round
                .pool_under
                .checked_add(amount)
                .ok_or_else(|| error!(TrafficBetError::MathOverflow))?
        }
        Side::Range => {
            round.pool_range = round
                .pool_range
                .checked_add(amount)
                .ok_or_else(|| error!(TrafficBetError::MathOverflow))?
        }
        Side::Over => {
            round.pool_over = round
                .pool_over
                .checked_add(amount)
                .ok_or_else(|| error!(TrafficBetError::MathOverflow))?
        }
    }
    round.bettors = round
        .bettors
        .checked_add(1)
        .ok_or_else(|| error!(TrafficBetError::MathOverflow))?;

    let bet = &mut ctx.accounts.bet;
    bet.round = round.key();
    bet.owner = ctx.accounts.bettor.key();
    bet.side = side;
    bet.amount = amount;
    bet.placed_at = now;
    bet.bump = ctx.bumps.bet;

    emit!(BetPlaced {
        round_id: round.id,
        owner: bet.owner,
        side,
        amount,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [ROUND_SEED, &round.id.to_le_bytes()], bump = round.bump)]
    pub round: Account<'info, Round>,
    #[account(
        mut,
        close = owner,
        seeds = [BET_SEED, round.key().as_ref(), owner.key().as_ref()],
        bump = bet.bump,
        has_one = owner @ TrafficBetError::Unauthorized,
        has_one = round @ TrafficBetError::Unauthorized
    )]
    pub bet: Account<'info, Bet>,
}

/// Pays out (or refunds) a bet and closes it, returning its rent.
/// Losing bets are closed with a zero payout.
pub fn handle_claim(ctx: Context<Claim>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let challenge_secs = ctx.accounts.config.challenge_secs;
    let round = &ctx.accounts.round;
    if round.status == RoundStatus::Settled {
        require!(
            now >= round.challenge_ends_at(challenge_secs)?,
            TrafficBetError::ChallengeWindowActive
        );
    }
    let amount = round.payout(ctx.accounts.bet.side, ctx.accounts.bet.amount)?;
    if amount > 0 {
        ctx.accounts.round.sub_lamports(amount)?;
        ctx.accounts.owner.add_lamports(amount)?;
    }
    emit!(Claimed {
        round_id: ctx.accounts.round.id,
        owner: ctx.accounts.owner.key(),
        amount,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct Payout<'info> {
    /// Anyone may send the payout (the oracle does after the challenge window); it pays the fee only.
    pub cranker: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [ROUND_SEED, &round.id.to_le_bytes()], bump = round.bump)]
    pub round: Account<'info, Round>,
    #[account(
        mut,
        close = owner,
        seeds = [BET_SEED, round.key().as_ref(), owner.key().as_ref()],
        bump = bet.bump,
        has_one = owner @ TrafficBetError::Unauthorized,
        has_one = round @ TrafficBetError::Unauthorized
    )]
    pub bet: Account<'info, Bet>,
    /// CHECK: only receives lamports; must be the bet's owner (has_one above).
    #[account(mut)]
    pub owner: UncheckedAccount<'info>,
}

/// Permissionless twin of `claim`: sends the payout (or refund) and the Bet rent to the bet's
/// owner without the owner's signature, so winnings land in the wallet automatically. Same
/// rules as `claim`: void rounds refund, settled rounds pay only after the challenge window.
pub fn handle_payout(ctx: Context<Payout>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let challenge_secs = ctx.accounts.config.challenge_secs;
    let round = &ctx.accounts.round;
    if round.status == RoundStatus::Settled {
        require!(
            now >= round.challenge_ends_at(challenge_secs)?,
            TrafficBetError::ChallengeWindowActive
        );
    }
    let amount = round.payout(ctx.accounts.bet.side, ctx.accounts.bet.amount)?;
    if amount > 0 {
        ctx.accounts.round.sub_lamports(amount)?;
        ctx.accounts.owner.add_lamports(amount)?;
    }
    emit!(Claimed {
        round_id: ctx.accounts.round.id,
        owner: ctx.accounts.owner.key(),
        amount,
    });
    Ok(())
}

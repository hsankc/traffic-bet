use anchor_lang::prelude::*;

use crate::{constants::*, error::TrafficBetError, state::*};

fn validate(fee_bps: u16, host_share_bps: u16, challenge_secs: i64) -> Result<()> {
    require!(fee_bps <= MAX_FEE_BPS, TrafficBetError::FeeTooHigh);
    require!(host_share_bps <= 10_000, TrafficBetError::HostShareTooHigh);
    require!(
        (0..=MAX_CHALLENGE_SECS).contains(&challenge_secs),
        TrafficBetError::InvalidChallengeWindow
    );
    Ok(())
}

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [CONFIG_SEED], bump)]
    pub config: Account<'info, Config>,
    pub system_program: Program<'info, System>,
}

pub fn handle_init_config(
    ctx: Context<InitConfig>,
    oracle: Pubkey,
    treasury: Pubkey,
    fee_bps: u16,
    host_share_bps: u16,
    challenge_secs: i64,
) -> Result<()> {
    validate(fee_bps, host_share_bps, challenge_secs)?;
    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.oracle = oracle;
    config.treasury = treasury;
    config.fee_bps = fee_bps;
    config.host_share_bps = host_share_bps;
    config.challenge_secs = challenge_secs;
    config.round_count = 0;
    config.bump = ctx.bumps.config;
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ TrafficBetError::Unauthorized)]
    pub config: Account<'info, Config>,
}

pub fn handle_update_config(
    ctx: Context<UpdateConfig>,
    oracle: Pubkey,
    treasury: Pubkey,
    fee_bps: u16,
    host_share_bps: u16,
    challenge_secs: i64,
) -> Result<()> {
    validate(fee_bps, host_share_bps, challenge_secs)?;
    let config = &mut ctx.accounts.config;
    config.oracle = oracle;
    config.treasury = treasury;
    config.fee_bps = fee_bps;
    config.host_share_bps = host_share_bps;
    config.challenge_secs = challenge_secs;
    Ok(())
}

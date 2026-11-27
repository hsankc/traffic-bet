use anchor_lang::prelude::*;

use crate::{constants::*, error::TrafficBetError, state::*};

#[derive(Accounts)]
#[instruction(name: String)]
pub struct RegisterCamera<'info> {
    #[account(mut)]
    pub host: Signer<'info>,
    #[account(
        init,
        payer = host,
        space = 8 + Camera::INIT_SPACE,
        seeds = [CAMERA_SEED, host.key().as_ref(), name.as_bytes()],
        bump
    )]
    pub camera: Account<'info, Camera>,
    pub system_program: Program<'info, System>,
}

/// Anyone can offer a camera; it runs rounds only after admin approval.
pub fn handle_register_camera(ctx: Context<RegisterCamera>, name: String, country: [u8; 2]) -> Result<()> {
    require!(
        !name.is_empty() && name.len() <= MAX_CAMERA_LEN,
        TrafficBetError::InvalidCamera
    );
    require!(
        country.iter().all(|c| c.is_ascii_uppercase()),
        TrafficBetError::InvalidCountry
    );
    let camera = &mut ctx.accounts.camera;
    camera.host = ctx.accounts.host.key();
    camera.name = name;
    camera.country = country;
    camera.status = CameraStatus::Pending;
    camera.rounds = 0;
    camera.earned = 0;
    camera.registered_at = Clock::get()?.unix_timestamp;
    camera.bump = ctx.bumps.camera;
    emit!(CameraRegistered {
        camera: camera.key(),
        host: camera.host,
        name: camera.name.clone(),
        country,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct SetCameraStatus<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ TrafficBetError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub camera: Account<'info, Camera>,
}

pub fn handle_set_camera_status(ctx: Context<SetCameraStatus>, status: CameraStatus) -> Result<()> {
    let camera = &mut ctx.accounts.camera;
    camera.status = status;
    emit!(CameraStatusChanged { camera: camera.key(), status });
    Ok(())
}

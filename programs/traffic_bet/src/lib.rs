pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D");

/// Crossline: Under / Range / Over rounds on vehicle counts from traffic cameras
/// hosted around the world. Hosts earn a share of each round's fee.
/// DEMO: runs on devnet with test SOL only.
#[program]
pub mod traffic_bet {
    use super::*;

    pub fn init_config(
        ctx: Context<InitConfig>,
        oracle: Pubkey,
        treasury: Pubkey,
        fee_bps: u16,
        host_share_bps: u16,
        challenge_secs: i64,
    ) -> Result<()> {
        instructions::admin::handle_init_config(ctx, oracle, treasury, fee_bps, host_share_bps, challenge_secs)
    }

    pub fn update_config(
        ctx: Context<UpdateConfig>,
        oracle: Pubkey,
        treasury: Pubkey,
        fee_bps: u16,
        host_share_bps: u16,
        challenge_secs: i64,
    ) -> Result<()> {
        instructions::admin::handle_update_config(ctx, oracle, treasury, fee_bps, host_share_bps, challenge_secs)
    }

    pub fn create_round(
        ctx: Context<CreateRound>,
        clip_hash: [u8; 32],
        range_lo: u32,
        range_hi: u32,
        bets_close_at: i64,
        window_end_at: i64,
        settle_deadline: i64,
    ) -> Result<()> {
        instructions::round::handle_create_round(
            ctx,
            clip_hash,
            range_lo,
            range_hi,
            bets_close_at,
            window_end_at,
            settle_deadline,
        )
    }

    pub fn register_camera(ctx: Context<RegisterCamera>, name: String, country: [u8; 2]) -> Result<()> {
        instructions::camera::handle_register_camera(ctx, name, country)
    }

    pub fn set_camera_status(ctx: Context<SetCameraStatus>, status: CameraStatus) -> Result<()> {
        instructions::camera::handle_set_camera_status(ctx, status)
    }

    pub fn place_bet(ctx: Context<PlaceBet>, side: Side, amount: u64) -> Result<()> {
        instructions::bet::handle_place_bet(ctx, side, amount)
    }

    pub fn settle_round(ctx: Context<SettleRound>, count: u32, evidence_hash: [u8; 32]) -> Result<()> {
        instructions::round::handle_settle_round(ctx, count, evidence_hash)
    }

    pub fn void_round(ctx: Context<VoidRound>) -> Result<()> {
        instructions::round::handle_void_round(ctx)
    }

    pub fn expire_round(ctx: Context<ExpireRound>) -> Result<()> {
        instructions::round::handle_expire_round(ctx)
    }

    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        instructions::bet::handle_claim(ctx)
    }

    pub fn payout(ctx: Context<Payout>) -> Result<()> {
        instructions::bet::handle_payout(ctx)
    }

    pub fn collect_fee(ctx: Context<CollectFee>) -> Result<()> {
        instructions::round::handle_collect_fee(ctx)
    }
}

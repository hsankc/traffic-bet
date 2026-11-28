use anchor_lang::prelude::*;

use crate::{constants::BPS_DENOMINATOR, error::TrafficBetError};

/// Global settings. `oracle` opens and settles rounds; `admin` approves
/// cameras and can void a round while it is open or during the challenge
/// window after settlement. The fee is split between the camera host
/// (`host_share_bps` of it) and the treasury.
#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub oracle: Pubkey,
    pub treasury: Pubkey,
    pub fee_bps: u16,
    pub host_share_bps: u16,
    pub challenge_secs: i64,
    pub round_count: u64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum CameraStatus {
    Pending,
    Approved,
    Suspended,
}

/// A camera registered by its host. Only approved cameras can run rounds.
#[account]
#[derive(InitSpace)]
pub struct Camera {
    pub host: Pubkey,
    #[max_len(32)]
    pub name: String,
    /// ISO 3166-1 alpha-2 country code, e.g. b"JP". Used by clients to hide
    /// cameras near the viewer.
    pub country: [u8; 2],
    pub status: CameraStatus,
    pub rounds: u64,
    pub earned: u64,
    pub registered_at: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum Side {
    /// Wins when count < range_lo.
    Under,
    /// Wins when range_lo <= count <= range_hi.
    Range,
    /// Wins when count > range_hi.
    Over,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum RoundStatus {
    Open,
    Settled,
    Void,
}

/// One over/under round on a counting window of one camera clip.
/// Stakes are held as lamports in this account on top of its rent reserve.
#[account]
#[derive(InitSpace)]
pub struct Round {
    pub id: u64,
    pub camera: Pubkey,
    pub host: Pubkey,
    /// sha256 of the clip, committed before betting opens.
    pub clip_hash: [u8; 32],
    pub range_lo: u32,
    pub range_hi: u32,
    pub created_at: i64,
    pub bets_close_at: i64,
    pub window_end_at: i64,
    pub settle_deadline: i64,
    pub status: RoundStatus,
    pub count: u32,
    /// sha256 of the published counting log (detections and crossings).
    pub evidence_hash: [u8; 32],
    pub winning_side: Option<Side>,
    pub pool_under: u64,
    pub pool_range: u64,
    pub pool_over: u64,
    pub fee: u64,
    pub fee_collected: bool,
    pub settled_at: i64,
    pub bettors: u32,
    pub bump: u8,
}

impl Round {
    pub fn pool_of(&self, side: Side) -> u64 {
        match side {
            Side::Under => self.pool_under,
            Side::Range => self.pool_range,
            Side::Over => self.pool_over,
        }
    }

    pub fn total_pool(&self) -> Result<u64> {
        self.pool_under
            .checked_add(self.pool_range)
            .and_then(|sum| sum.checked_add(self.pool_over))
            .ok_or_else(|| error!(TrafficBetError::MathOverflow))
    }

    pub fn side_for_count(&self, count: u32) -> Side {
        if count < self.range_lo {
            Side::Under
        } else if count <= self.range_hi {
            Side::Range
        } else {
            Side::Over
        }
    }

    /// Fee is taken only when there are both winners and losers.
    pub fn fee_for(&self, winning: Side, fee_bps: u16) -> Result<u64> {
        let total = self.total_pool()?;
        let winning_pool = self.pool_of(winning);
        if winning_pool == 0 || winning_pool == total {
            return Ok(0);
        }
        bps_of(total, fee_bps)
    }

    /// Lamports owed to a bet. Void rounds and rounds nobody won refund the
    /// stake; otherwise winners share (total - fee) pro rata, rounding down.
    pub fn payout(&self, side: Side, amount: u64) -> Result<u64> {
        match self.status {
            RoundStatus::Open => err!(TrafficBetError::RoundStillOpen),
            RoundStatus::Void => Ok(amount),
            RoundStatus::Settled => {
                let winning = self
                    .winning_side
                    .ok_or_else(|| error!(TrafficBetError::RoundStillOpen))?;
                let winning_pool = self.pool_of(winning);
                if winning_pool == 0 {
                    return Ok(amount);
                }
                if side != winning {
                    return Ok(0);
                }
                let distributable = self
                    .total_pool()?
                    .checked_sub(self.fee)
                    .ok_or_else(|| error!(TrafficBetError::MathOverflow))?;
                let share = (amount as u128)
                    .checked_mul(distributable as u128)
                    .ok_or_else(|| error!(TrafficBetError::MathOverflow))?
                    / (winning_pool as u128);
                u64::try_from(share).map_err(|_| error!(TrafficBetError::MathOverflow))
            }
        }
    }

    pub fn challenge_ends_at(&self, challenge_secs: i64) -> Result<i64> {
        self.settled_at
            .checked_add(challenge_secs)
            .ok_or_else(|| error!(TrafficBetError::MathOverflow))
    }
}

/// `amount * bps / 10_000`, rounded down.
pub fn bps_of(amount: u64, bps: u16) -> Result<u64> {
    let value = (amount as u128)
        .checked_mul(bps as u128)
        .ok_or_else(|| error!(TrafficBetError::MathOverflow))?
        / BPS_DENOMINATOR;
    u64::try_from(value).map_err(|_| error!(TrafficBetError::MathOverflow))
}

/// One stake per wallet per round. Closed (rent returned) on claim.
#[account]
#[derive(InitSpace)]
pub struct Bet {
    pub round: Pubkey,
    pub owner: Pubkey,
    pub side: Side,
    pub amount: u64,
    pub placed_at: i64,
    pub bump: u8,
}

#[event]
pub struct CameraRegistered {
    pub camera: Pubkey,
    pub host: Pubkey,
    pub name: String,
    pub country: [u8; 2],
}

#[event]
pub struct CameraStatusChanged {
    pub camera: Pubkey,
    pub status: CameraStatus,
}

#[event]
pub struct RoundCreated {
    pub id: u64,
    pub camera: Pubkey,
    pub clip_hash: [u8; 32],
    pub range_lo: u32,
    pub range_hi: u32,
    pub bets_close_at: i64,
    pub window_end_at: i64,
}

#[event]
pub struct BetPlaced {
    pub round_id: u64,
    pub owner: Pubkey,
    pub side: Side,
    pub amount: u64,
}

#[event]
pub struct RoundSettled {
    pub id: u64,
    pub count: u32,
    pub winning_side: Side,
    pub evidence_hash: [u8; 32],
    pub fee: u64,
}

#[event]
pub struct RoundVoided {
    pub id: u64,
}

#[event]
pub struct Claimed {
    pub round_id: u64,
    pub owner: Pubkey,
    pub amount: u64,
}

#[event]
pub struct FeeCollected {
    pub round_id: u64,
    pub host_amount: u64,
    pub treasury_amount: u64,
}

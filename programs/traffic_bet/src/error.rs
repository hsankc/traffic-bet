use anchor_lang::prelude::*;

#[error_code]
pub enum TrafficBetError {
    #[msg("Signer is not allowed to do this")]
    Unauthorized,
    #[msg("Fee is above the 10% cap")]
    FeeTooHigh,
    #[msg("Challenge window must be between 0 and 86400 seconds")]
    InvalidChallengeWindow,
    #[msg("Camera id must be 1 to 32 bytes")]
    InvalidCamera,
    #[msg("Schedule must satisfy now < bets close < window end < settle deadline")]
    InvalidSchedule,
    #[msg("Round is not open")]
    RoundNotOpen,
    #[msg("Betting for this round has closed")]
    BettingClosed,
    #[msg("Stake is below the minimum")]
    BetTooSmall,
    #[msg("Counting window has not ended yet")]
    WindowNotOver,
    #[msg("Settlement deadline has passed")]
    SettleDeadlinePassed,
    #[msg("Settlement deadline has not passed yet")]
    DeadlineNotPassed,
    #[msg("Round can no longer be voided")]
    CannotVoid,
    #[msg("Payouts open after the challenge window")]
    ChallengeWindowActive,
    #[msg("Round is still open")]
    RoundStillOpen,
    #[msg("No fee to collect")]
    NoFeeToCollect,
    #[msg("Country must be a two-letter uppercase ISO code")]
    InvalidCountry,
    #[msg("Camera is not approved")]
    CameraNotApproved,
    #[msg("Camera hosts cannot bet on their own camera")]
    HostCannotBet,
    #[msg("Host share must be at most 100%")]
    HostShareTooHigh,
    #[msg("Range must satisfy range_lo <= range_hi")]
    InvalidRange,
    #[msg("Arithmetic overflow")]
    MathOverflow,
}

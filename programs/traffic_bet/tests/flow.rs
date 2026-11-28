//! End-to-end tests of the betting program on LiteSVM.

use {
    anchor_lang::{
        prelude::{Clock, Pubkey},
        solana_program::{
            instruction::{AccountMeta, Instruction},
            system_program,
        },
        AccountDeserialize, InstructionData, Space, ToAccountMetas,
    },
    litesvm::LiteSVM,
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
    traffic_bet::{
        accounts as acc, instruction as ix,
        state::{Bet, Camera, CameraStatus, Round, RoundStatus, Side},
    },
};

const SOL: u64 = 1_000_000_000;
const FEE_BPS: u16 = 200;
const HOST_SHARE_BPS: u16 = 5_000;
const CAMERA_NAME: &str = "tokyo-shibuya-01";
const CHALLENGE: i64 = 60;
const T0: i64 = 1_000;
const CLOSE: i64 = T0 + 100;
const END: i64 = T0 + 200;
const DEADLINE: i64 = T0 + 500;

fn pid() -> Pubkey {
    traffic_bet::id()
}
fn config_pda() -> Pubkey {
    Pubkey::find_program_address(&[traffic_bet::CONFIG_SEED], &pid()).0
}
fn round_pda(id: u64) -> Pubkey {
    Pubkey::find_program_address(&[traffic_bet::ROUND_SEED, &id.to_le_bytes()], &pid()).0
}
fn bet_pda(round: &Pubkey, owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[traffic_bet::BET_SEED, round.as_ref(), owner.as_ref()], &pid()).0
}
fn camera_pda(host: &Pubkey, name: &str) -> Pubkey {
    Pubkey::find_program_address(&[traffic_bet::CAMERA_SEED, host.as_ref(), name.as_bytes()], &pid()).0
}

struct Env {
    svm: LiteSVM,
    admin: Keypair,
    oracle: Keypair,
    host: Keypair,
    camera: Pubkey,
    treasury: Pubkey,
    next_round: u64,
}

impl Env {
    fn new() -> Self {
        let mut svm = LiteSVM::new();
        let bytes = include_bytes!(concat!(env!("CARGO_TARGET_TMPDIR"), "/../deploy/traffic_bet.so"));
        svm.add_program(pid(), bytes).unwrap();
        let admin = Keypair::new();
        let oracle = Keypair::new();
        let host = Keypair::new();
        for k in [&admin, &oracle, &host] {
            svm.airdrop(&k.pubkey(), 10 * SOL).unwrap();
        }
        let camera = camera_pda(&host.pubkey(), CAMERA_NAME);
        let mut env = Env { svm, admin, oracle, host, camera, treasury: Keypair::new().pubkey(), next_round: 0 };
        env.set_time(T0);
        let data = ix::InitConfig {
            oracle: env.oracle.pubkey(),
            treasury: env.treasury,
            fee_bps: FEE_BPS,
            host_share_bps: HOST_SHARE_BPS,
            challenge_secs: CHALLENGE,
        }
        .data();
        let metas = acc::InitConfig {
            admin: env.admin.pubkey(),
            config: config_pda(),
            system_program: system_program::ID,
        }
        .to_account_metas(None);
        let admin = env.admin.insecure_clone();
        env.send(&admin, data, metas).unwrap();
        let host = env.host.insecure_clone();
        env.register_camera(&host, CAMERA_NAME, *b"JP").unwrap();
        env.set_camera_status(&admin, env.camera, CameraStatus::Approved).unwrap();
        env
    }

    fn register_camera(&mut self, host: &Keypair, name: &str, country: [u8; 2]) -> Result<(), String> {
        let data = ix::RegisterCamera { name: name.to_string(), country }.data();
        let metas = acc::RegisterCamera {
            host: host.pubkey(),
            camera: camera_pda(&host.pubkey(), name),
            system_program: system_program::ID,
        }
        .to_account_metas(None);
        self.send(host, data, metas)
    }

    fn set_camera_status(&mut self, signer: &Keypair, camera: Pubkey, status: CameraStatus) -> Result<(), String> {
        let metas = acc::SetCameraStatus { admin: signer.pubkey(), config: config_pda(), camera }.to_account_metas(None);
        self.send(signer, ix::SetCameraStatus { status }.data(), metas)
    }

    fn camera_state(&self) -> Camera {
        let account = self.svm.get_account(&self.camera).unwrap();
        Camera::try_deserialize(&mut account.data.as_slice()).unwrap()
    }

    fn set_time(&mut self, t: i64) {
        let mut clock: Clock = self.svm.get_sysvar();
        clock.unix_timestamp = t;
        self.svm.set_sysvar(&clock);
    }

    /// Sends one instruction; on failure returns the program logs.
    fn send(&mut self, payer: &Keypair, data: Vec<u8>, accounts: Vec<AccountMeta>) -> Result<(), String> {
        let instruction = Instruction { program_id: pid(), accounts, data };
        self.svm.expire_blockhash();
        let blockhash = self.svm.latest_blockhash();
        let msg = Message::new_with_blockhash(&[instruction], Some(&payer.pubkey()), &blockhash);
        let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &[payer]).unwrap();
        self.svm
            .send_transaction(tx)
            .map(|_| ())
            .map_err(|e| format!("{:?}\n{}", e.err, e.meta.logs.join("\n")))
    }

    fn user(&mut self, sol: u64) -> Keypair {
        let k = Keypair::new();
        self.svm.airdrop(&k.pubkey(), sol * SOL).unwrap();
        k
    }

    fn balance(&self, key: &Pubkey) -> u64 {
        self.svm.get_balance(key).unwrap_or(0)
    }

    fn round(&self, id: u64) -> Round {
        let account = self.svm.get_account(&round_pda(id)).unwrap();
        Round::try_deserialize(&mut account.data.as_slice()).unwrap()
    }

    fn create_round_as(&mut self, signer: &Keypair, line: u32, close: i64, end: i64, deadline: i64) -> Result<u64, String> {
        let camera = self.camera;
        self.create_round_on(signer, camera, line, close, end, deadline)
    }

    fn create_range_round(&mut self, lo: u32, hi: u32) -> Result<u64, String> {
        let id = self.next_round;
        let oracle = self.oracle.insecure_clone();
        let data = ix::CreateRound {
            clip_hash: [7; 32],
            range_lo: lo,
            range_hi: hi,
            bets_close_at: CLOSE,
            window_end_at: END,
            settle_deadline: DEADLINE,
        }
        .data();
        let metas = acc::CreateRound {
            oracle: oracle.pubkey(),
            config: config_pda(),
            camera: self.camera,
            round: round_pda(id),
            system_program: system_program::ID,
        }
        .to_account_metas(None);
        self.send(&oracle, data, metas)?;
        self.next_round += 1;
        Ok(id)
    }

    fn create_round_on(
        &mut self,
        signer: &Keypair,
        camera: Pubkey,
        line: u32,
        close: i64,
        end: i64,
        deadline: i64,
    ) -> Result<u64, String> {
        let id = self.next_round;
        let data = ix::CreateRound {
            clip_hash: [7; 32],
            range_lo: line + 1,
            range_hi: line + 1,
            bets_close_at: close,
            window_end_at: end,
            settle_deadline: deadline,
        }
        .data();
        let metas = acc::CreateRound {
            oracle: signer.pubkey(),
            config: config_pda(),
            camera,
            round: round_pda(id),
            system_program: system_program::ID,
        }
        .to_account_metas(None);
        self.send(signer, data, metas)?;
        self.next_round += 1;
        Ok(id)
    }

    fn create_round(&mut self, line: u32) -> u64 {
        let oracle = self.oracle.insecure_clone();
        self.create_round_as(&oracle, line, CLOSE, END, DEADLINE).unwrap()
    }

    fn bet(&mut self, user: &Keypair, id: u64, side: Side, amount: u64) -> Result<(), String> {
        let round = round_pda(id);
        let data = ix::PlaceBet { side, amount }.data();
        let metas = acc::PlaceBet {
            bettor: user.pubkey(),
            round,
            bet: bet_pda(&round, &user.pubkey()),
            system_program: system_program::ID,
        }
        .to_account_metas(None);
        self.send(user, data, metas)
    }

    fn settle_as(&mut self, signer: &Keypair, id: u64, count: u32) -> Result<(), String> {
        let data = ix::SettleRound { count, evidence_hash: [9; 32] }.data();
        let metas = acc::SettleRound { oracle: signer.pubkey(), config: config_pda(), round: round_pda(id) }
            .to_account_metas(None);
        self.send(signer, data, metas)
    }

    fn settle(&mut self, id: u64, count: u32) -> Result<(), String> {
        let oracle = self.oracle.insecure_clone();
        self.settle_as(&oracle, id, count)
    }

    fn void_as(&mut self, signer: &Keypair, id: u64) -> Result<(), String> {
        let metas = acc::VoidRound { admin: signer.pubkey(), config: config_pda(), round: round_pda(id) }
            .to_account_metas(None);
        self.send(signer, ix::VoidRound {}.data(), metas)
    }

    fn expire(&mut self, payer: &Keypair, id: u64) -> Result<(), String> {
        let metas = acc::ExpireRound { round: round_pda(id) }.to_account_metas(None);
        self.send(payer, ix::ExpireRound {}.data(), metas)
    }

    /// Claims and returns the lamports paid out of the round account.
    fn claim(&mut self, user: &Keypair, id: u64) -> Result<u64, String> {
        let round = round_pda(id);
        let before = self.balance(&round);
        let metas = acc::Claim {
            owner: user.pubkey(),
            config: config_pda(),
            round,
            bet: bet_pda(&round, &user.pubkey()),
        }
        .to_account_metas(None);
        self.send(user, ix::Claim {}.data(), metas)?;
        Ok(before - self.balance(&round))
    }

    /// Anyone pays a bet out to its owner; returns the lamports the owner gained.
    fn payout(&mut self, cranker: &Keypair, owner: &Pubkey, id: u64) -> Result<u64, String> {
        let round = round_pda(id);
        let before = self.balance(owner);
        let metas = acc::Payout {
            cranker: cranker.pubkey(),
            config: config_pda(),
            round,
            bet: bet_pda(&round, owner),
            owner: *owner,
        }
        .to_account_metas(None);
        self.send(cranker, ix::Payout {}.data(), metas)?;
        Ok(self.balance(owner) - before)
    }

    fn collect_fee(&mut self, payer: &Keypair, id: u64) -> Result<(), String> {
        let metas = acc::CollectFee {
            config: config_pda(),
            round: round_pda(id),
            camera: self.camera,
            host: self.host.pubkey(),
            treasury: self.treasury,
        }
        .to_account_metas(None);
        self.send(payer, ix::CollectFee {}.data(), metas)
    }

    fn round_rent(&self) -> u64 {
        self.svm.minimum_balance_for_rent_exemption(8 + Round::INIT_SPACE)
    }
}

#[test]
fn winners_share_pool_after_challenge_window() {
    let mut env = Env::new();
    let id = env.create_round(20);
    let (a, b, c) = (env.user(5), env.user(5), env.user(5));
    env.bet(&a, id, Side::Over, SOL).unwrap();
    env.bet(&b, id, Side::Under, 2 * SOL).unwrap();
    env.bet(&c, id, Side::Over, SOL).unwrap();

    // One stake per wallet per round.
    assert!(env.bet(&a, id, Side::Under, SOL).is_err());
    // Below the minimum stake.
    let d = env.user(5);
    assert!(env.bet(&d, id, Side::Over, 1_000).unwrap_err().contains("BetTooSmall"));

    let round = env.round(id);
    assert_eq!((round.pool_over, round.pool_under, round.bettors), (2 * SOL, 2 * SOL, 3));
    assert_eq!(env.balance(&round_pda(id)), env.round_rent() + 4 * SOL);

    env.set_time(CLOSE);
    assert!(env.bet(&d, id, Side::Over, SOL).unwrap_err().contains("BettingClosed"));

    env.set_time(END - 1);
    assert!(env.settle(id, 25).unwrap_err().contains("WindowNotOver"));
    env.set_time(END);
    let stranger = env.user(1);
    assert!(env.settle_as(&stranger, id, 0).unwrap_err().contains("Unauthorized"));
    env.settle(id, 25).unwrap();
    assert!(env.settle(id, 3).unwrap_err().contains("RoundNotOpen"));

    let round = env.round(id);
    assert_eq!(round.status, RoundStatus::Settled);
    assert_eq!(round.winning_side, Some(Side::Over));
    assert_eq!(round.count, 25);
    assert_eq!(round.evidence_hash, [9; 32]);
    let fee = 4 * SOL * FEE_BPS as u64 / 10_000;
    assert_eq!(round.fee, fee);

    env.set_time(END + CHALLENGE - 1);
    assert!(env.claim(&a, id).unwrap_err().contains("ChallengeWindowActive"));
    assert!(env.collect_fee(&a, id).unwrap_err().contains("ChallengeWindowActive"));

    env.set_time(END + CHALLENGE);
    let share = (4 * SOL - fee) / 2;
    assert_eq!(env.claim(&a, id).unwrap(), share);
    assert_eq!(env.claim(&c, id).unwrap(), share);
    assert_eq!(env.claim(&b, id).unwrap(), 0);
    // Bet accounts are closed: no second claim.
    assert!(env.claim(&a, id).is_err());
    assert!(env.svm.get_account(&bet_pda(&round_pda(id), &a.pubkey())).map_or(true, |acct| acct.lamports == 0));

    let host_before = env.balance(&env.host.pubkey());
    env.collect_fee(&a, id).unwrap();
    let host_cut = fee * HOST_SHARE_BPS as u64 / 10_000;
    assert_eq!(env.balance(&env.treasury.clone()), fee - host_cut);
    assert_eq!(env.balance(&env.host.pubkey()) - host_before, host_cut);
    let camera = env.camera_state();
    assert_eq!((camera.earned, camera.rounds), (host_cut, 1));
    assert!(env.collect_fee(&a, id).unwrap_err().contains("NoFeeToCollect"));
    // Only the rent reserve is left behind.
    assert_eq!(env.balance(&round_pda(id)), env.round_rent());
}

#[test]
fn admin_void_during_challenge_refunds_everyone() {
    let mut env = Env::new();
    let id = env.create_round(10);
    let (a, b) = (env.user(5), env.user(5));
    env.bet(&a, id, Side::Over, SOL).unwrap();
    env.bet(&b, id, Side::Under, 3 * SOL).unwrap();
    env.set_time(END);
    env.settle(id, 50).unwrap();

    let stranger = env.user(1);
    assert!(env.void_as(&stranger, id).unwrap_err().contains("Unauthorized"));
    let admin = env.admin.insecure_clone();
    env.void_as(&admin, id).unwrap();
    let round = env.round(id);
    assert_eq!((round.status, round.fee, round.winning_side), (RoundStatus::Void, 0, None));
    assert!(env.void_as(&admin, id).unwrap_err().contains("CannotVoid"));

    // Refunds are available at once, no challenge wait.
    assert_eq!(env.claim(&a, id).unwrap(), SOL);
    assert_eq!(env.claim(&b, id).unwrap(), 3 * SOL);
    assert!(env.collect_fee(&a, id).unwrap_err().contains("NoFeeToCollect"));
    assert_eq!(env.balance(&round_pda(id)), env.round_rent());
}

#[test]
fn admin_cannot_void_after_challenge_window() {
    let mut env = Env::new();
    let id = env.create_round(10);
    let a = env.user(5);
    env.bet(&a, id, Side::Over, SOL).unwrap();
    env.set_time(END);
    env.settle(id, 50).unwrap();
    env.set_time(END + CHALLENGE);
    let admin = env.admin.insecure_clone();
    assert!(env.void_as(&admin, id).unwrap_err().contains("CannotVoid"));
}

#[test]
fn unsettled_round_expires_and_refunds() {
    let mut env = Env::new();
    let id = env.create_round(10);
    let (a, b) = (env.user(5), env.user(5));
    env.bet(&a, id, Side::Over, 2 * SOL).unwrap();
    env.bet(&b, id, Side::Under, SOL).unwrap();

    env.set_time(END);
    assert!(env.claim(&a, id).unwrap_err().contains("RoundStillOpen"));
    env.set_time(DEADLINE);
    assert!(env.expire(&b, id).unwrap_err().contains("DeadlineNotPassed"));
    env.set_time(DEADLINE + 1);
    assert!(env.settle(id, 5).unwrap_err().contains("SettleDeadlinePassed"));
    env.expire(&b, id).unwrap();
    assert_eq!(env.round(id).status, RoundStatus::Void);
    assert_eq!(env.claim(&a, id).unwrap(), 2 * SOL);
    assert_eq!(env.claim(&b, id).unwrap(), SOL);
}

#[test]
fn nobody_on_winning_side_means_full_refund_and_no_fee() {
    let mut env = Env::new();
    let id = env.create_round(30);
    let (a, b) = (env.user(5), env.user(5));
    env.bet(&a, id, Side::Over, SOL).unwrap();
    env.bet(&b, id, Side::Over, 2 * SOL).unwrap();
    env.set_time(END);
    env.settle(id, 12).unwrap(); // Under wins, but nobody bet Under.
    let round = env.round(id);
    assert_eq!((round.winning_side, round.fee), (Some(Side::Under), 0));
    env.set_time(END + CHALLENGE);
    assert_eq!(env.claim(&a, id).unwrap(), SOL);
    assert_eq!(env.claim(&b, id).unwrap(), 2 * SOL);
}

#[test]
fn line_is_inclusive_for_under() {
    let mut env = Env::new();
    let id = env.create_round(20);
    let (a, b) = (env.user(5), env.user(5));
    env.bet(&a, id, Side::Over, SOL).unwrap();
    env.bet(&b, id, Side::Under, SOL).unwrap();
    env.set_time(END);
    env.settle(id, 20).unwrap();
    assert_eq!(env.round(id).winning_side, Some(Side::Under));
}

#[test]
fn only_oracle_creates_rounds_with_a_valid_schedule() {
    let mut env = Env::new();
    let stranger = env.user(1);
    assert!(env
        .create_round_as(&stranger, 10, CLOSE, END, DEADLINE)
        .unwrap_err()
        .contains("Unauthorized"));
    let oracle = env.oracle.insecure_clone();
    for (close, end, deadline) in [(T0, END, DEADLINE), (END, END, DEADLINE), (CLOSE, END, END)] {
        assert!(env
            .create_round_as(&oracle, 10, close, end, deadline)
            .unwrap_err()
            .contains("InvalidSchedule"));
    }
    assert_eq!(env.create_round(10), 0);
    assert_eq!(env.create_round(10), 1);
}

#[test]
fn bet_account_holds_round_and_owner() {
    let mut env = Env::new();
    let id = env.create_round(10);
    let a = env.user(5);
    env.bet(&a, id, Side::Under, SOL).unwrap();
    let account = env.svm.get_account(&bet_pda(&round_pda(id), &a.pubkey())).unwrap();
    let bet = Bet::try_deserialize(&mut account.data.as_slice()).unwrap();
    assert_eq!((bet.owner, bet.round, bet.side, bet.amount), (a.pubkey(), round_pda(id), Side::Under, SOL));
}

#[test]
fn host_cannot_bet_on_own_camera() {
    let mut env = Env::new();
    let id = env.create_round(10);
    let host = env.host.insecure_clone();
    assert!(env.bet(&host, id, Side::Over, SOL).unwrap_err().contains("HostCannotBet"));
}

#[test]
fn only_approved_cameras_run_rounds() {
    let mut env = Env::new();
    let other_host = env.user(2);
    env.register_camera(&other_host, "nyc-5th-ave", *b"US").unwrap();
    let pending = camera_pda(&other_host.pubkey(), "nyc-5th-ave");
    let oracle = env.oracle.insecure_clone();
    assert!(env
        .create_round_on(&oracle, pending, 10, CLOSE, END, DEADLINE)
        .unwrap_err()
        .contains("CameraNotApproved"));

    // Only the admin approves; suspended cameras stop running rounds.
    assert!(env.set_camera_status(&other_host, pending, CameraStatus::Approved).unwrap_err().contains("Unauthorized"));
    let admin = env.admin.insecure_clone();
    env.set_camera_status(&admin, pending, CameraStatus::Approved).unwrap();
    assert_eq!(env.create_round_on(&oracle, pending, 10, CLOSE, END, DEADLINE).unwrap(), 0);
    env.set_camera_status(&admin, pending, CameraStatus::Suspended).unwrap();
    assert!(env
        .create_round_on(&oracle, pending, 10, CLOSE, END, DEADLINE)
        .unwrap_err()
        .contains("CameraNotApproved"));
}

#[test]
fn camera_registration_is_validated() {
    let mut env = Env::new();
    let host = env.user(2);
    assert!(env.register_camera(&host, "bad-country", *b"tr").unwrap_err().contains("InvalidCountry"));
    assert!(env.register_camera(&host, "", *b"TR").is_err());
    env.register_camera(&host, "istanbul-bridge", *b"TR").unwrap();
    let account = env.svm.get_account(&camera_pda(&host.pubkey(), "istanbul-bridge")).unwrap();
    let camera = Camera::try_deserialize(&mut account.data.as_slice()).unwrap();
    assert_eq!((camera.host, camera.country, camera.status), (host.pubkey(), *b"TR", CameraStatus::Pending));
}

#[test]
fn range_outcome_shares_three_pools() {
    let mut env = Env::new();
    let id = env.create_range_round(10, 12).unwrap();
    let (u, r, o, r2) = (env.user(5), env.user(5), env.user(5), env.user(5));
    env.bet(&u, id, Side::Under, SOL).unwrap();
    env.bet(&r, id, Side::Range, SOL).unwrap();
    env.bet(&o, id, Side::Over, 2 * SOL).unwrap();
    env.bet(&r2, id, Side::Range, SOL).unwrap();
    let round = env.round(id);
    assert_eq!((round.pool_under, round.pool_range, round.pool_over, round.range_lo, round.range_hi), (SOL, 2 * SOL, 2 * SOL, 10, 12));

    env.set_time(END);
    env.settle(id, 11).unwrap();
    let round = env.round(id);
    assert_eq!(round.winning_side, Some(Side::Range));
    let fee = 5 * SOL * FEE_BPS as u64 / 10_000;
    assert_eq!(round.fee, fee);

    env.set_time(END + CHALLENGE);
    let share = (5 * SOL - fee) / 2;
    assert_eq!(env.claim(&r, id).unwrap(), share);
    assert_eq!(env.claim(&r2, id).unwrap(), share);
    assert_eq!(env.claim(&u, id).unwrap(), 0);
    assert_eq!(env.claim(&o, id).unwrap(), 0);
}

#[test]
fn range_boundaries_are_inclusive() {
    let mut env = Env::new();
    for (count, expected) in [(9, Side::Under), (10, Side::Range), (12, Side::Range), (13, Side::Over)] {
        env.set_time(T0);
        let id = env.create_range_round(10, 12).unwrap();
        env.set_time(END);
        env.settle(id, count).unwrap();
        assert_eq!(env.round(id).winning_side, Some(expected), "count {count}");
    }
}

#[test]
fn inverted_range_is_rejected() {
    let mut env = Env::new();
    assert!(env.create_range_round(12, 10).unwrap_err().contains("InvalidRange"));
}

#[test]
fn anyone_can_pay_a_winner_out_to_the_owner_only() {
    let mut env = Env::new();
    let id = env.create_round(20);
    let (a, b) = (env.user(5), env.user(5));
    env.bet(&a, id, Side::Over, SOL).unwrap();
    env.bet(&b, id, Side::Under, SOL).unwrap();
    env.set_time(END);
    env.settle(id, 25).unwrap();
    let cranker = env.user(1);
    // Not before the challenge window ends.
    assert!(env.payout(&cranker, &a.pubkey(), id).unwrap_err().contains("ChallengeWindowActive"));
    env.set_time(END + CHALLENGE + 1);
    // Fee collection first must not starve the winner.
    let anyone = env.user(1);
    env.collect_fee(&anyone, id).unwrap();
    // The winner receives the pool minus the fee, plus the Bet rent, without signing anything.
    let gained = env.payout(&cranker, &a.pubkey(), id).unwrap();
    assert!(gained > 2 * SOL - 2 * SOL * FEE_BPS as u64 / 10_000);
    // A second payout or a claim on the closed bet fails.
    assert!(env.payout(&cranker, &a.pubkey(), id).is_err());
    assert!(env.claim(&a, id).is_err());
    // The loser's bet closes with zero payout (rent returned).
    let lost = env.payout(&cranker, &b.pubkey(), id).unwrap();
    assert!(lost < SOL / 100);
}

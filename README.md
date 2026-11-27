# Crossline

Crossline is a Solana devnet demo where players stake test SOL on whether the vehicle count in a traffic-camera clip will exceed a posted line.

- [Live app](https://hsankc.github.io/traffic-bet/)
- [Program on Solana Explorer (devnet)](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet)
- Program ID `DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D`
- Devnet deployment: **deployed**. Program `DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D`, upgrade authority is the operator wallet `BuiNfCgpr2LH4qhxGomdaEW5FYpPFUJhYdstkeWUfbb1`, ProgramData `3fHvQSSB9apgKsm5occf5qATYH318ZX6J6JPAYdXnWfH`, last deployed in slot 527003432. [Program](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet) · [ProgramData](https://explorer.solana.com/address/3fHvQSSB9apgKsm5occf5qATYH318ZX6J6JPAYdXnWfH?cluster=devnet) · [Config account](https://explorer.solana.com/address/HPciMxxfksY56GKFxXRa1aWrVmv8SiL2MzU73RhQeSF6?cluster=devnet)
- Live data: real London traffic cameras (TfL JamCams), rounds run by `npm -w oracle run live`. Powered by TfL Open Data.

## How a round works

1. The oracle selects an approved camera and opens a round with the count threshold, the clip's SHA-256 hash, and the schedule. The plan calls for random selection. The current demo loop rotates through the clip catalog in order.
2. Players have a default 45-second betting window. Over wins when the final count exceeds the line. Under wins when the count is at or below it. The program holds the stakes in the round account.
3. The app starts playing the clip when betting closes. The on-screen counter advances as vehicle tracks in the published evidence cross the line drawn on the video.
4. After the counting window ends, the oracle submits the final count and the evidence file's SHA-256 hash. The program determines the winning side. The demo loop sets the settlement deadline 300 seconds after counting ends.
5. A 30-second challenge window is the demo default. During this window, the admin can void a disputed result. Players can then claim a full stake refund.
6. After the challenge window, winners claim their shares. Anyone can trigger fee distribution to the camera host and treasury.
7. If the oracle misses the settlement deadline, anyone can expire the open round. Each player can then claim their stake back.

```mermaid
sequenceDiagram
    participant O as Oracle
    participant P as Program
    participant U as Player
    participant H as Host
    participant A as Admin

    H->>P: Register camera
    A->>P: Approve camera
    O->>P: Open round with clip hash, line, and schedule
    U->>P: Place Over or Under bet during the 45-second window
    Note over O,U: Betting closes and the app plays the clip with the count overlay
    alt Oracle settles by the deadline
        O->>P: Submit count and evidence hash after the counting window
        alt Admin voids during the challenge window
            A->>P: Void disputed round
            U->>P: Claim full stake refund
        else Challenge window closes
            U->>P: Claim payout if eligible
            U->>P: Trigger fee collection if a fee is due
            P->>H: Pay the host share
            Note right of P: Program pays the remaining fee to the configured treasury
        end
    else Settlement deadline passes while round is open
        U->>P: Expire the round
        U->>P: Claim full stake refund
    end
```

## Why Solana

- Short slots and fast confirmation make a round with a 45-second betting window practical. A bet must reach the program before its on-chain cutoff. [Solana transaction confirmation](https://solana.com/developers/docs/core/transactions/confirmation)
- A base fee of 5,000 lamports per signature (`0.000005 SOL`, typically a fraction of a cent) makes a `0.001 SOL` minimum stake practical. The wallet also covers any priority fee and funds the Bet account's refundable rent reserve. The network fee is separate from the round fee. [Solana fees](https://solana.com/docs/core/fees)
- Stakes sit in a program-owned account without a wallet custodian. The program computes payouts and releases escrow under its instruction rules.
- Program-derived addresses (PDAs) let anyone locate cameras, rounds, and bets using the public seeds below. A claim closes the Bet account, with the original bet and claim recorded in transaction history. Anyone can build a separate client against the same program and public accounts.

An off-chain implementation would let the operator maintain the balance ledger and calculate and honor payouts. Crossline puts those responsibilities in the program and keeps video processing off-chain, where the oracle supplies the count.

## Roles and incentives

| Role        | Responsibility                                                            | Earnings                                                                                                |
| ----------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Player      | Stakes test SOL on Over or Under and claims any payout or refund.         | Winners receive a stake-weighted share of the pool after fees.                                          |
| Camera host | Registers a camera for admin approval.                                    | Receives 50% of the round fee under the demo configuration specified in the plan and used in the tests. |
| Oracle      | Opens rounds and submits the count and evidence hash.                     | The oracle role receives no fee share.                                                                  |
| Admin       | Manages configuration, approves or suspends cameras, and can void rounds. | The configured treasury receives the remaining 50% under the demo split.                                |

The demo round fee is 2% of the total stake when both sides have stakes. The program makes the rate and split configurable. The current setup script uses the same operator wallet for admin, oracle, and treasury.

## On-chain program

### Accounts

Seeds below use raw public-key bytes, UTF-8 name bytes, and an eight-byte little-endian round ID (`u64_le`).

| Account  | PDA seeds                      | Key fields                                                                                                                                                                                                                                       |
| -------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Config` | `["config"]`                   | Admin, oracle, treasury, `fee_bps`, `host_share_bps`, `challenge_secs`, `round_count`.                                                                                                                                                           |
| `Camera` | `["camera", host, name_bytes]` | Host, name, country code, status (`Pending`, `Approved`, `Suspended`), rounds opened, lamports earned, registration time.                                                                                                                        |
| `Round`  | `["round", u64_le(id)]`        | ID, camera, host, clip hash, line, creation time and deadlines, status (`Open`, `Settled`, `Void`), count, evidence hash, winning side, both pools, fee and collection flag, settlement time, bettor count. Holds stakes above its rent reserve. |
| `Bet`    | `["bet", round, owner]`        | Round, owner, side, amount in lamports, placement time. One account per wallet per round.                                                                                                                                                        |

### Instructions

| Instruction         | Who can call                          | What the program checks                                                                                                                                                              |
| ------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `init_config`       | First successful signer becomes admin | Initializes the singleton Config PDA. Fee is at most 10%, host share at most 100%, and challenge duration 0–86,400 seconds.                                                          |
| `update_config`     | Configured admin                      | Admin signature and the same rate and duration bounds. Updates oracle, treasury, and fee and challenge settings.                                                                     |
| `register_camera`   | Host wallet                           | Name is 1–32 UTF-8 bytes and country is exactly two uppercase ASCII letters. A new camera starts as `Pending`.                                                                       |
| `set_camera_status` | Configured admin                      | Admin signature and a program-owned `Camera` account. Sets its status.                                                                                                               |
| `create_round`      | Configured oracle                     | Camera is approved. The schedule satisfies `now < bets_close_at < window_end_at < settle_deadline`. Uses the next round ID.                                                          |
| `place_bet`         | Player wallet                         | Round is open, betting cutoff is still ahead, stake is at least 1,000,000 lamports, Bet PDA is new, and the signer differs from the round's host.                                    |
| `settle_round`      | Configured oracle                     | Round is open and `window_end_at <= now <= settle_deadline`. Derives the winning side and fee from the submitted count and state.                                                    |
| `void_round`        | Configured admin                      | Round is open or settled with the challenge window still active. Clears the winning side and fee.                                                                                    |
| `expire_round`      | Anyone                                | Round is open and `now > settle_deadline`. Marks the round void.                                                                                                                     |
| `claim`             | Bet owner                             | Bet belongs to the signer and the specified round. The round is void or its settlement challenge window has ended. Closes the Bet account and returns its rent reserve to the owner. |
| `collect_fee`       | Anyone                                | Round is settled, its challenge window has ended, and a positive fee is still uncollected. Camera, host, and treasury match the recorded or configured addresses.                    |

### Payouts

The program uses integer lamports and rounds divisions down. `total_pool` is the sum of both sides and `winning_pool` is the amount staked on the winning side.

```text
fee = floor(total_pool * fee_bps / 10,000) if both sides have stakes, else 0
winning payout = floor(stake * (total_pool - fee) / winning_pool)
host share = floor(fee * host_share_bps / 10,000)
treasury share = fee - host share
```

Void rounds and settled rounds with an empty winning pool refund all stakes. A losing bet pays zero when the winning pool is nonempty. If all bets are on the winning side, winners receive their stakes back with zero round fee. Refunds and payouts are claimed individually.

With **2 SOL on Over** and **2 SOL on Under**, a count of **25** beats the line of **20**. A 2% fee on the 4 SOL pool is **0.08 SOL**. Each 1 SOL Over bet receives `1 / 2 * (4 - 0.08)` = **1.96 SOL**, including its original stake. A 50/50 fee split sends **0.04 SOL** each to the host and treasury.

### Events

| Event                 | Data                                                                  |
| --------------------- | --------------------------------------------------------------------- |
| `CameraRegistered`    | Camera, host, name, country.                                          |
| `CameraStatusChanged` | Camera and new status.                                                |
| `RoundCreated`        | Round ID, camera, clip hash, line, betting cutoff, counting end time. |
| `BetPlaced`           | Round ID, owner, side, amount.                                        |
| `RoundSettled`        | Round ID, count, winning side, evidence hash, fee.                    |
| `RoundVoided`         | Round ID. Emitted on admin void or expiry.                            |
| `Claimed`             | Round ID, owner, amount paid from escrow.                             |
| `FeeCollected`        | Round ID, host amount, treasury amount.                               |

### Error codes

These are the custom Anchor codes for the current Rust source. The checked-in IDL predates the camera changes and uses a different code for `MathOverflow`.

| Code | Error                    | Code | Error                   |
| ---- | ------------------------ | ---- | ----------------------- |
| 6000 | `Unauthorized`           | 6010 | `DeadlineNotPassed`     |
| 6001 | `FeeTooHigh`             | 6011 | `CannotVoid`            |
| 6002 | `InvalidChallengeWindow` | 6012 | `ChallengeWindowActive` |
| 6003 | `InvalidCamera`          | 6013 | `RoundStillOpen`        |
| 6004 | `InvalidSchedule`        | 6014 | `NoFeeToCollect`        |
| 6005 | `RoundNotOpen`           | 6015 | `InvalidCountry`        |
| 6006 | `BettingClosed`          | 6016 | `CameraNotApproved`     |
| 6007 | `BetTooSmall`            | 6017 | `HostCannotBet`         |
| 6008 | `WindowNotOver`          | 6018 | `HostShareTooHigh`      |
| 6009 | `SettleDeadlinePassed`   | 6019 | `MathOverflow`          |

## Trust model and fair play

- **Oracle authority.** The configured oracle chooses an approved camera, clip, line, and schedule, and supplies the count and evidence hash. Once the round opens, those opening terms are fixed. The program enforces settlement timing and derives the winner and payout from the submitted count. The oracle has no instruction to withdraw player stakes or redirect claims.
- **Clip commitment and evidence.** The clip hash is recorded before the first bet. The evidence hash commits to the exact JSON bytes at settlement. The browser recomputes the count from the published boxes and compares both file hashes and the recount with the round data. A match establishes consistency with the commitment. Whether the boxes accurately track traffic requires inspecting the replay or independently running a detector. The bundled demo clips and evidence are public assets, so someone can inspect them before betting closes.
- **Challenge and expiry.** The admin can void an open round or a settled round during the configured challenge window. Disputes rely on admin review. If the oracle fails to settle in time, anyone can expire the round and each player can claim a full stake refund. The program uses the fee rate at settlement and the current configuration for the challenge duration, treasury, and host split when those settings are used.
- **Host restriction.** The program blocks the registered camera host's wallet from betting on its own camera. The restriction applies to that public key. Someone controlling an unrelated wallet can still use it to bet.
- **Planned geofence.** The design hides cameras in the viewer's inferred country using only the browser time zone, without IP lookups. It is a soft, client-side display filter. Time zones can be ambiguous or changed, and other clients can still access the public accounts. The filter is pending in this checkout.
- **Camera rotation.** Random selection among approved cameras is planned. The current oracle uses `round ID % catalog size`, which yields a predictable rotation.

**Roadmap.** Host bonds and slashing, multiple independent counters, live streams, and attested counting using trusted execution environments (TEEs) or zero-knowledge proofs (ZK).

## Vehicle counting

1. `ffmpeg-static` decodes the clip into RGB frames at 10 samples per second. The detector uses the region of interest in `app/public/clips/clips.json`.
2. The default `motion` detector uses background subtraction and groups nearby changed pixels into bounding boxes. The optional `coco` detector uses TensorFlow.js COCO-SSD to find vehicle classes and downloads model weights at runtime.
3. The shared tracker in `client/src/counting.ts` matches box centers to tracks by nearest distance, breaking ties by track ID and then box index. By default, the maximum step is 8% of the frame diagonal and a track can survive three missed samples.
4. A track adds one crossing when its center moves across the line in either direction. Each track can add at most one crossing.

Evidence is a version `1` JSON object at `app/public/evidence/<clipId>.json`.

| Key                                  | Meaning                                                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `version`, `clipId`, `clipSha256`    | Schema version, catalog ID, SHA-256 of the clip bytes.                                                                                                 |
| `detector`, `sampleFps`, `frameSize` | Detector name, sampling rate, `[width, height]` in pixels.                                                                                             |
| `params`                             | `axis` (`y` for a horizontal line, `x` for a vertical line), normalized line `pos`, `maxStep`, `maxMissed`.                                            |
| `frames`                             | Items with `t` in seconds from the start of the clip and `boxes` as `[x, y, width, height, score]` in source-video coordinates, with a unitless score. |
| `crossings`, `count`                 | Crossing records `{ t, trackId, x, y }` and the resulting count.                                                                                       |

To check a settled round, select it in **Rounds** to open **Round proof**. Compare the computed and on-chain clip SHA-256, evidence SHA-256, and vehicle count. Use the overlay to check whether the detections and crossings follow the vehicles in the clip. The Proof page links to the round account on Solana Explorer.

To reproduce the bundled motion count, preserve a copy of the original evidence first. The CLI overwrites the corresponding JSON in `app/public/evidence/` and prints the count plus both SHA-256 hashes. Use the detector recorded in the original evidence for your comparison.

```sh
npm -w oracle run count -- highway-a --detector motion
npm -w oracle run count -- street-b --detector motion
```

## Repository layout

```text
.
├── .github/workflows/        GitHub Pages build and deployment workflow
├── app/                     Vite and React web client
│   ├── public/clips/        Demo footage and the clip catalog
│   ├── public/evidence/     Published counting evidence
│   └── src/                 App routes, wallet integration, and replay
├── client/                  @traffic-bet/client workspace and Codama entry point
│   ├── gen/                 Generated @solana/kit accounts and instructions
│   └── src/                 Client exports and shared counting logic
├── collab/                  Project plan, task queue, and handoff notes
│   └── tasks/               Individual task specs
├── idl/                     Checked-in Anchor IDL used by Codama
├── oracle/                  Operator workspace
│   └── src/                 Setup, round loop, demo bots, and detection CLI
└── programs/traffic_bet/    Anchor program crate
    ├── src/                 Account state, errors, and instruction handlers
    └── tests/               LiteSVM round-flow tests
```

## Run it locally

Use Rust **1.89.0** via `rust-toolchain.toml`, Solana CLI **4.3.x**, Anchor CLI **1.2.2**, and Node.js **24** with npm. On Windows, use a short checkout path because long paths can break the MSVC linker. If PowerShell blocks `npm.ps1`, use `npm.cmd` in the commands below. The counting CLI uses the ffmpeg binary from `ffmpeg-static`.

From the repository root:

```sh
anchor build
cargo test -p traffic_bet
npm install
npm run client:gen
npm run dev
```

The 11 LiteSVM tests load `target/deploy/traffic_bet.so` built by Anchor. `client:gen` reads `idl/traffic_bet.json`, so generation uses whichever interface is checked in there. Open the Vite URL with the `/traffic-bet/` base path. Append `?mock=1` to the base URL to browse sample rounds with wallet actions disabled. The GitHub Pages workflow uses Node 24, builds with `npm -w app run build`, and publishes `app/dist`.

### Devnet operator workflow

The program is deployed to devnet (see the top of this file). `scripts/deploy-devnet.sh` uploads the binary through a resumable buffer, because the public devnet RPC rate-limits large uploads (HTTP 429); it needs the program keypair under `target/deploy/` and about 2.2 SOL. Keypairs stay in the ignored `keys/` and `target/` folders.

After a deploy, set up the config and the cameras once (idempotent), then run the oracle. The oracle defaults to devnet and signs with `KEYPAIR` or the user's `.config/solana/id.json`. Demo bots use the operator's test SOL for funding and store their keys in the ignored `keys/bots/` directory.

```sh
CLUSTER=devnet npm -w oracle run setup   # config + 4 demo cameras + 6 live TfL cameras, each with its own host wallet
CLUSTER=devnet npm -w oracle run live    # live mode: rounds on the next clip of real TfL cameras
CLUSTER=devnet npm -w oracle start       # replay mode: rounds on the bundled demo clips
CLUSTER=devnet npm -w oracle run bots    # optional demo bettors
```

The counting command also works independently of deployment. Replace `<clip>` with a catalog ID such as `highway-a` or `street-b`.

```sh
npm -w oracle run count -- <clip>
```

### Live mode

Live mode runs rounds on real, continuously updated public cameras: the 889 TfL JamCams in London publish a fresh ~10 second clip about every five minutes. Six of them are registered as cameras (`app/public/live/cameras.json`, country `GB`).

1. **Open.** For a camera the oracle opens a round whose `clip_hash` is `sha256("tfl:<camera id>:<bets close, unix seconds>")`, a commitment to the source and the cut-off. The line is the rounded median of the camera's last counts (`oracle/src/stats.ts`). Bets stay open until shortly before the camera's next clip is due.
2. **Wait.** After bets close the oracle polls the camera's clip with `HEAD` until its `Last-Modified` is newer than the cut-off by a safety margin. Nobody, including the oracle, has seen that clip when bets close.
3. **Count and archive.** The oracle downloads the clip, counts vehicles with YOLOX, and pushes the clip, the evidence file (every box, plus the TfL `Last-Modified`, ETag and clip SHA-256) and the camera's stats to the public `evidence` branch of this repository. The web app reads them from `raw.githubusercontent.com`.
4. **Settle.** The oracle writes the count and the evidence file's SHA-256 on-chain. If no new clip arrives before the settle deadline, anyone can call `expire_round` and everyone is refunded; the oracle sweeps expired rounds itself.

The **Live** page lists every open round, any camera, so a bet can be placed at any time. While a round is open the feed is the camera's latest clip on repeat; after settlement it is the counted clip with the detector's boxes. The stats panel shows the last counts, average, median and the Over hit rate. Every proof page re-computes the source commitment, the clip hash, the evidence hash and the count in the browser.

What this does and does not prove: the commitment fixes which camera and which cut-off a round used; the `Last-Modified` in the evidence shows the counted clip was published after bets closed (checked against TfL's own header, not signed by TfL); the count is derived from the published boxes by deterministic code, but whether the boxes match the video is checked by eye. A single oracle still decides; the challenge window and the admin void are the safety net.

The 889 cameras are open data; this demo registers six. Data: [TfL Open Data](https://tfl.gov.uk/info-for/open-data-users/), "Powered by TfL Open Data". The archive keeps only the last 20 rounds per camera.

## Using the app

Set a Wallet Standard wallet that supports Solana version 0 transactions to devnet and select it in **Live**. For test SOL, request an airdrop for your public wallet address on the [Solana Devnet Faucet](https://faucet.solana.com/).

| View              | What to do                                                                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Live**          | Pick any open round on the board, check the line, countdown, pools and the camera's recent counts. Select Over or Under, enter a test SOL stake, and confirm in your wallet while betting is open. After settlement the counted clip replays with the boxes. |
| **Cameras**       | Planned directory of approved cameras with country codes and the time-zone filter.                                                                                                       |
| **My bets**       | Review the connected wallet's bets and claim eligible payouts or refunds.                                                                                                                |
| **Proof**         | Open a round from **Rounds** to replay its clip and compare the evidence, hashes, and count.                                                                                             |
| **Host a camera** | Planned UI for registering a camera and viewing its approval status and earnings. The Rust program exposes camera registration and admin approval.                                       |

## Built during the hackathon

All project code in this repository was written during the Dev3pack Solana hackathon, 27–29 November 2026, with no pre-existing project code. The build uses Anchor, `@solana/kit`, Codama, and LiteSVM. AI coding agents Claude (lead) and Codex (builder) wrote the code.

## Credits and disclaimer

Demo clips are available under the [Pexels license](https://www.pexels.com/license/). Live-mode clips and camera names come from [TfL Open Data](https://tfl.gov.uk/info-for/open-data-users/) (Open Government Licence): Powered by TfL Open Data.

- `highway-a` — Pexels video 33763771 (free license)
- `street-b` — Pexels video 12294370 (free license)
- `nyc-d` — Pexels video 31936642 (free license)
- `istanbul-e` — Pexels video 35723393 (free license)

Crossline is a **DEMO** for Solana devnet and uses test SOL only. Crossline does not operate a gambling service or offer real-money wagering, which is regulated.

Project code is licensed under the [MIT License](LICENSE).

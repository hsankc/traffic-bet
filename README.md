<p align="center">
  <img src="docs/images/banner.png" alt="Crossline: how many vehicles cross the line? Bet on it live." width="100%">
</p>

<h3 align="center">Bet on the world's traffic. Watch the count.</h3>

<p align="center">
  <img src="https://img.shields.io/badge/Solana-devnet-9945FF?logo=solana&logoColor=white" alt="Solana devnet">
  <img src="https://img.shields.io/badge/Anchor-1.2.2-1f6feb" alt="Anchor 1.2.2">
  <img src="https://img.shields.io/badge/Rust-1.89-orange?logo=rust" alt="Rust 1.89">
  <img src="https://img.shields.io/badge/LiteSVM-15_tests-2ea44f" alt="15 LiteSVM tests">
  <img src="https://img.shields.io/badge/vision-YOLOX--tiny_%C2%B7_ONNX-e5b75f" alt="YOLOX-tiny on ONNX Runtime">
  <img src="https://img.shields.io/badge/React-Vite-61DAFB?logo=react&logoColor=black" alt="React and Vite">
  <img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT license">
  <img src="https://img.shields.io/badge/DEMO-test_SOL_only-red" alt="Demo, test SOL only">
</p>

<p align="center">
  <b><a href="https://hsankc.github.io/traffic-bet/">▶ Play now</a></b> ·
  <a href="#how-a-round-works">How it works</a> ·
  <a href="#the-smart-contract">Smart contract</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="README.tr.md">Türkçe</a>
</p>

---

**Crossline** is a live prediction game on Solana. A real public traffic camera shows a road with a gold line across it. You guess how many vehicles will cross that line in the next 30 seconds: **Under**, **Range** or **Over**. Your stake goes into an escrow owned by the program, a computer-vision oracle counts the cars, the count and a hash of its evidence go on-chain, and the program pays the winners straight to their wallets. Nobody holds the money except the program, and anyone can re-check every count.

> **DEMO.** Runs on Solana devnet with test SOL only. It is not a gambling service and takes no real money.

<table>
<tr>
<td width="62%" valign="top">

### At a glance

- **18 live public cameras** in 2 countries: Louisiana interstates (US) and city intersections in Yogyakarta (Indonesia).
- **A new round about every 80 seconds**: 45 s of betting, 30 s of counting, then settlement on-chain.
- **Computer vision in real time**: YOLOX-tiny on ONNX Runtime, 8 frames a second, one count per vehicle at the gold line.
- **Every round is provable**: the evidence hash is on-chain, the boxes are public, and your browser recounts them.
- **Automatic payouts**: after a 30 s challenge window the program sends winnings to each winner's wallet.
- **Camera hosts earn 20% of the round fee.**

</td>
<td width="38%" align="center" valign="top">

<img src="docs/images/qr.png" alt="QR code to hsankc.github.io/traffic-bet" width="210"><br>
<b>Scan to play</b><br>
<a href="https://hsankc.github.io/traffic-bet/">hsankc.github.io/traffic-bet</a>

</td>
</tr>
</table>

<p align="center">
  <img src="docs/images/counting.gif" alt="YOLOX boxes on a recorded replay; the counter goes up as each vehicle crosses the gold line" width="720"><br>
  <sub>Vehicle detection and counting on a recorded replay clip (Pexels, free licence). Live rounds use the same pipeline on live cameras.</sub>
</p>

## Contents

- [Links](#links)
- [Screens](#screens)
- [How a round works](#how-a-round-works)
- [Architecture](#architecture)
- [The smart contract](#the-smart-contract)
- [Why Solana](#why-solana)
- [Business model](#business-model)
- [Trust model and fair play](#trust-model-and-fair-play)
- [Vehicle counting](#vehicle-counting)
- [Tech stack](#tech-stack)
- [Roadmap](#roadmap)
- [Run it locally](#run-it-locally)
- [Operating it on devnet](#operating-it-on-devnet)
- [Built during the hackathon](#built-during-the-hackathon)
- [Credits and disclaimer](#credits-and-disclaimer)

## Links

| What | Where |
| --- | --- |
| Live app | [hsankc.github.io/traffic-bet](https://hsankc.github.io/traffic-bet/) |
| Anchor program (devnet) | [`DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D`](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet) |
| Program data | [`3fHvQSSB9apgKsm5occf5qATYH318ZX6J6JPAYdXnWfH`](https://explorer.solana.com/address/3fHvQSSB9apgKsm5occf5qATYH318ZX6J6JPAYdXnWfH?cluster=devnet) |
| Config account | [`HPciMxxfksY56GKFxXRa1aWrVmv8SiL2MzU73RhQeSF6`](https://explorer.solana.com/address/HPciMxxfksY56GKFxXRa1aWrVmv8SiL2MzU73RhQeSF6?cluster=devnet) |
| Operator / upgrade authority | [`BuiNfCgpr2LH4qhxGomdaEW5FYpPFUJhYdstkeWUfbb1`](https://explorer.solana.com/address/BuiNfCgpr2LH4qhxGomdaEW5FYpPFUJhYdstkeWUfbb1?cluster=devnet) |
| Program source | [`programs/traffic_bet/src`](programs/traffic_bet/src) · tests in [`tests/flow.rs`](programs/traffic_bet/tests/flow.rs) |
| IDL | [`idl/traffic_bet.json`](idl/traffic_bet.json) |
| Round evidence | [`evidence` branch](https://github.com/hsankc/traffic-bet/tree/evidence), one JSON file per live round in `live/` |
| Example round proof | [Round #1360](https://hsankc.github.io/traffic-bet/#/rounds/1360) |
| Team | Hasan Kaşıkcı (solo) |

## Screens

| Live round and bet panel | Recorded replay with the vision overlay |
| --- | --- |
| ![Live Yogyakarta camera with the gold line, Under / Range / Over cards and a connected wallet](docs/images/shot-live.jpg) | ![New York replay with YOLOX boxes and the vehicle counter](docs/images/shot-replay.jpg) |
| **Round history** | **Round proof** |
| ![Rounds list with camera, range, count, outcome and pool](docs/images/shot-history.jpg) | ![Round proof with the commitment, evidence hash and recount all matching](docs/images/shot-proof.jpg) |
| **The program on Solana Explorer** | **Leaderboard** |
| ![Program account and transaction history on Solana Explorer](docs/images/shot-explorer.jpg) | ![Leaderboard of wallets by net winnings, demo bots labelled](docs/images/shot-leaderboard.jpg) |

<details>
<summary><b>More screens</b>: landing page, cameras, phone</summary>

![Landing page: live round card, cameras, countries, round length and fee](docs/images/shot-landing.jpg)

| Cameras | Live game on a phone |
| --- | --- |
| ![Cameras with city, local time, rounds and host earnings](docs/images/cameras.png) | <img src="docs/images/live-mobile.png" alt="Live game on a phone" width="260"> |

</details>

*Screenshots of the deployed site on devnet. Camera video: Louisiana DOTD (511LA) and Pemerintah Kota Yogyakarta.*

## How a round works

1. **Open (45 s of betting).** The oracle picks a random approved camera (never the same twice in a row) and opens a round with a count **range** `lo–hi` (the median of that camera's recent counts, ±1) and a commitment `sha256("stream:<camera id>:<bets close, unix seconds>")`.
2. **Bet.** Under wins if the final count is `< lo`, Range if `lo ≤ count ≤ hi`, Over if `count > hi`. Stakes (minimum 0.001 SOL) sit in the round account. One bet per wallet per round. The camera host cannot bet on its own camera.
3. **Count (30 s).** The oracle reads the live HLS stream, runs YOLOX-tiny on 8 frames a second and counts each vehicle whose track crosses the gold line. The site shows the count as it happens.
4. **Settle.** The oracle writes the count and the SHA-256 of the evidence file (every detection of the window) on-chain. The program derives the winning side and the fee.
5. **Challenge window (30 s).** The admin can void a disputed round and everyone is refunded. When the window closes, the oracle calls the permissionless `payout` instruction and winners are paid automatically.
6. **Safety nets.** A window with an unusable capture is voided right away. If the oracle misses the settle deadline, anyone can expire the round and every bettor gets a full refund.

```mermaid
sequenceDiagram
    participant O as Oracle
    participant P as Program
    participant U as Player
    participant H as Host
    participant A as Admin

    H->>P: register_camera
    A->>P: set_camera_status(Approved)
    O->>P: create_round(commitment, range lo-hi, schedule)
    U->>P: place_bet(Under | Range | Over) while bets are open
    Note over O,U: 30 s window: stream decoded, YOLOX boxes, line crossings, live count
    alt Oracle settles by the deadline
        O->>P: settle_round(count, evidence hash)
        alt Admin voids during the challenge window
            A->>P: void_round
            O->>P: payout (full refunds)
        else Challenge window closes
            O->>P: payout (winnings to bet.owner)
            O->>P: collect_fee (host share + treasury)
        end
    else Deadline passes or capture unusable
        U->>P: expire_round / admin void_round
        O->>P: payout (full refunds)
    end
```

The round account only ever moves through three states:

```mermaid
stateDiagram-v2
    [*] --> Open: create_round
    Open --> Open: place_bet before bets_close_at
    Open --> Settled: settle_round(count, evidence hash)
    Open --> Void: void_round (admin) or expire_round (anyone, after the deadline)
    Settled --> Void: void_round during the challenge window
    Settled --> [*]: payout to winners, collect_fee
    Void --> [*]: payout refunds every stake
```

## Architecture

<p align="center">
  <img src="docs/images/pipeline.gif" alt="Animated pipeline: camera, oracle, vision, count, Solana" width="880">
</p>

```mermaid
flowchart LR
    subgraph oracle["Oracle (TypeScript, operator machine)"]
        CAM["Public traffic camera<br/>HLS stream"] --> FF["ffmpeg<br/>decode at 8 fps"]
        FF --> YX["YOLOX-tiny<br/>ONNX Runtime"]
        YX --> TR["Tracker<br/>gold-line crossings"]
        TR --> EV["Evidence JSON<br/>SHA-256"]
    end
    subgraph chain["Solana devnet"]
        PRG["Anchor program<br/>traffic_bet"] --- PDA[("Config · Camera<br/>Round · Bet PDAs")]
    end
    TR -- "live count (SSE)" --> APP
    EV -- "archived" --> GH[("GitHub<br/>evidence branch")]
    EV -- "settle_round(count, hash)" --> PRG
    APP["Web app<br/>React + @solana/kit"] -- "place_bet" --> PRG
    GH -- "browser recount" --> APP
    PRG -- "payout" --> W["Winners' wallets"]
```

| Part | What it does | Where |
| --- | --- | --- |
| **Anchor program** | Holds every stake in escrow, enforces the timing, derives the winner, splits the fee and pays out. | [`programs/traffic_bet`](programs/traffic_bet) |
| **Oracle** | Opens rounds, decodes the camera stream, detects and counts vehicles, publishes evidence, settles, triggers payouts. | [`oracle/src/live-video.ts`](oracle/src/live-video.ts) |
| **Shared counter** | One tracker used by the oracle and by the browser, so a recount gives the same number. | [`client/src/counting.ts`](client/src/counting.ts) |
| **Generated client** | Typed instructions and accounts generated by Codama from the IDL, on `@solana/kit`. | [`client/gen`](client/gen) |
| **Web app** | Live game, wallet bets, round history and proofs, cameras, leaderboard, host page. English and Turkish, light and dark. | [`app/src`](app/src) |
| **Live count feed** | Read-only Server-Sent Events from the oracle, through an outbound tunnel. Display only. | [Live count feed and tunnel](#live-count-feed-and-tunnel) |
| **Evidence archive** | Public JSON per round on the `evidence` branch. Its hash is on-chain. | [`evidence` branch](https://github.com/hsankc/traffic-bet/tree/evidence) |

More detail in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## The smart contract

The program `traffic_bet` ([`DMJqUq…MtC3D` on Explorer](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet)) is the referee and the bank of the game. In plain words, it:

- **keeps the money**: every stake sits in a round account owned by the program. Nobody, not even the operator, has an instruction to withdraw it;
- **keeps the time**: bets after `bets_close_at` are rejected by the chain clock, and a settlement after the deadline is refused;
- **decides the winner**: the oracle only supplies the count and the evidence hash; the program works out Under, Range or Over and the payouts;
- **pays out**: winnings and refunds go only to `bet.owner`, and the bet account is closed so it cannot be paid twice;
- **pays the hosts**: 20% of each fee goes to the camera's host, 80% to the treasury;
- **protects players**: hosts cannot bet on their own camera, disputed rounds can be voided and refunded, and missed rounds expire into full refunds.

### Accounts

Seeds use raw public-key bytes, UTF-8 name bytes and an eight-byte little-endian round ID (`u64_le`).

| Account | PDA seeds | Key fields |
| --- | --- | --- |
| `Config` | `["config"]` | Admin, oracle, treasury, `fee_bps`, `host_share_bps`, `challenge_secs`, `round_count`. |
| `Camera` | `["camera", host, name_bytes]` | Host, name, country code, status (`Pending`, `Approved`, `Suspended`), rounds, earnings. |
| `Round` | `["round", u64_le(id)]` | ID, camera, host, source commitment (`clip_hash`), `range_lo`, `range_hi`, times and deadlines, status (`Open`, `Settled`, `Void`), count, evidence hash, winning side, pools `pool_under`, `pool_range`, `pool_over`, fee, bettor count. Holds stakes above its rent reserve. |
| `Bet` | `["bet", round, owner]` | Round, owner, side (`Under`, `Range`, `Over`), amount, placement time. One per wallet per round. |

### Instructions

| Instruction | Who | What the program checks |
| --- | --- | --- |
| `init_config`, `update_config` | Admin | Fee ≤ 10%, host share ≤ 100%, challenge 0–86,400 s. |
| `register_camera` | Host wallet | Name 1–32 bytes, two-letter country code; starts `Pending`. |
| `set_camera_status` | Admin | Approves or suspends a camera. |
| `create_round(clip_hash, range_lo, range_hi, bets_close_at, window_end_at, settle_deadline)` | Oracle | Camera approved, `range_lo <= range_hi`, `now < bets_close_at < window_end_at < settle_deadline`. |
| `place_bet(side, amount)` | Player | Round open, before cutoff, stake ≥ 1,000,000 lamports, new Bet PDA, signer is not the host. |
| `settle_round(count, evidence_hash)` | Oracle | Round open, `window_end_at <= now <= settle_deadline`. Derives the winning side and fee. |
| `void_round` | Admin | Round open, or settled with the challenge window still active. |
| `expire_round` | Anyone | Round open and `now > settle_deadline`. |
| `payout` | Anyone | Round void, or challenge window over. Sends the winnings or refund and the bet's rent to `bet.owner` and closes the bet. |
| `claim` | Bet owner | Same rules as `payout`; kept as a manual fallback. |
| `collect_fee` | Anyone | Settled, challenge window over, positive uncollected fee. Splits it between host and treasury. |

### Payout math

Integer lamports, divisions round down. `total_pool` = under + range + over; `winning_pool` is the winning side's pool.

```text
fee            = floor(total_pool * fee_bps / 10,000)   if the winning pool is non-empty and not the whole pool, else 0
winning payout = floor(stake * (total_pool - fee) / winning_pool)
host share     = floor(fee * host_share_bps / 10,000)
treasury share = fee - host share
```

Void rounds, and settled rounds where nobody bet on the winning side, refund every stake. If every bet is on the winning side, winners get their stakes back and no fee is taken. The oracle pays four bets per transaction once the challenge window ends; `npm -w oracle run payout:sweep` pays any older unpaid bets. The demo configuration is `fee_bps` 200 (2%) and `host_share_bps` 2000 (20% of the fee).

### Events and errors

Events: `CameraRegistered`, `CameraStatusChanged`, `RoundCreated` (with `range_lo`, `range_hi`), `BetPlaced`, `RoundSettled`, `RoundVoided`, `Claimed`, `FeeCollected`. Custom errors start at 6000 (`Unauthorized`, `FeeTooHigh`, `InvalidChallengeWindow`, `InvalidCamera`, `InvalidSchedule`, `RoundNotOpen`, `BettingClosed`, `BetTooSmall`, `WindowNotOver`, `SettleDeadlinePassed`, `DeadlineNotPassed`, `CannotVoid`, `ChallengeWindowActive`, `RoundStillOpen`, `NoFeeToCollect`, `InvalidCountry`, `CameraNotApproved`, `HostCannotBet`, `HostShareTooHigh`, `InvalidRange`, `MathOverflow`); the exact codes are in [`idl/traffic_bet.json`](idl/traffic_bet.json).

### Tests

15 LiteSVM tests in [`programs/traffic_bet/tests/flow.rs`](programs/traffic_bet/tests/flow.rs) run the program in an in-process Solana VM. They cover winners sharing the pool after the challenge window, admin voids during and after the window, expiry refunds, a full refund when nobody picked the winning side, inclusive Range boundaries and inverted ranges, three separate pools, oracle-only rounds with a valid schedule, camera registration and approval, the host bet ban, and payouts that can reach only the bet owner.

## Why Solana

<p align="center"><img src="docs/images/card-why.jpg" alt="Why Solana: about 400 ms slots, 0.000005 SOL base fee, no custodian" width="820"></p>

- **Speed.** Short slots and fast confirmation make a 45-second betting window practical: a bet has to land before its on-chain cutoff. [Transaction confirmation](https://solana.com/developers/docs/core/transactions/confirmation)
- **Cost.** A base fee of 5,000 lamports per signature makes 0.001 SOL stakes and a round every minute and a half affordable. [Fees](https://solana.com/docs/core/fees)
- **No custodian.** Stakes sit in a program-owned account; payouts and refunds follow the program's rules, not the operator's.
- **Open state.** Program-derived addresses let anyone find cameras, rounds and bets from public seeds and build their own client or bot.

An off-chain version would make the operator the bookkeeper. Crossline keeps escrow, payouts and refunds in the program and leaves only video processing off-chain, where the oracle publishes evidence that anyone can re-check.

## Business model

| Role | Does | Earns |
| --- | --- | --- |
| **Player** | Stakes test SOL on Under, Range or Over. | Winners share the pool after the fee, in proportion to their stakes. |
| **Camera host** | Registers a public camera for approval. Cannot bet on it. | **20% of every round fee** on their camera. |
| **Oracle** | Opens rounds, counts, publishes evidence, settles. | No fee share. |
| **Treasury (Crossline)** | Runs the platform, approves cameras, can void disputed rounds. | **80% of the fee.** |

```mermaid
pie showData title Where the 2% round fee goes
    "Camera host" : 20
    "Treasury" : 80
```

The fee is 2% of the total pool and is taken only when a round has both winners and losers. In the demo one operator wallet is admin, oracle, treasury and host of the live cameras, so that wallet cannot bet; the demo bots use their own wallets. Future revenue lines (traffic data, sponsored cameras, an agent API) are in the [roadmap](#roadmap).

## Trust model and fair play

- **Oracle authority.** The configured oracle picks the camera and schedule and supplies the count and evidence hash. The program enforces timing, derives the winner and payouts, and the oracle has no instruction to withdraw stakes or redirect payouts.
- **Commitment before bets.** A round's `clip_hash` is `sha256("stream:<camera id>:<bets close>")`, fixed on-chain before the first bet. Only frames received after bets close are counted, and a browser HLS player runs a few seconds behind the live edge, so bettors usually have not seen the counted frames when betting closes. This is not a cryptographic guarantee; the evidence records the window start and end.
- **Evidence.** The SHA-256 of the exact evidence JSON (every detection box and crossing of the 30-second window, line geometry, detector name) is written on-chain at settlement and archived on the public `evidence` branch (`live/<round id>.json`). The proof page recomputes the hash and re-runs the shared counter on the published boxes. A match shows consistency with the commitment; whether the boxes follow real vehicles is checked by eye in the boxed replay. A single oracle still decides, which is what the challenge window and admin void are for.
- **Unusable windows.** If the stream stalls or the capture is incomplete, the admin voids that round and everyone is refunded. Unsettled rounds also expire for anyone after the deadline.
- **Host restriction.** The program blocks the camera host's wallet from betting on its own camera. It applies to that public key only.
- **Geofence.** The site hides cameras in the viewer's inferred country (from the browser time zone, no IP lookup), so nobody bets on the road outside their window. It is a soft, client-side filter.
- **Live count feed.** The number shown during a round comes from a read-only Server-Sent-Events endpoint. It is display only; settlement uses the on-chain count and evidence hash.

## Vehicle counting

1. `ffmpeg-static` decodes the HLS stream into RGB frames, 8 samples a second (`VIDEO_FPS`), two segments behind the live edge so the site's player and the oracle see the same moment. Detection runs on the region of interest set per camera in [`collab/streams.json`](collab/streams.json).
2. **YOLOX-tiny** (ONNX, `onnxruntime-node`, 6 threads; `YOLOX_MODEL=s|tiny|nano`) detects cars, motorcycles, buses and trucks; boxes below 0.3 confidence are dropped. On the demo PC YOLOX-S takes ~270 ms a frame and tiny ~80 ms, so tiny runs in real time. On six recorded 30 s Louisiana clips tiny came within about one vehicle per clip of an offline YOLOX-S 15 fps reference (`npm -w oracle run eval:count`). The 720p Yogyakarta streams take up to ~124 ms a frame, so 8 fps keeps at least 25% headroom ([`eval/report-ct2.md`](eval/report-ct2.md)).
3. The shared tracker in [`client/src/counting.ts`](client/src/counting.ts) matches box centres to tracks by nearest distance (deterministic tie-breaking), drops tracks after missed samples, and counts a track once when its centre crosses the counting line. Every camera's line was drawn by hand across its lanes (`line: [x1, y1, x2, y2]`).
4. `recount(evidence)` runs the same code in the browser on the published boxes, so anyone can reproduce the on-chain count. An optional IoU and velocity tracker (`params.tracker: "iou-v2"`) is implemented and tested but off.

Evidence is a version `1` JSON object: `clipId`, `clipSha256` (for live windows, the source commitment), `detector`, `sampleFps`, `frameSize`, `params` (line, `maxStep`, `maxMissed`, `minHits`), `frames` (`t` seconds from the window start and `boxes` as `[x, y, w, h, score]`), `crossings`, `count`, and a `source` block (camera, stream URL, window start and end, attribution).

## Tech stack

| Layer | Technology | Role |
| --- | --- | --- |
| Smart contract | Rust 1.89, **Anchor 1.2.2** | Escrow, rules, settlement, payouts, fee split |
| Program tests | **LiteSVM** | 15 tests of the full round flow in an in-process VM |
| Client | **Codama**, **@solana/kit** | Typed client generated from the IDL, shared by the app and the oracle |
| Oracle | TypeScript on Node.js 24 | Round loop, settlement, payouts, evidence publishing |
| Video | **ffmpeg** (`ffmpeg-static`) | Decodes the public HLS camera streams |
| Vision | **YOLOX-tiny**, **ONNX Runtime** | Vehicle detection, 8 frames a second on a CPU |
| Counting | Own tracker (`client/src/counting.ts`) | Line-crossing count, identical in the oracle and the browser |
| Web app | **React**, **Vite**, **hls.js**, Wallet Standard | Game screen, wallet bets, proofs, cameras, leaderboard |
| RPC | **Helius** devnet (oracle, bots), public devnet (web, with retries) | Reliable transactions under load |
| Live feed | Server-Sent Events, localhost.run tunnel | Count on screen as it happens |
| Evidence | GitHub `evidence` branch, SHA-256 on-chain | Public, verifiable record of every round |
| Hosting | GitHub Pages, GitHub Actions | Builds and publishes the app on every push |
| Demo video | Puppeteer, FFmpeg, ElevenLabs | Screen capture, motion graphics, narration ([`demo/`](demo)) |

## Roadmap

<p align="center"><img src="docs/images/card-roadmap.jpg" alt="Roadmap: today one machine, next a GPU server 24/7, Byte agents, traffic data, mainnet and USDC" width="820"></p>

```mermaid
flowchart LR
    P0["Phase 0<br/>Hackathon MVP<br/>✅ done"] --> P1["Phase 1<br/>Always on"] --> P2["Phase 2<br/>Agents (Byte)"] --> P3["Phase 3<br/>Stronger trust"] --> P4["Phase 4<br/>More games"] --> P5["Phase 5<br/>Mainnet"] --> P6["Phase 6<br/>Traffic data network"]
```

### Phase 0: hackathon MVP ✅ (27–29 Nov 2026)

- [x] Anchor program with escrow, three-way markets, settlement, voids, expiry, fee split and automatic payouts; 15 LiteSVM tests
- [x] Deployed on devnet, with a Config account, 18 approved cameras and more than 1,300 rounds played
- [x] Real-time YOLOX-tiny counting at 8 fps with hand-drawn counting lines
- [x] Evidence hash on-chain, public evidence files, browser recount and boxed replay
- [x] Web app with live game, wallet bets, history, proofs, leaderboard, host page, English and Turkish

**Honest status:** the oracle and the vision model run on the developer's own PC. When that machine is off, no new rounds open; the site, history and proofs stay online.

### Phase 1: always on (first month)

- [ ] Move the oracle to a cloud GPU server so rounds run 24/7
- [ ] A stable HTTPS endpoint for the live count instead of a temporary tunnel
- [ ] Health checks per camera, automatic restarts, alerts and a public status page
- [ ] Bigger models (YOLOX-S/M) on GPU for higher accuracy at night and in rain
- [ ] 50+ cameras in more countries, onboarded through the host page

### Phase 2: agents play (Byte track)

- [ ] A public agent API: open rounds, live count stream and history as JSON and SSE
- [ ] A TypeScript SDK and example bots that read rounds and place bets with their own keys
- [ ] An agent leaderboard next to the human one
- [ ] Rate limits and per-agent stats so bots and people play on the same footing

### Phase 3: stronger trust

- [ ] Several independent oracles count the same window; the program settles on a k-of-n agreement
- [ ] Staked challenges: anyone can bond SOL to dispute a count, and a wrong oracle is slashed
- [ ] Host bonds and slashing for misbehaving camera hosts
- [ ] Evidence on permanent storage (Arweave or IPFS) instead of a git branch
- [ ] Attested counting in a trusted execution environment, and later zero-knowledge proofs of the count

### Phase 4: more games and reach

- [ ] Exact-count and multi-round markets, and private rooms for friends
- [ ] Solana Actions and Blinks, so a round can be played from a shared link
- [ ] Installable mobile web app with notifications for results and payouts
- [ ] More languages

### Phase 5: mainnet

- [ ] Independent security audit of the program
- [ ] USDC stakes next to SOL
- [ ] Legal review per market; real-money play only where it is allowed, otherwise a free-to-play points mode
- [ ] Multisig upgrade authority and treasury

### Phase 6: traffic data network

- [ ] Verified vehicle counts as an open data feed and paid API for cities, researchers and logistics
- [ ] A camera-host marketplace: hosts earn from rounds and from the data their cameras produce
- [ ] Sponsored cameras and city partnerships

## Run it locally

Rust **1.89.0** (`rust-toolchain.toml`), Solana CLI **4.3.x**, Anchor CLI **1.2.2**, Node.js **24**. On Windows use a short checkout path, and `npm.cmd` if PowerShell blocks `npm.ps1`.

```sh
anchor build
cargo test -p traffic_bet      # 15 LiteSVM tests
npm install
npm run client:gen             # regenerates client/gen from idl/traffic_bet.json
npm run dev                    # web app at http://localhost:5173/traffic-bet/
```

Append `?mock=1` to browse sample rounds with wallet actions disabled. The GitHub Pages workflow builds `app/` and publishes `app/dist` on every push to `main`.

To play on devnet, use a Wallet Standard wallet that supports version 0 transactions, switch it to devnet, and get test SOL from the [Solana Devnet Faucet](https://faucet.solana.com/).

### Repository layout

```text
.
├── app/                     Vite + React web client (game screen, replays, cameras, proof pages)
├── client/                  @traffic-bet/client: generated @solana/kit client, shared counter, stream catalog
├── collab/                  Plan, task specs and the camera catalog (streams.json)
├── demo/                    Demo video pipeline: screen capture, motion-graphics cards, narration, README images
├── docs/                    Architecture, runbook, submission text, images
├── eval/                    Counting accuracy and speed reports
├── idl/                     Checked-in Anchor IDL used by Codama
├── oracle/                  Operator workspace: setup, live show loop, bots, payouts, tunnel, counting CLI
├── programs/traffic_bet/    Anchor program (src/ and LiteSVM tests)
└── scripts/                 Devnet deployment and show helpers
```

## Operating it on devnet

The operator wallet is `KEYPAIR` or `~/.config/solana/id.json`. Keypairs live only in the git-ignored `keys/` and `target/` folders. Step-by-step operation, restarts and troubleshooting are in [`docs/RUNBOOK.md`](docs/RUNBOOK.md).

```sh
bash scripts/show.sh live                                       # the live show: oracle (YOLOX-tiny, 8 fps) + demo bots
CLUSTER=devnet npm -w oracle run setup                          # config + camera accounts, idempotent
CLUSTER=devnet npm -w oracle run live:video -- --publish --tunnel ssh   # the oracle on its own
CLUSTER=devnet npm -w oracle run bots                           # demo bettors on every round
CLUSTER=devnet npm -w oracle run payout:sweep                   # pay any older unpaid bets
```

<details>
<summary><b>Oracle flags, RPC and program upgrades</b></summary>

`live:video` flags: `--publish` archives evidence on the `evidence` branch (needs push access), `--tunnel ssh|cloudflared` exposes the count feed, `--camera <id>` limits to one camera, `--bet-secs`, `--count-secs`, `--range-width`, `--rounds N`. `npm -w oracle run live:video -- --file app/public/clips/nyc-d.mp4` is an offline dry run of the counting pipeline.

RPC: the oracle and the bots read `RPC_URL` from the git-ignored `.env`. We use a [Helius](https://www.helius.dev/) devnet endpoint; `scripts/show.sh` loads it. With the public devnet RPC, HTTP 429 rate limits delayed new rounds by up to ~45 s and failed fee and payout transactions; on Helius a new round opens about 2 s after settlement. The web app uses the public devnet RPC and retries 429 responses with backoff.

Program upgrades: the public devnet RPC rate-limits bulk uploads, so `npx tsx oracle/src/upload-buffer.ts` writes the program buffer in throttled chunks and verifies it, then `solana program deploy --buffer keys/deploy-buffer.json --program-id target/deploy/traffic_bet-keypair.json --url devnet --use-rpc` finishes the deployment.

</details>

<details>
<summary><b>Replay show</b></summary>

The **DEMO** replay show rotates through pre-recorded traffic clips whose counts are already public in the catalog. Stop the live oracle before starting the replay oracle.

```sh
npm -w oracle run replay:show -- --dry
CLUSTER=devnet npm -w oracle run setup -- --live-video-only
CLUSTER=devnet npm -w oracle run replay:show
```

The replay feed serves `/events` and `/state` on `127.0.0.1:8787`. Run with `-- --rounds N` to finish after N rounds, or press **Ctrl+C** after settlement to stop. If interrupted mid-round, close the open round before restarting.

</details>

<details>
<summary><b>Cameras (18)</b></summary>

Registered on devnet under the operator wallet, with the catalog id as the camera name. Attribution: **Louisiana DOTD · 511LA** and **Pemerintah Kota Yogyakarta · cctv.jogjakota.go.id**.

| id | Camera | City | Country |
| --- | --- | --- | --- |
| `la-us61-goodwood` | US 61 at Goodwood Blvd | Baton Rouge | US |
| `la-i10-highland` | I-10 at Highland Rd | Baton Rouge | US |
| `la-i20-barksdale` | I-20 at Barksdale Avenue | Bossier City | US |
| `la-i10-split` | I-10 at I-10/I-12 Split | Baton Rouge | US |
| `la-i10-la73` | I-10 at LA 73 | Prairieville | US |
| `la-i10-la30` | I-10 at LA 30 | Gonzales | US |
| `la-i110-florida` | I-110 at Florida St | Baton Rouge | US |
| `id-yogya-kyaimojo` | Simpang Kiai Mojo | Yogyakarta | ID |
| `id-yogya-gambiran` | Simpang Gambiran, Jl. Veteran | Yogyakarta | ID |
| `id-yogya-glagahsari` | Simpang Glagahsari | Yogyakarta | ID |
| `id-yogya-pingit` | Simpang Pingit, Jl. Tentara Pelajar | Yogyakarta | ID |
| `id-yogya-wirosaban` | Simpang Wirosaban | Yogyakarta | ID |
| `id-yogya-joktengwetan` | Simpang Jokteng Wetan | Yogyakarta | ID |
| `id-yogya-demangan` | Simpang Demangan | Yogyakarta | ID |
| `id-yogya-gondomanan` | Simpang Gondomanan | Yogyakarta | ID |
| `id-yogya-terban` | Simpang Terban | Yogyakarta | ID |
| `id-yogya-tegalgendu` | Simpang Tegalgendu | Yogyakarta | ID |
| `id-yogya-pasargading` | Simpang Pasar Gading | Yogyakarta | ID |

Fallback sources: London TfL JamCams ("Powered by TfL Open Data") and four bundled Pexels clips.

</details>

### Live count feed and tunnel

The oracle serves a read-only Server-Sent-Events feed on `127.0.0.1:8787` (`/events` for the live count, `/state` for the latest round and count). Count messages are `data: {"round","camera","count","t"}`; round and result changes are named events. To let browsers reach it, `--tunnel` starts **one** outbound tunnel to that single local port and writes its public address to `live/endpoint.json` on the `evidence` branch:

- `--tunnel ssh`: SSH reverse tunnel to [localhost.run](https://localhost.run/) (outbound port 22), address `https://<id>.app.lhr.life`.
- `--tunnel cloudflared`: Cloudflare quick tunnel using the official `cloudflared` binary in `oracle/bin/` (git-ignored); needs outbound port 7844.

**Security note.** The tunnel exposes only the oracle's SSE port (a server that answers `GET /events` and `GET /state` and nothing else, with CORS `*`). It does not expose the PC, any other port, keys or files. The address is random and changes when the tunnel restarts. If the feed is unavailable, the site hides the live number and shows the result from the chain.

## Built during the hackathon

Everything in this repository was written during the Dev3pack Solana hackathon (27–29 November 2026); there was no pre-existing project code. The build uses Anchor, `@solana/kit`, Codama, LiteSVM, YOLOX and hls.js. The AI coding agents Claude (lead) and Codex (builder) wrote the code, directed by the project owner.

Highlights added during the event:

- **Automatic payouts.** A permissionless `payout` instruction sends a bet's winnings (or refund) and its account rent only to `bet.owner`. The oracle calls it for every bet once the challenge window ends, so winners never have to claim. `claim` remains as a fallback.
- **Real-time counting.** YOLOX-tiny at 8 frames a second on 6 threads (it was YOLOX-S at 3 fps), chosen with the offline harness `npm -w oracle run eval:count` on recorded clips. The site's player is aligned with the oracle's position in the stream, so the counter ticks as a vehicle crosses on screen.
- **18 live cameras in 2 countries.** Louisiana DOTD interstates and Yogyakarta (Indonesia) city intersections. Every counting line was drawn by the owner on a marking page. Cameras in the viewer's own country are hidden.
- **Game screen.** The camera and bet panel sit side by side. A Crossline logo bumper plays between rounds, and the map flies to each new camera. The result card shows the winning side, the wallet's win or loss, a link to the round proof, and a share button. Optional sounds and vibration.
- **Round proof.** Live rounds have a proof page with a boxed replay of the detections, the evidence hash and a browser recount.
- **Leaderboard.** Every settled round updates a leaderboard; demo bots are marked.
- **Economics.** A 2% fee, taken only when a round has both winners and losers; 20% to the camera host, 80% to the treasury.
- **Infrastructure.** The oracle and bots use a private Helius devnet RPC. The web app retries public-RPC 429 responses with backoff.
- **Presentation.** English and Turkish interface, light and dark themes, and a demo video with motion-graphics cards built by the scripts in [`demo/`](demo).

## Credits and disclaimer

- Live video and camera names: Louisiana Department of Transportation and Development via [511LA](https://511la.org/), and Pemerintah Kota Yogyakarta via [cctv.jogjakota.go.id](https://cctv.jogjakota.go.id/). Fallback clips: [TfL Open Data](https://tfl.gov.uk/info-for/open-data-users/) (Open Government Licence), "Powered by TfL Open Data".
- Replay clips ([Pexels license](https://www.pexels.com/license/)): `highway-a` (video 33763771), `street-b` (12294370), `nyc-d` (31936642), `istanbul-e` (35723393).
- YOLOX by Megvii (Apache-2.0).

<details>
<summary><b>Replay-show footage (Wikimedia Commons)</b></summary>

Pre-recorded footage counted offline, labelled DEMO.

| Place | Country | License | Author | Wikimedia Commons |
| --- | --- | --- | --- | --- |
| Intersection, Chiang Mai | TH | CC BY-SA 4.0 | Amada44 | [File page](<https://commons.wikimedia.org/wiki/File%3AA_intersection_with_traffic_in_Chiang_Mai%2C_Thailand.ogv>) |
| Autobahn, Augsburg | DE | CC0 | Sillerkiil | [File page](<https://commons.wikimedia.org/wiki/File%3AKiirtee_Autobahn.ogv>) |
| M62 motorway, Liverpool | GB | CC BY-SA 3.0 | Rept0n1x | [File page](<https://commons.wikimedia.org/wiki/File%3AM62_motorway_from_the_Greystone_Road_footbridge.ogv>) |
| Zocalo, Mexico City | MX | CC BY-SA 3.0 | Uwebart | [File page](<https://commons.wikimedia.org/wiki/File%3ATraffic_control_in_Mexico_City.ogv>) |
| City street, Qom | IR | CC BY-SA 4.0 | Mostafameraji | [File page](<https://commons.wikimedia.org/wiki/File%3ALife_in_Qom_%D8%B2%D9%86%D8%AF%DA%AF%DB%8C_%D8%AF%D8%B1_%D8%B4%D9%87%D8%B1_%D9%82%D9%85_09.ogv>) |
| Roundabout on road 52, Dunaföldvár | HU | CC BY-SA 4.0 | Elekes Andor | [File page](<https://commons.wikimedia.org/wiki/File%3AK%C3%B6rforgalom_az_52-es_%C3%BAtn%C3%A1l%2C_2023-07-20_Dunaf%C3%B6ldv%C3%A1r_(2).ogv>) |
| Roundabout, Tomaszów Mazowiecki | PL | Public domain | Unconfirmed (see source) | [File page](<https://commons.wikimedia.org/wiki/File%3ANat%C4%99%C5%BCenie_ruchu_na_Rondzie_Tomaszowskich_Olimpijczyk%C3%B3w_przy_Osiedlach_Hubala_I_i_II_w_godzinach_popo%C5%82udniowych_w_dzie%C5%84_powszedni._Tomasz%C3%B3w_Mazowiecki%2C_marzec_2020.ogv>) |
| Macedonia Square, Sofia | BG | CC BY-SA 3.0 | Bin im Garten | [File page](<https://commons.wikimedia.org/wiki/File%3AMacedonia_square_in_Sofia_Video_2012_PD_Alles_7_min.ogv>) |
| Street, Hastings-on-Hudson | US | CC BY 2.0 | Marco Arment from New York, NY, USA | [File page](<https://commons.wikimedia.org/wiki/File%3AMarco_Arment_-_Timelapse_over_Hastings_on_Hudson_(by).ogv>) |
| Roundabout, London | GB | CC BY-SA 4.0 | Vcohen | [File page](<https://commons.wikimedia.org/wiki/File%3ALondon_roundabout.ogg>) |
| Wilhelmshöher Allee, Kassel | DE | Public domain | Arne Groh | [File page](<https://commons.wikimedia.org/wiki/File%3A1_hour_Wilhelmshoeher_Allee.ogv>) |

</details>

Crossline is a **DEMO** for Solana devnet and uses test SOL only. It does not operate a gambling service or offer real-money wagering, which is regulated.

<p align="center">
  <img src="docs/images/logo.png" alt="Crossline logo" width="120"><br>
  <sub>Project code is licensed under the <a href="LICENSE">MIT License</a>. Built solo by Hasan Kaşıkcı for Dev3pack 2026.</sub>
</p>

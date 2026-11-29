# Crossline

**English** · [Türkçe](README.tr.md)

Crossline is a Solana **devnet** game where players stake test SOL on how many vehicles will cross a line on a real, live public traffic camera in the next round. Every ~55 seconds a new round opens on a randomly chosen camera: pick **Under**, **Range** or **Over**, watch the live count, and the program pays the winners from the pool. Nobody holds your stake except the program.

> **DEMO.** Devnet and test SOL only. Not a gambling service, no real money.

- [Live app](https://hsankc.github.io/traffic-bet/)
- Program ID `DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D` · [Explorer (devnet)](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet)
- Deployed on devnet (v3: Under / Range / Over). Upgrade authority is the operator wallet `BuiNfCgpr2LH4qhxGomdaEW5FYpPFUJhYdstkeWUfbb1`; ProgramData [`3fHvQSSB…`](https://explorer.solana.com/address/3fHvQSSB9apgKsm5occf5qATYH318ZX6J6JPAYdXnWfH?cluster=devnet), last deployed in slot 527126308 ([upgrade transaction](https://explorer.solana.com/tx/3Vgj2CR2tgSdEBXgk3MaiAj2kP5LqY6CpM4mhk6djtUbUipipw1JMKsgZPgedXZmWX95cRvrkwKxBV1xzQsADP5W?cluster=devnet)); [Config account](https://explorer.solana.com/address/HPciMxxfksY56GKFxXRa1aWrVmv8SiL2MzU73RhQeSF6?cluster=devnet).
- Live video: Louisiana DOTD public traffic cameras (511LA). Fallbacks: London TfL JamCam clips and four bundled replay clips.
- Team: Hasan Kaşıkcı (solo)

## Screenshots

| Live game (desktop) | Live game (phone) |
| --- | --- |
| ![Live game with the counting line, Under / Range / Over cards and live bets](docs/images/live.png) | <img src="docs/images/live-mobile.png" alt="Live game on a phone" width="260"> |

| Cameras | Rounds and results |
| --- | --- |
| ![Cameras with live thumbnails, city and local time](docs/images/cameras.png) | ![Rounds list with range, count, outcome and pool](docs/images/rounds.png) |

![How it works page](docs/images/how.png)

*Screenshots of the deployed site (devnet, test SOL). Camera video: Louisiana DOTD, 511LA.*

## How a round works

One round at a time, back to back:

1. **Open (~45 s of betting).** The oracle picks a random camera (never the same twice in a row) and opens a round with a count **range** `lo–hi` (the median of that camera's recent counts, ±1) and a commitment `sha256("stream:<camera id>:<bets close, unix seconds>")`.
2. **Bet.** Under wins if the final count is `< lo`, Range if `lo ≤ count ≤ hi`, Over if `count > hi`. Stakes (minimum 0.001 SOL) sit in the round account. One bet per wallet per round; the camera host cannot bet on its own camera.
3. **Count (30 s).** The oracle reads the live HLS stream, runs YOLOX-tiny on every sampled frame and counts vehicles whose track crosses the line drawn on the road.
4. **Settle.** The oracle writes the count and the SHA-256 of the evidence file (every detection of the window) on-chain. The program derives the winning outcome.
5. **Challenge window (30 s by default).** The admin can void a disputed round; everyone is then refunded. Afterwards winners claim, and anyone can trigger the fee split.
6. **Safety nets.** A window with an unusable capture is voided by the admin right away. If the oracle misses the settle deadline, anyone can expire the round and every bettor claims a full refund.

```mermaid
sequenceDiagram
    participant O as Oracle
    participant P as Program
    participant U as Player
    participant H as Host
    participant A as Admin

    H->>P: Register camera
    A->>P: Approve camera
    O->>P: create_round(commitment, range lo-hi, schedule)
    U->>P: place_bet(Under | Range | Over) while bets are open
    Note over O,U: ~30 s window: stream decoded, YOLOX boxes, line crossings, live count
    alt Oracle settles by the deadline
        O->>P: settle_round(count, evidence hash)
        alt Admin voids during the challenge window
            A->>P: void_round
            U->>P: claim full refund
        else Challenge window closes
            U->>P: claim payout
            U->>P: collect_fee (host share + treasury)
        end
    else Deadline passes or capture unusable
        U->>P: expire_round / admin void
        U->>P: claim full refund
    end
```

## Why Solana

- Short slots and fast confirmation make a 45-second betting window practical; a bet must reach the program before its on-chain cutoff. [Solana transaction confirmation](https://solana.com/developers/docs/core/transactions/confirmation)
- Base fees of 5,000 lamports per signature make 0.001 SOL stakes practical. [Solana fees](https://solana.com/docs/core/fees)
- Stakes sit in a program-owned account with no custodian; the program computes and releases payouts under its instruction rules.
- Program-derived addresses let anyone find cameras, rounds and bets from public seeds, and build their own client.

An off-chain version would make the operator the bookkeeper. Crossline keeps escrow, payouts and refunds in the program and leaves only video processing off-chain, where the oracle supplies the count and publishes evidence anyone can re-check.

## Roles and incentives

| Role | Responsibility | Earnings |
| --- | --- | --- |
| Player | Stakes test SOL on Under, Range or Over and claims payouts or refunds. | Winners share the pool after the fee, in proportion to their stakes. |
| Camera host | Registers a camera for admin approval. | 20% of the round fee (demo configuration). |
| Oracle | Opens rounds, counts, submits the count and evidence hash. | No fee share. |
| Admin | Configures the program, approves cameras, can void rounds. | The treasury receives the other 80% of the fee. |

The demo fee is 2% of the total pool when there are both winners and losers. The setup script uses one operator wallet as admin, oracle, treasury and host of the live cameras (so that wallet cannot bet; the demo bots use their own wallets).

## On-chain program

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
| `claim` | Bet owner | Round void, or challenge window over. Closes the Bet account and returns its rent. |
| `collect_fee` | Anyone | Settled, challenge window over, positive uncollected fee. |

### Payouts

Integer lamports, divisions round down. `total_pool` = under + range + over; `winning_pool` is the winning outcome's pool.

```text
fee            = floor(total_pool * fee_bps / 10,000)   if the winning pool is non-empty and not the whole pool, else 0
winning payout = floor(stake * (total_pool - fee) / winning_pool)
host share     = floor(fee * host_share_bps / 10,000)
treasury share = fee - host share
```

Void rounds, and settled rounds where nobody bet on the winning outcome, refund every stake. If every bet is on the winning outcome, winners get their stakes back and no fee is taken.

Payouts are automatic. After the challenge window the oracle calls the permissionless `payout` instruction for every bet of the round, four per transaction. The payout and the bet account's rent go only to `bet.owner`, and closing the account prevents a second payment. `claim` stays as a manual fallback. `npm -w oracle run payout:sweep` pays any older unpaid bets. The demo configuration uses `fee_bps` 200 (2%) and `host_share_bps` 2000 (20% of the fee to the camera host); `npm -w oracle run set:host-share -- --bps <n>` changes the share.

### Events and errors

Events: `CameraRegistered`, `CameraStatusChanged`, `RoundCreated` (with `range_lo`, `range_hi`), `BetPlaced`, `RoundSettled`, `RoundVoided`, `Claimed`, `FeeCollected`. Custom errors start at 6000 (`Unauthorized`, `FeeTooHigh`, `InvalidChallengeWindow`, `InvalidCamera`, `InvalidSchedule`, `RoundNotOpen`, `BettingClosed`, `BetTooSmall`, `WindowNotOver`, `SettleDeadlinePassed`, `DeadlineNotPassed`, `CannotVoid`, `ChallengeWindowActive`, `RoundStillOpen`, `NoFeeToCollect`, `InvalidCountry`, `CameraNotApproved`, `HostCannotBet`, `HostShareTooHigh`, `InvalidRange`, `MathOverflow`); the exact codes are in `idl/traffic_bet.json`.

## Trust model and fair play

- **Oracle authority.** The configured oracle picks the camera and schedule and supplies the count and evidence hash. The program enforces timing, derives the winner and payouts, and the oracle has no instruction to withdraw stakes or redirect claims.
- **Commitment before bets.** A round's `clip_hash` is `sha256("stream:<camera id>:<bets close>")`, fixed on-chain before the first bet. Only frames received after bets close are counted, and a browser HLS player normally runs a few seconds behind the live edge, so bettors usually have not seen the counted frames when betting closes. This is not a cryptographic guarantee; the evidence records the window start and end.
- **Evidence.** The SHA-256 of the exact evidence JSON (every detection box and crossing of the 30-second window, line geometry, detector name) is written on-chain at settlement and archived on the public `evidence` branch of this repository (`live/<round id>.json`). The browser recomputes the hash and re-runs the shared counter on the published boxes. A match shows consistency with the commitment; whether the boxes follow real vehicles is checked by eye in the replay. A single oracle still decides, which is what the challenge window and admin void are for.
- **Unusable windows.** If the stream stalls or the capture is incomplete, the admin voids that round immediately and everyone is refunded. Unsettled rounds also expire for anyone after the deadline.
- **Host restriction.** The program blocks the camera host's wallet from betting on its own camera. It applies to that public key only.
- **Geofence.** The site hides cameras in the viewer's inferred country (from the browser time zone, no IP lookup). It is a soft, client-side display filter.
- **Live count feed.** The count shown during a round comes from a read-only Server-Sent-Events endpoint served by the oracle. It is display only; settlement uses the on-chain count and evidence hash. See [Live count feed and tunnel](#live-count-feed-and-tunnel).

**Roadmap.** Host bonds and slashing, several independent counters, an Exact-count market, attested counting (TEE or ZK).

## Vehicle counting

1. `ffmpeg-static` decodes the HLS stream into RGB frames (8 samples per second in live mode, `VIDEO_FPS`; YOLOX uses 6 threads, `YOLOX_THREADS`). Detection runs on the region of interest set per camera in [`collab/streams.json`](collab/streams.json).
2. YOLOX-tiny (ONNX, `onnxruntime-node`; `YOLOX_MODEL=s|tiny|nano`) detects cars, motorcycles, buses and trucks, and boxes below 0.3 confidence are dropped. On the demo PC YOLOX-S takes ~270 ms a frame and tiny ~80 ms, so it runs in real time. On six recorded 30 s Louisiana clips, tiny came within about one vehicle per clip of an offline YOLOX-S 15 fps reference (`npm -w oracle run eval:count`). The 720p Yogyakarta streams take up to ~124 ms a frame, so live counting samples 8 fps, which keeps at least 25% headroom on every camera ([`eval/report-ct2.md`](eval/report-ct2.md)). An optional IoU and velocity tracker (`params.tracker: "iou-v2"`) is implemented and tested but off: without hand counts it read well above the reference on busy Louisiana roads.
3. The shared tracker in [`client/src/counting.ts`](client/src/counting.ts) matches box centres to tracks by nearest distance (deterministic tie-breaking), drops tracks after missed samples, and counts a track once when its centre crosses the counting line. The line is either an axis-aligned position or a segment `line: [x1, y1, x2, y2]` laid across the lanes.
4. `recount(evidence)` runs the same code in the browser on the published boxes, so anyone can reproduce the on-chain count.

Evidence is a version `1` JSON object: `clipId`, `clipSha256` (for live windows, the source commitment), `detector`, `sampleFps`, `frameSize`, `params` (line, `maxStep`, `maxMissed`, `minHits`), `frames` (`t` seconds from the window start and `boxes` as `[x, y, w, h, score]`), `crossings`, `count`, and a `source` block (camera, stream URL, window start and end, attribution).

## Repository layout

```text
.
├── app/                     Vite + React web client (game screen, replays, cameras, proof pages)
├── client/                  @traffic-bet/client: generated @solana/kit client, shared counter, stream catalog
├── collab/                  Plan, task specs and the camera catalog (streams.json)
├── docs/                    Architecture, demo script, submission text, runbook
├── idl/                     Checked-in Anchor IDL used by Codama
├── oracle/                  Operator workspace: setup, live show loop, bots, tunnel, counting CLI
│   └── src/
├── programs/traffic_bet/    Anchor program (src/ and LiteSVM tests)
└── scripts/                 Devnet deployment helper
```

## Run it locally

Rust **1.89.0** (`rust-toolchain.toml`), Solana CLI **4.3.x**, Anchor CLI **1.2.2**, Node.js **24**. On Windows use a short checkout path and `npm.cmd` if PowerShell blocks `npm.ps1`.

```sh
anchor build
cargo test -p traffic_bet      # 14 LiteSVM tests
npm install
npm run client:gen             # regenerates client/gen from idl/traffic_bet.json
npm run dev                    # web app at http://localhost:5173/traffic-bet/
```

Append `?mock=1` to browse sample rounds with wallet actions disabled. The GitHub Pages workflow builds `app/` and publishes `app/dist` on every push to `main`.

## Operating it on devnet

The operator wallet is `KEYPAIR` or `~/.config/solana/id.json`. Keypairs live only in the git-ignored `keys/` and `target/` folders. Step-by-step operation, restart and troubleshooting are in [`docs/RUNBOOK.md`](docs/RUNBOOK.md).

```sh
CLUSTER=devnet npm -w oracle run setup                          # config + camera accounts, idempotent
CLUSTER=devnet npm -w oracle run live:video -- --publish --tunnel ssh   # the live show (see below)
CLUSTER=devnet npm -w oracle run bots                           # demo bettors on every round
CLUSTER=devnet npm -w oracle run live                           # fallback: London TfL JamCam rounds
CLUSTER=devnet npm -w oracle start                              # fallback: rounds on the bundled demo clips
```

`live:video` flags: `--publish` archives evidence on the `evidence` branch (needs push access), `--tunnel ssh|cloudflared` exposes the count feed, `--camera <id>` limits to one camera, `--bet-secs`, `--count-secs`, `--range-width`, `--rounds N`. `npm -w oracle run live:video -- --file app/public/clips/nyc-d.mp4` is an offline dry run of the counting pipeline.

RPC: the oracle and the bots read `RPC_URL` from the git-ignored `.env`. We use a [Helius](https://www.helius.dev/) devnet endpoint (`https://devnet.helius-rpc.com/?api-key=…`); `scripts/show.sh` loads it. With the public devnet RPC, HTTP 429 rate limits delayed new rounds by up to ~45 s and failed fee and payout transactions; on Helius a new round opens about 2 s after settlement. The web app uses the public devnet RPC and retries 429 responses with backoff.

Program upgrades: the public devnet RPC rate-limits bulk uploads (HTTP 429), so `npx tsx oracle/src/upload-buffer.ts` writes the program buffer in throttled chunks and verifies it, then `solana program deploy --buffer keys/deploy-buffer.json --program-id target/deploy/traffic_bet-keypair.json --url devnet --use-rpc` finishes the deployment.

### Replay show

The **DEMO** replay show rotates through pre-recorded traffic clips whose counts are already public in the catalog. Stop the live oracle before starting the replay oracle.

```sh
npm -w oracle run replay:show -- --dry
CLUSTER=devnet npm -w oracle run setup -- --live-video-only
CLUSTER=devnet npm -w oracle run replay:show
```

Use full devnet setup to include the bundled legacy cameras with their original hosts. The Live Game player displays world footage, and the Replays page has the legacy clips. The replay feed serves `/events` and `/state` on `127.0.0.1:8787`. Run with `-- --rounds N` to finish after N rounds, or press **Ctrl+C** after settlement to stop. If interrupted mid-round, close the open round before restarting.

### Cameras

Louisiana DOTD public traffic cameras through [511LA](https://511la.org/) (open HLS streams with CORS). Attribution: **Louisiana DOTD · 511LA**. Registered on devnet under the operator wallet (country `US`, name equal to the catalog id):

| id | Camera |
| --- | --- |
| `la-us61-goodwood` | US 61 at Goodwood Blvd, Baton Rouge |
| `la-i10-highland` | I-10 at Highland Rd, Baton Rouge |
| `la-i310-us61` | I-310 at US 61, LaPlace |
| `la-i20-i49` | I-20 at I-49, Shreveport |
| `la-i220-us79` | I-220 at US 79/80, Shreveport |
| `la-i20-barksdale` | I-20 at Barksdale Ave, Bossier City |

Fallback sources: six London TfL JamCams (country `GB`; clips refreshed about every five minutes; "Powered by TfL Open Data") and four bundled Pexels clips.

### Live count feed and tunnel

The oracle serves a read-only Server-Sent-Events feed on `127.0.0.1:8787` (`/events` for the live count, `/state` for the latest round and count). The count messages are `data: {"round","camera","count","t"}`; round and result changes are named events. To let browsers reach it, `--tunnel` starts **one** outbound tunnel to that single local port and writes its public address to `live/endpoint.json` on the `evidence` branch:

- `--tunnel cloudflared`: Cloudflare quick tunnel using the official `cloudflared` binary in `oracle/bin/` (git-ignored). It needs outbound access to Cloudflare's edge on port 7844.
- `--tunnel ssh`: SSH reverse tunnel to [localhost.run](https://localhost.run/) (outbound port 22), address `https://<id>.app.lhr.life`. Used when port 7844 is blocked.

**Security note.** The tunnel exposes only the oracle's SSE port (a server that answers `GET /events` and `GET /state` and nothing else, with CORS `*`). It does not expose the PC, any other port, keys or files. The address is random, changes when the tunnel restarts, and the free tunnel services are not guaranteed. Stop the tunnel by stopping the oracle. If the feed is unavailable the site hides the live number and shows the result from the chain.

## Using the app

Use a Wallet Standard wallet that supports Solana version 0 transactions, set to devnet, and get test SOL from the [Solana Devnet Faucet](https://faucet.solana.com/).

| View | What to do |
| --- | --- |
| **Live** | The camera feed with the counting line, the question, countdown, and the Under / Range / Over cards with live multipliers. Choose a stake and place a bet on the open round; the result appears between rounds. |
| **Replays** | The bundled clips with the counting overlay (fallback mode that works without any oracle). |
| **Cameras** | Registered cameras and their status. |
| **My bets** | The connected wallet's bets, payouts and refunds to claim. |
| **Rounds / proof** | Every round with its commitment, evidence hash and recount; links to Solana Explorer. |
| **Host a camera** | Register a camera for admin approval. |

## Built during the hackathon

Everything in this repository was written during the Dev3pack Solana hackathon (27–29 November 2026); there was no pre-existing project code. The build uses Anchor, `@solana/kit`, Codama, LiteSVM, YOLOX and hls.js. The AI coding agents Claude (lead) and Codex (builder) wrote the code, directed by the project owner.

Highlights added during the event:

- **Automatic payouts.** A permissionless `payout` instruction sends a bet's winnings (or refund) and its account rent only to `bet.owner`. The oracle calls it for every bet once the challenge window ends, so winners never have to claim. `claim` remains as a fallback.
- **Real-time counting.** YOLOX-tiny at 8 frames per second on 6 threads (it was YOLOX-S at 3 fps), chosen with the offline harness `npm -w oracle run eval:count` on recorded clips. The site's player is aligned with the oracle's position in the stream, so the counter ticks as a vehicle crosses on screen.
- **18 live cameras in 2 countries.** Louisiana DOTD interstates and Yogyakarta (Indonesia) city intersections. Every counting line was drawn by the owner on a marking page. Cameras in the viewer's own country are hidden.
- **Game screen.** The camera and bet panel sit side by side. A Crossline logo bumper plays between rounds, and the map flies to each new camera. The result card shows the winning side, the wallet's win or loss, a link to the round proof, and a share button. Sounds and vibration are optional: countdown beeps and a tick per counted vehicle.
- **Round proof.** Live rounds have a proof page with a boxed replay of the detections, the evidence hash and a browser recount.
- **Leaderboard.** Every settled round updates a leaderboard; demo bots are marked.
- **Economics.** A 2% fee is taken only when a round has both winners and losers. 20% of it goes to the camera host, 80% to the treasury. The landing page explains the model.
- **Infrastructure.** The oracle and bots use a private Helius devnet RPC (`RPC_URL` in the git-ignored `.env`). The web app retries public-RPC 429 responses with backoff.
- **Presentation.** The interface is in English and Turkish, with light and dark themes. Demo videos (English, Turkish, and English with Turkish subtitles) are built by the scripts in `demo/`.

## Credits and disclaimer

- Live video and camera names: Louisiana Department of Transportation and Development, via [511LA](https://511la.org/). Fallback clips: [TfL Open Data](https://tfl.gov.uk/info-for/open-data-users/) (Open Government Licence), "Powered by TfL Open Data".
- Replay clips ([Pexels license](https://www.pexels.com/license/)): `highway-a` (video 33763771), `street-b` (12294370), `nyc-d` (31936642), `istanbul-e` (35723393).
- YOLOX by Megvii (Apache-2.0).

Crossline is a **DEMO** for Solana devnet and uses test SOL only. It does not operate a gambling service or offer real-money wagering, which is regulated.

Project code is licensed under the [MIT License](LICENSE).

Replay show: pre-recorded footage counted offline, labelled DEMO.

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

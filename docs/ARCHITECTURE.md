# Crossline architecture

Crossline is a **DEMO** on Solana devnet using test SOL. The v3 program uses Anchor v1 and runs at `DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D`.

## Components

| Component | Responsibility |
| --- | --- |
| [Anchor program](../programs/traffic_bet/src/lib.rs) | Enforces camera approval, betting and settlement rules, and holds stakes in the round account. Derives Under, Range, or Over from the submitted count and the round's bounds. Handles claims, refunds, and fee distribution. |
| [Live oracle](../oracle/src/live-video.ts) | Runs one global round at a time on a randomly chosen approved Louisiana DOTD camera, avoiding consecutive rounds on the same camera. Opens and settles rounds, serves live counts, and publishes evidence and per-camera stats when started with `--publish`. |
| [Video ingest](../oracle/src/live-video-frames.ts) and [detector](../oracle/src/detect-yolox.ts) | FFmpeg decodes HLS and samples RGB frames at 8 FPS in live mode. YOLOX-tiny (6 threads) runs through ONNX Runtime on the camera's configured region of interest and detects cars, motorcycles, buses, and trucks. Camera sources and geometry are in [streams.json](../collab/streams.json). |
| [Shared counter](../client/src/counting.ts) | Matches box centers across samples by nearest distance with deterministic tie-breaking. Drops stale tracks and counts qualified tracks as they cross the finite camera-specific segment. The segment endpoints `[x1, y1, x2, y2]` are fractions of the frame dimensions. The browser runs the same logic through `recount`. |
| [Live count feed](../oracle/src/live-video.ts) | The oracle serves read-only `/events` (SSE) and `/state` (latest state) on `127.0.0.1:8787`. The localhost.run SSH reverse tunnel exposes that port. The oracle publishes the SSE URL in `live/endpoint.json` on the public `evidence` branch. |
| [Web app](../app/src) | React/Vite plays HLS from the camera source, draws the gold counting line, and shows the timer, pools, and result. It reads devnet state via RPC and builds wallet-signed bets and claims. The live count comes from SSE, and the round record comes from Solana. |
| [Codama client](../client) | `npm run client:gen` generates TypeScript account codecs, PDA helpers, fetchers, and instruction builders from the Anchor IDL for `@solana/kit`. The package also exports the shared counter and camera catalog. |
| [Demo bots](../oracle/src/bots.ts) | Three separate devnet wallets place small test-SOL bets and claim from completed rounds. |

## Data flow

```mermaid
flowchart LR
    HLS["Louisiana DOTD HLS"] -->|Live video| Web["React web app"]
    HLS --> FFmpeg["FFmpeg at 3 FPS"]
    FFmpeg --> Detector["YOLOX-tiny"]
    Detector -->|Detection boxes| Counter["Shared counter"]
    Counter -->|Crossings and count| Oracle["Live oracle"]
    Oracle -->|Create and settle rounds| Chain["Solana devnet program"]
    Oracle -->|Evidence JSON, camera stats, SSE URL| Archive["Public evidence branch"]
    Oracle -->|Read-only SSE| Tunnel["localhost.run SSH tunnel"]
    Tunnel -->|Live count and round events| Web
    Archive -->|Evidence and SSE URL| Web
    Chain -->|Round state and hashes via RPC| Web
    Web -->|Recount published boxes| Counter
    Web -->|Wallet-signed bets and claims| Chain
    Bots["Demo bots"] -->|Bets and claims| Chain
```

1. The oracle opens a round with a betting window of about 45 seconds. The range is based on the median of recent counts for that camera, with a default width of one vehicle on either side. The round's `clip_hash` stores `SHA-256(UTF-8("stream:<camera id>:<bets close>"))`, with the cutoff in Unix seconds.
2. Once betting closes, the oracle counts crossings for 30 seconds. It streams count updates during the window and builds an evidence JSON file with the source and window, detector, frame dimensions, sample rate, counter parameters, timestamped boxes, crossings, and final count.
3. The oracle recounts from the serialized evidence and submits the count and SHA-256 of those exact bytes to the program. With publishing enabled, it archives the same bytes as `live/<round id>.json` and updates per-camera stats on the public `evidence` branch. A typical round takes about 54 seconds including settlement.
4. The browser downloads the evidence, hashes its bytes, and recounts the boxes. Round proof compares the resulting hash and count with the on-chain values and separately compares the recomputed source commitment with `clip_hash`. If the live feed is unavailable, the result remains available from the chain.

## Accounts and PDAs

Text seeds use UTF-8, public keys use raw bytes, and round IDs use eight-byte little-endian encoding. Anchor derives a bump for each PDA.

| Account | PDA seeds | State and lifecycle |
| --- | --- | --- |
| `Config` | `"config"` | Singleton with admin, oracle, treasury, fee and host-share rates, challenge duration, and round count. |
| `Camera` | `"camera"`, host public key, camera name bytes | The host registers it as `Pending`. The admin can approve or suspend it. Stores the country code, round count, and host earnings. |
| `Round` | `"round"`, `u64_le(id)` | Holds stakes above its rent reserve. Stores camera, host, source commitment, `range_lo`, `range_hi`, schedule, status, bettor count, `pool_under`, `pool_range`, `pool_over`, settled count, evidence hash, winning side, and fee state. |
| `Bet` | `"bet"`, round public key, bettor public key | One stake per wallet per round. Stores the owner, round, outcome, amount, and placement time. The owner's claim closes the account and returns its rent. |

Under wins for `count < range_lo`, Range for `range_lo <= count <= range_hi`, and Over for `count > range_hi`. The demo fee is 2% of the combined pool when it contains both winning and losing stakes. Winners share the remaining pool in proportion to their stakes. The fee is split equally between host and treasury under the demo configuration. Void rounds and rounds with an empty winning pool refund every stake. If all stakes are in the winning pool, winners get back their stakes and the fee is zero.

## Trust boundaries

- **Program and signers.** The program restricts opening and settlement to the configured oracle. The camera host wallet cannot bet on its own camera. Settled claims and fee collection wait for the challenge window, which defaults to 30 seconds.
- **Oracle and evidence.** The oracle selects the source and timing and submits the count. The source commitment binds the camera ID and betting cutoff. Hash and recount comparisons establish consistency with the submitted result and published detections. Accuracy depends on the camera feed, detector, and oracle.
- **Live display.** The tunnel serves the read-only count feed. Wallet signatures and settlement transactions use Solana RPC. The on-chain count controls payouts.
- **Admin and expiry.** The admin can void an open round with an unusable capture or a settled round during its challenge window. Anyone can expire an open round after its settlement deadline. Bettors then claim their refunds through the program.

## Devnet deployment

The [devnet runbook](RUNBOOK.md) covers setup, oracle and bot operation, the SSE tunnel, and program upgrades. The [throttled buffer uploader](../oracle/src/upload-buffer.ts) is available when the public devnet RPC rate-limits bulk deploy writes.

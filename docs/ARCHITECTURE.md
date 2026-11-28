# Crossline architecture

Crossline is a **DEMO** on Solana devnet using test SOL. The Anchor program ID is `DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D`.

## Components

| Component | Responsibility |
| --- | --- |
| [Anchor program](../programs/traffic_bet/src/lib.rs) | Registers cameras, enforces round and signer rules, holds stakes in the round account, and handles settlement, claims, refunds, and fee distribution. Over wins when the submitted count exceeds the round line. Under wins at or below the line. |
| [Oracle](../oracle/src) | The bundled mode in `run.ts` checks the clip and evidence, reruns the count from evidence, opens the round with the clip hash, then submits the count and evidence hash after the counting window. The live mode in `live.ts` opens rounds for TfL JamCams and waits for a newer clip after the betting cutoff. It counts the clip and publishes the MP4, evidence JSON, and camera stats to the public `evidence` branch before submitting settlement. |
| [Counter](../client/src/counting.ts) | `trackAndCount` matches box centroids across sampled frames and counts qualified line crossings. It filters short-lived tracks, drops tracks after missed samples, and merges crossings close in both time and position along the line. `recount` runs the same logic on the dimensions, parameters, and detections in the evidence JSON. The oracle's [default detection pipeline](../oracle/src/pipeline.ts) samples at 10 FPS and uses YOLOX-S to produce boxes. |
| [Web app](../app/src) | The React/Vite app reads devnet round and camera state, builds wallet-signed bets and claims, and shows the replay with box overlays and the running count. The round detail page compares the published material with the round's hashes and settled count. |
| [Codama client](../client) | `npm run client:gen` regenerates the TypeScript account codecs, account fetchers, PDA helpers, and instruction builders from `idl/traffic_bet.json` for `@solana/kit`. `@traffic-bet/client` re-exports the generated code alongside the shared counter and the round PDA helper. |

## Data flow

```mermaid
flowchart LR
    Bundle["Bundled clips and evidence"] --> Oracle["Oracle"]
    TfL["TfL JamCam clip after cutoff"] --> Detector["Oracle detector pipeline"]
    Detector -->|Sampled boxes| Counter["Shared counter"]
    Counter -->|Count and crossings| Detector
    Detector -->|Clip and evidence| Oracle
    Oracle -->|Publish live clip, evidence, and stats| Archive["Public evidence branch"]
    Oracle -->|Sign round creation and settlement| Client["Codama client and Solana Kit"]
    Client -->|Send transactions| Program["Anchor program on devnet"]
    Program -->|Account state via RPC| Client
    Client -->|Decoded accounts| Web["React web app"]
    Web -->|Build bet and claim instructions| Client
    Wallet["Player wallet"] -->|Sign bets and claims| Client
    Bundle -->|Replay and evidence| Web
    Archive -->|Live replay and evidence| Web
    Web -->|Recount published boxes| Counter
    Counter -->|Recomputed count| Web
```

Bundled rounds store `SHA-256(clip bytes)` in `Round.clip_hash`. Live rounds store `SHA-256` of the UTF-8 string `tfl:<cameraId>:<betsCloseAt>`, where `betsCloseAt` is Unix time in seconds. Both modes store the SHA-256 of the exact evidence JSON bytes in `Round.evidence_hash` at settlement. The live replay's MP4 hash is recorded in the evidence.

## Accounts and PDAs

Seeds are listed in order. Text uses UTF-8, public keys use their raw bytes, and the round ID uses eight-byte little-endian encoding. Anchor derives and stores the bump for each PDA.

| Account | PDA seeds | State and lifecycle |
| --- | --- | --- |
| `Config` | `"config"` | Singleton with admin, oracle, treasury, fee and host-share rates, challenge duration, and the next round ID. |
| `Camera` | `"camera"`, host public key, camera name bytes | The host registers it as `Pending`. The admin sets its status, and only `Approved` cameras can open rounds. Stores the country code, round count, host earnings, and registration time. |
| `Round` | `"round"`, `u64_le(id)` | The oracle creates it using the current `Config.round_count`. Holds stakes above the rent reserve and stores the camera, host, opening commitment, line, deadlines, pools, settlement result, and fee state. |
| `Bet` | `"bet"`, round public key, bettor public key | One stake per wallet per round. Stores the owner, round, side, amount, and placement time. The owner's claim closes the account and returns its rent. |

## Trust boundaries

- **Program and signers.** The program enforces the configured oracle's authority to create and settle rounds, betting and settlement deadlines, and stake and payout rules. It blocks a registered host wallet from betting on its own camera. Settled claims and fee collection wait for the challenge window. Winners share the pool after fees in proportion to their stakes. Void rounds and settled rounds with an empty winning pool refund stakes.
- **Oracle and source.** The oracle selects the source and schedule and supplies the count and evidence hash. The program accepts those settlement inputs from the configured oracle. Clip selection, detector accuracy, and TfL clip timestamp handling are off-chain. Bundled clips and their evidence are public before the round closes.
- **Browser and published files.** The browser hashes the downloaded evidence and independently recounts its boxes. It compares bundled clip bytes with the on-chain clip hash. For live rounds it checks the source commitment against the on-chain value and compares the downloaded clip hash with the value in the evidence. These checks establish consistency with the published bytes and round data. Whether the boxes accurately represent the traffic is a question for replay inspection or independent detection.
- **Admin and challenge handling.** The admin manages camera approval and config and can void an open round or a settled round during its challenge window. Disputes depend on admin review. Anyone can expire an open round once its settlement deadline has passed, allowing bettors to claim refunds. The fee rate comes from config at settlement. The challenge duration, treasury, and host share come from the current config when their respective instructions use them.

## Devnet deployment

The public devnet RPC can rate-limit bulk program uploads with HTTP 429. The operator can use [the throttled buffer uploader](../oracle/src/upload-buffer.ts) with a prepared Loader-v3 buffer and the built `target/deploy/traffic_bet.so`. Run `npx tsx oracle/src/upload-buffer.ts` from the repo root. It sends 900-byte writes one at a time at four per second by default (`--per-sec` adjusts the rate), rereads the on-chain buffer, and resends chunks whose bytes differ. After `COMPLETE`, the operator finishes with `solana program deploy` using the uploaded buffer as documented in the script header.

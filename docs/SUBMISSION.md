# Crossline hackathon submission

## Project name

Crossline

## One-liner (100 characters or fewer)

Predict live traffic counts with test SOL on Solana devnet.

## Short description (300 characters or fewer)

Crossline runs one round at a time on a live Louisiana traffic camera. Players stake test SOL on Under, Range, or Over and watch the vehicle count. A Solana devnet program holds stakes and settles each round using the oracle's count and evidence hash.

## Long description

Crossline is a Solana devnet demo that runs one global round at a time, roughly every 54 seconds. The oracle picks a Louisiana DOTD traffic camera at random, avoiding consecutive rounds on the same camera. Before betting opens, it posts a schedule, a vehicle-count range based on recent counts for that camera, and a commitment to the camera ID and betting cutoff.

Players connect Phantom on devnet and stake test SOL on Under, Range, or Over. Under wins below the range, Range includes both endpoints, and Over wins above it. Each wallet can bet once per round. The program holds stakes in the round account.

After betting closes, the oracle samples 30 seconds of live video. YOLOX detects vehicles, and a shared tracker counts crossings of an angled segment configured for the camera. A tunneled Server-Sent Events feed updates the live count. Demo bots use separate devnet wallets to place small bets and claim after rounds settle. At settlement, the oracle submits the final count and evidence hash, and the program derives the winning outcome. Winners can claim after the challenge window. The camera host receives half of any round fee and cannot bet on its own camera.

On the Round proof page, the browser recomputes the source commitment and the hash of the archived detection evidence, then recounts crossings from the published boxes. These comparisons check consistency with the on-chain record. The count still depends on the oracle and detector. The game uses test SOL only.

## Tech stack

- TypeScript, React, Vite, and CSS for the web app.
- Anchor v1 and Rust for the Solana program, with LiteSVM for program tests.
- `@solana/kit` 8 and Codama-generated client bindings.
- Phantom via Wallet Standard for devnet wallet connection.
- Node.js and TypeScript for oracle and demo bot scripts.
- Louisiana DOTD public HLS streams via 511LA, with hls.js for playback.
- FFmpeg sampling, YOLOX-S with ONNX Runtime for detection, and a shared TypeScript tracker.
- A read-only Server-Sent Events feed through a localhost.run SSH tunnel and a public Git evidence archive.

## Solana usage

The Anchor program escrows test SOL in the round account and records cameras, rounds, and bets in program-derived accounts. It enforces the betting cutoff, host restriction, and settlement windows, derives the winning outcome, and releases payouts, refunds, and fee shares under its instruction rules. The client reads public accounts and submits wallet-signed transactions. The devnet program ID is `DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D`.

## What was built during the hackathon

During the Dev3pack Solana hackathon on 27–29 November 2026, the team built the Crossline web app, the Anchor program and devnet deployment, the Codama client, and the Louisiana live-camera integration. The build includes the oracle and demo bots, live counts and camera transitions, browser replays and evidence recounts, the Round proof page, and camera registration.

## Links

- [Repository](https://github.com/hsankc/traffic-bet)
- [Live app](https://hsankc.github.io/traffic-bet/)
- [Program on Solana Explorer (devnet)](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet)
- Demo video `TODO(owner)`

## Team

Hasan Kaşıkcı (solo). Built with Claude Code and Codex as coding agents (see AGENTS.md).

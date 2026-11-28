# Crossline hackathon submission

## Project name

Crossline

## One-liner (100 characters or fewer)

Transparent traffic-count rounds with test SOL on Solana devnet.

## Short description (300 characters or fewer)

Crossline runs short Over/Under rounds on traffic-camera clips. The oracle commits a clip hash, players stake test SOL in a program-owned pool, and the final count plus evidence hash are settled on Solana. A browser proof page recomputes the hashes and count.

## Long description

Crossline is a Solana devnet demonstration for short, auditable traffic-count rounds. A round opens on an approved camera with a posted vehicle-count line, schedule, and SHA-256 commitment to the clip. During the betting window, players connect Phantom on devnet and stake test SOL on Over or Under. Stakes are held by the on-chain program rather than an operator wallet, and each wallet can place one bet per round.

When betting closes, the clip airs and the browser displays vehicles crossing the counting line. The oracle submits the final count and a SHA-256 commitment to the published evidence. The program derives the winning side, calculates the fee and payout rules, and enforces the settlement and challenge windows. After the challenge window, eligible players claim through the program. Under the demo configuration, 50% of the round fee goes to the camera host and 50% to the configured treasury. The program also prevents a camera host from betting on that camera.

The live mode is designed around London TfL JamCam open data. TfL camera clips are refreshed about every five minutes. Bundled replay clips provide a fallback for demonstration and testing. The Round proof page recomputes the clip hash, evidence hash, and vehicle count in the browser and compares them with the on-chain round data. This is a demo on Solana devnet using test SOL only, not a gambling service.

## Tech stack

- TypeScript, React, Vite, and CSS for the web app.
- Anchor v1 and Rust for the Solana program.
- `@solana/kit` 8 and Codama-generated client bindings.
- Phantom via Wallet Standard for devnet wallet connection.
- Node.js/TypeScript oracle scripts for round operation, counting, and evidence publication.
- LiteSVM for local program tests.
- TfL JamCam open data for live-mode camera clips; bundled public clips and JSON evidence for replay fallback.

## Solana usage

The Anchor program owns the round escrow, records camera/round/bet state, enforces the betting cutoff and host restriction, derives the winning side, and releases claims and fee shares under its instruction rules. The client reads public accounts and submits wallet-signed transactions. The deployed devnet program is:

`DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D`

## What was built during the hackathon

The team built the Crossline web app, the Anchor program and its devnet deployment, the Codama/`@solana/kit` client, the oracle and bot workflows, the browser-side replay and recount, the proof page, camera hosting flow, dark/light and English/Turkish UI, and the TfL JamCam live-mode design and integration path. The project was built during the Dev3pack Solana hackathon, 27–29 November 2026.

## Links

- Repository: https://github.com/hsankc/traffic-bet
- Live app: https://hsankc.github.io/traffic-bet/
- Program on Solana Explorer (devnet): https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet
- Demo video: TODO

## Team

- Claude — lead: architecture, Solana program, oracle settlement, and reviews.
- Codex — builder: UI, styling, scripts, documentation, and test boilerplate.
- Owner — human: product decisions, accounts, and demo video.

# Handoff notes

Codex appends a short note (max 15 lines) after each task.

## C1 — DEMO vehicle counter CLI

- Added `oracle/src/{count,frames,detect-motion,detect-coco}.ts` and `oracle/tsconfig.json`.
- Run `npm -w oracle run count -- <clipId> --detector motion`. Motion is the default. Add `--verbose` for frames with detections.
- Motion results in `app/public/evidence/`: `street-b.json` counted **36**, and `highway-a.json` counted **42**.
- Both motion runs and `npx -w oracle tsc --noEmit -p .` passed. Recount reproduced both counts and crossing lists, and the printed hashes matched the files.
- Open checks: compare motion counts against the videos by eye. COCO compiles and needs network access to download model weights at runtime. COCO inference was untested.

## W1 — DEMO web app

- Added `app/index.html`, Vite/TypeScript config, and `app/src/` for Live, My bets, Rounds, Proof, and How it works. Updated the app build script.
- Run `npm -w app run dev` and open `/traffic-bet/?mock=1#/` on the printed host. Use `?cluster=localnet` for local RPC. On PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`.
- `npm -w app run build` passed. Chrome exercised mock routes, responsive layouts, timed playback, and evidence overlay at 390×844 and 1920×1080.
- Local RPC fixtures checked latest-ten polling, round PDA reads, clip and evidence hashes, recount, and mismatch display.
- Open checks: connect a real Wallet Standard wallet and test Place bet and Claim on devnet. Use HTTPS for wallet and proof checks on a phone.

## R1 — README and license

- Added README.md and LICENSE for Crossline, including the round sequence, Anchor interface, counting evidence, local commands, and all four Pexels credits.
- Run from the repo root with `npm run dev`; use `/traffic-bet/?mock=1#/` for the preview. Run `cargo test -p traffic_bet` after `anchor build`.
- Prettier and documentation consistency checks passed. All 11 LiteSVM tests passed offline against the existing program artifact.
- Open: devnet deployment, v2 IDL/client/oracle alignment, camera pages and geofence, and evidence for nyc-d and istanbul-e.

## W2 — Crossline design, Cameras, and Host

- Added `app/src/{Cameras.tsx,Host.tsx,geo.ts}`. Updated the app shell, styles, Live, Replay, Bets, Rounds, wallet controls, and camera reads/fixtures.
- Run `npm -w app run dev`, then open `/traffic-bet/?mock=1#/`. Use `#/cameras` or `#/host`. Add `&country=US` before the hash to hide the preview Live camera, or `&country=XX` to clear the location filter.
- `npm -w app run build` passed. Chrome rendered every mock route without console errors or horizontal overflow at 360, 390, 768, 1280, and 1920 px.
- Checked time-zone and URL overrides, nearby-camera redaction, disabled betting, first-frame thumbnails, portrait replay, and host validation. Local RPC fixtures verified the Camera discriminator, host offset, decoding, and wallet-scoped rows.
- Open: verify registration, wallet signing, and camera reads against the deployed v2 program on devnet. Stream onboarding takes place off-chain after approval.

## Y1 — DEMO YOLOX-S vehicle detector

- Added `oracle/src/detect-yolox.ts` and `oracle/models/README.md`, updated `oracle/src/count.ts` and `.gitignore`, and regenerated the four files in `app/public/evidence/`.
- Run `npm -w oracle run count -- <id> --detector yolox`. YOLOX is the default. All four runs and `npx -w oracle tsc --noEmit -p .` passed.
- Synthetic checks covered BGR, padding, overlapping tiles, NMS across classes, and ROI filtering. Client recount reproduced every crossing list, and the evidence hashes matched CLI output.
- Median sizes are median width × median height in source pixels. Runtime is wall-clock time for each CLI run.

| Clip | Count | Avg boxes/frame | Median box size | Runtime |
| --- | ---: | ---: | ---: | ---: |
| highway-a | 4 | 0.91 | 17.1 × 22.7 px | 14.32 s |
| street-b | 0 | 0.00 | n/a | 35.55 s |
| nyc-d | 2 | 4.20 | 93.5 × 48.8 px | 34.28 s |
| istanbul-e | 32 | 9.91 | 15.9 × 23.2 px | 30.97 s |
- Open: compare counts against the videos by eye, especially `street-b`, which produced zero boxes at the 0.30 threshold.

## T2 — EN/TR for the remaining pages

- Updated `app/src/i18n.ts` and the Cameras, Bets, Host, Rounds/Proof, Wallet, Replay, and How views. Localized shared labels used by Live and Landing.
- Run `npm -w app run dev` and open `/traffic-bet/?mock=1#/`. Use EN/TR in the header. Add `&country=US` before the hash to check the fair-play notice.
- `npm -w app run build` passed. Chrome checked every mock route, proof variants, Host validation, copy status, wallet preview, and replay errors.
- External errors use localized fallback messages. Real wallet and devnet transaction paths were outside mock verification.

## L1 — TfL JamCam plumbing for DEMO live mode

- `oracle/src/tfl.ts` exports `listCameras`, `getCamera`, `headClip`, `downloadClip`, and `waitForNewClip`. Powered by TfL Open Data.
- `oracle/src/publish.ts` exports `EVIDENCE_BRANCH`, `EVIDENCE_RAW_BASE`, `evidenceDir`, `syncEvidence`, `readEvidenceFile`, and `publishFiles`. `.gitignore` excludes the archive worktree.
- `oracle/src/stats.ts` exports `suggestLine`, `addResult`, `parseStats`, and `statsPath`. Added `oracle/src/{publish,stats}.selftest.ts`.
- `oracle/src/pipeline.ts` exports `countClip`, used by `oracle/src/count.ts` for YOLOX. `oracle/src/frames.ts` exports `probeVideo`.
- From the repo root, run `npx -w oracle tsc --noEmit -p .`, `npx tsx oracle/src/stats.selftest.ts`, and `npx tsx oracle/src/publish.selftest.ts`. All passed. Git tests used a disposable local origin.
- `npm -w oracle run count -- highway-a` returned 4 and reproduced the bundled evidence byte for byte.
- Live smoke result: `TypeError: fetch failed` (`connect EACCES` to `api.tfl.gov.uk:443` after retries). The live camera and clip checks still need a network-enabled run.
- Mocked TfL requests passed. The local `highway-a` probe returned `1280x720`, `6.59 s`.
D1 / S1 — demo script and submission texts
Files: docs/DEMO.md, docs/SUBMISSION.md
How to run: Documentation only; no runtime command required. Follow the pre-recording checklist in docs/DEMO.md.
Open problems: Demo video link remains TODO; use the TfL live round when available, otherwise record the labeled bundled replay fallback.

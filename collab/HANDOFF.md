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

## U1 — Counter tests and architecture

- Added `client/test/counting.test.ts`, the test script in `client/package.json`, and `docs/ARCHITECTURE.md`.
- From the repo root, run `npm -w client test`. On this PowerShell setup use `npm.cmd -w client test`.
- Result on Node 24.11.1 was 10 passed, 0 failed, including all three bundled evidence recounts.
- Open problems for U1: none.

## LV1 — Continuous live video (DEMO, devnet test SOL)

- Catalog and display configuration are in `collab/streams.json`, `client/src/live-video.ts`, and `app/public/live/config.json`. Three attributed Caltrans HLS endpoints came from the official District 3 catalog. Zone coordinates are provisional.
- UI is in `app/src/{Live,LivePlayer,Rounds}.tsx`, `app/src/{chain,i18n,media}.ts`, and `app/src/styles.css`. Replays are at `#/live?view=replays`. The existing country filter applies.
- Oracle changes are in `oracle/src/{live-video,live-video-frames,detect-yolox,setup}.ts` and `oracle/package.json`. Video cameras use the existing operator wallet as host. Evidence JSON is written to the ignored `app/public/evidence/live/` directory.
- From the root, run `npm -w app run build`, `npx --offline -w oracle tsc --noEmit -p .`, and `npm -w oracle run live:video -- --file app/public/clips/nyc-d.mp4`. In PowerShell use `npm.cmd` / `npx.cmd` if script signing blocks the shims.
- All three commands passed. The dry run simulated the schedule and median, decoded 300 frames at 5 fps (640×277), counted 10 crossings, and reproduced the count from the serialized evidence.
- Offline Chromium passed at 360/390/1440 px in EN/TR and both themes with local HLS and mocked RPC/SSE. Tested the overlay, camera tabs, live counts, countdown/pools/bet slip, recent results, and Replays. Vite reported its bundle-size warning.
- For Claude on devnet, use `npm -w oracle run setup -- --live-video-only`, then `npm -w oracle run live:video`. Add `-- --camera caltrans-bryte-bend` for a single camera or `-- --publish` to enable the evidence worktree publisher.
- Open: verify live HLS playback/CORS, ffmpeg throughput, camera-zone placement, Safari native playback, devnet transactions, and evidence publishing. Incomplete windows are left eligible for permissionless expiry. Evidence includes detections and crossings. MP4 capture was omitted.
- ntfy.sh's free limits cannot sustain 1 Hz continuously. The publisher honors `Retry-After`. A hosted ntfy endpoint can be set via `baseUrl` in `app/public/live/config.json`; an optional publish token comes from `NTFY_TOKEN`.

## M3A — Camera transition (DEMO)

- Added `app/src/WorldTransition.tsx`, `app/src/world-transition.css`, `app/src/worldDots.ts`, `app/src/WorldTransition.demo.md`, and `scripts/gen-world-dots.mjs`.
- Mount in the positioned camera stage per the demo notes. Regenerate the 21,837-byte land mask with `node scripts/gen-world-dots.mjs`.
- `npm.cmd -w app run build` and `node_modules/.bin/tsc.cmd -b app --incremental false` passed. Vite reported its bundle-size warning.
- Standalone Chromium checks passed at 360/390/1440 px in both themes, including destination centering, fade completion, and reduced motion.
- Open: mount the component in the lead-owned live camera switcher.

## D2 — Current product documentation

- Updated `docs/DEMO.md`, `docs/SUBMISSION.md`, and `docs/ARCHITECTURE.md` for v3 Under/Range/Over, Louisiana live rounds, angled segment counting, SSE via localhost.run, evidence, bots, and world-map transition.
- Documentation only; no runtime command required. The demo checklist uses the RUNBOOK live-video and bots commands.
- Open: `TODO(owner)` team/demo ownership fields remain for the owner to fill.


## D2 — Current live demo documentation

- Updated `docs/DEMO.md`, `docs/SUBMISSION.md`, and `docs/ARCHITECTURE.md` for the v3 Louisiana live game.
- How to run: follow the daylight recording checklist in `docs/DEMO.md` and the oracle, bots, and localhost.run checks in `docs/RUNBOOK.md`.
- Open: record the demo and fill in both `TODO(owner)` fields in the submission. Round proof still shows legacy threshold and two-pool fields. Film the commitment, evidence hash, and recount comparisons.

## V1 — Live demo video pipeline

- Added `demo/voiceover.json`, `demo/{tts,record,build,common}.mjs`, and `demo/README.md`. Ignored `demo/out/`.
- Run `node demo/tts.mjs` (or add `--engine windows`), `node demo/record.mjs`, then `node demo/build.mjs` during Louisiana daylight. Output is `demo/out/crossline-demo.mp4`.
- For the Range and +0.05 shot, attach to dedicated Chrome with an eligible connected devnet wallet as described in `demo/README.md`. The recorder follows the recorded round into its proof.
- `node --check` passed for all four scripts. Offline FFmpeg checks passed for frame holds, captions, concatenation, audio padding, normalization, and fades.
- Open: run the live capture and synthesis on the lead's desktop. The sandbox could not initialize Windows Speech's default audio device, and Gemini and the live site were untested here.

## RS1 — DEMO world camera replay show

- Files: `oracle/src/{replay-show,replay-catalog,show-feed,setup,live-video,stats}.ts`, `oracle/package.json`, `README.md`, `docs/RUNBOOK.md`, generated `app/public/clips/world.json` and 19 world evidence files.
- Ran `npx tsx oracle/src/replay-prep.ts collab/world-meta.json` offline. Verified both hashes and recounts for 19 world and 3 legacy clips. Oracle/app typechecks, local SSE and the live-video file test passed. Run `CLUSTER=devnet npm -w oracle run replay:show` after setup. Flags: `--rounds N` (0 runs indefinitely), `--bet-secs 22`, `--range-width 1`, `--port 8787`, `--dry`.
- Open: devnet remains untested. `street-b` is absent. Live Game plays the world catalog, and Replays displays the legacy clips. Commons authors for Paris and Tokyo are unlisted, and the Tomaszów credit needs confirmation.
- `npm -w oracle run replay:show -- --dry` output.<br>`world-mexico-city duration=30s window=30s expected=23 clip SHA-256=OK evidence SHA-256=OK recount=OK range=4-6`<br>`world-hastings duration=28s window=28s expected=6 clip SHA-256=OK evidence SHA-256=OK recount=OK range=22-24`<br>`world-sofia duration=30s window=30s expected=17 clip SHA-256=OK evidence SHA-256=OK recount=OK range=14-16`

| World clip | Vehicles / boxes per frame | World clip | Vehicles / boxes per frame | World clip | Vehicles / boxes per frame | World clip | Vehicles / boxes per frame |
| --- | --- | --- | --- | --- | --- | --- | --- |
| chiang-mai | 20 / 13.5 | prague | 20 / 15.0 | dunafoldvar | 8 / 2.2 | paris | 24 (cap) / 4.3 |
| jijiga | 16 / 5.8 | liverpool | 19 / 3.1 | tomaszow | 12 / 7.6 | tokyo | 2 (below 3) / 0.3 |
| augsburg | 23 / 8.7 | mexico-city | 23 / 4.1 | sofia | 17 / 12.5 | london | 9 / 6.5 |
| tel-aviv | 24 (cap) / 17.8 | kumasi | 19 / 5.4 | hastings | 6 / 0.6 | kassel | 24 (cap) / 7.4 |
| bangalore | 22 / 13.2 | qom | 14 / 7.3 | guadalajara | 9 / 0.7 | — | — |

## TR1 — Turkish README
- Files: README.tr.md, collab/HANDOFF.md.
- Review: open README.tr.md in a Markdown preview. No commands to run.
- Open problems: none.

## CT1 - Offline vehicle counting evaluation
- Files: oracle/src/eval-count.ts, oracle/package.json, oracle/src/live-video-frames.ts, oracle/src/detect-yolox.ts, client/src/counting.ts, client/test/counting.test.ts, eval/report.md.
- Run: `npm -w oracle run eval:count -- --sweep` from the repo root for all 36 settings. For one clip, use `npm -w oracle run eval:count -- --clip "la-us61-goodwood-1.ts" --fps 3 --upscale 2 --min-score 0.35 --anchor bottom`.
- Verify: `npm -w client test` passes all 12 tests. Oracle TypeScript check passes.
- Open: Supply human totals in eval/truth.json to measure count accuracy. Human crossing timestamps and live delivery measurements are needed to check the one-second target. The sweep measures the YOLOX path.

## CT2 — Dense traffic counting

- Updated `client/src/counting.ts`, `client/test/counting.test.ts`, `oracle/src/detect-yolox.ts`, `oracle/src/eval-count.ts`, `eval/report-ct2.md`, `collab/HANDOFF.md`.
- Run `npm -w client test` (17 passed) and `npm -w oracle run eval:count -- --sweep2` (16 grid settings × 10 clips, plus thread and NMS trials).
- Reproduce the throughput choice with `npm -w oracle run eval:count -- --model tiny --threads 6 --fps 8 --tracker iou-v2 --nms-iou 0.45`. Mean 56.9 ms/frame, with a slowest clip of 93.0 on Pingit (25.6% headroom). All 10 clips sustained 8 fps.
- Tiny/v2 with eight threads also sustained 8 fps on all clips, with 14.6% worst-clip headroom. At 12 threads it averaged 72.8 ms/frame at IoU 0.45 and missed real time on Gambiran (152.9).
- Short detector timings, ms/frame at 4/8/12/14 threads were 148.0/214.7/298.8/538.3 for S and 156.5/113.8/115.9/166.1 for tiny. Gambiran counted 5 with tiny/v2 at IoU 0.45, 0.55 and 0.65.
- Open: no human totals in `eval/truth.json`. Accuracy and MAE are unmeasured. The 6-thread reserve cleared the cutoff by 0.75 ms/frame on these recordings. Live adoption is the lead's decision.
- Changed code type-checks. The full oracle check reports TS2339 in `oracle/src/payout-sweep.ts:20` on `MaybeAccount.data`.

RT1: rebuilt README.tr.md from current README.md with synchronized structure and Turkish headings/prose; protected code, links, paths and diagrams preserved. Verify rendering if needed.

## RT2 - Turkish README
- Files: README.tr.md, collab/HANDOFF.md.
- Review: open README.tr.md in a Markdown preview. No setup or commands are required.
- Checked: source structure, protected literals and code blocks, Mermaid structure, and all 16 in-page targets. The language switch points to README.md.
- Open: GitHub preview was not rendered.

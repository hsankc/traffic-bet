# Live mode plan (TfL JamCams) — handoff for the next model

Status 28 Nov 2026 ~00:20 TRT. Program v2 (`DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D`) is NOT on devnet yet: `scripts/deploy-devnet.sh` is running in the background (log `C:\Users\hasan\tb-deploy.log`); public RPC rate-limited us (HTTP 429), so do not hammer it. Wallet `BuiNfCgpr2LH4qhxGomdaEW5FYpPFUJhYdstkeWUfbb1` has ~8.6 SOL (+ ~1.9 SOL in stale buffer `4LMHTkajZFHRtbWG9HNyjz5zx7ufFqTenRAM2F2r89Lk`, close it later with `solana program close <addr> --bypass-warning`).

## Source
- TfL open data (attribution "Powered by TfL Open Data"): `GET https://api.tfl.gov.uk/Place/Type/JamCam` → 889 cameras; `additionalProperties` has `available`, `imageUrl`, `videoUrl` (S3, ~10 s MP4, 352x288, 25 fps), `view`. Each clip is replaced every ~5 min (check `Last-Modified` with HEAD). Clips have a burned-in timestamp.
- Good cameras: 00001.08750 Hyde Park Corner/Park Lane, 00001.07387 Euston Rd/Conway St, 00001.04245 Blackfriars Rd/St George, 00001.06510 Baylis Rd/Westminster Bridge Rd, 00001.07367 Marylebone Rd/York Gate, 00001.06500 Chelsea Embankment. Country GB, city London.
- Bash `curl` reaches api.tfl.gov.uk and S3; nyctmc/caltrans were unreachable.

## Round design (no program change)
- Bet on the NEXT clip a camera publishes. `create_round`: `clip_hash` = sha256(`tfl:<cameraId>:<betsCloseAt>`) (source commitment), `bets_close_at` = now + 60–90 s, `window_end_at` = bets_close_at + 1, `settle_deadline` = + 15 min, `line` = rounded median of the camera's last counts (fallback from first few counts).
- After bets close, poll HEAD every 10 s until `Last-Modified` > bets_close_at; download, YOLOX count (`oracle/src/detect-yolox.ts`, one tile is enough at 352x288; ROI = whole frame minus the timestamp/TfL logo strips), write evidence (`Evidence` from `client/src/counting.ts` + `source: { provider: 'tfl', cameraId, videoUrl, lastModified, clipSha256 }`), settle with evidence hash. If no new clip before the deadline, leave it: anyone can `expire_round` → refunds.
- Stagger 6 cameras so a round is always open. Each camera needs an on-chain Camera account (setup registers them like the demo clips; host wallets under keys/hosts/).
- Archive clip + evidence + per-camera stats JSON to a public `evidence` git branch and push; web reads them from `https://raw.githubusercontent.com/hsankc/traffic-bet/evidence/live/...` (CORS ok). Stats: last 20 counts, mean, median, over-hit rate.

## Work split
- Codex (gpt-6.2-sol medium): `oracle/src/tfl.ts` (camera list, latest clip + Last-Modified, wait-for-next), `oracle/src/publish.ts` (git worktree of `evidence` branch, add files, commit, push), `oracle/src/stats.ts`.
- Lead: `oracle/src/live.ts` round loop (create/settle — money path), setup for TfL cameras, web Live board (list of open rounds across cameras, latest TfL clip looping as the feed, stats panel with sparkline, bet on any open round), README "Live mode" section.
- Keep demo clips as a Replay/fallback mode.

## Frontend rules
Owner owns taste: black-gold dark / cream-gold light, EN default + TR, no overflow at 360/390/1440, intro logo animation stays. Claude does visible UI; Codex only plumbing/translation.

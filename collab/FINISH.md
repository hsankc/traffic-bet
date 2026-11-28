# FINISH — everything working before the owner wakes up (Sat 28 Nov)

Goal: Crossline works end to end like the reference live-prediction games (own name and black-gold design): a live traffic camera playing, a counting zone on it, ~55 s rounds back to back, Under / Range / Over bets on devnet, live count on screen, result between rounds, payouts claimable. Submission deadline Sun 29 Nov 08:00 TRT. Owner decisions: project = Crossline (keep building it); team info = `TODO(owner)`; a cloudflared quick tunnel for the live-count SSE is allowed if it exposes ONLY the read-only SSE endpoint (document it in README). Demo-clip mode must keep working as the fallback at every step.

Work in `C:\Users\hasan\traffic-bet` only. Push to main after each milestone. After each milestone, end your turn with a 3-line Turkish report (what works, what was verified, what is next).

## M1 — Live video on real cameras (devnet)
Codex LV1 code is in the tree (uncommitted). Switch `collab/streams.json` + `client/src/live-video.ts` to 3–5 verified Louisiana DOTD HLS streams (attribution), place the zone/line per camera, `npm -w oracle run setup -- --live-video-only`, run `live:video` on devnet, confirm: rounds open ahead, close, settle with evidence; the site plays the HLS with the zone, shows the live count (SSE via tunnel) and pools. Check 360/390/1440, EN/TR, both themes. Commit + push.

## M2 — Program v3: Under / Range / Over
Three disjoint outcomes and pools: Under if count < lo, Range if lo <= count <= hi, Over if count > hi. Round stores `range_lo`, `range_hi`. Generalise fee/payout/refund math; keep every existing safety rule (host cannot bet, challenge window, void, expiry refunds, one bet per wallet per round, fee only when there are winners and losers). Update + extend LiteSVM tests (all must pass). Upgrade the devnet program with `oracle/src/upload-buffer.ts` then `solana program deploy --buffer keys/deploy-buffer.json --program-id target/deploy/traffic_bet-keypair.json --url devnet --use-rpc` (a fresh buffer keypair if the old one was consumed). Regenerate the Codama client, update oracle (range = median of recent counts ± 1), bots and web. Old v2 rounds can be ignored. Commit + push.

## M3 — Game screen
Full-bleed live video; header "How many vehicles?" with camera name + city + LIVE chip; gold counting zone; countdown ring; bottom bet panel with Under / Range / Over cards (range shown, live pari-mutuel multipliers), stake chips, "Bet on the next round"; live bets feed for the open round (from on-chain bet accounts / events); result banner for 3 s between rounds (count + winning outcome); camera switcher with a short world-map zoom transition (own SVG dot map). EN/TR, light/dark, no overflow at 360/390/1440, no console errors. Commit + push.

## M4 — Liveliness and stats
Bots betting small random amounts on every live round and claiming; per-camera stats panel (last counts, mean, outcome hit rates). Commit + push.

## M5 — Docs and final checks
README: what it is, live mode, cameras + attribution, program address + Explorer link, how to run oracle/bots/tunnel, trust model, built during the hackathon, `TODO(owner)` for team, demo video TODO. Update docs/DEMO.md and docs/SUBMISSION.md. Pages deploy green. Final browser pass on the deployed site.

## M6 — Leave it running
Leave oracle (live:video), bots and the tunnel running in the background with logs in `C:\Users\hasan\crossline-logs\`, and write `docs/RUNBOOK.md` (how to check, restart, stop). Report the final status.

## Game loop decision (owner, Sat 28 Nov) — one global show, cameras rotate
Confirmed from the reference's "How to play": every ~55 s a NEW round starts on a camera picked by a rotation (random here, never the same camera twice in a row); the screen shows the camera name + local time; betting window ~20 s (bets close), observation/counting ~30 s, result shown within ~3 s, then the next round on the next camera. So Crossline runs ONE global round at a time (not one round per camera): the oracle opens the next round on a random camera as soon as the previous one settles, `bets_close_at` = now + 20, `window_end_at` = bets_close_at + 30, `settle_deadline` = + 10 min. The Live page = GameScreen with the WorldTransition playing at every camera change; no camera tabs on the game screen (the Cameras page still lists all cameras). Show the camera's local time next to the city.

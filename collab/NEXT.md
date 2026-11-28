# Crossline — what is left (28 Nov 2026, ~01:30 TRT)

Submission: Sunday 29 Nov ~08:00 Istanbul. Read `collab/LIVE.md` for the live-mode design.

## Done
- Program v2 on devnet: `DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D` (bytes verified). 11 LiteSVM tests pass.
- Web on GitHub Pages: landing + racing-car logo intro, black-gold light/dark, EN default + TR, Live/Cameras/Bets/Host/Proof/How, no overflow at 360 px.
- Oracle scripts: setup, run (demo clips), bots, count (YOLOX), upload-buffer (throttled deploy).

## Left, in priority order (owner = who can do it)
1. Claude: `CLUSTER=devnet npm -w oracle run setup` (config + cameras). Gentle on RPC (429).
2. Claude (live session `crossline-live`): live mode on TfL cameras — `oracle/src/live.ts`, TfL ingest/publish/stats (Codex L1), Live board UI. If live mode is not working by Saturday evening, fall back to `npm -w oracle start` (demo clips) for the demo.
3. Claude: end-to-end devnet check — round opens, bots bet, settle, claim, fee split; site shows it. Fix what breaks.
4. Owner: test with Phantom (devnet) on the phone: bet + claim. Report issues.
5. Codex (queued, docs only): D1 demo video script, S1 submission texts, A1 architecture doc, U1 unit tests for the counter.
6. Claude/Codex: README final pass — devnet address + Explorer link, live mode, screenshots, demo video link, "built during the hackathon".
7. Owner: record the demo (< 3 min) following `docs/DEMO.md`; upload; paste link in README; submit on the Dev3pack dashboard using `docs/SUBMISSION.md`.
8. Owner: keep the PC on and the oracle running while judges may look (or move the oracle to a small VM after the hackathon).

## Codex limits
Codex runs in a sandbox with NO network: it cannot reach devnet, npm or TfL. It can write code, docs and tests and run local builds/tests. Anything that sends transactions or fetches live data must be run by Claude or the owner.

## Owner decisions (28 Nov, ~01:40 TRT, before sleeping)
- Approved overnight, no need to ask again: automatic commits/pushes to `main` and a public `evidence` branch; spending devnet test SOL (oracle, bots, camera host wallets); downloading TfL open data; installing small npm packages inside the repo if live mode needs them. "Do whatever is needed" for this project (still: no secrets in git, no mainnet, no real money).
- More live cameras: the owner wants 3–5 more live/near-live public cameras from OTHER countries if they can be found (open data only, legal to use, attribution kept). Candidates to check (Claude, needs network): Singapore LTA traffic images API, Hong Kong Transport Department snapshots, Finland Digitraffic, Norway Statens vegvesen, NZTA. Most of these are JPEG snapshots, not video: a round can then be "vehicles visible in the next snapshot" (YOLOX on one frame) instead of a line-crossing count. Add them only if they work end to end; keep the geofence (country codes).
- No fixed fallback deadline; keep demo clips working as the safe path anyway.
- Which project gets submitted (Crossline or Constella): owner decides in the morning. Keep building Crossline.
- Team/person info in README and submission texts: leave a placeholder `TODO(owner)`; the owner fills it in.

## Owner decision update (28 Nov, ~02:00 TRT): continuous LIVE VIDEO is the goal
The owner wants the format of the traffic-bet streams he showed (Instagram "traffic-bet" reels, YouTube https://m.youtube.com/watch?v=LrOw70Fa66w): a continuously playing live camera video on screen with a drawn line or shaded zone over it, and bets on how many vehicles pass through it. Snapshot (JPEG) cameras are NOT wanted — drop that idea. TfL 10 s clips every ~5 min are not enough either (keep as a fallback only).
Plan:
1. Find 3–6 public, continuous live HLS traffic streams that play in a browser (CORS) AND can be read server-side by ffmpeg from this machine: US state DOT cameras (Iowa DOT, Georgia 511, Florida 511, other 511 systems, Caltrans) and any other government open-data live streams. Verify both: `ffmpeg -i <m3u8> -t 5` here, and hls.js playback in the browser pane. Respect each provider's terms; attribute.
2. Web: hls.js (npm) live player; canvas overlay with a shaded counting zone; big live counter; rounds every ~60 s per camera so there is always an open round ("next minute" window); bet any time before the window starts.
3. Oracle: read the live stream continuously (ffmpeg → frames at ~5 fps), YOLOX + `trackAndCount` with a zone/line, rolling rounds (create next-minute round ahead of time, settle right after the window with evidence hash), archive per-window evidence (frames' boxes + a short recorded segment) to the `evidence` branch.
4. Live counter to browsers without our own server: publish count events from the oracle to a free pub/sub with CORS + Server-Sent Events (e.g. ntfy.sh topic `crossline-<random>`), browser subscribes with EventSource. Display only; settlement stays on-chain.
5. Line per camera = rounded median of recent minute counts (stats panel).

## Who builds live video (28 Nov ~02:15)
Codex builds it offline as task `collab/tasks/LV1.md` (queued in `collab/queue.txt`, no network: the auto-mode classifier refused giving Codex network). The Claude session only finds streams into `collab/streams.json`. When Claude resumes (03:45 task): review the LV1 diff and HANDOFF note, run `npm -w oracle run live:video` against the real streams and devnet, fix what breaks, check the UI at 360/390/1440 px, then commit and push.

## Reference product to study (owner request, 28 Nov ~02:20)
The owner's reference is the traffic-betting game in his links (YouTube https://m.youtube.com/watch?v=LrOw70Fa66w ; earlier research: "Rush Hour" by 155.io, a centralized product). When Claude resumes: read that site/video page as TEXT ONLY (get_page_text, no screenshots) and note its mechanics — round length, bet types (over/under? ranges? exact count?), how odds/multipliers are shown, how the counting zone is drawn, what happens between rounds. Adapt the MECHANICS to Crossline where they fit (on-chain pari-mutuel stays). Do not copy its name, logo, art or exact look; Crossline keeps its own black-gold design.

## Reference mechanics (read from rushhourgames.com text, 28 Nov ~02:30)
Genre reference (do NOT copy name/logo/art/look): live low-latency camera, ~55 s rounds (~65/hour), several coloured zones/lanes on the image, bet types "pick the winner" (which zone gets the most), "top two any order", "exact order" (max ~18x), plus extras (lightning rounds, streaks). Owner wants a SIMPLER version with the same game logic and smooth round transitions.
Crossline plan: (1) now: 55 s rounds, one shaded zone, Over/Under (current program). (2) if time allows: 2–3 coloured zones and a "busiest zone" market = program v3 (new market type with one pool per zone, pari-mutuel; needs tests + upgrade via `oracle/src/upload-buffer.ts`). Round transitions: result banner (count + winner) 3 s, then the next round's countdown; the live video never stops.

## FINAL TARGET (owner, 28 Nov ~02:40) — build this so it is ready when he wakes up
Studied the reference game's screenshots (genre reference only; never copy its name/logo/art/look):
- Screen = the live camera video full-bleed, a single counting line drawn across the road, a big "HOW MANY VEHICLES?" question with the camera name ("North Ring Road, Lyon"), countdown, and a bet panel docked at the bottom center.
- Markets on the count of the next ~55 s round: **Under** (count below range), **Range** (e.g. 14–15), **Over** (count above range), **Exact** (top multiplier). Odds shown under each (e.g. 3.03x / 2.27x / 3.63x / 18x).
- Stake chips (+1, +10, +50, +500, 2x, MIN), "Place bet on next game", auto-bet; live list of other players' bets on the left; result banner between rounds.
- Transition between rounds/cameras: a dark night-time satellite/world map zooms into the next camera's city, then the live feed fades in.

Crossline version (simpler, own black-gold design, pari-mutuel on-chain):
1. Program v3 (Claude, money path): outcomes Under / Range / Over (three pools, disjoint): Under if count < lo, Range if lo <= count <= hi, Over if count > hi; round stores `range_lo`, `range_hi`; fee and payout math generalised to 3 pools; tests updated (keep all existing safety tests); upgrade the devnet program with `oracle/src/upload-buffer.ts` + `solana program deploy --buffer ... --use-rpc`; regenerate the Codama client. Exact market only if time allows (separate pool, refunds if nobody hits it).
2. Oracle: ~55 s rolling rounds per live camera; range = median of recent counts ±1 (so the three outcomes are roughly balanced).
3. Game UI (Claude): full-bleed live video with our gold counting line/zone, "How many vehicles?" header with camera + city, countdown ring, bottom bet panel with Under/Range/Over cards showing live pari-mutuel multipliers, stake chips, "Bet on the next round", live bets feed (BetPlaced events of the open round), result banner (count + winning outcome, 3 s), and a world-map zoom transition to the next camera (simple SVG dot-map in our style). EN/TR, light/dark, no overflow at 360/390/1440.
Priority after LV1 review: program v3 → oracle rounds → game UI → README/demo update. Push working progress often.

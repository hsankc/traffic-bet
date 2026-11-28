# CT1 — Vehicle counting: offline evaluation and tuning (Codex)

Goal: the live count must match what a person counts crossing the gold line, and tick within ~1 s of the
crossing. Build an offline harness that measures accuracy and speed on recorded clips, sweep the settings,
and report the best ones. No network is available in your sandbox; everything here runs offline.

Read only: `oracle/src/live-video-frames.ts` (frame source, `VIDEO_FPS = 3`, `videoFrames(input, live, duration)`),
`oracle/src/detect-yolox.ts` (detector, `minScore`, 640 tile), `oracle/src/live-video.ts` (how frames, ROI and
`paramsFor(zone)` feed `trackAndCount`), `client/src/counting.ts` (tracker + segment crossing; decides payouts),
`collab/streams.json` (camera zones: `zone.line` [x1,y1,x2,y2], `roi`, fractions of the frame).

Clips: `eval/clips/<camera-id>-<n>.ts` (30 s each, recorded from the live HLS with the oracle's ffmpeg settings;
320x240 Louisiana DOTD feeds). Camera id = file name without `-<n>.ts`. Optional ground truth:
`eval/truth.json` = `{ "la-us61-goodwood-1": 12, ... }` (vehicles crossing the line, counted by a person).

Do:
1. `oracle/src/eval-count.ts` + script `eval:count` in `oracle/package.json`. For each clip: decode frames
   (file mode of `videoFrames`), detect with the same detector and ROI as the live oracle, count with
   `trackAndCount` and the camera's zone. Print per clip: count, truth (if any), diff, mean ms per frame, and
   whether it keeps up with real time at the chosen fps. Flags: `--fps`, `--upscale` (resize the ROI crop
   before detection, e.g. 2 for these 320x240 feeds), `--min-score`, `--anchor center|bottom` (point used for
   the crossing: box centre, or bottom-centre = where the wheels touch the road), `--max-step`, `--max-missed`,
   `--min-hits`, `--clip <glob>`.
2. `--sweep`: grid over fps {3, 6, 10}, upscale {1, 2}, min-score {0.25, 0.35, 0.45}, anchor {center, bottom};
   scale `maxStep` with 1/fps (it is a per-sample jump). Write `eval/report.md`: one table sorted by mean
   absolute error (when truth exists, else by total count), with ms/frame and a real-time yes/no column, plus
   the recommended setting (best accuracy that still runs in real time with margin on this CPU).
3. Plumbing, optional params only, defaults unchanged: detector `upscale` and `minScore`; counting `anchor`
   (stored in `CountParams` so the published evidence and the browser recount stay identical). Keep
   `npm -w client test` green and add one test for `anchor: 'bottom'`.

Don't: change live-video.ts defaults (the lead applies the chosen settings after review), touch `programs/`,
`app/`, `client/gen/`, commit, or download anything.

Acceptance: `npm -w oracle run eval:count -- --sweep` runs on the clips and writes `eval/report.md`;
`npm -w client test` passes; append a HANDOFF entry (files, how to run, open problems).

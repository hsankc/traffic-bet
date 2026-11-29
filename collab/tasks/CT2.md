# CT2 — Stronger counting for close and simultaneous vehicles (Codex)

Goal: count every car and motorcycle that crosses a camera's gold line, also when several pass at the same
time, side by side or close behind each other (dense motorbike traffic in Yogyakarta). Must stay real time
(≥ 8 fps per camera on this PC: 16 cores, one camera counted at a time). Build on CT1's harness
(`oracle/src/eval-count.ts`, `npm -w oracle run eval:count`), which already reads `eval/clips/*.ts` and the
optional `eval/truth.json`. No network in your sandbox.

Read: `oracle/src/detect-yolox.ts` (YOLOX, classes [2,3,5,7], `minScore`, NMS, `createYoloxDetector(intraOpNumThreads)`),
`client/src/counting.ts` (tracker: greedy nearest-centre matching; crossing of `params.line`; decides payouts
and is re-run in the browser on published evidence), `oracle/src/live-video.ts` (`paramsFor`, live defaults),
`collab/streams.json` (zones).

Clips: `eval/clips/la-*.ts` (Louisiana, 320x240, 30 s) and `eval/clips/id-yogya-*.ts` (Yogyakarta, 1280x720,
20 s, many motorbikes).

Do:
1. Detector speed: let `createYoloxDetector` and the eval take `--threads N` (onnxruntime `intraOpNumThreads`,
   plus `interOpNumThreads` 1 and graph optimisation `all`). Measure ms/frame for YOLOX-S and tiny at threads
   4, 8, 12, 14.
2. NMS: make the IoU threshold a detector option (`--nms-iou`, env `YOLOX_NMS_IOU`, default unchanged). Try
   0.45, 0.55, 0.65 so two motorbikes side by side are not merged into one box. Keep class-aware NMS.
3. Classes: optional `--classes` (default 2,3,5,7); allow adding bicycle (1). Optional per-class min score
   (`--min-score-moto`) so small motorbike boxes survive.
4. Tracker v2 in `client/src/counting.ts`, selected by an optional `params.tracker = 'iou-v2'` (absent = the
   current algorithm, unchanged, so every already-published evidence file recounts to the same number).
   v2: predict each track with its last velocity, match by IoU between predicted and detected boxes (greedy,
   deterministic order: IoU desc, then track id, then box index), fall back to centre distance within
   `maxStep` when IoU is 0, keep a track alive for `maxMissed` samples, count once when the track's anchor
   crosses the segment. Store whatever extra fields it needs in `CountParams` (optional). Unit tests: two
   boxes side by side crossing together count 2; one box split across two frames counts 1; v1 results
   unchanged for an existing evidence file in `app/public/evidence/`.
5. Eval: `--tracker v1|iou-v2` and a `--sweep2` grid over model {s, tiny} x threads {12} x nms-iou {0.45,
   0.6} x tracker {v1, iou-v2} x fps {8, 10}. Write `eval/report-ct2.md`: per clip counts, truth and diff when
   `eval/truth.json` has the clip, mean absolute error, ms/frame, real-time yes/no, and a recommendation
   (best accuracy that is real time with ≥ 25% headroom).

Don't: change live defaults in `oracle/src/live-video.ts` or `scripts/show.sh` (the lead applies the choice),
touch `programs/`, `app/` (except nothing), `client/gen/`, commit, or download anything.

Acceptance: `npm -w client test` green (with the new tests); `npm -w oracle run eval:count -- --sweep2` writes
`eval/report-ct2.md`; HANDOFF entry (files, how to run, numbers, open problems).

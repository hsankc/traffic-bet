# CT3: Most accurate real-time counting (Codex, hard)

## Goal

**Accuracy comes first, fps is only a means.** The owner wants every car and motorbike counted correctly, also when they pass side by side or close together. Choose fps (8, 10, 15 or 20) and model (nano, tiny, S) by the lowest count error against `eval/truth.json` that still runs in real time, not by the highest fps. Report the error per clip for each setting.

The rest of this spec was written for 20 fps; read every "20 fps" below as "the fps that counts best".

The live show analyses the active camera at **20 frames per second**. It must:

- never stall or freeze the stream the website sees (SSE);
- keep counts accurate, including for vehicles passing close together;
- keep up in real time on this PC (16 cores, one camera counted at a time).

You have no network in your sandbox. Test only on local clips.

## Context

CT2 runs before you. It improves the detector (thread count, NMS threshold) and the tracker (`client/src/counting.ts`, tracker `iou-v2`). Read its result in `collab/logs/CT2.last.md` and its entry in `collab/HANDOFF.md`. Build on whatever CT2 left.

Read these files:

- `oracle/src/live-video.ts`: the `Capture` class (queue, pump, night detector), `paramsFor`, the SSE feed, and the round loop.
- `oracle/src/live-video-frames.ts`: ffmpeg frames and `VIDEO_FPS`.
- `oracle/src/detect-yolox.ts`: the detector. Use it as is; edit it only if a worker cannot load it otherwise.
- `oracle/src/eval-count.ts`: the eval harness (`npm -w oracle run eval:count`, clips in `eval/clips/`, truth in `eval/truth.json`).

## Do

1. **Move inference off the main thread.** Create `oracle/src/detect-pool.ts` using `worker_threads`:
   - One or more workers, each holding its own ONNX session.
   - Frame buffers are transferred to the workers, not copied.
   - Results come back in frame order.
   - The main loop (ffmpeg reading, SSE, chain calls) must never block on inference.
   - Choose the worker count and threads per worker to fit 16 cores. Measure several combinations.
2. **Run at 20 fps end to end.**
   - ffmpeg samples at the configured fps. Do any resize toward the detector input size inside ffmpeg (`-vf scale`), not in JS, where that is cheaper.
   - Scale the tracker's frame-based params with fps (for example `maxMissed`, as `maxStep` already is), so counts at 20 fps match the counts at 10 fps on the eval clips or improve on them.
3. **Backpressure without silent loss.**
   - Allow a bounded number of frames in flight.
   - If inference falls behind, log it and report the effective fps.
   - Frames used for counting keep their real timestamps in the evidence. Never invent a frame or a box.
   - A round with fewer than 40% of the expected frames is still voided, as today.
4. **Smooth SSE.**
   - Broadcast boxes for every analysed frame, throttled to at most 20 messages per second.
   - Never `await` a network write inside the detection path.
5. **Benchmark.** Add `npm -w oracle run bench:live -- --clip <file> --fps 20 --model tiny|s --workers N --threads N`. It must print:
   - sustained fps;
   - p50 and p95 latency per frame;
   - frames dropped;
   - the count, and the eval truth if there is one.

   Run it on every clip in `eval/clips/` for tiny and S. Put the results table in your HANDOFF entry. Recommend a live setting.

## Latency

On this CPU, YOLOX-S takes about 270 ms per frame single-threaded. 20 fps end to end probably needs tiny or nano. A worker pool raises throughput but not per-frame latency: keep the counter's delay behind the picture under about 1 s, and report it in the benchmark.

## Constraints

- Keep the current live behaviour as the default. Add new env vars to `.env.example`, for example `VIDEO_FPS=20`, `DETECT_WORKERS`, `DETECT_THREADS`. The lead turns them on after review.
- Do not touch:
  - the Solana program;
  - money and payout code (`payAll`, `collectDue`, `settle`, `voidRound`, `oracle/src/leaderboard.ts`);
  - `collab/streams.json`.
- The evidence JSON format and `recount()` must give the same result in the browser for published evidence.
- No commit, no push, no restart of the running show.

## Acceptance

- Typecheck passes.
- `bench:live` sustains at least 20 fps with p95 latency under 150 ms on both the 1280x720 Yogyakarta clips and the Louisiana clips, using the recommended setting.
- Counts on the eval clips are no worse than before your change. Show before and after in the HANDOFF entry.
- The HANDOFF entry is at most 15 lines. Name the recommended env values.

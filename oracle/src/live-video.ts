// DEMO live show (lead-owned): ONE round at a time on a random public traffic camera, back to back.
//   open (bets ~22 s) -> count (30 s of live video, YOLOX + line crossing) -> settle on chain -> next camera.
// The evidence file (every detection of the window) is archived on the public `evidence` branch and its
// SHA-256 is written on-chain with the count. Live counts for the web page go out over a read-only SSE
// endpoint bound to 127.0.0.1 (a tunnel may expose that one port, see README).
// Streams: Louisiana DOTD (511LA). DEMO: devnet test SOL only.
//
// Usage: CLUSTER=devnet npm -w oracle run live:video [-- --publish --rounds 0 --range-width 1 --port 8787]
//        npm -w oracle run live:video -- --file app/public/clips/nyc-d.mp4   (offline dry run, no chain)
import { spawn } from 'node:child_process';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CameraStatus, DEFAULT_PARAMS, fetchAllMaybeCamera, fetchConfig, fetchMaybeRound, findCameraPda,
  findConfigPda, findRoundPda, getBetDecoder, getBetSize, getCollectFeeInstructionAsync, getCreateRoundInstructionAsync, getPayoutInstructionAsync, TRAFFIC_BET_PROGRAM_ADDRESS,
  getSettleRoundInstruction, getVoidRoundInstructionAsync, hexToBytes, recount, RoundStatus, sha256Hex,
  trackAndCount, type Box, type Evidence, type EvidenceFrame,
} from '@traffic-bet/client';
import type { Address } from '@solana/kit';
import { streamCommitment, trafficStreams, type StreamZone, type TrafficStream } from '../../client/src/live-video.ts';
import { connect, nowSecs, numArg, retry, sleep } from './chain.ts';
import { isDarkAt, meanLuminance, NIGHT_LUMA, NightDetector } from './detect-night.ts';
import { createYoloxDetector, yoloxDetectorName } from './detect-yolox.ts';
import type { Frame } from './frames.ts';
import { VIDEO_FPS, videoFrames } from './live-video-frames.ts';
import { publishFiles, readEvidenceFile, syncEvidence } from './publish.ts';
import { loadLeaderboard, recordRound } from './leaderboard.ts';
import { addResult, parseStats, statsPath, suggestRange as medianRange } from './stats.ts';
import { createShowFeed } from './show-feed.ts';

const BET_SECS = numArg('bet-secs', 45);
const COUNT_SECS = numArg('count-secs', 30);
const RANGE_WIDTH = numArg('range-width', 1);
const MAX_ROUNDS = numArg('rounds', 0); // 0 = run forever
const PORT = numArg('port', 8787);
const SETTLE_GRACE = 600;
const FALLBACK_MEDIAN = 4;
const KEEP_EVIDENCE = 300; // rounds of evidence kept on the archive branch
const confirmed = { commitment: 'confirmed' } as const;
const stamp = () => new Date().toISOString().slice(11, 19);
const log = (message: string) => console.log(`${stamp()} ${message}`);
const arg = (name: string) => {
  const index = process.argv.indexOf(name);
  return index > 0 ? process.argv[index + 1] : undefined;
};
const round3 = (value: number) => Math.round(value * 1000) / 1000;

// Live tracking is loose: cars are in a small ROI for only a few samples, and a crossing still needs
// two positions on opposite sides of the counting line.
const paramsFor = ({ axis, pos, line }: StreamZone) => ({
  // maxStep is a per-sample jump: 0.25 of the diagonal at 3 fps, scaled for other frame rates.
  ...DEFAULT_PARAMS, maxStep: 0.25 * 3 / VIDEO_FPS, maxMissed: 4, minHits: 1, axis, pos, ...(line ? { line } : {}),
});

/** Detection area: the counting segment's bounding box +- 0.25 (below the timestamp banner), else the zone ROI. */
function detectRoi({ line, roi }: StreamZone): [number, number, number, number] {
  if (!line) return roi;
  const clamp = (value: number, min = 0) => Math.min(1, Math.max(min, value));
  const [x1, y1, x2, y2] = line;
  return [clamp(Math.min(x1, x2) - 0.25), clamp(Math.min(y1, y2) - 0.25, 0.2), clamp(Math.max(x1, x2) + 0.25), clamp(Math.max(y1, y2) + 0.25)];
}
const outcomeOf = (count: number, lo: number, hi: number) => (count < lo ? 'Under' : count <= hi ? 'Range' : 'Over');

/** Range = recent median +- width, so Under / Range / Over are roughly balanced. */
export function suggestRange(counts: number[], width: number): [number, number] {
  return medianRange(counts.length >= 3 ? counts : [], width, FALLBACK_MEDIAN);
}

// ---- read-only live feed (SSE) ---------------------------------------------------------------------

const { emit, startFeed } = createShowFeed(PORT);

/**
 * Optional SSH reverse tunnel through localhost.run (outbound port 22 only) to the local SSE port ONLY.
 * Used where Cloudflare's edge port 7844 is blocked. Same endpoint file as the Cloudflare tunnel.
 */
function startSshTunnel() {
  const launch = () => {
    const child = spawn('ssh', ['-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=20', '-o', 'ExitOnForwardFailure=yes',
      '-R', `80:127.0.0.1:${PORT}`, 'nokey@localhost.run'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let current: string | undefined;
    let buffer = '';
    const onData = (chunk: string) => {
      // The URL sits at the start of a ~8 KB chunk (QR code follows): scan before trimming.
      // localhost.run rotates the domain now and then and prints the new one: always take the latest.
      const matches = [...(buffer + chunk).matchAll(/https:\/\/[a-z0-9.-]+\.lhr\.life/g)];
      const url = matches.at(-1)?.[0];
      buffer = (buffer + chunk).slice(-2000);
      if (process.env.TUNNEL_DEBUG) log(`tunnel output: ${JSON.stringify(chunk.slice(0, 300))}`);
      if (!url || url === current) return;
      current = url;
      log(`tunnel up: ${url} (only /events and /state, read-only)`);
      void publishFiles([{ path: 'live/endpoint.json', data: JSON.stringify({ sse: `${url}/events`, updatedAt: nowSecs() }) }],
        { message: 'Update live count endpoint' }).catch(error => log(`endpoint publish failed: ${(error as Error).message.slice(0, 80)}`));
    };
    child.stdout.setEncoding('utf8').on('data', onData);
    child.stderr.setEncoding('utf8').on('data', onData);
    child.on('error', error => log(`tunnel: ${error.message}`));
    // A tunnel can die silently while ssh stays connected ("no tunnel", HTTP 502): restart it for a fresh address.
    let misses = 0;
    const watchdog = setInterval(() => {
      if (!current) return;
      fetch(`${current}/state`, { signal: AbortSignal.timeout(10_000) })
        .then(response => { misses = response.ok ? 0 : misses + 1; })
        .catch(() => { misses += 1; })
        .finally(() => {
          if (misses >= 2) {
            log(`tunnel ${current} stopped answering, restarting it`);
            child.kill();
          }
        });
    }, 45_000);
    child.on('close', code => {
      clearInterval(watchdog);
      log(`ssh tunnel stopped (${code}), restarting in 5 s`);
      setTimeout(launch, 5000);
    });
  };
  void publishFiles([], { message: 'Clear live count endpoint', remove: ['live/endpoint.json'] }).catch(() => undefined);
  launch();
}

/**
 * Optional Cloudflare quick tunnel to the local SSE port ONLY (nothing else on this PC is exposed).
 * The public URL is written to the evidence branch as live/endpoint.json for the web app to find.
 */
function startTunnel() {
  const binary = process.env.CLOUDFLARED ?? fileURLToPath(new URL('../bin/cloudflared.exe', import.meta.url));
  const launch = () => {
    const child = spawn(binary, ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', `http://127.0.0.1:${PORT}`], { stdio: ['ignore', 'ignore', 'pipe'] });
    let announced = false;
    let buffer = '';
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      buffer = (buffer + chunk).slice(-8000);
      const url = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(buffer)?.[0];
      // The URL is printed before the connection exists: publish it only once cloudflared is registered at the edge.
      if (!url || announced || !buffer.includes('Registered tunnel connection')) return;
      announced = true;
      log(`tunnel up: ${url} (only /events and /state, read-only)`);
      void publishFiles([{ path: 'live/endpoint.json', data: JSON.stringify({ sse: `${url}/events`, updatedAt: nowSecs() }) }],
        { message: 'Update live count endpoint' }).catch(error => log(`endpoint publish failed: ${(error as Error).message.slice(0, 80)}`));
    });
    child.on('error', error => log(`tunnel: ${error.message}`));
    child.on('close', code => {
      log(`tunnel stopped (${code}), restarting in 5 s`);
      setTimeout(launch, 5000);
    });
  };
  // A stale address from an earlier run must not stay on the archive branch.
  void publishFiles([], { message: 'Clear live count endpoint', remove: ['live/endpoint.json'] }).catch(() => undefined);
  launch();
}

// ---- capture + detection -----------------------------------------------------------------------------

type Detector = Awaited<ReturnType<typeof createYoloxDetector>>;

class Capture {
  readonly frames: EvidenceFrame[] = [];
  size: Evidence['frameSize'] | undefined;
  ready = false;
  done = false;
  interrupted = false;
  private window: { start: number; end: number } | undefined;
  private stopped = false;
  private lastCount = -1;
  private lastSent = 0;
  onCount: ((count: number) => void) | undefined;

  constructor(readonly stream: TrafficStream, private readonly detector: Detector, private readonly file?: string) {}

  setWindow(start: number, end: number) {
    this.window = { start, end };
  }

  stop() {
    this.stopped = true;
  }

  count() {
    return this.size ? trackAndCount(this.frames, this.size, paramsFor(this.stream.zone)) : undefined;
  }

  private interrupt(reason: string) {
    if (!this.interrupted) log(`[${this.stream.id}] capture interrupted: ${reason}`);
    this.interrupted = true;
  }

  private readonly queue: Frame[] = [];
  private readonly night = new NightDetector();
  private busy = false;

  /** Detection runs apart from reading, so a slow frame never stalls the HLS reader (stale queued frames are dropped). */
  private pump() {
    if (this.busy) return;
    this.busy = true;
    void (async () => {
      try {
        while (this.queue.length && !this.stopped) {
          const frame = this.queue.shift()!;
          const window = this.window!;
          // Dark frames: YOLOX only sees headlight glare, so moving objects are found by background subtraction.
          const roi = detectRoi(this.stream.zone);
          const night = isDarkAt(this.stream.lat, this.stream.lon) || meanLuminance(frame, roi) < NIGHT_LUMA;
          const found = night ? this.night.detect(frame, roi) : (await this.detector.detect(frame, roi)).boxes;
          if (!night) this.night.learn(frame, roi);
          const t = round3(frame.t - window.start);
          const previous = this.frames.at(-1)?.t;
          if (previous !== undefined && t - previous > 15) this.interrupt(`gap of ${round3(t - previous)} s`);
          this.frames.push({ t, boxes: found.map(box => box.map(value => Math.round(value * 10) / 10) as Box), ...(night ? { night: true } : {}) });
          const now = Date.now();
          const count = this.count()!.count;
          if (count !== this.lastCount || now - this.lastSent > 2000) {
            this.lastCount = count;
            this.lastSent = now;
            this.onCount?.(count);
          }
        }
      } catch (error) {
        log(`[${this.stream.id}] detector: ${(error as Error).message.slice(0, 120)}`);
        this.interrupt('detector error');
      } finally {
        this.busy = false;
      }
    })();
  }

  async run() {
    let attempts = 0;
    while (!this.stopped && !this.done) {
      try {
        const input = this.file ?? this.stream.hlsUrl;
        for await (const frame of videoFrames(input, !this.file, COUNT_SECS)) {
          if (this.stopped) break;
          attempts = 0;
          this.ready = true;
          const window = this.window;
          // Before the window only watch: keep the night background current, cheaply.
          if (!window || frame.t < window.start) { this.night.learn(frame, detectRoi(this.stream.zone)); continue; }
          if (frame.t >= window.end) { this.done = true; break; }
          const size: Evidence['frameSize'] = [frame.width, frame.height];
          if (this.size && (this.size[0] !== size[0] || this.size[1] !== size[1])) { this.interrupt('frame size changed'); continue; }
          this.size = size;
          this.queue.push(frame);
          while (this.queue.length > 3) this.queue.shift();
          this.pump();
          // A file is read faster than real time: let detection keep up instead of dropping frames.
          if (this.file) while (this.busy || this.queue.length) await sleep(10);
        }
        if (this.file) this.done = true;
      } catch (error) {
        log(`[${this.stream.id}] capture: ${(error as Error).message.slice(0, 120)}`);
      }
      if (this.done || this.stopped) break;
      if (++attempts > 5) break;
      await sleep(1000);
    }
    // Let the last queued frames finish before the evidence is built.
    for (let i = 0; i < 100 && (this.busy || this.queue.length) && !this.stopped; i++) await sleep(50);
    this.done = true;
  }

  /** Why the window is unusable, or undefined when it has enough frames, no long gap, and really started and ended. */
  problem() {
    const frames = this.frames;
    if (!frames.length) return 'no frames';
    if (this.interrupted) return `interrupted (${frames.length} frames)`;
    if (frames.length < VIDEO_FPS * COUNT_SECS * 0.4) return `only ${frames.length} frames`;
    if (frames[0].t > 7) return `first frame at ${frames[0].t} s`;
    if (frames.at(-1)!.t < COUNT_SECS - 7) return `last frame at ${frames.at(-1)!.t} s`;
  }
}

function evidenceFor(capture: Capture, start: number, commitment: string): { evidence: Evidence; bytes: Buffer } {
  const { stream } = capture;
  const params = paramsFor(stream.zone);
  const { count, crossings } = trackAndCount(capture.frames, capture.size!, params);
  const evidence = {
    version: 1,
    clipId: `stream:${stream.id}:${start}`,
    // A live window has a source commitment in place of a clip file hash.
    clipSha256: commitment,
    detector: `${yoloxDetectorName}; background subtraction when the scene is dark (frames marked night)`,
    sampleFps: VIDEO_FPS,
    frameSize: capture.size!,
    params,
    frames: capture.frames,
    crossings,
    count,
    source: {
      provider: 'hls', cameraId: stream.id, title: stream.title, city: stream.city, videoUrl: stream.hlsUrl,
      attribution: stream.attribution, windowStart: start, windowEnd: start + COUNT_SECS, commitment, zone: stream.zone, demo: true,
    },
  } satisfies Evidence & { source: object };
  return { evidence, bytes: Buffer.from(JSON.stringify(evidence), 'utf8') };
}

// ---- offline dry run ----------------------------------------------------------------------------------

async function dryRun(file: string, camera?: TrafficStream) {
  const stream: TrafficStream = camera ?? {
    ...trafficStreams[0], id: 'local-file', hlsUrl: basename(file),
    zone: { axis: 'y', pos: 0.55, roi: [0, 0, 1, 1] },
  };
  const detector = await createYoloxDetector(4);
  const capture = new Capture(stream, detector, file);
  capture.setWindow(0, COUNT_SECS);
  try { await capture.run(); } finally { await detector.release(); }
  if (!capture.frames.length) throw new Error('No frames captured');
  const { evidence, bytes } = evidenceFor(capture, 0, await streamCommitment(stream.id, 0));
  if (recount(JSON.parse(bytes.toString('utf8')) as Evidence).count !== evidence.count) throw new Error('recount mismatch');
  console.log(`${evidence.frames.length} frames at ${VIDEO_FPS} fps, ${evidence.frameSize.join('x')}, ${evidence.count} crossings, range ${suggestRange([evidence.count], RANGE_WIDTH).join('-')}`);
  console.log(`Evidence SHA-256 ${await sha256Hex(bytes)}`);
}

// ---- the show -----------------------------------------------------------------------------------------

async function runShow(streams: TrafficStream[]) {
  if ((process.env.CLUSTER ?? 'devnet') !== 'devnet') throw new Error('Live video uses devnet test SOL only');
  const client = await connect();
  const genesis = await retry(() => client.rpc.getGenesisHash().send());
  if (!genesis.startsWith('EtWTRABZaYq6iMfeYKouRu166VU2xqa1')) throw new Error('RPC is not Solana devnet');
  const [configPda] = await findConfigPda();
  const { data: config } = await retry(() => fetchConfig(client.rpc, configPda, confirmed));
  if (config.oracle !== client.payer.address) throw new Error('The configured wallet is not the devnet oracle');
  const addresses = await Promise.all(streams.map(async stream => (await findCameraPda({ host: client.payer.address, name: stream.name }))[0]));
  const registered = await retry(() => fetchAllMaybeCamera(client.rpc, addresses, confirmed));
  registered.forEach((account, i) => {
    if (!account.exists || account.data.status !== CameraStatus.Approved) {
      throw new Error(`${streams[i].id}: run devnet setup with the oracle wallet to register and approve this camera`);
    }
  });
  const cameraAddress = new Map(streams.map((stream, i) => [stream.id, addresses[i]]));
  const publish = process.argv.includes('--publish');
  if (publish) { await syncEvidence(); await loadLeaderboard(); }
  const record = (address: Address) => {
    if (!publish) return;
    void (async () => {
      const state = await retry(() => fetchMaybeRound(client.rpc, address, confirmed));
      if (state.exists) await recordRound(client, address, state.data);
    })().catch(error => log(`leaderboard: ${(error as Error).message.slice(0, 80)}`));
  };
  startFeed();
  log(`live count feed on http://127.0.0.1:${PORT}/events (read-only, local only)`);
  if (publish && process.argv.includes('--tunnel')) (arg('--tunnel') === 'ssh' ? startSshTunnel : startTunnel)();
  const detector = await createYoloxDetector(4);

  let lastId = -1n;
  let lastCamera: string | undefined;
  const cooldown = new Map<string, number>();
  const feeQueue: { id: bigint; round: Address; paid?: boolean }[] = [];

  const pick = () => {
    const usable = streams.filter(s => s.id !== lastCamera && (cooldown.get(s.id) ?? 0) < nowSecs());
    const pool = usable.length ? usable : streams.filter(s => s.id !== lastCamera);
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    return (pool.length ? pool : streams)[r[0] % (pool.length || streams.length)];
  };

  async function voidRound(round: Address, why: string) {
    const instruction = await getVoidRoundInstructionAsync({ admin: client.payer, round });
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await client.sendTransaction([instruction]);
        log(`round voided and refunded (${why})`);
        return;
      } catch {
        const state = await fetchMaybeRound(client.rpc, round, confirmed).catch(() => undefined);
        if (state?.exists && state.data.status !== RoundStatus.Open) return;
        await sleep(2000 * (attempt + 1));
      }
    }
  }

  async function sweepStale() {
    const { data: current } = await retry(() => fetchConfig(client.rpc, configPda, confirmed));
    for (let i = 1n; i <= 12n && i <= current.roundCount; i++) {
      const round = await findRoundPda(current.roundCount - i);
      const state = await fetchMaybeRound(client.rpc, round, confirmed).catch(() => undefined);
      if (state?.exists && state.data.status === RoundStatus.Open && BigInt(nowSecs()) > state.data.windowEndAt + 90n) {
        await voidRound(round, `stale round ${state.data.id}`);
      }
    }
  }

  /** Sends every bet of a finished round to its owner's wallet (payout or refund), four per transaction. */
  async function payAll(round: Address, id: bigint) {
    const accounts = await retry(() => client.rpc.getProgramAccounts(TRAFFIC_BET_PROGRAM_ADDRESS, {
      ...confirmed, encoding: 'base64',
      filters: [{ dataSize: BigInt(getBetSize()) }, { memcmp: { offset: 8n, bytes: round, encoding: 'base58' } }],
    }).send());
    const owners = accounts.map(({ account }) => getBetDecoder().decode(Buffer.from(account.data[0], 'base64')).owner);
    let paid = 0;
    for (const owner of owners) {
      // One bet per transaction: a bet a bettor already claimed must not sink the others.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await client.sendTransaction([await getPayoutInstructionAsync({ cranker: client.payer, round, owner })]);
          paid++;
          break;
        } catch (error) {
          const cause = (error as { cause?: { message?: string; context?: { logs?: string[] } } }).cause;
          const text = `${(error as Error).message} ${cause?.message ?? ''} ${(cause?.context?.logs ?? []).join(' ')}`;
          if (/ChallengeWindowActive|429|blockhash|timed? ?out/i.test(text)) { await sleep(5000); continue; }
          log(`round ${id}: payout to ${owner.slice(0, 4)} skipped (${text.slice(0, 160)})`);
          break;
        }
      }
    }
    if (owners.length) log(`round ${id}: paid ${paid}/${owners.length} bet(s) straight to the wallets`);
  }

  async function collectDue() {
    for (const entry of [...feeQueue]) {
      const state = await fetchMaybeRound(client.rpc, entry.round, confirmed);
      const drop = () => feeQueue.splice(feeQueue.indexOf(entry), 1);
      if (!state.exists || state.data.status === RoundStatus.Open) { if (!state.exists) drop(); continue; }
      const payable = state.data.status === RoundStatus.Void || BigInt(nowSecs()) >= state.data.settledAt + config.challengeSecs + 2n;
      if (!payable) continue;
      if (!entry.paid) {
        await payAll(entry.round, entry.id);
        entry.paid = true;
      }
      if (state.data.status !== RoundStatus.Settled || state.data.fee === 0n || state.data.feeCollected) { drop(); continue; }
      await client.sendTransaction([await getCollectFeeInstructionAsync({
        round: entry.round, camera: state.data.camera, host: state.data.host, treasury: config.treasury,
      })]);
      drop();
      log(`round ${entry.id}: fee split to host and treasury`);
    }
  }

  async function openRound(stream: TrafficStream, lo: number, hi: number) {
    const address = cameraAddress.get(stream.id)!;
    const { data } = await retry(() => fetchConfig(client.rpc, configPda, confirmed));
    let id = data.roundCount;
    if (id <= lastId) id = lastId + 1n;
    const round = await findRoundPda(id);
    for (let attempt = 0; attempt < 4; attempt++) {
      const betsCloseAt = nowSecs() + BET_SECS;
      const create = await getCreateRoundInstructionAsync({
        oracle: client.payer, camera: address, round,
        clipHash: hexToBytes(await streamCommitment(stream.id, betsCloseAt)),
        rangeLo: lo, rangeHi: hi,
        betsCloseAt: BigInt(betsCloseAt), windowEndAt: BigInt(betsCloseAt + COUNT_SECS),
        settleDeadline: BigInt(betsCloseAt + COUNT_SECS + SETTLE_GRACE),
      });
      try {
        await client.sendTransaction([create]);
      } catch (err) {
        // A send can fail after it landed (rate limit while confirming): adopt the round if it exists.
        const landed = await fetchMaybeRound(client.rpc, round, confirmed).catch(() => undefined);
        if (!landed?.exists) {
          log(`create round failed (${(err as Error).message.slice(0, 80)}), retrying`);
          await sleep(1500 * (attempt + 1));
          continue;
        }
      }
      const landed = await retry(async () => {
        const state = await fetchMaybeRound(client.rpc, round, confirmed);
        if (!state.exists) throw new Error('round not visible yet');
        return state;
      });
      lastId = id;
      return {
        id, address: round, betsCloseAt: Number(landed.data.betsCloseAt), windowEndAt: Number(landed.data.windowEndAt),
        settleDeadline: Number(landed.data.settleDeadline),
      };
    }
    throw new Error('could not open a round');
  }

  async function settle(round: Address, count: number, hash: string, deadline: number) {
    const instruction = getSettleRoundInstruction({
      oracle: client.payer, config: configPda, round, count, evidenceHash: hexToBytes(hash),
    });
    for (;;) {
      try {
        await client.sendTransaction([instruction]);
        return;
      } catch (err) {
        const state = await fetchMaybeRound(client.rpc, round, confirmed).catch(() => undefined);
        if (state?.exists && state.data.status !== RoundStatus.Open) return;
        if (nowSecs() > deadline) throw err;
        await sleep(2500);
      }
    }
  }

  let next: Capture | undefined;
  const warm = (stream: TrafficStream) => {
    const capture = new Capture(stream, detector);
    void capture.run();
    return capture;
  };

  await sweepStale().catch(error => log(`sweep: ${(error as Error).message.slice(0, 80)}`));
  log(`DEMO live show: ${streams.length} camera(s), bets ${BET_SECS} s + count ${COUNT_SECS} s, range = median +- ${RANGE_WIDTH}`);

  for (let played = 0; MAX_ROUNDS === 0 || played < MAX_ROUNDS; played++) {
    let capture = next;
    next = undefined;
    try {
      if (!capture) capture = warm(pick());
      const waitUntil = Date.now() + 20_000;
      while (!capture.ready && !capture.done && Date.now() < waitUntil) await sleep(250);
      if (!capture.ready) {
        cooldown.set(capture.stream.id, nowSecs() + 300);
        capture.stop();
        log(`[${capture.stream.id}] stream not ready, trying another camera`);
        played--;
        continue;
      }
      const stream = capture.stream;
      lastCamera = stream.id;
      const stats = parseStats(await readEvidenceFile(statsPath(stream.id)).catch(() => undefined));
      const [lo, hi] = suggestRange(stats?.counts ?? [], RANGE_WIDTH);
      const round = await openRound(stream, lo, hi);
      const start = round.betsCloseAt;
      const end = round.windowEndAt;
      const commitment = await streamCommitment(stream.id, start);
      capture.setWindow(start, end);
      capture.onCount = count => emit({ type: 'count', id: round.id.toString(), camera: stream.id, count, t: Date.now() / 1000 });
      emit({ type: 'round', id: round.id.toString(), camera: stream.id, lo, hi, createdAt: nowSecs(), betsCloseAt: start, windowEndAt: end });
      log(`round ${round.id} open on ${stream.title}, ${stream.city} (range ${lo}-${hi}), bets close in ${start - nowSecs()} s`);

      // Warm the next camera while this window is counted (decoding only, no detection outside a window).
      await sleep(Math.max(0, end - 10 - nowSecs()) * 1000);
      next = warm(pick());
      while (!capture.done && nowSecs() < end + 8) await sleep(250);
      capture.stop();

      const problem = capture.problem();
      if (problem) {
        cooldown.set(stream.id, nowSecs() + 120);
        await voidRound(round.address, `incomplete capture of ${stream.id}: ${problem}`);
        feeQueue.push({ id: round.id, round: round.address });
        record(round.address);
        void collectDue().catch(error => log(`refunds: ${(error as Error).message.slice(0, 80)}`));
        emit({ type: 'result', id: round.id.toString(), camera: stream.id, count: -1, outcome: 'Void', t: nowSecs() });
        continue;
      }
      const { evidence, bytes } = evidenceFor(capture, start, commitment);
      if (recount(JSON.parse(bytes.toString('utf8')) as Evidence).count !== evidence.count) throw new Error('evidence recount mismatch');
      const hash = await sha256Hex(bytes);
      // The chain clock can trail wall time: settle() retries until the window is over there too.
      await sleep(Math.max(0, end + 1 - nowSecs()) * 1000);
      await settle(round.address, evidence.count, hash, round.settleDeadline);
      const outcome = outcomeOf(evidence.count, lo, hi);
      emit({ type: 'result', id: round.id.toString(), camera: stream.id, count: evidence.count, outcome, t: nowSecs() });
      log(`round ${round.id} settled: ${evidence.count} vehicles -> ${outcome} (range ${lo}-${hi}), evidence ${hash.slice(0, 12)}`);
      feeQueue.push({ id: round.id, round: round.address });
      record(round.address);
      // Winners are paid into their wallets as soon as the challenge window is over.
      setTimeout(() => void collectDue().catch(error => log(`payouts: ${(error as Error).message.slice(0, 80)}`)), (Number(config.challengeSecs) + 3) * 1000);

      if (publish) {
        const updated = addResult(stats, stream.id, {
          roundId: Number(round.id), count: evidence.count, line: hi, settledAt: nowSecs(), clipLastModified: start, evidenceSha256: hash,
        });
        const old = round.id - BigInt(KEEP_EVIDENCE);
        void publishFiles([
          { path: `live/${round.id}.json`, data: bytes },
          { path: statsPath(stream.id), data: JSON.stringify(updated) },
        ], { message: `live round ${round.id}: ${evidence.count} vehicles (DEMO)`, remove: old >= 0n ? [`live/${old}.json`] : [] })
          .catch(error => log(`archive push failed: ${(error as Error).message.slice(0, 80)}`));
      }
      void collectDue().catch(error => log(`fees: ${(error as Error).message.slice(0, 80)}`));
    } catch (error) {
      log(`round failed: ${(error as Error).message}`);
      capture?.stop();
      await sleep(3000);
    }
  }
  next?.stop();
  for (let i = 0; i < 12 && feeQueue.length; i++) {
    await sleep(5000);
    await collectDue().catch(() => undefined);
  }
  await detector.release();
  process.exit(0);
}

const file = arg('--file');
const cameraId = arg('--camera');
const camera = trafficStreams.find(stream => stream.id === cameraId);
if (cameraId && !camera) throw new Error(`Unknown camera: ${cameraId}`);
if (file) await dryRun(resolve(process.env.INIT_CWD ?? process.cwd(), file), camera);
else await runShow(camera ? [camera] : trafficStreams);

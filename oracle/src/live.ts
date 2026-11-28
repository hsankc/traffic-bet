// Live-mode oracle (lead-owned): rounds on the NEXT clip that a real TfL JamCam publishes.
//
// Per camera, in a loop:
//   1. open a round: clip_hash = sha256("tfl:<cameraId>:<betsCloseAt>") (commitment to the
//      source and the cut-off), line = rounded median of the camera's recent counts;
//   2. bets close; wait until the camera publishes a clip newer than the cut-off;
//   3. download it, count vehicles with YOLOX, archive clip + evidence + stats on the public
//      `evidence` git branch, then settle on chain with the evidence hash;
//   4. no clip before the deadline: the round is voided (expire_round) and everyone is refunded.
// Rounds of different cameras overlap, so the Live board always has something open.
// DEMO: devnet test SOL only. Data: TfL JamCams, "Powered by TfL Open Data".
//
// Usage: CLUSTER=devnet npm -w oracle run live [-- --cameras 6 --rounds 0 --bet-secs 0]
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  fetchConfig,
  fetchMaybeRound,
  fetchRound,
  findCameraPda,
  findConfigPda,
  findRoundPda,
  getCollectFeeInstructionAsync,
  getCreateRoundInstructionAsync,
  getExpireRoundInstruction,
  getSettleRoundInstruction,
  hexToBytes,
  recount,
  RoundStatus,
  sha256Hex,
} from '@traffic-bet/client';
import type { Address } from '@solana/kit';
import { connect, nowSecs, numArg, retry, signerAt, sleep } from './chain.ts';
import { loadLiveCameras, liveHostKeypair, type LiveCamera } from './live-config.ts';
import { countClip } from './pipeline.ts';
import { probeVideo } from './frames.ts';
import { publishFiles, readEvidenceFile, syncEvidence } from './publish.ts';
import { addResult, parseStats, statsPath, suggestLine } from './stats.ts';
import { downloadClip, headClip, waitForNewClip } from './tfl.ts';

const CAMERAS = numArg('cameras', 99);
const MAX_ROUNDS = numArg('rounds', 0); // per camera, 0 = run forever
const FIXED_BET_SECS = numArg('bet-secs', 0); // 0 = adaptive (close shortly before the next clip is due)
const STAGGER_SECS = numArg('stagger', 8);
const BET_MIN_SECS = 90;
const BET_MAX_SECS = 240;
const CLOSE_MARGIN_SECS = 30; // close this long before the next clip is expected
const CLIP_MARGIN_SECS = 15; // the counted clip must be newer than the cut-off by this much (chain clock skew)
const SETTLE_WINDOW_SECS = 900; // no clip by then: the round is voided and refunded
const DEFAULT_CADENCE_SECS = 300;
const MAX_KEPT_ROUNDS = 20;

const client = await connect();
const confirmed = { commitment: 'confirmed' } as const;
const [configPda] = await findConfigPda();
const cameras = await Promise.all(
  loadLiveCameras().slice(0, CAMERAS).map(async (cam) => {
    const host = (await signerAt(await liveHostKeypair(cam))).address;
    const [address] = await findCameraPda({ host, name: cam.name });
    return { cam, host, address };
  }),
);
type LiveCam = (typeof cameras)[number];

const workDir = join(tmpdir(), 'crossline-live');
mkdirSync(workDir, { recursive: true });
const stamp = () => new Date().toISOString().slice(11, 19);
const log = (cam: LiveCamera, message: string) => console.log(`${stamp()} [${cam.id}] ${message}`);

/** Serializes work that must not overlap (round ids are a global counter; the CPU runs one count at a time). */
function queue() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(job: () => Promise<T>): Promise<T> => {
    const run = tail.then(job, job);
    tail = run.catch(() => undefined);
    return run;
  };
}
const exclusiveCreate = queue();
const exclusiveCount = queue();

// ---- round creation (money path) ---------------------------------------------------------------

let lastCreatedId = -1n;

async function openRound(live: LiveCam, line: number, desiredBetSecs: number) {
  return exclusiveCreate(async () => {
    const config = await fetchConfig(client.rpc, configPda, confirmed);
    let id = config.data.roundCount;
    if (id <= lastCreatedId) id = lastCreatedId + 1n; // the RPC may trail our own last creation
    const betsCloseAt = nowSecs() + desiredBetSecs;
    const windowEndAt = betsCloseAt + 1;
    const settleDeadline = betsCloseAt + SETTLE_WINDOW_SECS;
    const commitment = await sha256Hex(new TextEncoder().encode(`tfl:${live.cam.id}:${betsCloseAt}`));
    const round = await findRoundPda(id);
    const create = await getCreateRoundInstructionAsync({
      oracle: client.payer,
      camera: live.address,
      round,
      clipHash: hexToBytes(commitment),
      rangeLo: Math.max(1, line - 1),
      rangeHi: line + 1,
      betsCloseAt: BigInt(betsCloseAt),
      windowEndAt: BigInt(windowEndAt),
      settleDeadline: BigInt(settleDeadline),
    });
    for (let attempt = 0; ; attempt++) {
      try {
        await client.sendTransaction([create]);
        break;
      } catch (err) {
        // A send can fail after the transaction landed (rate limit while confirming): never create twice.
        const landed = await fetchMaybeRound(client.rpc, round, confirmed).catch(() => undefined);
        if (landed?.exists) break;
        if (attempt >= 4 || nowSecs() + 15 > betsCloseAt) throw err;
        await sleep(3000 * (attempt + 1));
      }
    }
    lastCreatedId = id;
    return { id, round, betsCloseAt, settleDeadline, commitment };
  });
}

async function settle(round: Address, id: bigint, count: number, evidenceHash: string, settleDeadline: number) {
  const instruction = getSettleRoundInstruction({
    oracle: client.payer,
    config: configPda,
    round,
    count,
    evidenceHash: hexToBytes(evidenceHash),
  });
  for (;;) {
    try {
      await client.sendTransaction([instruction]);
      return;
    } catch (err) {
      const state = await fetchRound(client.rpc, round, confirmed).catch(() => undefined);
      if (state && state.data.status !== RoundStatus.Open) return; // it did land
      if (nowSecs() > settleDeadline) throw err;
      console.log(`${stamp()} round ${id}: settle not accepted yet, retrying (${(err as Error).message.slice(0, 70)})`);
      await sleep(3000);
    }
  }
}

// ---- fees and expiry ---------------------------------------------------------------------------

const feeQueue: { id: bigint; live: LiveCam }[] = [];

async function collectFees() {
  for (const entry of [...feeQueue]) {
    const round = await findRoundPda(entry.id);
    const state = await fetchRound(client.rpc, round, confirmed);
    const config = await fetchConfig(client.rpc, configPda, confirmed);
    const drop = () => feeQueue.splice(feeQueue.indexOf(entry), 1);
    if (state.data.status !== RoundStatus.Settled || state.data.fee === 0n || state.data.feeCollected) {
      drop();
      continue;
    }
    if (BigInt(nowSecs()) < state.data.settledAt + config.data.challengeSecs + 2n) continue;
    await client.sendTransaction([
      await getCollectFeeInstructionAsync({
        round, camera: entry.live.address, host: entry.live.host, treasury: config.data.treasury,
      }),
    ]);
    drop();
    console.log(`${stamp()} round ${entry.id}: fee ${Number(state.data.fee) / 1e9} SOL split to host and treasury`);
  }
}

/** Voids open rounds whose settle deadline passed (also cleans up after a crash). */
async function sweepExpired() {
  const config = await fetchConfig(client.rpc, configPda, confirmed);
  const count = config.data.roundCount;
  for (let i = 1n; i <= 40n && i <= count; i++) {
    const round = await findRoundPda(count - i);
    const state = await fetchRound(client.rpc, round, confirmed).catch(() => undefined);
    if (!state || state.data.status !== RoundStatus.Open || BigInt(nowSecs()) <= BigInt(state.data.settleDeadline) + 3n) continue;
    await client.sendTransaction([getExpireRoundInstruction({ round })]);
    console.log(`${stamp()} round ${state.data.id}: no clip in time, voided and refunded`);
  }
}

// ---- one round of one camera ---------------------------------------------------------------------

async function playRound(live: LiveCam) {
  const { cam } = live;
  const stats = parseStats(await readEvidenceFile(statsPath(cam.id)));
  const line = suggestLine(stats?.counts ?? [], cam.fallbackLine);
  const latest = await headClip(cam.videoUrl);
  const cadence = stats?.cadenceSecs ?? DEFAULT_CADENCE_SECS;
  const untilDue = latest.lastModified + cadence - CLOSE_MARGIN_SECS - nowSecs();
  const betSecs = FIXED_BET_SECS > 0 ? FIXED_BET_SECS : Math.min(BET_MAX_SECS, Math.max(BET_MIN_SECS, untilDue));

  const { id, round, betsCloseAt, settleDeadline } = await openRound(live, line, betSecs);
  log(cam, `round ${id} open, line ${line}.5, bets close in ${betsCloseAt - nowSecs()} s`);

  await sleep(Math.max(0, betsCloseAt - nowSecs() + 2) * 1000);
  const cutoff = betsCloseAt + CLIP_MARGIN_SECS;
  const found = await waitForNewClip(cam.videoUrl, cutoff, { deadlineMs: (settleDeadline - 90) * 1000 });
  if (!found) {
    log(cam, `round ${id}: no new clip before the deadline; it will be voided and refunded`);
    return;
  }
  let clip = await downloadClip(cam.videoUrl);
  if (clip.lastModified <= cutoff) {
    // The object changed between HEAD and GET; wait for a clip that really is newer.
    const again = await waitForNewClip(cam.videoUrl, cutoff, { deadlineMs: (settleDeadline - 90) * 1000 });
    if (!again) return;
    clip = await downloadClip(cam.videoUrl);
    if (clip.lastModified <= cutoff) return;
  }
  log(cam, `round ${id}: clip ${new Date(clip.lastModified * 1000).toISOString().slice(11, 19)}Z, counting`);

  const file = join(workDir, `${cam.id}-${id}.mp4`);
  writeFileSync(file, clip.bytes);
  try {
    const probe = await probeVideo(file);
    const result = await exclusiveCount(() => countClip({
      clipId: `tfl-${cam.id}-${id}`,
      file,
      width: probe.width,
      height: probe.height,
      count: cam.count,
      extra: {
        source: {
          provider: 'tfl',
          attribution: 'Powered by TfL Open Data',
          cameraId: cam.id,
          cameraName: cam.name,
          videoUrl: cam.videoUrl,
          lastModified: clip.lastModified,
          lastModifiedIso: new Date(clip.lastModified * 1000).toISOString(),
          etag: clip.etag,
          clipSha256: clip.sha256,
        },
        round: { id: id.toString(), betsCloseAt, line },
        demo: true,
      },
    }));
    if (result.clipSha256 !== clip.sha256) throw new Error('clip changed on disk while counting');
    if (recount(result.evidence).count !== result.evidence.count) throw new Error('evidence count does not match its own boxes');

    // Archive first, so the proof is public by the time the result is.
    const next = addResult(stats, cam.id, {
      roundId: Number(id),
      count: result.evidence.count,
      line,
      settledAt: nowSecs(),
      clipLastModified: clip.lastModified,
      evidenceSha256: result.evidenceSha256,
    });
    const dropped = stats && stats.results.length >= MAX_KEPT_ROUNDS ? stats.results[0].roundId : undefined;
    await publishFiles([
      { path: `live/${cam.id}/${id}.mp4`, data: clip.bytes },
      { path: `live/${cam.id}/${id}.json`, data: result.bytes },
      { path: statsPath(cam.id), data: JSON.stringify(next) },
    ], {
      message: `live ${cam.id} round ${id}: ${result.evidence.count} vehicles (DEMO)`,
      remove: dropped === undefined ? [] : [`live/${cam.id}/${dropped}.mp4`, `live/${cam.id}/${dropped}.json`],
    }).catch((err) => log(cam, `round ${id}: archive push failed (${(err as Error).message.slice(0, 80)}); settling anyway`));

    await settle(round, id, result.evidence.count, result.evidenceSha256, settleDeadline);
    feeQueue.push({ id, live });
    log(cam, `round ${id} settled: ${result.evidence.count} vehicles vs line ${line}.5, evidence ${result.evidenceSha256.slice(0, 12)}`);
  } finally {
    rmSync(file, { force: true });
  }
}

async function cameraLoop(live: LiveCam, index: number) {
  await sleep(index * STAGGER_SECS * 1000);
  for (let done = 0; MAX_ROUNDS === 0 || done < MAX_ROUNDS; ) {
    try {
      await playRound(live);
      done += 1;
    } catch (err) {
      log(live.cam, `round failed: ${(err as Error).message}`);
      await sleep(30_000);
    }
    await sleep(2000);
  }
}

await syncEvidence();
await sweepExpired().catch((err) => console.error('sweep failed:', (err as Error).message));
console.log(`${stamp()} live mode: ${cameras.length} TfL cameras, ${FIXED_BET_SECS > 0 ? `${FIXED_BET_SECS} s` : 'adaptive'} betting windows (DEMO, devnet)`);

const housekeeping = setInterval(() => {
  collectFees().catch((err) => console.error('fee collection failed:', (err as Error).message));
  sweepExpired().catch((err) => console.error('sweep failed:', (err as Error).message));
}, 20_000);

await Promise.all(cameras.map((live, index) => cameraLoop(live, index)));
// Finite runs (--rounds N): pay out the last fees before exiting.
for (let i = 0; i < 20 && feeQueue.length > 0; i++) {
  await sleep(5000);
  await collectFees().catch((err) => console.error('fee collection failed:', (err as Error).message));
}
clearInterval(housekeeping);

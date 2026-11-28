// Oracle loop (lead-owned): picks a random approved camera, opens a round
// committing to the clip hash, settles it with the published evidence once
// the counting window is over, and pays out host/treasury fees of earlier
// rounds after their challenge window. DEMO: devnet only.
//
// Usage: CLUSTER=devnet npm -w oracle start [-- --bet-secs 45 --rounds 0]
import {
  fetchConfig,
  fetchRound,
  findCameraPda,
  findConfigPda,
  findRoundPda,
  getCollectFeeInstructionAsync,
  getCreateRoundInstructionAsync,
  getSettleRoundInstruction,
  hexToBytes,
  recount,
  RoundStatus,
} from '@traffic-bet/client';
import { connect, hostKeypair, loadClips, loadRoundMaterial, nowSecs, numArg, signerAt, sleep } from './chain.ts';

const BET_SECS = numArg('bet-secs', 45);
const MAX_ROUNDS = numArg('rounds', 0); // 0 = run forever
const SETTLE_GRACE_SECS = 300;
const GAP_SECS = 5;

const client = await connect();
const [configPda] = await findConfigPda();
const clips = await Promise.all(
  loadClips().map(async (clip) => {
    const host = (await signerAt(await hostKeypair(clip))).address;
    const [camera] = await findCameraPda({ host, name: clip.name });
    return { clip, host, camera };
  }),
);
const feeQueue: bigint[] = [];

/** Unpredictable camera choice, never the same camera twice in a row. */
let last = -1;
function pickCamera() {
  const r = new Uint32Array(1);
  let i = last;
  while (i === last && clips.length > 1) {
    crypto.getRandomValues(r);
    i = r[0] % clips.length;
  }
  last = i;
  return clips[i];
}

async function collectFees() {
  for (const id of [...feeQueue]) {
    const round = await findRoundPda(id);
    const state = await fetchRound(client.rpc, round);
    const config = await fetchConfig(client.rpc, configPda);
    const due = state.data.settledAt + config.data.challengeSecs;
    if (state.data.status !== RoundStatus.Settled || state.data.fee === 0n || state.data.feeCollected) {
      feeQueue.splice(feeQueue.indexOf(id), 1);
      continue;
    }
    if (BigInt(nowSecs()) < due + 2n) continue;
    const { camera, host } = clips.find((c) => c.camera === state.data.camera) ?? {};
    if (!camera || !host) continue;
    await client.sendTransaction([
      await getCollectFeeInstructionAsync({ round, camera, host, treasury: config.data.treasury }),
    ]);
    feeQueue.splice(feeQueue.indexOf(id), 1);
    console.log(`round ${id}: fee ${Number(state.data.fee) / 1e9} SOL split to host and treasury`);
  }
}

async function runRound() {
  const config = await fetchConfig(client.rpc, configPda);
  const id = config.data.roundCount;
  const { clip, camera } = pickCamera();
  const { clipSha, evidenceSha, evidence } = await loadRoundMaterial(clip);
  if (recount(evidence).count !== evidence.count) {
    throw new Error(`${clip.id}: evidence count does not match its own boxes`);
  }

  const betsCloseAt = nowSecs() + BET_SECS;
  const windowEndAt = betsCloseAt + Math.ceil(clip.duration) + 1;
  const settleDeadline = windowEndAt + SETTLE_GRACE_SECS;
  const round = await findRoundPda(id);
  await client.sendTransaction([
    await getCreateRoundInstructionAsync({
      oracle: client.payer,
      camera,
      round,
      clipHash: hexToBytes(clipSha),
      rangeLo: Math.max(1, clip.line - 1),
      rangeHi: clip.line + 1,
      betsCloseAt: BigInt(betsCloseAt),
      windowEndAt: BigInt(windowEndAt),
      settleDeadline: BigInt(settleDeadline),
    }),
  ]);
  console.log(`round ${id} open on ${clip.name} (${clip.city}, ${clip.country}), line ${clip.line}`);

  // The chain clock can trail wall time by a few seconds: retry until it passes.
  await sleep(Math.max(0, windowEndAt - nowSecs() + 1) * 1000);
  const settle = getSettleRoundInstruction({
    oracle: client.payer,
    config: configPda,
    round,
    count: evidence.count,
    evidenceHash: hexToBytes(evidenceSha),
  });
  for (;;) {
    try {
      await client.sendTransaction([settle]);
      break;
    } catch (err) {
      if (nowSecs() > settleDeadline) throw err;
      console.log(`round ${id}: settle not accepted yet, retrying (${(err as Error).message.slice(0, 60)})`);
      await sleep(3000);
    }
  }
  feeQueue.push(id);
  console.log(`round ${id} settled: count ${evidence.count} vs line ${clip.line}, evidence ${evidenceSha.slice(0, 12)}`);
}

let done = 0;
while (MAX_ROUNDS === 0 || done < MAX_ROUNDS) {
  try {
    await collectFees();
    await runRound();
    done += 1;
  } catch (err) {
    console.error('round failed:', (err as Error).message);
  }
  await sleep(GAP_SECS * 1000);
}
// Pay out the last rounds' fees before exiting.
for (let i = 0; i < 20 && feeQueue.length > 0; i++) {
  await sleep(5000);
  await collectFees().catch((err) => console.error('fee collection failed:', (err as Error).message));
}

// One-time devnet setup after deploy (idempotent):
// 1. create Config (operator = admin, oracle and treasury for the demo)
// 2. register and approve the DEMO replay, TfL and continuous-video cameras.
// Usage: CLUSTER=devnet npm -w oracle run setup [-- --fee-bps 200 --host-share-bps 5000 --challenge 30]
import { getUtf8Encoder, lamports } from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';
import {
  CameraStatus,
  fetchMaybeCamera,
  fetchMaybeConfig,
  findCameraPda,
  findConfigPda,
  getInitConfigInstructionAsync,
  getRegisterCameraInstructionAsync,
  getSetCameraStatusInstructionAsync,
} from '@traffic-bet/client';
import { trafficStreams } from '../../client/src/live-video.ts';
import { clientFor, connect, hostKeypair, loadClips, numArg, retry } from './chain.ts';
import { liveHostKeypair, loadLiveCameras } from './live-config.ts';
import { loadWorldClips } from './replay-catalog.ts';

const HOST_FUNDING = 30_000_000n; // 0.03 SOL: camera account rent + fees

const operator = await connect();
const [configPda] = await findConfigPda();
if ((await fetchMaybeConfig(operator.rpc, configPda)).exists) {
  console.log('config exists', configPda);
} else {
  await operator.sendTransaction([
    await getInitConfigInstructionAsync({
      admin: operator.payer,
      oracle: operator.payer.address,
      treasury: operator.payer.address,
      feeBps: numArg('fee-bps', 200),
      hostShareBps: numArg('host-share-bps', 5000),
      challengeSecs: BigInt(numArg('challenge', 30)),
    }),
  ]);
  console.log('config created', configPda);
}

async function ensureCamera(name: string, country: string, host = operator) {
  const [camera] = await findCameraPda({ host: host.payer.address, name });
  let existing = await fetchMaybeCamera(operator.rpc, camera);
  if (!existing.exists) {
    const { value: balance } = await operator.rpc.getBalance(host.payer.address).send();
    if (balance < HOST_FUNDING) {
      await operator.sendTransaction([
        getTransferSolInstruction({
          source: operator.payer,
          destination: host.payer.address,
          amount: lamports(HOST_FUNDING),
        }),
      ]);
    }
    await host.sendTransaction([
      await getRegisterCameraInstructionAsync({ host: host.payer, name, country: getUtf8Encoder().encode(country) }),
    ]);
    existing = await fetchMaybeCamera(operator.rpc, camera);
    console.log(`camera ${name} registered by ${host.payer.address}`);
  }
  if (existing.exists && existing.data.status !== CameraStatus.Approved) {
    await operator.sendTransaction([
      await getSetCameraStatusInstructionAsync({ admin: operator.payer, camera, status: CameraStatus.Approved }),
    ]);
    console.log(`camera ${name} approved`);
  }
}

if (!process.argv.includes('--live-video-only')) {
  for (const clip of loadClips()) await retry(async () => ensureCamera(clip.name, clip.country, await clientFor(await hostKeypair(clip))), 6, true);
  for (const cam of loadLiveCameras()) await retry(async () => ensureCamera(cam.name, cam.country, await clientFor(await liveHostKeypair(cam))), 6, true);
}
// Video cameras use the existing operator wallet so they need no new private keys.
for (const stream of trafficStreams) await retry(() => ensureCamera(stream.name, stream.country), 6, true);
for (const clip of loadWorldClips()) await retry(() => ensureCamera(clip.name, clip.country), 6, true);
console.log('setup done');

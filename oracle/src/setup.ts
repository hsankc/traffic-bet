// One-time devnet setup after deploy (idempotent):
// 1. create Config (operator = admin, oracle and treasury for the demo)
// 2. give every demo clip a camera hosted by its own wallet, and approve it.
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
import { clientFor, connect, hostKeypair, loadClips, numArg } from './chain.ts';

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

for (const clip of loadClips()) {
  const host = await clientFor(await hostKeypair(clip));
  const [camera] = await findCameraPda({ host: host.payer.address, name: clip.name });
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
    const country = getUtf8Encoder().encode(clip.country);
    await host.sendTransaction([
      await getRegisterCameraInstructionAsync({ host: host.payer, name: clip.name, country }),
    ]);
    existing = await fetchMaybeCamera(operator.rpc, camera);
    console.log(`camera ${clip.name} registered by ${host.payer.address}`);
  }
  if (existing.exists && existing.data.status !== CameraStatus.Approved) {
    await operator.sendTransaction([
      await getSetCameraStatusInstructionAsync({ admin: operator.payer, camera, status: CameraStatus.Approved }),
    ]);
    console.log(`camera ${clip.name} approved`);
  }
}
console.log('setup done');

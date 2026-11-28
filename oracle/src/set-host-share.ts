// Admin: change the camera hosts' share of the round fee, keeping every other config value.
// Usage: CLUSTER=devnet npm -w oracle run set:host-share -- --bps 2000   (2000 = 20% of the fee)
import { fetchConfig, findConfigPda, getUpdateConfigInstructionAsync } from '@traffic-bet/client';
import { connect, numArg } from './chain.ts';

const bps = numArg('bps', 2000);
if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) throw new Error('--bps must be 0..10000');
const operator = await connect();
const [configPda] = await findConfigPda();
const { data } = await fetchConfig(operator.rpc, configPda);
console.log(`fee ${data.feeBps} bps, host share ${data.hostShareBps} -> ${bps} bps`);
await operator.sendTransaction([
  await getUpdateConfigInstructionAsync({
    admin: operator.payer,
    oracle: data.oracle,
    treasury: data.treasury,
    feeBps: data.feeBps,
    hostShareBps: bps,
    challengeSecs: data.challengeSecs,
  }),
]);
const after = await fetchConfig(operator.rpc, configPda);
console.log(`now: fee ${after.data.feeBps} bps, host share ${after.data.hostShareBps} bps`);

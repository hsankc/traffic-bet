// Pays every unpaid bet of finished rounds straight to its owner (permissionless `payout`): winners get
// their share, void rounds refund, losing bets close and return their rent. For rounds settled before
// automatic payouts existed. Usage: CLUSTER=devnet npm -w oracle run payout:sweep
import { fetchEncodedAccounts, getBase58Decoder, getBase64Encoder, type Address, type Base64EncodedBytes } from '@solana/kit';
import {
  decodeRound, fetchConfig, findConfigPda, getBetDecoder, getBetDiscriminatorBytes, getBetSize, getPayoutInstructionAsync,
  RoundStatus, TRAFFIC_BET_PROGRAM_ADDRESS,
} from '@traffic-bet/client';
import { connect, sleep } from './chain.ts';

const client = await connect();
const { data: config } = await fetchConfig(client.rpc, (await findConfigPda())[0]);
const discriminator = getBase58Decoder().decode(getBetDiscriminatorBytes());
const accounts = await client.rpc.getProgramAccounts(TRAFFIC_BET_PROGRAM_ADDRESS, {
  encoding: 'base64',
  filters: [{ dataSize: BigInt(getBetSize()) }, { memcmp: { offset: 0n, bytes: discriminator as never, encoding: 'base58' } }],
}).send();
const bets = accounts.map(({ account }) => getBetDecoder().decode(getBase64Encoder().encode(account.data[0] as Base64EncodedBytes)));
const roundAddresses = [...new Set(bets.map((bet) => bet.round))] as Address[];
const rounds = new Map<string, ReturnType<typeof decodeRound>['data']>();
for (let i = 0; i < roundAddresses.length; i += 100) {
  for (const account of await fetchEncodedAccounts(client.rpc, roundAddresses.slice(i, i + 100))) {
    if (!account.exists) continue;
    try { rounds.set(account.address, decodeRound(account).data); } catch { /* pre-v3 layout */ }
  }
}
const now = BigInt(Math.floor(Date.now() / 1000));
const due = bets.filter((bet) => {
  const round = rounds.get(bet.round);
  return round && (round.status === RoundStatus.Void
    || (round.status === RoundStatus.Settled && now >= round.settledAt + config.challengeSecs));
});
console.log(`${bets.length} open bets, ${due.length} payable`);
let paid = 0;
for (const bet of due) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await client.sendTransaction([await getPayoutInstructionAsync({ cranker: client.payer, round: bet.round, owner: bet.owner })]);
      paid += 1;
      break;
    } catch (error) {
      const text = (error as Error).message;
      if (!/429|Too Many/.test(text) || attempt === 3) { console.log(`skip ${bet.owner.slice(0, 4)}…: ${text.slice(0, 120)}`); break; }
      await sleep(1500 * (attempt + 1));
    }
  }
  await sleep(350);
}
console.log(`paid ${paid}/${due.length}`);

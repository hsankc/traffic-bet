// Demo bettors (lead-owned): a few test wallets that bet small random amounts
// each round and claim afterwards, so the demo shows live pools and payouts.
// DEMO: devnet test SOL only. Keys live in keys/bots/ (gitignored).
//
// Usage: CLUSTER=devnet npm -w oracle run bots [-- --count 3]
import { lamports } from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';
import {
  fetchConfig,
  fetchMaybeBet,
  fetchRound,
  findBetPda,
  findConfigPda,
  findRoundPda,
  getClaimInstructionAsync,
  getPlaceBetInstructionAsync,
  RoundStatus,
  Side,
} from '@traffic-bet/client';
import { clientFor, connect, demoKeypair, nowSecs, numArg, sleep } from './chain.ts';

const BOTS = numArg('count', 3);
const FUND_LAMPORTS = 300_000_000n; // 0.3 SOL per bot
const MIN_BALANCE = 100_000_000n;
const STAKES = [10_000_000n, 20_000_000n, 50_000_000n];

const operator = await connect();
const bots = await Promise.all(
  Array.from({ length: BOTS }, async (_, i) => clientFor(await demoKeypair('bots', `bot-${i + 1}`))),
);

async function fund() {
  for (const bot of bots) {
    const { value } = await operator.rpc.getBalance(bot.payer.address).send();
    if (value < MIN_BALANCE) {
      await operator.sendTransaction([
        getTransferSolInstruction({
          source: operator.payer,
          destination: bot.payer.address,
          amount: lamports(FUND_LAMPORTS),
        }),
      ]);
      console.log(`funded ${bot.payer.address}`);
    }
  }
}

const [configPda] = await findConfigPda();
const pending = new Map<string, bigint[]>(); // bot address -> round ids with an unclaimed bet

async function tick() {
  const config = await fetchConfig(operator.rpc, configPda);
  if (config.data.roundCount === 0n) return;
  const id = config.data.roundCount - 1n;
  const roundPda = await findRoundPda(id);
  const round = await fetchRound(operator.rpc, roundPda);
  const now = BigInt(nowSecs());

  for (const bot of bots) {
    const me = bot.payer.address;
    const list = pending.get(me) ?? [];
    pending.set(me, list);

    // Bet once per open round, early enough to land before bets close.
    if (round.data.status === RoundStatus.Open && now + 8n < round.data.betsCloseAt && !list.includes(id)) {
      const [bet] = await findBetPda({ round: roundPda, owner: me });
      if (!(await fetchMaybeBet(bot.rpc, bet)).exists && Math.random() < 0.8) {
        const side = Math.random() < 0.5 ? Side.Under : Side.Over;
        const amount = STAKES[Math.floor(Math.random() * STAKES.length)];
        await bot.sendTransaction([
          await getPlaceBetInstructionAsync({ bettor: bot.payer, round: roundPda, side, amount }),
        ]);
        list.push(id);
        console.log(`${me.slice(0, 4)} bet ${Number(amount) / 1e9} SOL on ${Side[side]} in round ${id}`);
      }
    }

    // Claim finished rounds; the program rejects claims that are not due yet.
    for (const rid of [...list]) {
      if (rid === id && round.data.status === RoundStatus.Open) continue;
      try {
        await bot.sendTransaction([
          await getClaimInstructionAsync({ owner: bot.payer, round: await findRoundPda(rid) }),
        ]);
        list.splice(list.indexOf(rid), 1);
        console.log(`${me.slice(0, 4)} claimed round ${rid}`);
      } catch {
        // not claimable yet
      }
    }
  }
}

await fund();
for (;;) {
  try {
    await tick();
  } catch (err) {
    console.error('bots tick failed:', (err as Error).message.slice(0, 120));
  }
  await sleep(5000);
}

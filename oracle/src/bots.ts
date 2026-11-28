// Demo bettors (lead-owned): a few test wallets that bet small random amounts
// each round and claim afterwards, so the demo shows live pools and payouts.
// DEMO: devnet test SOL only. Keys live in keys/bots/ (gitignored).
//
// Usage: CLUSTER=devnet npm -w oracle run bots [-- --count 3]
import { lamports } from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';
import {
  fetchMaybeRound,
  fetchConfig,
  fetchMaybeBet,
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
const BET_CHANCE = 0.55; // per bot and open round: with live mode several rounds are open at once

async function tick() {
  const config = await fetchConfig(operator.rpc, configPda);
  const count = config.data.roundCount;
  if (count === 0n) return;
  // One batched read of the newest rounds (live mode keeps several open at once).
  const ids = Array.from({ length: Number(count > 8n ? 8n : count) }, (_, i) => count - BigInt(i + 1));
  const pdas = await Promise.all(ids.map((id) => findRoundPda(id)));
  const rounds = await Promise.all(pdas.map(async (pda) => fetchMaybeRound(operator.rpc, pda).catch(() => ({ exists: false as const }))));
  const now = BigInt(nowSecs());

  for (const bot of bots) {
    const me = bot.payer.address;
    const list = pending.get(me) ?? [];
    pending.set(me, list);

    // Bet once per open round, early enough to land before bets close.
    for (const [i, round] of rounds.entries()) {
      const id = ids[i];
      if (!round.exists || round.data.status !== RoundStatus.Open || now + 12n >= round.data.betsCloseAt) continue;
      if (list.includes(id) || Math.random() > BET_CHANCE) continue;
      const [bet] = await findBetPda({ round: pdas[i], owner: me });
      if ((await fetchMaybeBet(bot.rpc, bet)).exists) { list.push(id); continue; }
      const side = [Side.Under, Side.Range, Side.Over][Math.floor(Math.random() * 3)];
      const amount = STAKES[Math.floor(Math.random() * STAKES.length)];
      await bot.sendTransaction([
        await getPlaceBetInstructionAsync({ bettor: bot.payer, round: pdas[i], side, amount }),
      ]);
      list.push(id);
      console.log(`${me.slice(0, 4)} bet ${Number(amount) / 1e9} SOL on ${Side[side]} in round ${id}`);
    }

    // Claim finished rounds once their payouts are open.
    for (const rid of [...list]) {
      const index = ids.indexOf(rid);
      const round = index >= 0 ? rounds[index] : undefined;
      if (round?.exists) {
        const { status, settledAt } = round.data;
        const payable = status === RoundStatus.Void || (status === RoundStatus.Settled && now >= settledAt + config.data.challengeSecs + 2n);
        if (!payable) continue;
      }
      try {
        await bot.sendTransaction([
          await getClaimInstructionAsync({ owner: bot.payer, round: await findRoundPda(rid) }),
        ]);
        list.splice(list.indexOf(rid), 1);
        console.log(`${me.slice(0, 4)} claimed round ${rid}`);
      } catch {
        // not claimable yet, or nothing to claim: forget rounds that fell out of the window
        if (index < 0) list.splice(list.indexOf(rid), 1);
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
  await sleep(6000);
}

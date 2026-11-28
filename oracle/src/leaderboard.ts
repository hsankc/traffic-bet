// Leaderboard for the live show (lead-owned). DEMO: devnet test SOL only.
// Right after a round settles (before anyone can claim) the oracle reads every bet of the round,
// works out what each bet pays with the program's own rule, and adds it to per-wallet totals that
// are published as live/leaderboard.json on the public evidence branch.
import { readdirSync } from 'node:fs';
import type { Address } from '@solana/kit';
import {
  getBetDecoder, getBetSize, RoundStatus, Side, TRAFFIC_BET_PROGRAM_ADDRESS, type Round,
} from '@traffic-bet/client';
import { ROOT, retry, signerAt, type OperatorClient } from './chain.ts';
import { publishFiles, readEvidenceFile } from './publish.ts';

interface Player { wallet: string; bot: boolean; bets: number; wins: number; staked: number; won: number }
const PATH = 'live/leaderboard.json';
const players = new Map<string, Player>();
const counted = new Set<string>();
let bots = new Set<string>();

export async function loadLeaderboard() {
  try {
    const dir = new URL('keys/bots/', ROOT);
    bots = new Set(await Promise.all(readdirSync(dir).filter(f => f.endsWith('.json'))
      .map(async f => (await signerAt(new URL(f, dir).pathname.replace(/^\/([A-Za-z]:)/, '$1'))).address as string)));
  } catch { /* no bots on this machine */ }
  const bytes = await readEvidenceFile(PATH).catch(() => undefined);
  if (!bytes) return;
  try {
    const saved = JSON.parse(Buffer.from(bytes).toString('utf8')) as { players: Player[]; rounds?: string[] };
    for (const p of saved.players ?? []) players.set(p.wallet, p);
    for (const r of saved.rounds ?? []) counted.add(r);
  } catch { /* start fresh */ }
}

/** What a bet pays, exactly as the program computes it (lamports). */
function payoutOf(round: Round, side: Side, amount: bigint): bigint {
  if (round.status === RoundStatus.Void) return amount;
  if (round.winningSide.__option !== 'Some') return 0n;
  const winning = round.winningSide.value;
  const pool = winning === Side.Under ? round.poolUnder : winning === Side.Range ? round.poolRange : round.poolOver;
  if (pool === 0n) return amount;
  if (side !== winning) return 0n;
  return amount * (round.poolUnder + round.poolRange + round.poolOver - round.fee) / pool;
}

export async function recordRound(client: OperatorClient, address: Address, round: Round) {
  const key = round.id.toString();
  if (counted.has(key) || round.status === RoundStatus.Open) return;
  const accounts = await retry(() => client.rpc.getProgramAccounts(TRAFFIC_BET_PROGRAM_ADDRESS, {
    commitment: 'confirmed', encoding: 'base64',
    filters: [{ dataSize: BigInt(getBetSize()) }, { memcmp: { offset: 8n, bytes: address, encoding: 'base58' } }],
  }).send());
  if (!accounts.length) { counted.add(key); return; }
  for (const { account } of accounts) {
    const bet = getBetDecoder().decode(Buffer.from(account.data[0], 'base64'));
    const paid = payoutOf(round, bet.side, bet.amount);
    const p = players.get(bet.owner) ?? { wallet: bet.owner, bot: bots.has(bet.owner), bets: 0, wins: 0, staked: 0, won: 0 };
    p.bets += 1;
    if (round.status === RoundStatus.Settled && paid > bet.amount) p.wins += 1;
    p.staked += Number(bet.amount) / 1e9;
    p.won += Number(paid) / 1e9;
    players.set(bet.owner, p);
  }
  counted.add(key);
  const ranked = [...players.values()]
    .map(p => ({ ...p, staked: +p.staked.toFixed(4), won: +p.won.toFixed(4), net: +(p.won - p.staked).toFixed(4) }))
    .sort((a, b) => b.net - a.net);
  await publishFiles([{ path: PATH, data: JSON.stringify({ version: 1, updatedAt: Math.floor(Date.now() / 1000), players: ranked.slice(0, 100), rounds: [...counted].slice(-500) }) }],
    { message: `Leaderboard after round ${key} (DEMO)` });
}

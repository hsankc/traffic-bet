import { useEffect, useState } from 'react';
import { RoundStatus, Side, type Round } from '../../client/src/index';

export const nowSeconds = () => Date.now() / 1000;

export const clockText = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return [Math.floor(s / 60), s % 60].map((value) => String(value).padStart(2, '0')).join(':');
};

export function useClock(interval = 1000) {
  const [now, setNow] = useState(nowSeconds);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(nowSeconds()), interval);
    return () => window.clearInterval(timer);
  }, [interval]);
  return now;
}

export function phaseOf(round: Round, now: number, challengeSecs?: bigint) {
  if (round.status === RoundStatus.Void) return { label: 'Void' };
  if (round.status === RoundStatus.Settled) {
    if (challengeSecs === undefined) return { label: 'Settled' };
    const endsAt = Number(round.settledAt + challengeSecs);
    return now < endsAt ? { label: 'Settled', endsAt } : { label: 'Payouts open' };
  }
  const close = Number(round.betsCloseAt);
  const end = Number(round.windowEndAt);
  if (now < close) return { label: 'Betting', endsAt: close };
  if (now < end) return { label: 'Counting', endsAt: end };
  return { label: 'Awaiting settlement' };
}

export const poolFor = (round: Round, side: Side) =>
  side === Side.Under ? round.poolUnder : side === Side.Range ? round.poolRange : round.poolOver;
export const sideName = (side: Side) => side === Side.Under ? 'Under' : side === Side.Range ? 'Range' : 'Over';

export function expectedPayout(round: Round, side: Side, amount: bigint) {
  if (round.status === RoundStatus.Void) return amount;
  if (round.status !== RoundStatus.Settled || round.winningSide.__option !== 'Some') return;
  const winner = round.winningSide.value;
  const pool = poolFor(round, winner);
  if (pool === 0n) return amount;
  return side === winner ? amount * (round.poolUnder + round.poolRange + round.poolOver - round.fee) / pool : 0n;
}

export function formatSol(lamports: bigint) {
  const whole = lamports / 1_000_000_000n;
  // Display precision: 4 decimals (rounded down), enough for 0.001 SOL stakes.
  const fraction = (lamports % 1_000_000_000n).toString().padStart(9, '0').slice(0, 4).replace(/0+$/, '');
  const formatted = whole.toLocaleString('en-US');
  return fraction ? `${formatted}.${fraction}` : formatted;
}

export function parseSol(input: string) {
  if (!/^\d*\.?\d+$/.test(input)) return;
  const [whole, fraction = ''] = input.split('.');
  if (fraction.length > 9 || whole.length > 11) return;
  const amount = BigInt(whole || '0') * 1_000_000_000n + BigInt(fraction.padEnd(9, '0'));
  if (amount >= 1_000_000n && amount <= 0xffff_ffff_ffff_ffffn) return amount;
}

export const roundPath = (id: bigint) => `/rounds/${id}`;

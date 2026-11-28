import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { isAddress } from '@solana/kit';
import { Link } from 'react-router-dom';
import { getClaimInstructionAsync, type Bet, type Round } from '../../client/src/index';
import { useBets, useRounds } from './chain';
import { preview } from './config';
import { useEffect, useRef, useState as useLocalState } from 'react';
import { expectedPayout, formatSol, nowSeconds, phaseOf, roundPath, sideName, useClock } from './round';
import { InlineError, LocalizedError, TransactionStatus, useTransaction } from './Wallet';
import { walletClient } from './wallet-client';
import type { MessageKey } from './i18n';
import { useT } from './prefs';

function BetRow({ bet, round, now, challengeSecs, canSign, refresh }: {
  bet: Bet; round: Round | undefined; now: number; challengeSecs?: bigint;
  canSign: boolean; refresh: () => Promise<unknown>;
}) {
  const t = useT();
  const tx = useTransaction();
  const phase = round && phaseOf(round, now, challengeSecs).label;
  const claimable = phase === 'Void' || phase === 'Payouts open';
  const payout = round && expectedPayout(round, bet.side, bet.amount);

  async function claim() {
    if (!round || !canSign || tx.signature || walletClient.wallet.getState().connected?.account.address !== bet.owner) return;
    const currentPhase = phaseOf(round, nowSeconds(), challengeSecs).label;
    if (currentPhase !== 'Void' && currentPhase !== 'Payouts open') return;
    const signature = await tx.submit(async () => {
      const instruction = await getClaimInstructionAsync({ owner: walletClient.identity, round: bet.round });
      if (walletClient.wallet.getState().connected?.account.address !== bet.owner) throw new LocalizedError('bets.walletChanged');
      const sent = await walletClient.sendTransaction([instruction]);
      return sent.context.signature;
    });
    if (signature) void refresh().catch(() => undefined);
  }

  return (
    <li className="panel bet-row">
      <div>
        {round ? <Link className="text-link" to={roundPath(round.id)}>{t('live.round', { n: round.id.toString() })}</Link>
          : <span title={bet.round}>{t('bets.roundUnavailable')}</span>}
        <p>{t(`side.${sideName(bet.side)}`)} · {formatSol(bet.amount)} SOL</p>
      </div>
      <div><span className="phase">{phase === 'Settled' && challengeSecs !== undefined ? t('bets.challengeWindow')
        : phase ? t(`phase.${phase}` as MessageKey) : t('bets.unavailablePhase')}</span></div>
      <div><span className="muted small">{t('bets.expectedPayout')}</span><p>{payout === undefined ? '—' : `${formatSol(payout)} SOL`}</p></div>
      <div>
        {claimable && <button type="button" className="secondary" disabled={!canSign || tx.pending || Boolean(tx.signature)}
          onClick={() => void claim()}>{tx.pending ? t('slip.confirm') : tx.signature ? t('bets.claimSent') : t('bets.claim')}</button>}
        <TransactionStatus {...tx} />
      </div>
    </li>
  );
}

export function Bets() {
  const t = useT();
  const connected = useConnectedWallet(walletClient);
  const owner = connected?.account.address;
  const { data, error, isLoading, mutate } = useBets(owner && isAddress(owner) ? owner : undefined);
  const rounds = useRounds();
  const now = useClock();
  return (
    <>
      <header className="page-heading"><h1>{t('nav.bets')}</h1></header>
      <InlineError error={error ?? rounds.error} fallback="wallet.rpcError" />
      {!connected && !preview ? <p className="panel empty">{t('bets.connect')}</p>
        : data?.length ? <ul className="rows">{data.map(({ bet, round }) => (
          <BetRow key={`${bet.owner}:${bet.round}`} bet={bet} round={round} now={now}
            challengeSecs={rounds.data?.config?.challengeSecs}
            canSign={!preview && Boolean(connected?.supportedTransactionVersions.has(0))} refresh={mutate} />
        ))}</ul>
        : <p className="panel empty">{isLoading ? t('bets.loading') : error ? t('bets.unavailable') : t('bets.empty')}</p>}
    </>
  );
}

/** Winning (or refundable) bets of the connected wallet, with a one-click claim. */
export function Winnings() {
  const t = useT();
  const connected = useConnectedWallet(walletClient);
  const owner = connected?.account.address;
  const { data, mutate } = useBets(owner && isAddress(owner) ? owner : undefined);
  const rounds = useRounds();
  const now = useClock();
  const tx = useTransaction();
  const [claimed, setClaimed] = useLocalState<string[]>([]);
  const challengeSecs = rounds.data?.config?.challengeSecs;
  const won = (data ?? []).flatMap(({ bet, round }) => {
    if (!round || claimed.includes(bet.round)) return [];
    const payout = expectedPayout(round, bet.side, bet.amount) ?? 0n;
    return payout > 0n ? [{ bet, round, payout, phase: phaseOf(round, now, challengeSecs) }] : [];
  });
  const ready = won.filter(({ phase }) => phase.label === 'Void' || phase.label === 'Payouts open');
  const waiting = won.filter(({ phase }) => phase.label === 'Settled' && phase.endsAt);
  // The oracle pays winners straight to their wallets after the challenge window (payout instruction),
  // which closes the bet account: a winning bet that disappears without our own claim was paid.
  const seen = useRef(new Map<string, bigint>());
  const [paid, setPaid] = useLocalState<{ sol: bigint; at: number }>();
  useEffect(() => {
    if (!data) return;
    const present = new Set(data.map(({ bet }) => String(bet.round)));
    let total = 0n;
    for (const [round, amount] of seen.current) {
      if (present.has(round)) continue;
      seen.current.delete(round);
      if (!claimed.includes(round)) total += amount;
    }
    for (const item of won) seen.current.set(String(item.bet.round), item.payout);
    if (total > 0n) setPaid({ sol: total, at: Date.now() / 1000 });
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const showPaid = paid && now - paid.at < 15;
  if (preview || !owner || (!ready.length && !waiting.length && !tx.error && !showPaid)) return null;
  const sum = (list: typeof won) => formatSol(list.reduce((total, { payout }) => total + payout, 0n));

  async function claimAll() {
    const batch = ready.slice(0, 4);
    const signature = await tx.submit(async () => {
      const instructions = await Promise.all(batch.map(({ bet }) =>
        getClaimInstructionAsync({ owner: walletClient.identity, round: bet.round })));
      const sent = await walletClient.sendTransaction(instructions);
      return sent.context.signature;
    });
    if (signature) {
      setClaimed((list) => [...list, ...batch.map(({ bet }) => bet.round)]);
      void mutate().catch(() => undefined);
    }
  }

  return (
    <div className="panel winnings" role="status">
      {showPaid && <p className="win-paid"><strong>{t('win.paid', { sol: formatSol(paid.sol) })}</strong></p>}
      {ready.length ? <p><strong>{t('win.title', { sol: sum(ready) })}</strong></p>
        : waiting.length ? <p>{t('win.pending', { sol: sum(waiting), s: String(Math.max(0, Math.ceil(Math.min(...waiting.map(({ phase }) => phase.endsAt!)) - now))) })}</p> : null}
      {ready.length > 0 && <button type="button" disabled={tx.pending} onClick={() => void claimAll()}>
        {tx.pending ? t('slip.confirm') : t('win.claim')}</button>}
      <TransactionStatus error={tx.error} signature={tx.signature} />
    </div>
  );
}

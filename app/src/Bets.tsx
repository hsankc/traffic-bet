import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { isAddress } from '@solana/kit';
import { Link } from 'react-router-dom';
import { getClaimInstructionAsync, type Bet, type Round } from '../../client/src/index';
import { useBets, useRounds } from './chain';
import { preview } from './config';
import { expectedPayout, formatSol, nowSeconds, phaseOf, roundPath, sideName, useClock } from './round';
import { InlineError, TransactionStatus, useTransaction } from './Wallet';
import { walletClient } from './wallet-client';

function BetRow({ bet, round, now, challengeSecs, canSign, refresh }: {
  bet: Bet; round: Round | undefined; now: number; challengeSecs?: bigint;
  canSign: boolean; refresh: () => Promise<unknown>;
}) {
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
      if (walletClient.wallet.getState().connected?.account.address !== bet.owner) throw new Error('Wallet changed. Submit the claim again.');
      const sent = await walletClient.sendTransaction([instruction]);
      return sent.context.signature;
    });
    if (signature) void refresh().catch(() => undefined);
  }

  return (
    <li className="panel bet-row">
      <div>
        {round ? <Link className="text-link" to={roundPath(round.id)}>Round {round.id.toString()}</Link>
          : <span title={bet.round}>Round unavailable</span>}
        <p>{sideName(bet.side)} · {formatSol(bet.amount)} SOL</p>
      </div>
      <div><span className="phase">{phase === 'Settled' && challengeSecs !== undefined ? 'Challenge window' : phase ?? 'Unavailable'}</span></div>
      <div><span className="muted small">Expected payout</span><p>{payout === undefined ? '—' : `${formatSol(payout)} SOL`}</p></div>
      <div>
        {claimable && <button type="button" className="secondary" disabled={!canSign || tx.pending || Boolean(tx.signature)}
          onClick={() => void claim()}>{tx.pending ? 'Confirm in wallet…' : tx.signature ? 'Claim sent' : 'Claim'}</button>}
        <TransactionStatus {...tx} />
      </div>
    </li>
  );
}

export function Bets() {
  const connected = useConnectedWallet(walletClient);
  const owner = connected?.account.address;
  const { data, error, isLoading, mutate } = useBets(owner && isAddress(owner) ? owner : undefined);
  const rounds = useRounds();
  const now = useClock();
  return (
    <>
      <header className="page-heading"><h1>My bets</h1></header>
      <InlineError error={error ?? rounds.error} prefix="RPC · " />
      {!connected && !preview ? <p className="panel empty">Connect your wallet to see your bets.</p>
        : data?.length ? <ul className="rows">{data.map(({ bet, round }) => (
          <BetRow key={`${bet.owner}:${bet.round}`} bet={bet} round={round} now={now}
            challengeSecs={rounds.data?.config?.challengeSecs}
            canSign={!preview && Boolean(connected?.supportedTransactionVersions.has(0))} refresh={mutate} />
        ))}</ul>
        : <p className="panel empty">{isLoading ? 'Loading bets…' : error ? 'Bets are unavailable.' : 'No bets for this wallet yet.'}</p>}
    </>
  );
}

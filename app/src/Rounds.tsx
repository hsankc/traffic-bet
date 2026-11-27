import { Link, useParams } from 'react-router-dom';
import { bytesToHex, type Round } from '../../client/src/index';
import { useRound, useRounds } from './chain';
import { explorerLink, preview } from './config';
import { useRoundFeed, useClipHash, useEvidence, useEvidenceHash } from './media';
import { Replay } from './Replay';
import { formatSol, phaseOf, roundPath, sideName, useClock } from './round';
import { InlineError, ShortAddress } from './Wallet';

export function Rounds() {
  const { data, error, isLoading } = useRounds();
  const now = useClock();
  return (
    <>
      <header className="page-heading"><h1>Rounds</h1></header>
      <InlineError error={error} prefix="RPC · " />
      {data?.rounds.length ? <ul className="rows">
        {data.rounds.map(({ data: round }) => (
          <li key={round.id.toString()}>
            <Link className="panel round-row" to={roundPath(round.id)}>
              <h2>Round {round.id.toString()}</h2>
              <span>Line {round.line}.5</span>
              <span className="phase">{phaseOf(round, now, data.config?.challengeSecs).label}</span>
              <b className="text-link" aria-hidden="true">→</b>
            </Link>
          </li>
        ))}
      </ul> : <p className="panel empty">{isLoading ? 'Loading rounds…'
        : error ? 'Rounds are unavailable.' : 'No rounds yet — the oracle opens rounds every minute'}</p>}
    </>
  );
}

const time = (value: bigint) => value ? new Date(Number(value) * 1000).toUTCString() : '—';
const published = (hash: string) => /[1-9a-f]/.test(hash);

function Check({ label, expected, actual }: { label: string; expected?: string; actual?: string }) {
  const matches = expected !== undefined && actual !== undefined ? actual === expected : undefined;
  return (
    <div className="check">
      <dt>{label}</dt>
      <dd>
        <strong className={matches ? 'text-link' : undefined}>
          {matches === undefined ? 'Comparison unavailable' : matches ? 'Match' : 'Mismatch'}
        </strong>
        {expected !== undefined && <code>On-chain · {expected}</code>}
        {actual !== undefined && <code>Computed · {actual}</code>}
      </dd>
    </div>
  );
}

function ProofDetails({ round, address }: { round: Round; address: string }) {
  const now = useClock();
  const { data, error: rpcError } = useRounds();
  const { clip, catalogReady, hidden, checking, error: catalogError } = useRoundFeed(round);
  const aired = now >= Number(round.betsCloseAt);
  const evidence = useEvidence(clip, aired);
  const clipHash = useClipHash(aired ? clip : undefined);
  const evidenceHash = useEvidenceHash(evidence.bytes);
  const expectedClip = bytesToHex(round.clipHash);
  const expectedEvidence = bytesToHex(round.evidenceHash);
  const winner = round.winningSide.__option === 'Some' ? sideName(round.winningSide.value) : '—';
  const fields = [
    ['Line', `${round.line}.5`], ['Created', time(round.createdAt)],
    ['Bets close / counting starts', time(round.betsCloseAt)], ['Counting ends', time(round.windowEndAt)],
    ['Settlement deadline', time(round.settleDeadline)], ['Settled', time(round.settledAt)],
    ['Under pool', `${formatSol(round.poolUnder)} SOL`], ['Over pool', `${formatSol(round.poolOver)} SOL`],
    ['Bettors', round.bettors], ['Fee', `${formatSol(round.fee)} SOL`],
    ['Fee collected', round.feeCollected ? 'Yes' : 'No'], ['Winning side', winner],
    ['Settled count', round.settledAt ? round.count : '—'],
  ];
  return (
    <>
      <Link className="text-link" to="/rounds">← All rounds</Link>
      <header className="page-heading">
        <div className="eyebrow">Round {round.id.toString()} <span className="phase">{phaseOf(round, now, data?.config?.challengeSecs).label}</span></div>
        <h1>Round proof</h1>
        {!preview && <a className="text-link" href={explorerLink('address', address)} target="_blank" rel="noreferrer">Round PDA on Solana Explorer ↗</a>}
      </header>
      <InlineError error={rpcError} prefix="RPC · " />
      <div className="proof-grid">
        <section className="panel">
          <div className="section-heading"><h2>Replay</h2></div>
          {aired && clip ? <Replay key={clip.id} clip={clip} overlay={evidence.data} />
            : <div className="poster"><span>{hidden ? 'Feed hidden for fair play' : checking ? 'Feed unavailable' : aired ? 'Clip unavailable' : 'Clip airs when betting closes'}</span></div>}
          <InlineError error={catalogError} />
          {aired && catalogReady && !clip && !hidden && !checking && <p className="notice">No published clip matches this round’s clip hash.</p>}
          <InlineError error={evidence.error} prefix="Evidence · " />
        </section>
        <section className="panel proof-checks">
          <h2>Commitments</h2>
          {preview && <p className="muted">Preview fixtures have no on-chain commitments.</p>}
          <InlineError error={clipHash.error ?? evidenceHash.error} />
          <dl>
            <Check label="Clip SHA-256" expected={!preview ? expectedClip : undefined} actual={clipHash.data} />
            <Check label="Evidence SHA-256" expected={!preview && published(expectedEvidence) ? expectedEvidence : undefined} actual={evidenceHash.data} />
            <Check label="Vehicle count" expected={!preview && round.settledAt ? String(round.count) : undefined}
              actual={evidence.data ? String(evidence.data.result.count) : undefined} />
          </dl>
        </section>
      </div>
      <section className="panel proof-fields">
        <h2>{preview ? 'Sample round details' : 'On-chain round details'}</h2>
        <dl>
          {!hidden && !checking && <div><dt>Camera</dt><dd><ShortAddress value={round.camera} /></dd></div>}
          {fields.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
      </section>
    </>
  );
}

export function Proof() {
  const { id = '' } = useParams();
  const parsed = /^\d{1,20}$/.test(id) ? BigInt(id) : undefined;
  const valid = parsed !== undefined && parsed <= 0xffff_ffff_ffff_ffffn;
  const { data, error, isLoading } = useRound(valid ? parsed : undefined);
  return (
    <>
      <InlineError error={error} prefix="RPC · " />
      {data ? <ProofDetails key={data.address} round={data.data} address={data.address} /> : (
        <section className="panel empty"><h1>Round proof</h1>
          <p>{isLoading ? 'Loading round…' : error ? 'Round is unavailable.' : 'Round not found.'}</p>
          <Link className="text-link" to="/rounds">← All rounds</Link>
        </section>
      )}
    </>
  );
}

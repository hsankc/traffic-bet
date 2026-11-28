import { Link, useParams } from 'react-router-dom';
import { bytesToHex, RoundStatus, type Round } from '../../client/src/index';
import { useRound, useRounds } from './chain';
import { explorerLink, preview } from './config';
import { useCameraDirectory, useRoundFeed, useClipHash, useEvidence, useEvidenceHash, useSourceCommitment } from './media';
import { trafficStreams } from '../../client/src/live-video';
import './pages.css';
import { useCamera } from './chain';
import { LiveProof } from './LiveProof';
import { Replay } from './Replay';
import { formatSol, phaseOf, roundPath, sideName, useClock } from './round';
import { InlineError, ShortAddress } from './Wallet';
import type { MessageKey } from './i18n';
import { usePrefs, useT } from './prefs';

export function Rounds() {
  const t = useT();
  const { data, error, isLoading } = useRounds();
  const { rows } = useCameraDirectory();
  const now = useClock();
  const byCamera = new Map(rows.map(row => [row.publicKey, row]));
  return (
    <>
      <header className="page-heading"><h1>{t('rounds.title')}</h1></header>
      <InlineError error={error} fallback="wallet.rpcError" />
      {data?.rounds.length ? <ul className="rows">
        {data.rounds.map(({ data: round }) => {
          const row = byCamera.get(round.camera);
          const stream = trafficStreams.find(entry => entry.name === row?.data.name);
          const label = phaseOf(round, now, data.config?.challengeSecs).label;
          const settled = round.status === RoundStatus.Settled && round.winningSide.__option === 'Some';
          const outcome = settled && round.winningSide.__option === 'Some' ? sideName(round.winningSide.value) : undefined;
          const total = round.poolUnder + round.poolRange + round.poolOver;
          return (
            <li key={round.id.toString()}>
              <Link className="panel round-row2" to={roundPath(round.id)}>
                <span className="rr-id">#{round.id.toString()}</span>
                <span className="rr-main">
                  <strong>{stream?.title ?? row?.clip?.title ?? row?.data.name ?? t('live.camera')}</strong>
                  <small className="muted">{stream ? `${stream.city} · ${stream.country}` : ''}</small>
                </span>
                <span className="rr-range muted">{round.rangeLo}–{round.rangeHi}</span>
                <span className="rr-result">
                  {settled ? <><b>{round.count}</b> <small className="muted">{t('live.vehicles', { n: '' }).trim()}</small></> : <span className="muted">—</span>}
                  {outcome && <span className={`tag ${outcome.toLowerCase()}`}>{t(`side.${outcome}` as MessageKey)}</span>}
                </span>
                <span className="rr-pool muted">{formatSol(total)} SOL</span>
                <span className="phase">{t(`phase.${label}` as MessageKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul> : <p className="panel empty">{isLoading ? t('live.loading')
        : error ? t('live.unavailable') : t('live.empty')}</p>}
    </>
  );
}

const published = (hash: string) => /[1-9a-f]/.test(hash);

function Check({ label, expected, actual }: { label: string; expected?: string; actual?: string }) {
  const t = useT();
  const matches = expected !== undefined && actual !== undefined ? actual === expected : undefined;
  return (
    <div className="check">
      <dt>{label}</dt>
      <dd>
        <strong className={matches ? 'text-link' : undefined}>
          {matches === undefined ? t('proof.comparisonUnavailable') : matches ? t('proof.match') : t('proof.mismatch')}
        </strong>
        {expected !== undefined && <code>{t('proof.onChain', { value: expected })}</code>}
        {actual !== undefined && <code>{t('proof.computed', { value: actual })}</code>}
      </dd>
    </div>
  );
}

function ProofDetails({ round, address }: { round: Round; address: string }) {
  const t = useT();
  const { lang } = usePrefs();
  const dateFormat = new Intl.DateTimeFormat(lang, {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
    timeZone: 'UTC', timeZoneName: 'short', hourCycle: 'h23',
  });
  const time = (value: bigint) => {
    const date = new Date(Number(value) * 1000);
    return value && Number.isFinite(date.getTime()) ? dateFormat.format(date) : '—';
  };
  const now = useClock();
  const { data, error: rpcError } = useRounds();
  const { clip, liveCam, stream, catalogReady, hidden, checking, error: catalogError } = useRoundFeed(round);
  const aired = now >= Number(round.betsCloseAt);
  const evidence = useEvidence(clip, aired, stream && round.status === RoundStatus.Settled ? round.id : undefined);
  const clipHash = useClipHash(aired ? clip : undefined);
  const evidenceHash = useEvidenceHash(evidence.bytes);
  const sourceCommit = useSourceCommitment(liveCam, round, stream);
  const source = (evidence.data?.evidence as { source?: { clipSha256?: string; lastModified?: number; lastModifiedIso?: string } } | undefined)?.source;
  const expectedClip = bytesToHex(round.clipHash);
  const expectedEvidence = bytesToHex(round.evidenceHash);
  const winner = round.winningSide.__option === 'Some' ? t(`side.${sideName(round.winningSide.value)}`) : '—';
  const fields = [
    [t('proof.line'), `${round.rangeHi}.5`], [t('proof.created'), time(round.createdAt)],
    [t('proof.betsClose'), time(round.betsCloseAt)], [t('proof.countingEnds'), time(round.windowEndAt)],
    [t('proof.deadline'), time(round.settleDeadline)], [t('proof.settled'), time(round.settledAt)],
    [t('proof.pool', { side: t('side.Under') }), `${formatSol(round.poolUnder)} SOL`], [t('proof.pool', { side: t('side.Over') }), `${formatSol(round.poolOver)} SOL`],
    [t('proof.bettors'), round.bettors], [t('slip.fee'), `${formatSol(round.fee)} SOL`],
    [t('proof.feeCollected'), round.feeCollected ? t('proof.yes') : t('proof.no')], [t('proof.winner'), winner],
    [t('proof.settledCount'), round.settledAt ? round.count : '—'],
    ...(liveCam && source?.lastModified ? [
      [t('proof.clipTime'), source.lastModifiedIso ?? time(BigInt(source.lastModified))],
      [t('proof.afterCutoff'), source.lastModified > Number(round.betsCloseAt) ? t('proof.yes') : t('proof.no')],
    ] : []),
  ];
  return (
    <>
      <Link className="text-link" to="/rounds">{t('rounds.back')}</Link>
      <header className="page-heading">
        <div className="eyebrow">{t('live.round', { n: round.id.toString() })} <span className="phase">{t(`phase.${phaseOf(round, now, data?.config?.challengeSecs).label}` as MessageKey)}</span></div>
        <h1>{t('proof.title')}</h1>
        {!preview && <a className="text-link" href={explorerLink('address', address)} target="_blank" rel="noreferrer">{t('proof.explorer')}</a>}
      </header>
      <InlineError error={rpcError} fallback="wallet.rpcError" />
      <div className="proof-grid">
        <section className="panel">
          <div className="section-heading"><h2>{t('proof.replay')}</h2></div>
          {aired && clip ? <Replay key={clip.id} clip={clip} overlay={evidence.data} />
            : <div className="poster"><span>{hidden ? t('live.feedHidden') : checking ? t('live.feedUnavailable')
              : stream ? t('video.proofBoxes') : aired ? t('live.clipUnavailable') : t('proof.clipStandby')}</span></div>}
          <InlineError error={catalogError} />
          {aired && catalogReady && !clip && !liveCam && !stream && !hidden && !checking && <p className="notice">{t('live.noClip')}</p>}
          <InlineError error={evidence.error} fallback="proof.evidenceError" />
        </section>
        <section className="panel proof-checks">
          <h2>{t('proof.commitments')}</h2>
          {preview && <p className="muted">{t('proof.preview')}</p>}
          <InlineError error={clipHash.error ?? evidenceHash.error} />
          <dl>
            {liveCam || stream ? (
              <>
                <Check label={t('proof.sourceCommit')} expected={!preview ? expectedClip : undefined} actual={sourceCommit.data} />
                {liveCam && <Check label={t('proof.clipFile')} expected={source?.clipSha256} actual={clipHash.data} />}
              </>
            ) : (
              <Check label={t('proof.clipHash')} expected={!preview ? expectedClip : undefined} actual={clipHash.data} />
            )}
            <Check label={t('proof.evidenceHash')} expected={!preview && published(expectedEvidence) ? expectedEvidence : undefined} actual={evidenceHash.data} />
            <Check label={t('proof.vehicleCount')} expected={!preview && round.settledAt ? String(round.count) : undefined}
              actual={evidence.data ? String(evidence.data.result.count) : undefined} />
          </dl>
        </section>
      </div>
      <section className="panel proof-fields">
        <h2>{preview ? t('proof.sampleDetails') : t('proof.details')}</h2>
        <dl>
          {!hidden && !checking && <div><dt>{t('live.camera')}</dt><dd><ShortAddress value={round.camera} /></dd></div>}
          {fields.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
      </section>
    </>
  );
}

/** Live-camera rounds get the evidence replay; replay-clip rounds keep the clip proof. */
function ProofSwitch({ round, address }: { round: Round; address: string }) {
  const camera = useCamera(round.camera);
  const stream = trafficStreams.find(entry => entry.name === camera.data?.name);
  return stream ? <LiveProof round={round} address={address} stream={stream} /> : <ProofDetails round={round} address={address} />;
}

export function Proof() {
  const t = useT();
  const { id = '' } = useParams();
  const parsed = /^\d{1,20}$/.test(id) ? BigInt(id) : undefined;
  const valid = parsed !== undefined && parsed <= 0xffff_ffff_ffff_ffffn;
  const { data, error, isLoading } = useRound(valid ? parsed : undefined);
  return (
    <>
      <InlineError error={error} fallback="wallet.rpcError" />
      {data ? <ProofSwitch key={data.address} round={data.data} address={data.address} /> : (
        <section className="panel empty"><h1>{t('proof.title')}</h1>
          <p>{isLoading ? t('proof.loading') : error ? t('proof.unavailable') : t('proof.notFound')}</p>
          <Link className="text-link" to="/rounds">{t('rounds.back')}</Link>
        </section>
      )}
    </>
  );
}

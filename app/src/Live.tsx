import { useState, type ReactNode } from 'react';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { isAddress, type Address } from '@solana/kit';
import { Link } from 'react-router-dom';
import { bytesToHex, getPlaceBetInstructionAsync, RoundStatus, Side, type Round } from '../../client/src/index';
import { FairPlayNotice } from './Cameras';
import { useExistingBet, useRounds } from './chain';
import { isNearby, locationLabel } from './geo';
import { clipUrl, useCameraDirectory, useClipCatalog, useEvidence, useRoundFeed, type Clip } from './media';
import { preview } from './config';
import { Replay } from './Replay';
import { formatSol, nowSeconds, parseSol, phaseOf, poolFor, roundPath, sideName, useClock } from './round';
import { InlineError, ShortAddress, TransactionStatus, useTransaction } from './Wallet';
import { walletClient } from './wallet-client';

const sides = [Side.Under, Side.Over];
const quickStakes = ['0.01', '0.05', '0.1', '0.5'];

const clockText = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return [Math.floor(s / 60), s % 60].map((value) => String(value).padStart(2, '0')).join(':');
};

/** Pari-mutuel payout per 1 SOL staked on `side` if `extra` more lamports joined that side. */
function multiplier(round: Round, side: Side, feeBps: number, extra = 0n) {
  const pool = poolFor(round, side) + extra;
  if (pool === 0n) return undefined;
  const total = round.poolUnder + round.poolOver + extra;
  return (Number(total) * (1 - feeBps / 10_000)) / Number(pool);
}

function BetPanel({ round, address, betting, feeBps, refresh }: {
  round: Round; address: Address; betting: boolean; feeBps: number; refresh: () => Promise<unknown>;
}) {
  const connected = useConnectedWallet(walletClient);
  const walletAddress = connected?.account.address;
  const owner = walletAddress && isAddress(walletAddress) ? walletAddress : undefined;
  const canBet = betting && owner !== round.host;
  const existing = useExistingBet(address, canBet ? owner : undefined);
  const [side, setSide] = useState(Side.Over);
  const [input, setInput] = useState('0.05');
  const tx = useTransaction();
  const amount = parseSol(input);
  const canSend = canBet && !preview && amount !== undefined && existing.data === false && !existing.error
    && !tx.pending && !tx.signature && connected?.supportedTransactionVersions.has(0);
  const projected = amount !== undefined ? multiplier(round, side, feeBps, amount) : undefined;

  async function placeBet() {
    if (!canSend || amount === undefined || nowSeconds() >= Number(round.betsCloseAt)
      || walletClient.wallet.getState().connected?.account.address !== owner) return;
    const signature = await tx.submit(async () => {
      const instruction = await getPlaceBetInstructionAsync({ bettor: walletClient.identity, round: address, side, amount });
      if (walletClient.wallet.getState().connected?.account.address !== owner) throw new Error('Wallet changed. Submit the bet again.');
      if (nowSeconds() >= Number(round.betsCloseAt)) throw new Error('Betting closed.');
      const sent = await walletClient.sendTransaction([instruction]);
      return sent.context.signature;
    });
    if (signature) void Promise.allSettled([existing.mutate(true, { revalidate: true }), refresh()]);
  }

  const label = !betting ? 'Betting closed' : owner === round.host ? 'Hosts cannot bet on their camera' : tx.pending ? 'Confirm in wallet…'
    : existing.data || tx.signature ? 'Bet placed' : owner && existing.data === undefined && !existing.error
      ? 'Checking existing bet…' : preview ? 'Preview only' : !owner ? 'Connect a wallet to bet' : `Place ${sideName(side)} bet`;
  return (
    <aside className="panel bet-panel" aria-labelledby="bet-title">
      <div className="slip-head">
        <h2 id="bet-title">Bet slip</h2>
        <span className="muted small">Round {round.id.toString()}</span>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void placeBet(); }}>
        <fieldset disabled={!canBet || Boolean(existing.data) || tx.pending || Boolean(tx.signature)}>
          <legend>Pick a side</legend>
          <div className="side-toggle">
            {sides.map((option) => {
              const m = multiplier(round, option, feeBps);
              return (
                <label key={option} className={sideName(option).toLowerCase()}>
                  <input type="radio" name="side" checked={option === side} onChange={() => setSide(option)} />
                  <span>
                    <b>{sideName(option)} {round.line}.5</b>
                    <small>{m ? `${m.toFixed(2)}× now` : 'No stakes yet'}</small>
                  </span>
                </label>
              );
            })}
          </div>
          <label htmlFor="amount">Stake</label>
          <div className="amount">
            <input id="amount" inputMode="decimal" autoComplete="off" value={input}
              onChange={(event) => setInput(event.target.value.replace(',', '.'))} aria-describedby="minimum" />
            <span>SOL</span>
          </div>
          <div className="chips" role="group" aria-label="Quick stake">
            {quickStakes.map((value) => (
              <button type="button" key={value} className={value === input ? 'chip-btn on' : 'chip-btn'} onClick={() => setInput(value)}>{value}</button>
            ))}
          </div>
          <dl className="slip-sum">
            <div><dt>If {sideName(side)} wins</dt><dd>{amount !== undefined && projected ? `≈ ${(Number(amount) / 1e9 * projected).toFixed(3)} SOL` : '—'}</dd></div>
            <div><dt>Fee</dt><dd>{feeBps / 100}% of the pool</dd></div>
          </dl>
          <p className="muted small" id="minimum">Minimum 0.001 SOL · one bet per wallet per round · payout changes as others bet</p>
        </fieldset>
        <button className="primary" disabled={!canSend}>{label}</button>
      </form>
      <InlineError error={existing.error} prefix="RPC · " />
      <TransactionStatus {...tx} />
    </aside>
  );
}

function Countdown({ now, endsAt, startedAt, label }: { now: number; endsAt: number; startedAt: number; label: string }) {
  const text = clockText(endsAt - now);
  const fraction = Math.max(0, Math.min(1, (endsAt - now) / Math.max(1, endsAt - startedAt)));
  return (
    <div className="clock">
      <span>{label}</span>
      <strong role="timer" aria-live="polite" aria-atomic="true" aria-label={`${label} ${text}`}>{text}</strong>
      <div className="clock-track"><div style={{ transform: `scaleX(${fraction})` }} /></div>
    </div>
  );
}

function StageChips({ live, status, place, line }: { live: boolean; status: string; place?: string; line: number }) {
  return (
    <>
      <div className="stage-chips">
        <span className={live ? 'chip live' : 'chip'}><i />{live ? 'Live' : status}</span>
        {place && <span className="chip quiet">{place}</span>}
      </div>
      <span className="chip line-chip">Line {line}.5</span>
    </>
  );
}

/** Before the clip airs: the camera's first frame, dimmed, with the countdown. */
function Standby({ clip, children, title, detail }: { clip?: Clip; children: ReactNode; title: string; detail: string }) {
  return (
    <div className="replay standby">
      {clip && <video src={`${clipUrl(clip)}#t=0.1`} preload="metadata" muted playsInline aria-hidden="true" tabIndex={-1} />}
      <div className="standby-text">
        <span>{title}</span>
        <strong>{detail}</strong>
      </div>
      {children}
    </div>
  );
}

function Pools({ round, feeBps }: { round: Round; feeBps: number }) {
  const total = round.poolUnder + round.poolOver;
  const underShare = total > 0n ? Number((round.poolUnder * 1000n) / total) / 10 : 50;
  const payout = (side: Side) => {
    const m = multiplier(round, side, feeBps);
    return m ? `${m.toFixed(2)}× payout` : 'no stakes';
  };
  return (
    <div className="pools">
      <div className="pools-row">
        <div className="pool under"><span>Under {round.line}.5</span><strong>{formatSol(round.poolUnder)}<small> SOL</small></strong><em>{payout(Side.Under)}</em></div>
        <div className="pool total"><span>Total pool</span><strong>{formatSol(total)}<small> SOL</small></strong><em>{round.bettors} {round.bettors === 1 ? 'bettor' : 'bettors'}</em></div>
        <div className="pool over"><span>Over {round.line}.5</span><strong>{formatSol(round.poolOver)}<small> SOL</small></strong><em>{payout(Side.Over)}</em></div>
      </div>
      <div className="pools-bar" role="img" aria-label={`Under ${underShare.toFixed(0)}% of the pool, Over ${(100 - underShare).toFixed(0)}%`}>
        <i style={{ width: `${underShare}%` }} />
      </div>
    </div>
  );
}

function RecentRounds({ rounds }: { rounds: { address: Address; data: Round }[] }) {
  const catalog = useClipCatalog();
  const byHash = new Map(catalog.data?.map((clip) => [clip.sha256?.toLowerCase(), clip]));
  if (rounds.length === 0) return null;
  return (
    <section className="recent" aria-labelledby="recent-title">
      <div className="recent-head">
        <h2 id="recent-title">Recent rounds</h2>
        <Link className="text-link" to="/rounds">All rounds and proofs</Link>
      </div>
      <ol className="recent-list">
        {rounds.map(({ address, data }) => {
          const clip = byHash.get(bytesToHex(data.clipHash));
          const hidden = isNearby(clip?.country);
          const winner = data.winningSide.__option === 'Some' && data.status === RoundStatus.Settled ? data.winningSide.value : undefined;
          return (
            <li key={address}>
              <Link className="recent-item" to={roundPath(data.id)}>
                <span className="muted">#{data.id.toString()}</span>
                <span className="recent-place">{hidden ? 'Hidden near you' : clip ? clip.city === 'Undisclosed' ? clip.title : clip.city : 'Camera'}</span>
                {winner !== undefined ? (
                  <>
                    <span className="recent-score"><b>{data.count}</b> / {data.line}.5</span>
                    <span className={`tag ${sideName(winner).toLowerCase()}`}>{sideName(winner)}</span>
                  </>
                ) : (
                  <span className="tag">{data.status === RoundStatus.Void ? 'Void' : 'Open'}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function LiveRound({ round, address, feeBps, hostShareBps, challengeSecs, refresh, recent }: {
  round: Round; address: Address; feeBps: number; hostShareBps: number; challengeSecs: bigint;
  refresh: () => Promise<unknown>; recent: { address: Address; data: Round }[];
}) {
  const now = useClock(100);
  const wallet = useConnectedWallet(walletClient);
  const phase = phaseOf(round, now, challengeSecs);
  const close = Number(round.betsCloseAt);
  const end = Number(round.windowEndAt);
  const betting = phase.label === 'Betting';
  const aired = now >= close;
  const { clip, country, hidden, checking, catalogReady, error, name, locationLoading } = useRoundFeed(round);
  const { rows } = useCameraDirectory();
  const hiddenCameras = new Set(rows.filter((camera) => camera.hidden).map((camera) => camera.publicKey));
  if (hidden) hiddenCameras.add(round.camera);
  const evidence = useEvidence(clip, aired);
  const settled = round.winningSide.__option === 'Some' && phase.label !== 'Void';
  const place = !hidden && !checking && (clip || country) ? locationLabel(clip?.city, clip?.country ?? country ?? 'XX') : undefined;
  const chips = <StageChips live={phase.label === 'Counting'} status={phase.label} place={place} line={round.line} />;
  return (
    <>
      <div className="live-heading">
        <div>
          <div className="eyebrow"><i /> Round {round.id.toString()} <span className="phase">{phase.label}</span></div>
          <h1>{hidden ? 'Camera hidden near you' : clip?.title ?? name ?? 'Live round'}</h1>
          <p className="line">Over wins at <b>{round.line + 1}+</b> vehicles crossing the line<span>Under wins at {round.line} or fewer</span></p>
        </div>
        {phase.endsAt !== undefined && (
          <Countdown now={now} endsAt={phase.endsAt}
            startedAt={betting ? Number(round.createdAt) : phase.label === 'Counting' ? close : Number(round.settledAt)}
            label={betting ? 'Bets close in' : phase.label === 'Counting' ? 'Counting ends in' : 'Payouts open in'} />
        )}
      </div>
      <FairPlayNotice count={hiddenCameras.size} />
      {hidden && <p className="notice">This round runs on a camera in your country, so betting is disabled for fair play.</p>}
      {checking && !hidden && <p className="notice">{locationLoading ? 'Checking camera location…' : 'Camera location unavailable. Betting is disabled.'}</p>}
      <div className="live-grid">
        <section className="panel broadcast" aria-label="Round feed and pools">
          {aired && clip ? (
            <Replay key={clip.id} clip={clip} overlay={evidence.data} startsAt={close} endsAt={end}>{chips}</Replay>
          ) : (
            <Standby clip={hidden || checking ? undefined : clip}
              title={hidden ? 'Feed hidden for fair play' : checking ? 'Feed unavailable' : aired ? 'Clip unavailable' : 'Clip airs in'}
              detail={!hidden && !checking && !aired ? clockText(close - now) : '—'}>
              {chips}
            </Standby>
          )}
          <InlineError error={error} />
          {aired && catalogReady && !clip && !hidden && !checking && <p className="notice">No published clip matches this round’s clip hash.</p>}
          <InlineError error={evidence.error} prefix="Evidence · " />
          {settled && round.winningSide.__option === 'Some' && (
            <div className="result">
              <span><b>{round.count}</b> vehicles · <span className={sideName(round.winningSide.value).toLowerCase()}>{sideName(round.winningSide.value)} wins</span></span>
              <Link className="text-link" to={roundPath(round.id)}>Check the proof</Link>
            </div>
          )}
          <Pools round={round} feeBps={feeBps} />
          {!hidden && !checking && (
            <div className="host-strip">
              <span>Camera host <ShortAddress key={round.host} value={round.host} /></span>
              <span>Host earns {hostShareBps / 100}% of the fee</span>
            </div>
          )}
        </section>
        <BetPanel key={wallet?.account.address} round={round} address={address} feeBps={feeBps}
          betting={betting && !hidden && !checking} refresh={refresh} />
      </div>
      <RecentRounds rounds={recent} />
    </>
  );
}

export function Live() {
  const { data, error, isLoading, mutate } = useRounds();
  const current = data?.rounds[0];
  return (
    <>
      <InlineError error={error} prefix="RPC · " />
      {current && data.config ? (
        <LiveRound key={current.address} round={current.data} address={current.address} refresh={mutate}
          recent={data.rounds.slice(1, 9)} {...data.config} />
      ) : (
        <section className="panel empty">
          <h1>Live rounds</h1>
          <p>{isLoading ? 'Loading rounds…' : error ? 'Rounds are unavailable.' : 'No rounds yet. The oracle opens a new round about every minute.'}</p>
          <Link className="text-link" to="/how">How it works</Link>
        </section>
      )}
    </>
  );
}

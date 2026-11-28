import { useState, type ReactNode } from 'react';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { isAddress, type Address } from '@solana/kit';
import { Link, useSearchParams } from 'react-router-dom';
import { bytesToHex, getPlaceBetInstructionAsync, RoundStatus, Side, type Round } from '../../client/src/index';
import { LIVE_WINDOW_SECS, liveWindowStart, trafficStreams } from '../../client/src/live-video';
import { clipTitle, FairPlayNotice } from './Cameras';
import { useExistingBet, useRounds } from './chain';
import { isNearby, locationLabel } from './geo';
import { clipUrl, useCameraDirectory, useClipCatalog, useEvidence, useRoundFeed, type Clip } from './media';
import { Board, LiveFeed, orderRounds, StatsPanel } from './LiveBoard';
import { LivePlayer, useLiveCounts } from './LivePlayer';
import { preview } from './config';
import { Replay } from './Replay';
import { clockText, formatSol, nowSeconds, parseSol, phaseOf, poolFor, roundPath, sideName, useClock } from './round';
import { InlineError, LocalizedError, ShortAddress, TransactionStatus, useTransaction } from './Wallet';
import { walletClient } from './wallet-client';
import { useT } from './prefs';
import type { MessageKey } from './i18n';

const sides = [Side.Under, Side.Over];
const quickStakes = ['0.01', '0.05', '0.1', '0.5'];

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
  const t = useT();
  const sideLabel = (value: Side) => t(`side.${sideName(value)}` as MessageKey);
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
      if (walletClient.wallet.getState().connected?.account.address !== owner) throw new LocalizedError('slip.walletChanged');
      if (nowSeconds() >= Number(round.betsCloseAt)) throw new LocalizedError('slip.betsClosed');
      const sent = await walletClient.sendTransaction([instruction]);
      return sent.context.signature;
    });
    if (signature) void Promise.allSettled([existing.mutate(true, { revalidate: true }), refresh()]);
  }

  const label = !betting ? t('slip.closed') : owner === round.host ? t('slip.host') : tx.pending ? t('slip.confirm')
    : existing.data || tx.signature ? t('slip.placed') : owner && existing.data === undefined && !existing.error
      ? t('slip.checking') : preview ? t('slip.preview') : !owner ? t('slip.connect') : t('slip.place', { side: sideLabel(side) });
  return (
    <aside className="panel bet-panel" aria-labelledby="bet-title">
      <div className="slip-head">
        <h2 id="bet-title">{t('slip.title')}</h2>
        <span className="muted small">{t('live.round', { n: round.id.toString() })}</span>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void placeBet(); }}>
        <fieldset disabled={!canBet || Boolean(existing.data) || tx.pending || Boolean(tx.signature)}>
          <legend>{t('slip.pick')}</legend>
          <div className="side-toggle">
            {sides.map((option) => {
              const m = multiplier(round, option, feeBps);
              return (
                <label key={option} className={sideName(option).toLowerCase()}>
                  <input type="radio" name="side" checked={option === side} onChange={() => setSide(option)} />
                  <span>
                    <b>{sideLabel(option)} {round.rangeHi}.5</b>
                    <small>{m ? t('slip.now', { x: m.toFixed(2) }) : t('slip.noStakes')}</small>
                  </span>
                </label>
              );
            })}
          </div>
          <label htmlFor="amount">{t('slip.stake')}</label>
          <div className="amount">
            <input id="amount" inputMode="decimal" autoComplete="off" value={input}
              onChange={(event) => setInput(event.target.value.replace(',', '.'))} aria-describedby="minimum" />
            <span>SOL</span>
          </div>
          <div className="chips" role="group" aria-label={t('slip.quick')}>
            {quickStakes.map((value) => (
              <button type="button" key={value} className={value === input ? 'chip-btn on' : 'chip-btn'} onClick={() => setInput(value)}>{value}</button>
            ))}
          </div>
          <dl className="slip-sum">
            <div><dt>{t('slip.ifWins', { side: sideLabel(side) })}</dt><dd>{amount !== undefined && projected ? `≈ ${(Number(amount) / 1e9 * projected).toFixed(3)} SOL` : '—'}</dd></div>
            <div><dt>{t('slip.fee')}</dt><dd>{t('slip.feeValue', { n: feeBps / 100 })}</dd></div>
          </dl>
          <p className="muted small" id="minimum">{t('slip.rules')}</p>
        </fieldset>
        <button className="primary" disabled={!canSend}>{label}</button>
      </form>
      <InlineError error={existing.error} fallback="wallet.rpcError" />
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
  const t = useT();
  return (
    <>
      <div className="stage-chips">
        <span className={live ? 'chip live' : 'chip'}><i />{live ? t('live.live') : t(`phase.${status}` as MessageKey)}</span>
        {place && <span className="chip quiet">{place}</span>}
      </div>
      <span className="chip line-chip">{t('live.line', { n: `${line}.5` })}</span>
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
  const t = useT();
  const total = round.poolUnder + round.poolOver;
  const underShare = total > 0n ? Number((round.poolUnder * 1000n) / total) / 10 : 50;
  const payout = (side: Side) => {
    const m = multiplier(round, side, feeBps);
    return m ? t('live.payout', { x: m.toFixed(2) }) : t('live.noStakes');
  };
  return (
    <div className="pools">
      <div className="pools-row">
        <div className="pool under"><span>{t('side.Under')} {round.rangeHi}.5</span><strong>{formatSol(round.poolUnder)}<small> SOL</small></strong><em>{payout(Side.Under)}</em></div>
        <div className="pool total"><span>{t('live.totalPool')}</span><strong>{formatSol(total)}<small> SOL</small></strong><em>{round.bettors === 1 ? t('live.bettor') : t('live.bettors', { n: round.bettors })}</em></div>
        <div className="pool over"><span>{t('side.Over')} {round.rangeHi}.5</span><strong>{formatSol(round.poolOver)}<small> SOL</small></strong><em>{payout(Side.Over)}</em></div>
      </div>
      <div className="pools-bar" role="img" aria-label={t('live.poolShare', { under: underShare.toFixed(0), over: (100 - underShare).toFixed(0) })}>
        <i style={{ width: `${underShare}%` }} />
      </div>
    </div>
  );
}

function RecentRounds({ rounds, empty }: { rounds: { address: Address; data: Round }[]; empty?: string }) {
  const t = useT();
  const { rows } = useCameraDirectory();
  const byCamera = new Map(rows.map((row) => [row.publicKey, row]));
  if (rounds.length === 0 && !empty) return null;
  return (
    <section className="recent" aria-labelledby="recent-title">
      <div className="recent-head">
        <h2 id="recent-title">{t('live.recent')}</h2>
        <Link className="text-link" to="/rounds">{t('live.allRounds')}</Link>
      </div>
      {!rounds.length ? <p className="muted">{empty}</p> : <ol className="recent-list">
        {rounds.map(({ address, data }) => {
          const row = byCamera.get(data.camera);
          const clip = row?.clip;
          const hidden = row?.hidden ?? false;
          const winner = data.winningSide.__option === 'Some' && data.status === RoundStatus.Settled ? data.winningSide.value : undefined;
          return (
            <li key={address}>
              <Link className="recent-item" to={roundPath(data.id)}>
                <span className="muted">#{data.id.toString()}</span>
                <span className="recent-place">{hidden ? t('live.hiddenNear') : row?.stream?.title ?? row?.live?.title
                  ?? (clip ? clip.city === 'Undisclosed' ? clipTitle(clip, t) : clip.city : t('live.camera'))}</span>
                {winner !== undefined ? (
                  <>
                    <span className="recent-score"><b>{data.count}</b> / {data.rangeHi}.5</span>
                    <span className={`tag ${sideName(winner).toLowerCase()}`}>{t(`side.${sideName(winner)}` as MessageKey)}</span>
                  </>
                ) : (
                  <span className="tag">{data.status === RoundStatus.Void ? t('phase.Void') : t('live.open')}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>}
    </section>
  );
}

function LiveRound({ round, address, feeBps, hostShareBps, challengeSecs, refresh, recent }: {
  round: Round; address: Address; feeBps: number; hostShareBps: number; challengeSecs: bigint;
  refresh: () => Promise<unknown>; recent: { address: Address; data: Round }[];
}) {
  const t = useT();
  const now = useClock(100);
  const wallet = useConnectedWallet(walletClient);
  const phase = phaseOf(round, now, challengeSecs);
  const close = Number(round.betsCloseAt);
  const end = Number(round.windowEndAt);
  const betting = phase.label === 'Betting';
  const aired = now >= close;
  const { clip, liveCam, country, hidden, checking, catalogReady, error, name, locationLoading } = useRoundFeed(round);
  const waiting = Boolean(liveCam) && round.status === RoundStatus.Open && now >= close;
  const { rows } = useCameraDirectory();
  const hiddenCameras = new Set(rows.filter((camera) => camera.hidden).map((camera) => camera.publicKey));
  if (hidden) hiddenCameras.add(round.camera);
  const evidence = useEvidence(clip, aired);
  const settled = round.winningSide.__option === 'Some' && phase.label !== 'Void';
  const placeCountry = clip?.country ?? liveCam?.country ?? country ?? 'XX';
  const place = !hidden && !checking && (clip || liveCam || country)
    ? placeCountry === 'XX' ? t('cameras.undisclosed') : locationLabel(clip?.city ?? liveCam?.city, placeCountry)
    : undefined;
  const phaseLabel = waiting ? 'Waiting' : phase.label;
  const chips = <StageChips live={phase.label === 'Counting' || (Boolean(liveCam) && !settled && !waiting)} status={phaseLabel} place={place} line={round.rangeHi} />;
  return (
    <>
      <div className="live-heading">
        <div>
          <div className="eyebrow"><i /> {t('live.round', { n: round.id.toString() })} <span className="phase">{t(`phase.${phaseLabel}` as MessageKey)}</span></div>
          <h1>{hidden ? t('live.hiddenTitle') : liveCam ? liveCam.title : clip ? clipTitle(clip, t) : name ?? t('live.title')}</h1>
          <p className="line"><b>{t('live.overWins', { n: round.rangeHi + 1 })}</b><span>{t('live.underWins', { n: round.rangeHi })}</span></p>
        </div>
        {waiting && (
          <div className="clock">
            <span>{t('live.waitingFor')}</span>
            <strong role="timer" aria-label={`${t('live.waitingFor')} ${clockText(now - close)}`}>{clockText(now - close)}</strong>
          </div>
        )}
        {!waiting && phase.endsAt !== undefined && (
          <Countdown now={now} endsAt={phase.endsAt}
            startedAt={betting ? Number(round.createdAt) : phase.label === 'Counting' ? close : Number(round.settledAt)}
            label={betting ? t('live.betsClose') : phase.label === 'Counting' ? t('live.countingEnds') : t('live.payoutsIn')} />
        )}
      </div>
      <FairPlayNotice count={hiddenCameras.size} />
      {hidden && <p className="notice">{t('live.hiddenNotice')}</p>}
      {checking && !hidden && <p className="notice">{locationLoading ? t('live.checking') : t('live.locUnavailable')}</p>}
      <div className="live-grid">
        <section className="panel broadcast" aria-label={t('live.feed')}>
          {liveCam && !settled ? (
            <LiveFeed cam={liveCam}>{chips}</LiveFeed>
          ) : liveCam && clip ? (
            <Replay key={clip.id} clip={clip} overlay={evidence.data} loop>{chips}</Replay>
          ) : aired && clip ? (
            <Replay key={clip.id} clip={clip} overlay={evidence.data} startsAt={close} endsAt={end}>{chips}</Replay>
          ) : (
            <Standby clip={hidden || checking ? undefined : clip}
              title={hidden ? t('live.feedHidden') : checking ? t('live.feedUnavailable') : aired ? t('live.clipUnavailable') : t('live.airsIn')}
              detail={!hidden && !checking && !aired ? clockText(close - now) : '—'}>
              {chips}
            </Standby>
          )}
          <InlineError error={error} />
          {aired && catalogReady && !clip && !liveCam && !hidden && !checking && <p className="notice">{t('live.noClip')}</p>}
          {liveCam && !settled && !hidden && !checking && <p className="feed-note">{t('live.feedNote')}</p>}
          <InlineError error={evidence.error} fallback="proof.evidenceError" />
          {settled && round.winningSide.__option === 'Some' && (
            <div className="result">
              <span>{t('live.vehicles', { n: round.count })} · <span className={sideName(round.winningSide.value).toLowerCase()}>{t('live.wins', { side: t(`side.${sideName(round.winningSide.value)}` as MessageKey) })}</span></span>
              <Link className="text-link" to={roundPath(round.id)}>{t('live.checkProof')}</Link>
            </div>
          )}
          <Pools round={round} feeBps={feeBps} />
          {!hidden && !checking && (
            <div className="host-strip">
              <span>{t('live.host')} <ShortAddress key={round.host} value={round.host} /></span>
              <span>{t('live.hostEarns', { n: hostShareBps / 100 })}</span>
            </div>
          )}
        </section>
        <BetPanel key={wallet?.account.address} round={round} address={address} feeBps={feeBps}
          betting={betting && !hidden && !checking} refresh={refresh} />
      </div>
      {liveCam && <StatsPanel cam={liveCam} line={round.rangeHi} />}
      <RecentRounds rounds={recent} />
    </>
  );
}

function ReplayGallery() {
  const t = useT();
  const { data } = useClipCatalog();
  const [selection, setSelection] = useState('');
  const clips = data?.filter(clip => !isNearby(clip.country)) ?? [];
  const clip = clips.find(item => item.id === selection) ?? clips[0];
  const { data: overlay } = useEvidence(clip, Boolean(clip));
  if (!clip) return null;
  return (
    <section className="replay-gallery" aria-labelledby="replay-gallery-title">
      <div className="live-page-nav">
        <h2 id="replay-gallery-title">{t('video.demoClips')}</h2>
        <div className="chips" role="group" aria-label={t('video.demoClips')}>
          {clips.map(item => (
            <button key={item.id} type="button" className="chip-btn" aria-pressed={item.id === clip.id}
              onClick={() => setSelection(item.id)}>{clipTitle(item, t)}</button>
          ))}
        </div>
      </div>
      <div className="panel broadcast"><Replay key={clip.id} clip={clip} overlay={overlay} /></div>
    </section>
  );
}

function Replays() {
  const t = useT();
  const { data, error, isLoading, mutate } = useRounds();
  const [params, setParams] = useSearchParams();
  const { rows } = useCameraDirectory();
  const now = useClock(1000);
  const streams = new Set(rows.filter(row => row.stream).map(row => row.publicKey));
  const rounds = (data?.rounds ?? []).filter(({ data: round }) => !streams.has(round.camera));
  const wanted = params.get('round');
  // Default view: the open round that closes soonest, else the newest round.
  const current = rounds.find(({ data: round }) => round.id.toString() === wanted) ?? orderRounds(rounds, now)[0];
  return (
    <>
      <header className="live-page-nav">
        <h1>{t('video.replays')}</h1>
        <Link className="text-link" to="/live">{t('video.title')}</Link>
      </header>
      {!wanted && <ReplayGallery />}
      <InlineError error={error} fallback="wallet.rpcError" />
      {current && data?.config ? (
        <>
          <Board rounds={rounds} selected={current.data.id} onSelect={(id) => setParams({ round: id.toString() }, { replace: true })} />
          <LiveRound key={current.address} round={current.data} address={current.address} refresh={mutate}
            recent={rounds.filter(({ address }) => address !== current.address).slice(0, 8)} {...data.config} />
        </>
      ) : (
        <section className="panel empty">
          <p>{isLoading ? t('live.loading') : error ? t('live.unavailable') : t('live.empty')}</p>
          <Link className="text-link" to="/how">{t('nav.how')}</Link>
        </section>
      )}
    </>
  );
}

function ContinuousLive() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const now = useClock(500);
  const wallet = useConnectedWallet(walletClient);
  const { data, error, isLoading, mutate } = useRounds();
  const { rows, cameraError } = useCameraDirectory();
  const hidden = new Set(rows.filter(row => row.hidden && row.stream).map(row => row.stream!.id));
  const cameras = trafficStreams.filter(stream => !isNearby(stream.country) && !hidden.has(stream.id));
  const camera = cameras.find(stream => stream.id === params.get('camera')) ?? cameras[0];
  const counts = useLiveCounts(Boolean(camera));
  const event = camera && counts[camera.id];
  const counter = event && event.windowStart === liveWindowStart(now) && now - event.t <= 5 ? event : undefined;
  const account = rows.find(row => row.stream?.id === camera?.id && row.stream && !row.hidden);
  const rounds = (data?.rounds ?? []).filter(({ data: round }) => round.camera === account?.publicKey
    && round.windowEndAt - round.betsCloseAt === BigInt(LIVE_WINDOW_SECS));
  const next = orderRounds(rounds, now).find(({ data: round }) => round.status === RoundStatus.Open && Number(round.betsCloseAt) > now);
  const recent = rounds.filter(({ data: round }) => round.status !== RoundStatus.Open).slice(0, 8);
  const select = (id: string) => setParams({ camera: id }, { replace: true });
  return (
    <>
      <header className="live-page-nav">
        <h1>{t('video.title')}</h1>
        <Link className="text-link" to="/live?view=replays">{t('video.replays')} →</Link>
      </header>
      <FairPlayNotice count={trafficStreams.length - cameras.length} />
      <InlineError error={error ?? cameraError} fallback="wallet.rpcError" />
      {camera ? (
        <>
          <div className="camera-tabs" role="tablist" aria-label={t('video.title')}>
            {cameras.map((stream, index) => (
              <button key={stream.id} id={`camera-tab-${stream.id}`} type="button" role="tab" aria-controls="camera-feed"
                aria-selected={camera.id === stream.id} tabIndex={camera.id === stream.id ? 0 : -1} onClick={() => select(stream.id)}
                onKeyDown={event => {
                  const target = event.key === 'Home' ? 0 : event.key === 'End' ? cameras.length - 1
                    : event.key === 'ArrowRight' ? (index + 1) % cameras.length
                      : event.key === 'ArrowLeft' ? (index + cameras.length - 1) % cameras.length : undefined;
                  if (target === undefined) return;
                  event.preventDefault();
                  select(cameras[target].id);
                  document.getElementById(`camera-tab-${cameras[target].id}`)?.focus();
                }}>{stream.title}</button>
            ))}
          </div>
          <div id="camera-feed" role="tabpanel" aria-labelledby={`camera-tab-${camera.id}`} tabIndex={0}>
            <div className="live-grid live-video-grid">
              <section className="panel broadcast">
                <h2 className="live-video-title">{camera.title}</h2>
                <LivePlayer key={camera.id} camera={camera} counter={counter} />
              </section>
              <div className="live-video-market">
                <section className="panel broadcast">
                  <div className="live-next-heading">
                    <h2>{t('video.next')}</h2>
                    {next ? (
                      <Countdown now={now} endsAt={Number(next.data.betsCloseAt)} startedAt={Number(next.data.createdAt)}
                        label={t('live.betsClose')} />
                    ) : <p className="muted">{isLoading ? t('live.loading') : t('video.awaitingRound')}</p>}
                  </div>
                  {next && data?.config && <Pools round={next.data} feeBps={data.config.feeBps} />}
                </section>
                {next && data?.config && (
                  <BetPanel key={`${next.address}:${wallet?.account.address ?? ''}`} address={next.address} round={next.data}
                    betting feeBps={data.config.feeBps} refresh={mutate} />
                )}
              </div>
            </div>
            <RecentRounds rounds={recent} empty={t('video.noResults')} />
          </div>
        </>
      ) : <p className="panel empty">{t('live.feedHidden')}</p>}
    </>
  );
}

export function Live() {
  const [params] = useSearchParams();
  return params.has('round') || params.get('view') === 'replays' ? <Replays /> : <ContinuousLive />;
}

// The live show: one global round at a time on a rotating camera (lead-owned).
// Reads the latest round from devnet, plays that camera's live stream inside
// GameScreen, shows bets of the open round, the live count (SSE, display only)
// and lets a connected wallet bet Under / Range / Over.
import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { getBase64Encoder, isAddress, type Address } from '@solana/kit';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import {
  getBetDecoder, getBetSize, getPlaceBetInstructionAsync, RoundStatus, Side, type Bet, type Round,
} from '../../client/src/index';
import { fill, gameText } from './gameText';
import { expectedPayout, formatSol } from './round';
import { trafficStreams, type TrafficStream } from '../../client/src/live-video';
import { useCamera, useExistingBet, useMyBet, useRounds } from './chain';
import { preview, programAddress } from './config';
import { GameScreen, type GameBet, type GameRound, type Outcome } from './GameScreen';
import { LivePlayer } from './LivePlayer';
import { useEvidence, useWorldClips } from './media';
import { Replay } from './Replay';
import { isNearby } from './geo';
import { WorldTransition } from './WorldTransition';
import { walletClient } from './wallet-client';
import { InlineError, useTransaction } from './Wallet';
import { Winnings } from './Bets';
import { usePrefs, useT } from './prefs';

const RESULT_SECS = 6;
const SIDE_OF: Record<Outcome, Side> = { under: Side.Under, range: Side.Range, over: Side.Over };
const OUTCOME_OF: Record<number, Outcome> = { [Side.Under]: 'under', [Side.Range]: 'range', [Side.Over]: 'over' };

// Map position and time zone per camera city (for the transition and local time).
const PLACES: Record<string, { lat: number; lon: number; tz: string }> = {
  'Baton Rouge': { lat: 30.45, lon: -91.19, tz: 'America/Chicago' },
  LaPlace: { lat: 30.07, lon: -90.48, tz: 'America/Chicago' },
  'New Orleans': { lat: 29.95, lon: -90.07, tz: 'America/Chicago' },
  Lafayette: { lat: 30.22, lon: -92.02, tz: 'America/Chicago' },
  Shreveport: { lat: 32.52, lon: -93.75, tz: 'America/Chicago' },
  'Lake Charles': { lat: 30.23, lon: -93.22, tz: 'America/Chicago' },
  Monroe: { lat: 32.51, lon: -92.12, tz: 'America/Chicago' },
  Houma: { lat: 29.6, lon: -90.72, tz: 'America/Chicago' },
  Kenner: { lat: 29.99, lon: -90.24, tz: 'America/Chicago' },
};
/** Where a round's camera is: a live stream or a DEMO world clip. */
type Spot = { id: string; city: string; country: string; lat: number; lon: number; tz: string };
const placeOf = (s?: TrafficStream) => (s ? PLACES[s.city] ?? { lat: 31, lon: -92, tz: 'America/Chicago' } : undefined);
const localTime = (tz: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date());
const toSol = (lamports: bigint) => Number(lamports) / 1e9;

/** Bets of one round (owner, side, amount) via getProgramAccounts. */
function useRoundBets(round: Address | undefined) {
  return useSWR(!preview && round ? ['round-bets', round] as const : null, async ([, address]) => {
    const accounts = await walletClient.rpc.getProgramAccounts(programAddress, {
      commitment: 'confirmed', encoding: 'base64',
      filters: [{ dataSize: BigInt(getBetSize()) }, { memcmp: { offset: 8n, bytes: address, encoding: 'base58' } }],
    }).send();
    const decoder = getBetDecoder();
    const base64 = getBase64Encoder();
    return accounts.map(({ account }) => decoder.decode(base64.encode(account.data[0])))
      .sort((a, b) => Number(b.placedAt - a.placedAt))
      .map((bet): GameBet => ({ owner: bet.owner, outcome: OUTCOME_OF[bet.side], amount: toSol(bet.amount) }));
  }, { refreshInterval: 5000, dedupingInterval: 3000 });
}

/** Display-only live count of the open round from the oracle's SSE feed. */
// The oracle publishes its tunnel URL to the evidence branch; the URL changes
// when the tunnel reconnects, so on error we re-read it and reconnect.
const ENDPOINT = 'https://raw.githubusercontent.com/hsankc/traffic-bet/evidence/live/endpoint.json';
// The contents API is not CDN-cached (raw is cached ~5 min); 60 requests/h per viewer IP, so retries are spaced.
const API_ENDPOINT = 'https://api.github.com/repos/hsankc/traffic-bet/contents/live/endpoint.json?ref=evidence';
const SSE_HOST = /^https:\/\/[a-z0-9-]+\.(trycloudflare\.com|lhr\.life|app\.lhr\.life)\//;
function useLiveCount(roundId: string | undefined) {
  const [count, setCount] = useState<number>();
  useEffect(() => {
    setCount(undefined);
    if (!roundId || preview) return;
    let source: EventSource | undefined;
    let stopped = false;
    let retry: number | undefined;
    const connect = async () => {
      try {
        const read = async (url: string, headers?: HeadersInit) => {
          const res = await fetch(url, { cache: 'no-store', headers });
          if (!res.ok) throw new Error(String(res.status));
          return (await res.json()) as { sse?: string };
        };
        const { sse } = await read(API_ENDPOINT, { Accept: 'application/vnd.github.raw+json' })
          .catch(() => read(`${ENDPOINT}?t=${Date.now()}`));
        if (!sse || !SSE_HOST.test(sse) || stopped) throw new Error('bad endpoint');
        source = new EventSource(sse);
        source.onmessage = ({ data }) => {
          try {
            const event = JSON.parse(data) as { round?: string; count?: number };
            if (event.round === roundId && Number.isSafeInteger(event.count)) setCount(event.count);
          } catch {
            // untrusted display data
          }
        };
        source.onerror = () => {
          source?.close();
          if (!stopped) retry = window.setTimeout(connect, 60_000);
        };
      } catch {
        if (!stopped) retry = window.setTimeout(connect, 60_000);
      }
    };
    void connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      source?.close();
    };
  }, [roundId]);
  return count;
}

function phaseOf(round: Round, now: number): Pick<GameRound, 'phase' | 'endsAt' | 'startedAt'> {
  const close = Number(round.betsCloseAt);
  const end = Number(round.windowEndAt);
  if (round.status === RoundStatus.Open) {
    if (now < close) return { phase: 'betting', endsAt: close, startedAt: Number(round.createdAt) };
    if (now < end) return { phase: 'counting', endsAt: end, startedAt: close };
    return { phase: 'waiting' };
  }
  if (round.status === RoundStatus.Settled && now - Number(round.settledAt) < RESULT_SECS) return { phase: 'result' };
  return { phase: 'waiting' };
}

/** Result of the round that just ended, with the wallet's own win or loss. */
function RoundToast({ round, mine }: { round: Round; mine?: Bet | null }) {
  const g = gameText[usePrefs().lang];
  const voided = round.status === RoundStatus.Void;
  const outcome = round.winningSide.__option === 'Some' ? OUTCOME_OF[round.winningSide.value] : undefined;
  const payout = mine ? expectedPayout(round, mine.side, mine.amount) ?? 0n : 0n;
  return (
    <div className={`gs-result gs-toast${outcome ? ` gs-${outcome}` : ''}`} role="status">
      <span>{fill(g.roundOf, { id: round.id.toString() })}</span>
      {voided ? <em>{g.voided}</em> : <><strong>{round.count}</strong><span>{g.vehicles}</span>
        {outcome && <em>{fill(g.won, { outcome: g[outcome] })}</em>}</>}
      {mine && (voided ? <b className="gs-mine">{fill(g.refunded, { sol: formatSol(mine.amount) })}</b>
        : payout > 0n ? <b className="gs-mine win">{fill(g.youWon, { sol: formatSol(payout) })}</b>
          : <b className="gs-mine lose">{fill(g.youLost, { sol: formatSol(mine.amount) })}</b>)}
    </div>
  );
}

export function LiveGame() {
  const t = useT();
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() / 1000), 500);
    return () => window.clearInterval(id);
  }, []);
  const { data, mutate } = useRounds();
  // Rounds created before the v3 upgrade decode without range fields: skip them.
  const v3 = (data?.rounds ?? []).filter((r) => Number.isFinite(r.data.rangeLo) && Number.isFinite(r.data.rangeHi) && typeof r.data.poolRange === 'bigint');
  const current = v3[0];
  const round = current?.data;
  const camera = useCamera((round?.camera ?? programAddress) as Address);
  const stream = trafficStreams.find((s) => s.name === camera.data?.name);
  const world = useWorldClips();
  const clip = world.data?.find((c) => c.name === camera.data?.name);
  const evidence = useEvidence(clip, Boolean(clip));
  const spot: Spot | undefined = clip ? { id: clip.id, city: clip.city, country: clip.country, lat: clip.lat, lon: clip.lon, tz: clip.tz }
    : stream ? { id: stream.id, city: stream.city, country: stream.country, ...placeOf(stream)! } : undefined;
  const hidden = isNearby(spot?.country);
  const bets = useRoundBets(current?.address);
  const liveCount = useLiveCount(round?.id.toString());
  const wallet = useConnectedWallet(walletClient);
  const owner = wallet?.account.address && isAddress(wallet.account.address) ? wallet.account.address : undefined;
  const existing = useExistingBet((current?.address ?? programAddress) as Address, owner);
  const tx = useTransaction();
  // Show the previous round's result for a while after it ends: the next round opens a second later.
  const prev = v3[1];
  const prevKey = prev ? `${prev.data.id}:${prev.data.status}` : '';
  const [toast, setToast] = useState<{ id: string; until: number }>();
  useEffect(() => {
    if (!prev || prev.data.status === RoundStatus.Open) return;
    const endedAt = prev.data.status === RoundStatus.Settled ? Number(prev.data.settledAt) : Number(prev.data.windowEndAt);
    const at = Date.now() / 1000;
    if (at - endedAt < 25) setToast({ id: prev.data.id.toString(), until: at + 12 });
  }, [prevKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const toastRound = toast && now < toast.until && prev?.data.id.toString() === toast.id ? prev : undefined;
  const myPrev = useMyBet(toastRound?.address, owner);
  // A bet (or its error) belongs to one round: clear it when the next round opens.
  const roundKey = current?.address;
  useEffect(() => { tx.reset(); }, [roundKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // World-map transition whenever the camera changes.
  const lastSpot = useRef<Spot | undefined>(undefined);
  const [transition, setTransition] = useState<{ from?: Spot; to: Spot }>();
  useEffect(() => {
    if (!spot || spot.id === lastSpot.current?.id) return;
    setTransition({ from: lastSpot.current, to: spot });
    lastSpot.current = spot;
  }, [spot?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!round || !data?.config) {
    return <section className="panel empty"><h1>{t('live.title')}</h1><p>{t('live.empty')}</p></section>;
  }
  const phase = phaseOf(round, now);
  const settled = round.status === RoundStatus.Settled && round.winningSide.__option === 'Some';
  const history = v3.slice(1).reverse()
    .filter((r) => r.data.status === RoundStatus.Settled).map((r) => r.data.count);
  const place = spot;
  // DEMO clips: the count follows the published evidence, in step with the clip.
  const crossings = evidence.data?.result.crossings;
  const clipCount = clip && crossings && phase.phase === 'counting'
    ? crossings.filter((c) => c.t <= now - Number(round.betsCloseAt)).length : undefined;
  const canBet = phase.phase === 'betting' && !!owner && owner !== round.host && existing.data === false && !hidden && !tx.pending && !tx.signature;
  const betLabel = !owner ? t('slip.connect') : owner === round.host ? t('slip.host') : existing.data || tx.signature ? t('slip.placed')
    : tx.pending ? t('slip.confirm') : hidden ? t('live.hiddenNotice') : undefined;

  async function onBet(outcome: Outcome, amountSol: number) {
    if (!current || !owner) return;
    const lamports = BigInt(Math.round(amountSol * 1e9));
    await tx.submit(async () => {
      const ix = await getPlaceBetInstructionAsync({ bettor: walletClient.identity, round: current.address, side: SIDE_OF[outcome], amount: lamports });
      const sent = await walletClient.sendTransaction([ix]);
      return sent.context.signature;
    });
    void Promise.allSettled([existing.mutate(), bets.mutate(), mutate()]);
  }

  const gameRound: GameRound = {
    id: round.id.toString(),
    lo: round.rangeLo,
    hi: round.rangeHi,
    ...phase,
    pools: { under: toSol(round.poolUnder), range: toSol(round.poolRange), over: toSol(round.poolOver) },
    bettors: round.bettors,
    liveCount: clipCount ?? liveCount,
    result: settled && round.winningSide.__option === 'Some' ? { count: round.count, outcome: OUTCOME_OF[round.winningSide.value] } : undefined,
  };

  return (
    <>
    <Winnings />
    <GameScreen
      camera={{
        name: clip?.title ?? stream?.title ?? camera.data?.name ?? '',
        city: hidden ? t('live.hiddenTitle') : spot?.city ?? '—',
        country: spot ? `${spot.country} · ${localTime(spot.tz)}` : '',
        attribution: clip ? `DEMO · ${t('live.recordedClip')} · ${clip.attribution}` : stream?.attribution,
      }}
      badge={clip ? 'Demo' : undefined}
      round={gameRound}
      feeBps={data.config.feeBps}
      bets={bets.data ?? []}
      history={history}
      canBet={canBet}
      busy={tx.pending}
      betLabel={betLabel}
      onBet={(o, s) => void onBet(o, s)}
    >
      {clip && !hidden ? <Replay clip={clip} overlay={evidence.data} startsAt={Number(round.betsCloseAt)} endsAt={Number(round.windowEndAt)} />
        : stream && !hidden ? <LivePlayer camera={stream} bare /> : <div className="poster">{hidden ? t('live.feedHidden') : t('live.feedUnavailable')}</div>}
      {transition && place && (
        <WorldTransition
          key={transition.to.id}
          from={transition.from}
          to={transition.to}
          onDone={() => setTransition(undefined)}
        />
      )}
      {toastRound && <RoundToast round={toastRound.data} mine={myPrev.data} />}
    </GameScreen>
    <InlineError error={tx.error} fallback="wallet.transactionError" />
    </>
  );
}

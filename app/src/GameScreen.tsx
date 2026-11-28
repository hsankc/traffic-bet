import { useEffect, useRef, useState, type ReactNode } from 'react';
import { beep, buzz, setSound, useSound } from './sound';
import { fill, gameText } from './gameText';
import { usePrefs } from './prefs';
import './game.css';

// Live game screen: the camera video full-bleed with overlays (camera chip,
// question, countdown ring, live counter, result banner), a docked bet panel
// with Under / Range / Over cards, stake chips and the bet button, a live
// bets feed and recent-round stats. Data comes in through props so the
// screen does not care whether it is fed by devnet or preview data.

export type Outcome = 'under' | 'range' | 'over';
export const OUTCOMES: Outcome[] = ['under', 'range', 'over'];

export interface GameCamera { name: string; city: string; country: string; attribution?: string }
export interface GameRound {
  id: string;
  /** Under wins below lo, Range wins lo..hi, Over wins above hi. */
  lo: number;
  hi: number;
  phase: 'betting' | 'counting' | 'result' | 'waiting';
  /** Unix seconds when the current phase ends, and when it started. */
  endsAt?: number;
  startedAt?: number;
  /** Pools in SOL. */
  pools: Record<Outcome, number>;
  bettors: number;
  liveCount?: number;
  result?: { count: number; outcome: Outcome };
}
export interface GameBet { owner: string; outcome: Outcome; amount: number }

export interface GameScreenProps {
  camera: GameCamera;
  round: GameRound;
  feeBps: number;
  bets: GameBet[];
  /** Counts of the last rounds on this camera, oldest first. */
  history: number[];
  canBet: boolean;
  busy?: boolean;
  /** Overrides the button text (e.g. "Connect a wallet to bet"). */
  betLabel?: string;
  onBet: (outcome: Outcome, amountSol: number) => void;
  /** Badge text in the stage corner (defaults to "Live"; use "Replay" for recorded clips). */
  badge?: string;
  /** The live video (and any overlay such as the world transition). */
  children: ReactNode;
}

const STAKES = [0.01, 0.05, 0.1, 0.5];
const short = (a: string) => (a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);
const sol = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 1 ? n.toFixed(2) : n.toFixed(3)).replace(/\.?0+$/, '') || '0';

function useNow(ms = 200) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() / 1000), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

/** Pari-mutuel multiplier for 1 SOL on `o` if `extra` SOL joined it. */
function multiplier(pools: Record<Outcome, number>, o: Outcome, feeBps: number, extra = 0) {
  const pool = pools[o] + extra;
  if (pool <= 0) return undefined;
  const total = pools.under + pools.range + pools.over + extra;
  return (total * (1 - feeBps / 10_000)) / pool;
}

function Ring({ now, endsAt, startedAt, label }: { now: number; endsAt?: number; startedAt?: number; label: string }) {
  if (!endsAt) return null;
  const left = Math.max(0, endsAt - now);
  const span = Math.max(1, endsAt - (startedAt ?? endsAt - 55));
  const frac = Math.min(1, left / span);
  const C = 2 * Math.PI * 26;
  return (
    <div className="gs-ring" role="timer" aria-label={`${label} ${Math.ceil(left)}s`}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="26" className="gs-ring-track" />
        <circle cx="32" cy="32" r="26" className="gs-ring-bar" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
      </svg>
      <div><strong>{Math.ceil(left)}</strong><span>{label}</span></div>
    </div>
  );
}

function Spark({ history, lo, hi }: { history: number[]; lo: number; hi: number }) {
  if (history.length < 2) return null;
  const max = Math.max(hi + 2, ...history);
  const pts = history.map((v, i) => `${(i / (history.length - 1)) * 100},${30 - (v / max) * 28}`).join(' ');
  const y = (v: number) => 30 - (v / max) * 28;
  return (
    <svg className="gs-spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y={y(hi)} width="100" height={Math.max(0.8, y(lo) - y(hi))} className="gs-spark-band" />
      <polyline points={pts} />
    </svg>
  );
}

export function GameScreen(p: GameScreenProps) {
  const { lang } = usePrefs();
  const g = gameText[lang];
  const now = useNow();
  const [pick, setPick] = useState<Outcome | null>(null);
  const [stake, setStake] = useState(0.05);
  const { round } = p;
  const label = (o: Outcome) => g[o];
  const rule = (o: Outcome) =>
    o === 'under' ? fill(g.underRule, { n: round.lo - 1 }) : o === 'over' ? fill(g.overRule, { n: round.hi + 1 }) : fill(g.rangeRule, { lo: round.lo, hi: round.hi });
  const total = round.pools.under + round.pools.range + round.pools.over;
  const potential = pick ? (multiplier(round.pools, pick, p.feeBps, stake) ?? 0) * stake : 0;
  const open = round.phase === 'betting' && p.canBet && !p.busy;
  const avg = p.history.length ? p.history.reduce((a, b) => a + b, 0) / p.history.length : undefined;
  const status = round.phase === 'betting' ? g.betting : round.phase === 'counting' ? g.counting : round.phase === 'result' ? g.result : g.waiting;
  const ringLabel = round.phase === 'betting' ? g.closes : round.phase === 'counting' ? g.ends : g.next;
  const sound = useSound();

  // Countdown beeps for the last five seconds of betting, a higher one as betting closes.
  const lastSecond = useRef<number | undefined>(undefined);
  const secondsLeft = round.phase === 'betting' && round.endsAt ? Math.ceil(round.endsAt - now) : undefined;
  useEffect(() => {
    if (secondsLeft === lastSecond.current) return;
    lastSecond.current = secondsLeft;
    if (!sound || secondsLeft === undefined) return;
    if (secondsLeft >= 1 && secondsLeft <= 5) beep(660, 0.08);
    if (secondsLeft === 0) { beep(990, 0.25, 0.1); buzz(80); }
  }, [secondsLeft, sound]);

  // A tick (and a short buzz on phones) each time the live count goes up.
  const lastCount = useRef<number | undefined>(undefined);
  useEffect(() => {
    const count = round.phase === 'counting' ? round.liveCount : undefined;
    const previous = lastCount.current;
    lastCount.current = count;
    if (sound && count !== undefined && previous !== undefined && count > previous) { beep(1320, 0.05, 0.07); buzz(15); }
  }, [round.liveCount, round.phase, sound]);

  return (
    <section className="gs" aria-label={g.question}>
      <div className="gs-stage">
        {p.children}
        <div className="gs-top">
          <div className="gs-cam">
            <span className="gs-live"><i />{p.badge ?? g.live}</span>
            <span className="gs-cam-name">{p.camera.city}{p.camera.country ? ` · ${p.camera.country}` : ''}</span>
            <span className="gs-cam-round">{g.round} {round.id}</span>
          </div>
          <div className="gs-question">
            <h2>{g.question}</h2>
            <p>{g.sub}</p>
          </div>
          <Ring now={now} endsAt={round.endsAt} startedAt={round.startedAt} label={ringLabel} />
        </div>
        {round.phase === 'counting' && round.liveCount !== undefined && (
          <div className="gs-counter" aria-live="polite"><strong>{round.liveCount}</strong><span>{g.vehicles}</span></div>
        )}
        {round.phase === 'result' && round.result && (
          <div className={`gs-result gs-${round.result.outcome}`} role="status">
            <strong>{round.result.count}</strong>
            <span>{g.vehicles}</span>
            <em>{fill(g.won, { outcome: label(round.result.outcome) })}</em>
          </div>
        )}
        {p.camera.attribution && <span className="gs-attrib">{p.camera.attribution}</span>}
        <button type="button" className="gs-sound" aria-pressed={sound} onClick={() => setSound(!sound)}
          title={sound ? g.soundOn : g.soundOff} aria-label={sound ? g.soundOn : g.soundOff}>{sound ? '🔊' : '🔇'}</button>
      </div>

      <div className="gs-body">
        <aside className="gs-feed" aria-label={g.feed}>
          <h3>{g.feed} <span>{round.bettors}</span></h3>
          {p.bets.length === 0 ? <p className="gs-empty">{g.feedEmpty}</p> : (
            <ul>
              {p.bets.slice(0, 8).map((b, i) => (
                <li key={`${b.owner}-${i}`}>
                  <span className="gs-addr">{short(b.owner)}</span>
                  <span className={`gs-tag gs-${b.outcome}`}>{label(b.outcome)}</span>
                  <span className="gs-amt">{sol(b.amount)} SOL</span>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div className="gs-panel">
          <p className="gs-status">{status}</p>
          <div className="gs-cards" role="radiogroup" aria-label={g.pick}>
            {OUTCOMES.map((o) => {
              const m = multiplier(round.pools, o, p.feeBps);
              return (
                <button key={o} type="button" role="radio" aria-checked={pick === o} disabled={!open}
                  className={`gs-card gs-${o}${pick === o ? ' on' : ''}`} onClick={() => setPick(o)}>
                  <span className="gs-card-icon" aria-hidden="true">{o === 'under' ? '▼' : o === 'over' ? '▲' : '◆'}</span>
                  <b>{label(o)}</b>
                  <small>{rule(o)}</small>
                  <em>{m ? `${m.toFixed(2)}×` : g.noStakes}</em>
                </button>
              );
            })}
          </div>
          <div className="gs-stake">
            <label htmlFor="gs-amount">{g.stake}</label>
            <div className="gs-stake-row">
              <button type="button" disabled={!open} onClick={() => setStake(0.01)}>{g.min}</button>
              <button type="button" disabled={!open} onClick={() => setStake((s) => Math.max(0.001, +(s / 2).toFixed(3)))}>{g.half}</button>
              <input id="gs-amount" inputMode="decimal" disabled={!open} value={stake}
                onChange={(e) => { const v = Number(e.target.value.replace(',', '.')); if (Number.isFinite(v) && v >= 0) setStake(v); }} />
              <button type="button" disabled={!open} onClick={() => setStake((s) => +(s * 2).toFixed(3))}>{g.double}</button>
            </div>
            <div className="gs-chips">
              {STAKES.map((v) => (
                <button key={v} type="button" disabled={!open} className={stake === v ? 'on' : ''} onClick={() => setStake(v)}>+{v}</button>
              ))}
            </div>
          </div>
          <button type="button" className="gs-bet" disabled={!open || !pick || stake < 0.001}
            onClick={() => pick && p.onBet(pick, stake)}>
            <span>{p.betLabel ?? (pick ? fill(g.bet, { outcome: label(pick) }) : g.pick)}</span>
            {pick && open && <small>{g.potential} ≈ {sol(potential)} SOL</small>}
          </button>
        </div>

        <aside className="gs-stats" aria-label={g.stats}>
          <h3>{g.stats}</h3>
          <Spark history={p.history} lo={round.lo} hi={round.hi} />
          <dl>
            <div><dt>{g.avg}</dt><dd>{avg !== undefined ? avg.toFixed(1) : '—'}</dd></div>
            <div><dt>{g.pool}</dt><dd>{sol(total)} SOL</dd></div>
          </dl>
          <ol className="gs-last">
            {p.history.slice(-6).reverse().map((c, i) => (
              <li key={i} className={c < round.lo ? 'gs-under' : c > round.hi ? 'gs-over' : 'gs-range'}>{c}</li>
            ))}
          </ol>
        </aside>
      </div>
    </section>
  );
}

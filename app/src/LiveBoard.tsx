import { useState, type ReactNode } from 'react';
import type { Address } from '@solana/kit';
import { RoundStatus, type Round } from '../../client/src/index';
import { clipTitle } from './Cameras';
import { useCameraDirectory, useCameraStats, tflImageUrl, type LiveCamera } from './media';
import { clockText, formatSol, sideName, useClock } from './round';
import { useT } from './prefs';
import type { MessageKey } from './i18n';

export type Stage = 'betting' | 'waiting' | 'counting' | 'settled' | 'void';

export function stageOf(round: Round, now: number, live: boolean): Stage {
  if (round.status === RoundStatus.Void) return 'void';
  if (round.status === RoundStatus.Settled) return 'settled';
  if (now < Number(round.betsCloseAt)) return 'betting';
  return live ? 'waiting' : 'counting';
}

/** Open rounds first (betting soonest-to-close, then the rest), then the latest finished ones. */
export function orderRounds<T extends { data: Round }>(rounds: T[], now: number): T[] {
  const rank = ({ data }: T) => data.status !== RoundStatus.Open ? 2 : now < Number(data.betsCloseAt) ? 0 : 1;
  return [...rounds].sort((a, b) => rank(a) - rank(b)
    || (rank(a) === 2 ? Number(b.data.id - a.data.id) : Number(a.data.betsCloseAt - b.data.betsCloseAt)));
}

export function Board({ rounds, selected, onSelect }: {
  rounds: { address: Address; data: Round }[]; selected: bigint; onSelect: (id: bigint) => void;
}) {
  const t = useT();
  const now = useClock(1000);
  const { rows } = useCameraDirectory();
  const byCamera = new Map(rows.map((row) => [row.publicKey, row]));
  const ordered = orderRounds(rounds, now);
  const openCount = ordered.filter(({ data }) => data.status === RoundStatus.Open).length;
  const shown = ordered.filter(({ data }) => data.status === RoundStatus.Open).concat(
    ordered.filter(({ data }) => data.status !== RoundStatus.Open).slice(0, 4));
  return (
    <section className="board" aria-labelledby="board-title">
      <div className="board-head">
        <h2 id="board-title">{t('board.title')}</h2>
        <span className="muted small">{openCount > 0 ? t('board.count', { n: openCount }) : t('board.none')}</span>
      </div>
      <ul className="board-list">
        {shown.map(({ address, data }) => {
          const row = byCamera.get(data.camera);
          const live = row?.live;
          const stage = stageOf(data, now, Boolean(live));
          const hidden = row?.hidden ?? false;
          const title = hidden ? t('live.hiddenNear') : live ? live.title : row?.clip ? clipTitle(row.clip, t) : t('live.camera');
          const winner = data.winningSide.__option === 'Some' && stage === 'settled' ? data.winningSide.value : undefined;
          const pool = data.poolUnder + data.poolOver;
          return (
            <li key={address}>
              <button type="button" className={data.id === selected ? 'board-card on' : 'board-card'}
                aria-pressed={data.id === selected} aria-label={`${t('live.round', { n: data.id.toString() })}: ${title}`}
                onClick={() => onSelect(data.id)}>
                <span className="board-thumb">
                  {live && !hidden
                    ? <img src={`${tflImageUrl(live)}?t=${Math.floor(now / 60)}`} alt="" loading="lazy" decoding="async" />
                    : <i aria-hidden="true">{hidden ? '⌖' : '▶'}</i>}
                  <span className={`board-stage ${stage}`}>
                    {stage === 'betting' ? t('board.betting', { time: clockText(Number(data.betsCloseAt) - now) })
                      : stage === 'waiting' ? t('board.waiting')
                        : stage === 'counting' ? t('phase.Counting')
                          : stage === 'settled' ? t('live.vehicles', { n: data.count }) : t('board.void')}
                  </span>
                </span>
                <span className="board-body">
                  <strong>{title}</strong>
                  <span className="muted small">
                    {t('live.round', { n: data.id.toString() })} · {t('live.line', { n: `${data.rangeHi}.5` })}
                    {!live && row?.clip ? ` · ${t('board.replay')}` : ''}
                  </span>
                  <span className="board-foot">
                    <span className="small">{formatSol(pool)} SOL</span>
                    {winner !== undefined && <span className={`tag ${sideName(winner).toLowerCase()}`}>{t(`side.${sideName(winner)}` as MessageKey)}</span>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The camera's latest clip, looping, with the counting line drawn on top. */
export function LiveFeed({ cam, children }: { cam: LiveCamera; children?: ReactNode }) {
  const t = useT();
  const now = useClock(30_000);
  const [failed, setFailed] = useState(false);
  const src = `${cam.videoUrl}?t=${Math.floor(now / 150)}`;
  const { axis, pos } = cam.count;
  return (
    <div className="replay">
      <div className="replay-picture" style={{ aspectRatio: `${cam.width} / ${cam.height}`, width: `min(100%, ${56.25 * cam.width / cam.height}cqw)` }}>
        <video src={src} autoPlay loop muted playsInline aria-label={cam.title} onError={() => setFailed(true)} />
        <i className={`feed-line ${axis}`} style={axis === 'y' ? { top: `${pos * 100}%` } : { left: `${pos * 100}%` }} aria-hidden="true" />
      </div>
      {children}
      <span className="feed-credit">{t('live.tflCredit')}</span>
      {failed && <p className="video-error" role="alert">{t('proof.clipError')}</p>}
    </div>
  );
}

export function StatsPanel({ cam, line }: { cam: LiveCamera; line: number }) {
  const t = useT();
  const { data: stats, isLoading } = useCameraStats(cam);
  const results = stats?.results ?? [];
  const peak = Math.max(line + 1, ...results.map((r) => Math.max(r.count, r.line)));
  const barWidth = 100 / Math.max(results.length, 8);
  return (
    <section className="panel stats" aria-labelledby="stats-title">
      <div className="stats-head">
        <h2 id="stats-title">{t('stats.title')}</h2>
        <span className="muted small">{cam.title}</span>
      </div>
      {stats && results.length > 0 ? (
        <>
          <svg className="spark" viewBox="0 0 100 40" preserveAspectRatio="none" role="img"
            aria-label={t('stats.chart', { counts: results.map((r) => r.count).join(', ') })}>
            {results.map((r, i) => {
              const h = Math.max(0.8, (r.count / peak) * 36);
              const x = i * barWidth + barWidth * 0.14;
              const y = 38 - h;
              return (
                <g key={r.roundId}>
                  <rect x={x} y={y} width={barWidth * 0.72} height={h} rx="0.6" className={r.count > r.line ? 'bar over' : 'bar under'} />
                  <line x1={x - 0.4} x2={x + barWidth * 0.72 + 0.4} y1={38 - ((r.line + 0.5) / peak) * 36} y2={38 - ((r.line + 0.5) / peak) * 36} className="bar-line" />
                </g>
              );
            })}
          </svg>
          <dl className="stats-tiles">
            <div><dt>{t('stats.mean')}</dt><dd>{stats.mean.toFixed(1)}</dd></div>
            <div><dt>{t('stats.median')}</dt><dd>{stats.median % 1 ? stats.median.toFixed(1) : stats.median}</dd></div>
            <div><dt>{t('stats.over')}</dt><dd>{Math.round(stats.overRate * 100)}%</dd></div>
            <div><dt>{t('stats.rounds')}</dt><dd>{stats.n}</dd></div>
          </dl>
          <p className="muted small">{t('stats.note', { n: line })}</p>
        </>
      ) : (
        <p className="muted">{isLoading ? t('live.loading') : t('stats.none', { n: line })}</p>
      )}
    </section>
  );
}


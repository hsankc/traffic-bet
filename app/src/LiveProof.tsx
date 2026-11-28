import { useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { Link } from 'react-router-dom';
import { bytesToHex, recount, sha256Hex, type Evidence, type Round } from '../../client/src/index';
import { streamCommitment, type TrafficStream } from '../../client/src/live-video';
import { explorerLink } from './config';
import { EVIDENCE_BASE } from './media';
import { formatSol, sideName } from './round';
import { useT } from './prefs';
import type { MessageKey } from './i18n';
import './pages.css';

type LiveEvidence = Evidence & { source?: { windowStart?: number; windowEnd?: number; attribution?: string } };

/** Proof of a live round: the archived evidence, its hash, the recount and a boxed replay of every detection. */
export function LiveProof({ round, address, stream }: { round: Round; address: string; stream: TrafficStream }) {
  const t = useT();
  const id = round.id.toString();
  const evidence = useSWR(['live-evidence', id], async () => {
    const response = await fetch(`${EVIDENCE_BASE}live/${id}.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`evidence ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as LiveEvidence;
    return { bytes, parsed, hash: await sha256Hex(bytes), result: recount(parsed) };
  }, { revalidateOnFocus: false, shouldRetryOnError: true, errorRetryInterval: 15000 });
  const commitment = useSWR(['commit', stream.id, round.betsCloseAt.toString()], () => streamCommitment(stream.id, round.betsCloseAt));
  const onChainEvidence = bytesToHex(round.evidenceHash);
  const onChainCommit = bytesToHex(round.clipHash);
  const settled = round.settledAt > 0n;
  const winner = round.winningSide.__option === 'Some' ? sideName(round.winningSide.value) : undefined;
  const checks: [MessageKey, string | undefined, string | undefined][] = [
    ['proof.sourceCommit', onChainCommit, commitment.data],
    ['proof.evidenceHash', settled ? onChainEvidence : undefined, evidence.data?.hash],
    ['proof.vehicleCount', settled ? String(round.count) : undefined, evidence.data ? String(evidence.data.result.count) : undefined],
  ];
  return (
    <>
      <Link className="text-link" to="/rounds">{t('rounds.back')}</Link>
      <header className="page-heading">
        <div className="eyebrow">{t('live.round', { n: id })} · {stream.title}, {stream.city} · {stream.country}</div>
        <h1>{t('proof.title')}</h1>
        <a className="text-link" href={explorerLink('address', address)} target="_blank" rel="noreferrer">{t('proof.explorer')}</a>
      </header>
      <div className="proof-grid">
        <section className="panel live-proof-stage">
          {evidence.data ? <BoxReplay evidence={evidence.data.parsed} counted={evidence.data.result.crossings.map(c => c.t)} />
            : <div className="poster">{evidence.error ? t('proof.evidenceError') : t('proof.loading')}</div>}
          <p className="muted small live-proof-note">{t('proof.liveNote')} {stream.attribution}</p>
        </section>
        <section className="panel proof-checks">
          <h2>{t('proof.commitments')}</h2>
          <dl>
            {checks.map(([label, expected, actual]) => {
              const ok = expected !== undefined && actual !== undefined ? expected === actual : undefined;
              return (
                <div className="check" key={label}>
                  <dt>{t(label)}</dt>
                  <dd>
                    <strong className={ok ? 'text-link' : undefined}>{ok === undefined ? t('proof.comparisonUnavailable') : ok ? t('proof.match') : t('proof.mismatch')}</strong>
                    {expected !== undefined && <code>{t('proof.onChain', { value: expected })}</code>}
                    {actual !== undefined && <code>{t('proof.computed', { value: actual })}</code>}
                  </dd>
                </div>
              );
            })}
          </dl>
          <dl className="live-proof-facts">
            <div><dt>{t('proof.settledCount')}</dt><dd>{settled ? round.count : '—'}</dd></div>
            <div><dt>{t('proof.winner')}</dt><dd>{winner ? t(`side.${winner}` as MessageKey) : '—'}</dd></div>
            <div><dt>Range</dt><dd>{round.rangeLo}–{round.rangeHi}</dd></div>
            <div><dt>{t('live.totalPool')}</dt><dd>{formatSol(round.poolUnder + round.poolRange + round.poolOver)} SOL</dd></div>
          </dl>
        </section>
      </div>
    </>
  );
}

/** Replays the published detections on a dark canvas in real time, with the counting line and the running count. */
function BoxReplay({ evidence, counted }: { evidence: LiveEvidence; counted: number[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [count, setCount] = useState(0);
  const [w, h] = evidence.frameSize;
  const duration = useMemo(() => (evidence.frames.at(-1)?.t ?? 30) + 0.5, [evidence]);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const start = performance.now();
    let frame = 0;
    let last = -1;
    const params = evidence.params as Evidence['params'] & { line?: [number, number, number, number] };
    const draw = () => {
      const t = ((performance.now() - start) / 1000) % duration;
      let i = evidence.frames.findIndex(f => f.t > t) - 1;
      if (i < 0) i = t < (evidence.frames[0]?.t ?? 0) ? 0 : evidence.frames.length - 1;
      if (i !== last) {
        last = i;
        ctx.fillStyle = '#0b0b0c';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,.06)';
        for (let x = 0; x < w; x += w / 10) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 0; y < h; y += h / 10) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        ctx.strokeStyle = '#f0c95a';
        ctx.lineWidth = Math.max(2, w / 200);
        ctx.setLineDash([w / 60, w / 120]);
        ctx.beginPath();
        if (params.line) { ctx.moveTo(params.line[0] * w, params.line[1] * h); ctx.lineTo(params.line[2] * w, params.line[3] * h); }
        else if (params.axis === 'y') { ctx.moveTo(0, params.pos * h); ctx.lineTo(w, params.pos * h); }
        else { ctx.moveTo(params.pos * w, 0); ctx.lineTo(params.pos * w, h); }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = Math.max(1.5, w / 300);
        ctx.strokeStyle = '#f4efe3';
        for (const [x, y, bw, bh] of evidence.frames[i]?.boxes ?? []) ctx.strokeRect(x, y, bw, bh);
        setCount(counted.filter(c => c <= t).length);
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [evidence, counted, duration, w, h]);
  return (
    <div className="live-proof-canvas" style={{ aspectRatio: `${w} / ${h}` }}>
      <canvas ref={canvas} width={w} height={h} aria-label="Detections replay" />
      <span className="live-proof-count">{count}</span>
    </div>
  );
}

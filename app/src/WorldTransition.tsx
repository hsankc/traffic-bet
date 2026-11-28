import { useCallback, useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { WORLD_DOTS } from './worldDots';
import './world-map.css';

// Camera switch transition: the whole dot-matrix world, a gold flight arc from
// the previous camera to the next one, a zoom into the destination city, a
// pulsing pin with the city label, then a fade into the live feed (~2.2 s).

type Location = { lat: number; lon: number };
type WorldTransitionProps = {
  from?: Location;
  to: Location & { city: string; country: string };
  onDone: () => void;
};

const W = 360;
const H = 180;
const DOT_R = 0.62;
const TOTAL_MS = 2300;

const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;
const project = ({ lat, lon }: Location) => ({ x: wrapLon(lon) + W / 2, y: H / 2 - lat });

// One path with every land dot as a tiny circle (2° grid, generated offline).
const LAND = WORLD_DOTS.map(([lat, ...lons]) =>
  lons.map((lon) => {
    const { x, y } = project({ lat, lon });
    return `M${(x - DOT_R).toFixed(2)} ${y}a${DOT_R} ${DOT_R} 0 1 0 ${2 * DOT_R} 0a${DOT_R} ${DOT_R} 0 1 0 ${-2 * DOT_R} 0`;
  }).join(''),
).join('');

/** Camera transform that puts map point (x, y) at the view centre with `zoom`. */
const view = (x: number, y: number, zoom: number) =>
  `translate(${W / 2}px, ${H / 2}px) scale(${zoom}) translate(${-x}px, ${-y}px)`;

export function WorldTransition({ from, to, onDone }: WorldTransitionProps) {
  const done = useRef(false);
  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    onDone();
  }, [onDone]);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(finish, reduced ? 0 : TOTAL_MS);
    return () => window.clearTimeout(timer);
  }, [finish]);

  const end = project(to);
  // Start from the previous camera if known (nearest wrap), else the whole world.
  const start = from ? { x: end.x + wrapLon(from.lon - to.lon), y: project(from).y } : { x: W / 2, y: H / 2 };
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const span = Math.hypot(end.x - start.x, end.y - start.y);
  const arc = from
    ? `M${start.x} ${start.y} Q${mid.x} ${mid.y - Math.max(12, span * 0.35)} ${end.x} ${end.y}`
    : undefined;
  const style = {
    '--wm-start': view(from ? mid.x : W / 2, from ? mid.y : H / 2, from ? Math.min(2.2, Math.max(1, 220 / (span + 40))) : 1),
    '--wm-end': view(end.x, end.y, 3.2),
  } as CSSProperties;

  return (
    <div className="wm" aria-hidden="true">
      <svg className="wm-map" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        <g className="wm-camera" style={style}>
          {[-W, 0, W].map((dx) => (
            <path key={dx} className="wm-land" d={LAND} transform={`translate(${dx} 0)`} />
          ))}
          {arc && <path className="wm-arc" d={arc} pathLength={100} />}
          {from && <circle className="wm-origin" cx={start.x} cy={start.y} r={1.1} />}
          <circle className="wm-dest" cx={end.x} cy={end.y} r={0.6} />
        </g>
      </svg>
      <div className="wm-arrival">
        <span className="wm-pulse" />
        <span className="wm-pin" />
        <span className="wm-label">{to.city} · {to.country}</span>
      </div>
    </div>
  );
}

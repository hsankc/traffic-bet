// Crossline mark: two highway lanes in perspective crossed by the counting
// line, with the gold point where a vehicle is counted. Vector redraw of the
// concept generated with Gemini.

const LANE_A = 'M16 56 Q22 30 52 12';
const LANE_B = 'M28 58 Q33 34 60 18';
const COUNT = 'M6 34 H58';

export function LogoMark({ size = 28, animated = false, className = '' }: {
  size?: number; animated?: boolean; className?: string;
}) {
  return (
    <svg className={`logo-mark${animated ? ' is-animated' : ''} ${className}`} width={size} height={size}
      viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path className="lm-lane lm-lane-a" d={LANE_A} pathLength={100} />
      <path className="lm-lane lm-lane-b" d={LANE_B} pathLength={100} />
      <path className="lm-count" d={COUNT} pathLength={100} />
      <circle className="lm-ring" cx="26.4" cy="34" r="6" />
      <circle className="lm-dot" cx="26.4" cy="34" r="3.4" />
    </svg>
  );
}

function Car({ path, begin, dur, className, drift = '' }: {
  path: string; begin: string; dur: string; className: string; drift?: string;
}) {
  return (
    <g className={`car ${className}`}>
      <animateMotion path={path} begin={begin} dur={dur} fill="freeze" rotate="auto" />
      <g className={drift}>
        <rect className="car-body" x="-3.2" y="-1.7" width="6.4" height="3.4" rx="1.2" />
        <rect className="car-glass" x="0.4" y="-1.25" width="1.7" height="2.5" rx="0.5" />
        <circle className="car-light" cx="3.1" cy="-1.05" r="0.45" />
        <circle className="car-light" cx="3.1" cy="1.05" r="0.45" />
      </g>
    </g>
  );
}

/**
 * Intro: two cars race up the lanes, drifting and leaving skid trails that
 * become the lanes; a third car crosses and draws the counting line, and the
 * gold point lights up as it passes the crossing.
 */
export function IntroMark() {
  return (
    <svg className="logo-mark intro-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <filter id="skid-blur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
      </defs>
      <path className="skid skid-a" d={LANE_A} pathLength={100} />
      <path className="skid skid-b" d={LANE_B} pathLength={100} />
      <path className="lm-lane lm-lane-a" d={LANE_A} pathLength={100} />
      <path className="lm-lane lm-lane-b" d={LANE_B} pathLength={100} />
      <path className="lm-count" d={COUNT} pathLength={100} />
      <circle className="lm-ring" cx="26.4" cy="34" r="6" />
      <circle className="lm-dot" cx="26.4" cy="34" r="3.4" />
      <Car path={LANE_A} begin="0.25s" dur="1.15s" className="car-a" drift="drift" />
      <Car path={LANE_B} begin="0.4s" dur="1s" className="car-b" drift="drift drift-b" />
      <Car path={COUNT} begin="1.6s" dur="0.7s" className="car-c" />
    </svg>
  );
}

export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <span className="wordmark" style={{ fontSize: size * 0.72 }}>
      <LogoMark size={size} />
      <span className="wordmark-text">Cross<b>line</b></span>
    </span>
  );
}

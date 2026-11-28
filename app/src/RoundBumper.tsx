// Stage overlay between rounds: the Crossline logo animation (cars racing in to form the mark) with a
// short title, e.g. "Round 1174 · Baton Rouge" before betting, or "Counting done" while settling.
import { IntroMark } from './Logo';

export function RoundBumper({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="gs-bumper" role="status" aria-live="polite">
      <div className="gs-bumper-inner">
        <IntroMark />
        <div className="gs-bumper-word">Cross<b>line</b></div>
        <div className="gs-bumper-title">{title}</div>
        {subtitle && <div className="gs-bumper-sub">{subtitle}</div>}
      </div>
    </div>
  );
}

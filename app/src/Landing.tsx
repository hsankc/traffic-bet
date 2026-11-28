import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { bytesToHex } from '../../client/src/index';
import { clipTitle } from './Cameras';
import type { Address } from '@solana/kit';
import { trafficStreams } from '../../client/src/live-video';
import { useCamera, useRounds } from './chain';
import { programAddress } from './config';
import { LivePlayer } from './LivePlayer';
import { isNearby, locationLabel } from './geo';
import { IntroMark, LogoMark } from './Logo';
import { clipUrl, useCameraDirectory, useClipCatalog } from './media';
import { useT } from './prefs';
import type { MessageKey } from './i18n';
import { formatSol, phaseOf, useClock } from './round';

const clock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** Full-screen logo animation, once per browser session. */
export function Intro() {
  const t = useT();
  const [state, setState] = useState<'show' | 'leaving' | 'gone'>(() => {
    try {
      if (sessionStorage.getItem('crossline-intro') === 'seen') return 'gone';
    } catch {
      return 'gone';
    }
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'gone' : 'show';
  });
  useEffect(() => {
    if (state !== 'show') return;
    try {
      sessionStorage.setItem('crossline-intro', 'seen');
    } catch {
      // ignore
    }
    const leave = window.setTimeout(() => setState('leaving'), 2600);
    return () => window.clearTimeout(leave);
  }, [state]);
  useEffect(() => {
    if (state !== 'leaving') return;
    const done = window.setTimeout(() => setState('gone'), 600);
    return () => window.clearTimeout(done);
  }, [state]);
  if (state === 'gone') return null;
  return (
    <div className={`intro ${state}`} role="presentation" onClick={() => setState('leaving')}>
      <div className="intro-inner">
        <IntroMark />
        <div className="intro-word">Cross<b>line</b></div>
        <div className="intro-tag">{t('footer.tagline')}</div>
      </div>
      <button type="button" className="intro-skip" onClick={() => setState('leaving')}>{t('intro.skip')}</button>
    </div>
  );
}

function LiveCard() {
  const t = useT();
  const now = useClock(500);
  const { data } = useRounds();
  const catalog = useClipCatalog();
  // The newest round with the three-way pools (older layouts decode without them).
  const current = data?.rounds.find((r) => typeof r.data.poolRange === 'bigint')?.data;
  const camera = useCamera((current?.camera ?? programAddress) as Address);
  const stream = trafficStreams.find((s) => s.name === camera.data?.name);
  const live = stream && !isNearby(stream.country) ? stream : undefined;
  const clip = current && !live ? catalog.data?.find((c) => c.sha256?.toLowerCase() === bytesToHex(current.clipHash)) : undefined;
  const fallback = catalog.data?.find((c) => !isNearby(c.country));
  const shown = clip && !isNearby(clip.country) ? clip : fallback;
  const phase = current && data?.config ? phaseOf(current, now, data.config.challengeSecs) : undefined;
  return (
    <Link to="/live" className="live-card" aria-label={t('landing.ctaLive')}>
      <div className="live-card-media">
        {live ? <LivePlayer camera={live} bare /> : <>
          {shown && <video src={`${clipUrl(shown)}#t=0.1`} preload="metadata" muted playsInline aria-hidden="true" tabIndex={-1} />}
          <svg className="live-card-line" viewBox="0 0 100 56" preserveAspectRatio="none" aria-hidden="true">
            <line x1="0" y1="34" x2="100" y2="34" />
          </svg>
        </>}
        <span className="chip live live-card-chip"><i />{phase ? t(`phase.${phase.label}` as MessageKey) : t('live.live')}</span>
        {current && <span className="chip line-chip">{current.rangeLo}–{current.rangeHi}</span>}
      </div>
      <div className="live-card-body">
        <div>
          <span className="muted small">{t('landing.now')}</span>
          <strong>{live ? locationLabel(live.city, live.country) : shown ? (shown.city === 'Undisclosed' ? clipTitle(shown, t) : locationLabel(shown.city, shown.country)) : t('landing.noRound')}</strong>
        </div>
        {current && phase?.endsAt !== undefined && <span className="live-card-clock">{clock(phase.endsAt - now)}</span>}
      </div>
      {current && (
        <div className="live-card-pools">
          <span className="under">{t('side.Under')} {formatSol(current.poolUnder)} SOL</span>
          <span className="range">{t('side.Range')} {formatSol(current.poolRange)} SOL</span>
          <span className="over">{t('side.Over')} {formatSol(current.poolOver)} SOL</span>
        </div>
      )}
    </Link>
  );
}

/** Fades sections in as they scroll into view (skipped when the user prefers reduced motion). */
function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const items = root.current?.querySelectorAll('.reveal') ?? [];
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { items.forEach((el) => el.classList.add('in')); return; }
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add('in'); observer.unobserve(entry.target); }
    }), { threshold: 0.12 });
    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return root;
}

export function Landing() {
  const t = useT();
  const revealRoot = useReveal();
  const { rows } = useCameraDirectory();
  const catalog = useClipCatalog();
  // Live cameras in rotation, and how many countries they span.
  const cameras = trafficStreams.length || rows.length || catalog.data?.length || 0;
  const countries = new Set(trafficStreams.map((s) => s.country)).size || new Set((catalog.data ?? []).map((c) => c.country).filter((c) => c && c !== 'XX')).size;
  const steps = [1, 2, 3, 4] as const;
  const why = [1, 2, 3, 4] as const;
  return (
    <div className="landing" ref={revealRoot}>
      <section className="hero">
        <div className="hero-copy">
          <span className="pill"><i />{t('landing.eyebrow')}</span>
          <h1>{t('landing.title')}</h1>
          <p className="lead">{t('landing.lead')}</p>
          <div className="hero-cta">
            <Link className="btn primary-btn" to="/live">{t('landing.ctaLive')}</Link>
            <Link className="btn ghost-btn" to="/how">{t('landing.ctaHow')}</Link>
          </div>
          <dl className="hero-stats">
            <div><dt>{t('landing.stat.cameras')}</dt><dd>{cameras}</dd></div>
            <div><dt>{t('landing.stat.countries')}</dt><dd>{countries}</dd></div>
            <div><dt>{t('landing.stat.round')}</dt><dd>{t('landing.stat.roundValue')}</dd></div>
            <div><dt>{t('landing.stat.fee')}</dt><dd>2%</dd></div>
          </dl>
        </div>
        <div className="hero-visual">
          <LiveCard />
        </div>
      </section>

      <section className="band reveal">
        <h2 className="section-title">{t('landing.steps.title')}</h2>
        <ol className="step-grid">
          {steps.map((n) => (
            <li key={n} className="step-card">
              <span className="step-no">{String(n).padStart(2, '0')}</span>
              <h3>{t(`landing.step${n}.title`)}</h3>
              <p>{t(`landing.step${n}.text`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="band reveal">
        <h2 className="section-title">{t('landing.why.title')}</h2>
        <div className="why-grid">
          {why.map((n) => (
            <div key={n} className="why-card">
              <h3>{t(`landing.why${n}.title`)}</h3>
              <p>{t(`landing.why${n}.text`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="band reveal">
        <h2 className="section-title">{t('landing.biz.title')}</h2>
        <p className="biz-lead">{t('landing.biz.lead')}</p>
        <div className="why-grid biz-grid">
          {([1, 2, 3, 4] as const).map((n) => (
            <div key={n} className="why-card biz-card" style={{ '--i': n } as CSSProperties}>
              <span className="biz-icon" aria-hidden="true">{['%', '◎', '⚖', '◆'][n - 1]}</span>
              <h3>{t(`landing.biz${n}.title`)}</h3>
              <p>{t(`landing.biz${n}.text`)}</p>
            </div>
          ))}
        </div>
        <p className="biz-example">{t('landing.biz.example')}</p>
      </section>

      <section className="band split reveal">
        <div className="cta-card">
          <LogoMark size={40} />
          <h2>{t('landing.host.title')}</h2>
          <p>{t('landing.host.text')}</p>
          <Link className="btn primary-btn" to="/host">{t('landing.host.cta')}</Link>
        </div>
        <div className="cta-card quiet">
          <h2>{t('landing.fair.title')}</h2>
          <p>{t('landing.fair.text')}</p>
          <Link className="btn ghost-btn" to="/how">{t('landing.fair.cta')}</Link>
        </div>
      </section>
    </div>
  );
}

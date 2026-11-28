import { useEffect, useRef, useState } from 'react';
import { CameraStatus, type Camera } from '../../client/src/index';
import { trafficStreams, type TrafficStream } from '../../client/src/live-video';
import './pages.css';
import { cameraCountry, locationLabel } from './geo';
import { clipUrl, useCameraDirectory, type Clip } from './media';
import { formatSol } from './round';
import { InlineError } from './Wallet';
import type { MessageKey } from './i18n';
import { usePrefs, useT } from './prefs';

const clipTitleKeys: Partial<Record<string, MessageKey>> = {
  'highway-a': 'cameras.clip.highway-a',
  'nyc-d': 'cameras.clip.nyc-d',
  'istanbul-e': 'cameras.clip.istanbul-e',
};

export function clipTitle(clip: Clip, t: ReturnType<typeof useT>) {
  const key = clipTitleKeys[clip.id];
  return key ? t(key) : clip.title;
}

export function FairPlayNotice({ count }: { count: number }) {
  const t = useT();
  if (!count) return null;
  return <p className="notice">{t(count === 1 ? 'cameras.fairOne' : 'cameras.fairMany', { n: count })}</p>;
}

export function CameraStats({ camera }: { camera: Camera }) {
  const t = useT();
  const { lang } = usePrefs();
  return (
    <dl className="camera-stats">
      <div><dt>{t('rounds.title')}</dt><dd>{camera.rounds.toLocaleString(lang)}</dd></div>
      <div><dt>{t('cameras.earned')}</dt><dd>{formatSol(camera.earned)} SOL</dd></div>
    </dl>
  );
}

export function CameraStatusPill({ status }: { status: CameraStatus }) {
  const t = useT();
  return <span className="phase">{t(`cameras.status.${CameraStatus[status]}` as MessageKey)}</span>;
}

// Thumbnails load three at a time: every live stream is a full player, so each one grabs a frame and is released.
let thumbSlots = 3;
const thumbWaiting: (() => void)[] = [];
const takeSlot = () => new Promise<void>((resolve) => { if (thumbSlots > 0) { thumbSlots -= 1; resolve(); } else thumbWaiting.push(resolve); });
const releaseSlot = () => { const next = thumbWaiting.shift(); if (next) next(); else thumbSlots += 1; };

/** First frame of a live HLS camera, loaded only when the card scrolls into view, then released. */
function LiveThumb({ stream }: { stream: TrafficStream }) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const snap = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let hls: { destroy(): void } | undefined;
    let timer: number | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void takeSlot().then(() => new Promise<void>((resolve) => void import('hls.js').then(({ default: Hls }) => {
        const v = video.current;
        if (!v) { resolve(); return; }
        const fallback = window.setTimeout(resolve, 15000);
        // Keep the frame on a canvas: releasing the player clears the video element.
        const done = () => {
          window.clearTimeout(fallback);
          const c = snap.current;
          if (c && v.videoWidth) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            try { c.getContext('2d')?.drawImage(v, 0, 0); } catch { /* a tainted frame stays on the video */ }
          }
          setReady(true);
          v.pause();
          timer = window.setTimeout(() => { hls?.destroy(); resolve(); }, 400);
        };
        if (Hls.isSupported()) {
          const instance = new Hls({ maxBufferLength: 12, maxMaxBufferLength: 12 }) // must fit one 10 s segment;
          hls = instance;
          instance.loadSource(stream.hlsUrl);
          instance.attachMedia(v);
          v.addEventListener('loadeddata', done, { once: true });
          void v.play().catch(() => undefined);
        } else {
          v.crossOrigin = 'anonymous';
          v.src = stream.hlsUrl;
          v.addEventListener('loadeddata', done, { once: true });
        }
      }))).finally(releaseSlot);
    }, { rootMargin: '120px' });
    observer.observe(el);
    return () => { observer.disconnect(); window.clearTimeout(timer); hls?.destroy(); };
  }, [stream.hlsUrl]);
  return (
    <div className={ready ? 'camera-live ready' : 'camera-live'} ref={box}>
      <video ref={video} muted playsInline aria-label={stream.title} />
      <canvas ref={snap} aria-hidden="true" />
      <span className="camera-pulse"><i /> LIVE</span>
    </div>
  );
}

function localTime(tz: string, lang: string) {
  try { return new Intl.DateTimeFormat(lang, { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()); } catch { return ''; }
}

function CameraCard({ camera, clip, hidden }: { camera: Camera; clip?: Clip; hidden: boolean }) {
  const t = useT();
  const { lang } = usePrefs();
  const stream = trafficStreams.find(entry => entry.name === camera.name);
  if (hidden) return (
    <li className="panel camera-card camera-hidden">
      <div className="poster">{t('live.feedHidden')}</div>
      <div className="camera-body"><h2>{t('cameras.nearby')}</h2><p className="muted">{t('cameras.hidden')}</p></div>
    </li>
  );
  const country = cameraCountry(camera.country);
  return (
    <li className="panel camera-card">
      {stream ? <LiveThumb stream={stream} />
        : clip ? <video className="camera-thumb" src={`${clipUrl(clip)}#t=0.001`} preload="metadata" muted playsInline aria-label={clipTitle(clip, t)} />
          : <div className="poster">{t('cameras.notOnboarded')}</div>}
      <div className="camera-body">
        <div className="camera-heading"><h2>{stream?.title ?? camera.name}</h2><CameraStatusPill status={camera.status} /></div>
        <p className="muted camera-place">
          {stream ? `${stream.city} · ${stream.country}` : country === 'XX' ? t('cameras.undisclosed') : locationLabel(clip?.city, country)}
          {stream && <span className="camera-clock">{localTime(stream.tz, lang)}</span>}
        </p>
        {stream && <p className="muted small">{stream.attribution}</p>}
        <CameraStats camera={camera} />
      </div>
    </li>
  );
}

export function Cameras() {
  const t = useT();
  const { rows, isLoading, cameraError, catalogError } = useCameraDirectory();
  return (
    <>
      <header className="page-heading"><h1>{t('nav.cameras')}</h1></header>
      <InlineError error={cameraError} fallback="wallet.rpcError" />
      <InlineError error={catalogError} />
      <FairPlayNotice count={rows.filter(row => row.hidden).length} />
      {rows.length ? <ul className="camera-grid">
        {[...rows].sort((a, b) => Number(trafficStreams.some(x => x.name === b.data.name)) - Number(trafficStreams.some(x => x.name === a.data.name))).map(({ publicKey, data, clip, hidden }) => <CameraCard key={publicKey} camera={data} clip={clip} hidden={hidden} />)}
      </ul> : <p className="panel empty">{isLoading ? t('cameras.loading') : cameraError ? t('cameras.unavailable') : t('cameras.empty')}</p>}
    </>
  );
}

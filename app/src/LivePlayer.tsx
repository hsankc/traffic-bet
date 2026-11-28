import { useEffect, useRef, useState } from 'react';
import { liveWindowStart, trafficStreams, type LiveCount, type TrafficStream } from '../../client/src/live-video';
import { locationLabel } from './geo';
import { useT } from './prefs';

const cameraIds = new Set(trafficStreams.map(camera => camera.id));

export function useLiveCounts(enabled: boolean) {
  const [counts, setCounts] = useState<Record<string, LiveCount>>({});
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let source: EventSource | undefined;
    void (async () => {
      const response = await fetch(`${import.meta.env.BASE_URL}live/config.json`, { signal: controller.signal });
      if (!response.ok) return;
      const { topic, baseUrl = 'https://ntfy.sh' } = await response.json();
      if (controller.signal.aborted || typeof topic !== 'string' || !/^crossline-live-[a-z0-9]{8}$/.test(topic)) return;
      source = new EventSource(`${baseUrl.replace(/\/$/, '')}/${encodeURIComponent(topic)}/sse`);
      source.onmessage = ({ data }) => {
        try {
          const envelope = JSON.parse(data);
          if (envelope.event !== 'message') return;
          const payload: unknown = JSON.parse(envelope.message);
          const batch = Array.isArray(payload) ? payload : [payload];
          const now = Date.now() / 1000;
          const updates = batch.filter((event): event is LiveCount => event && cameraIds.has(event.cameraId)
            && Number.isSafeInteger(event.count) && event.count >= 0
            && Number.isSafeInteger(event.t) && Math.abs(event.t - now) < 10
            && event.windowStart === liveWindowStart(event.t));
          if (updates.length) setCounts(previous => {
            const current = { ...previous };
            for (const event of updates) {
              if (!current[event.cameraId] || event.t > current[event.cameraId].t) current[event.cameraId] = event;
            }
            return current;
          });
        } catch {
          // Public topic messages are untrusted display data.
        }
      };
    })().catch(() => {});
    return () => {
      controller.abort();
      source?.close();
    };
  }, [enabled]);
  return counts;
}

export function LivePlayer({ camera, counter, bare = false }: { camera: TrafficStream; counter?: LiveCount; bare?: boolean }) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading' | 'playing' | 'buffering' | 'paused' | 'error'>('loading');
  const { hlsUrl, zone } = camera;

  useEffect(() => {
    const video = videoRef.current!;
    // iOS only autoplays when the muted/playsinline attributes are present (React sets only the property).
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    let closed = false;
    let destroy: (() => void) | undefined;
    const play = () => void video.play().catch(() => { if (!closed) setState('paused'); });
    const fail = () => { if (!closed) setState('error'); };
    // hls.js wherever Media Source Extensions exist (it can hold a set distance from the live edge);
    // the browser's own HLS player only where they don't (iPhone).
    if (!('MediaSource' in window) && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = hlsUrl;
      // Native HLS starts at the oldest segment it loaded: once the newer ones are in, jump to ~11 s
      // behind the newest, where the oracle reads, so the picture matches the count.
      const until = Date.now() + 30_000;
      const catchUp = () => {
        const end = video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0;
        if (end - video.currentTime > 26) {
          video.currentTime = end - 21;
          video.removeEventListener('timeupdate', catchUp);
        } else if (Date.now() > until) video.removeEventListener('timeupdate', catchUp);
      };
      video.addEventListener('timeupdate', catchUp);
      play();
    } else {
      void import('hls.js').then(({ default: Hls }) => {
        if (closed) return;
        if (!Hls.isSupported()) { fail(); return; }
        // Play two segments behind the newest, like the oracle (ffmpeg -live_start_index -2, real time): the
        // count matches the picture and one spare segment absorbs slow downloads (hls.js defaults to three).
        const hls = new Hls({ liveSyncDurationCount: 2, liveMaxLatencyDurationCount: 4, maxLiveSyncPlaybackRate: 1.1 });
        destroy = () => hls.destroy();
        hls.on(Hls.Events.MANIFEST_PARSED, play);
        hls.on(Hls.Events.ERROR, (_, error) => {
          if (error.fatal) { hls.destroy(); fail(); }
        });
        hls.loadSource(hlsUrl);
        hls.attachMedia(video);
      }).catch(fail);
    }
    return () => {
      closed = true;
      destroy?.();
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [hlsUrl, attempt]);

  useEffect(() => {
    const video = videoRef.current!;
    const canvas = canvasRef.current!;
    const context = canvas.getContext('2d');
    if (!context) return;
    const draw = () => {
      const { clientWidth, clientHeight, videoWidth, videoHeight } = video;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(clientWidth * dpr);
      canvas.height = Math.round(clientHeight * dpr);
      if (!videoWidth || !videoHeight) return;
      const scale = Math.min(canvas.width / videoWidth, canvas.height / videoHeight);
      const width = videoWidth * scale;
      const height = videoHeight * scale;
      context.translate((canvas.width - width) / 2, (canvas.height - height) / 2);
      const [left, top, right, bottom] = zone.roi;
      const [x1, y1, x2, y2] = zone.line ?? (zone.axis === 'y'
        ? [left, zone.pos, right, zone.pos]
        : [zone.pos, top, zone.pos, bottom]);
      context.lineCap = 'round';
      context.shadowColor = 'rgba(245, 197, 24, .85)';
      context.shadowBlur = 10 * dpr;
      context.beginPath();
      context.moveTo(x1 * width, y1 * height);
      context.lineTo(x2 * width, y2 * height);
      context.lineWidth = 4 * dpr;
      context.strokeStyle = '#f5c518';
      context.stroke();
      context.shadowBlur = 0;
      for (const [x, y] of [[x1, y1], [x2, y2]]) {
        context.beginPath();
        context.arc(x * width, y * height, 4 * dpr, 0, Math.PI * 2);
        context.fillStyle = '#f5c518';
        context.fill();
      }
    };
    const observer = new ResizeObserver(draw);
    observer.observe(video);
    video.addEventListener('resize', draw);
    draw();
    return () => {
      observer.disconnect();
      video.removeEventListener('resize', draw);
    };
  }, [zone]);

  return (
    <>
      <div className="replay live-video-stage">
        <video ref={videoRef} autoPlay muted playsInline aria-label={camera.title}
          onPlaying={() => setState('playing')} onWaiting={() => setState(previous => previous === 'playing' ? 'buffering' : previous)}
          onError={() => setState('error')} />
        <canvas ref={canvasRef} aria-hidden="true" />
        {!bare && <div className="stage-chips">
          <span className={state === 'playing' ? 'chip live' : 'chip'}><i />{state === 'playing' ? t('video.live') : t('video.feed')}</span>
        </div>}
        {state !== 'playing' && (
          <div className="live-video-status" role="status">
            {state === 'loading' ? t('video.connecting') : state === 'error' ? t('video.unavailable') : null}
            {state === 'error' || state === 'paused' ? (
              <button className="chip-btn" type="button" onClick={() => {
                if (state === 'paused') void videoRef.current?.play().catch(() => setState('paused'));
                else { setState('loading'); setAttempt(value => value + 1); }
              }}>{t(state === 'error' ? 'video.retry' : 'video.play')}</button>
            ) : null}
          </div>
        )}
        {!bare && <div className="counter live-video-counter">
          <span>{t('video.currentCount')}</span>
          <strong>{counter?.count ?? '—'}</strong>
        </div>}
      </div>
      {!bare && <div className="live-video-caption">
        <span>{locationLabel(camera.city, camera.country)}</span>
        <a className="text-link" href={camera.sourceUrl} target="_blank" rel="noreferrer">{camera.attribution}</a>
        <span>{t(counter ? 'video.displayCount' : 'video.awaitingCount')}</span>
      </div>}
    </>
  );
}

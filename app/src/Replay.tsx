import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clipUrl, previewUrl, type Clip, type OverlayData } from './media';
import { nowSeconds } from './round';
import { useT } from './prefs';

function nearestFrame(frames: { t: number }[], time: number) {
  let low = 0;
  let high = frames.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (frames[mid].t < time) low = mid + 1;
    else high = mid;
  }
  if (low === 0) return 0;
  if (low === frames.length) return low - 1;
  return time - frames[low - 1].t <= frames[low].t - time ? low - 1 : low;
}

export function Replay({ clip, overlay, startsAt, endsAt, loop, preview, children }: {
  clip: Clip; overlay?: OverlayData; startsAt?: number; endsAt?: number; loop?: boolean;
  /** Before startsAt, loop the clip's pre-window footage (clip.preview) without detections; without it, hold the first frame. */
  preview?: boolean; children?: ReactNode;
}) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const previewSrc = preview ? previewUrl(clip) : undefined;
  const counterRef = useRef<HTMLElement>(null);
  const [error, setError] = useState(false);
  const [width, height] = overlay?.evidence.frameSize ?? [clip.width, clip.height];
  const { axis, pos, line } = (overlay?.evidence.params ?? clip.count) as { axis: 'x' | 'y'; pos: number; line?: [number, number, number, number] };
const segment = line?.join(',');

  useEffect(() => {
    const video = videoRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let frame = 0;
    let lastFrame = -1;
    let lastPreview = false;
    const paint = () => {
      const previewing = Boolean(preview) && startsAt !== undefined && nowSeconds() < startsAt;
      if (startsAt !== undefined && Number.isFinite(video.duration)) {
        const elapsed = nowSeconds() - startsAt;
        const at = Math.min(video.duration, Math.max(0, elapsed));
        const pre = previewRef.current;
        if (previewing) {
          // Betting is open: the counted clip waits on its first frame, never shown early.
          if (!video.paused) video.pause();
          if (video.currentTime > 0.05 && !video.seeking) video.currentTime = 0;
          // Footage from before the counted window loops on top, when the clip has it.
          if (pre) {
            if (pre.style.visibility !== 'visible') pre.style.visibility = 'visible';
            if (pre.paused) void pre.play().catch(() => undefined);
            // Phase-lock the loop to the clock so its last pass ends exactly at bets close:
            // the counted clip then continues from the very next frame.
            const span = pre.duration;
            if (Number.isFinite(span) && span > 0.5 && !pre.seeking) {
              const target = span - ((startsAt - nowSeconds()) % span);
              const drift = Math.abs(pre.currentTime - target);
              if (Math.min(drift, span - drift) > 0.3) pre.currentTime = target % span;
            }
          }
        } else {
          if (pre && pre.style.visibility !== 'hidden') {
            pre.style.visibility = 'hidden';
            pre.pause();
          }
          // Hold the first frame until the start (or restart after the preview), then play in step with the clock.
          if (elapsed < 0 && !video.paused) video.pause();
          if (elapsed >= 0 && video.paused && at < video.duration) void video.play().catch(() => undefined);
          if (Math.abs(video.currentTime - at) > 0.25 && !video.seeking) video.currentTime = at;
          if (endsAt !== undefined && nowSeconds() >= endsAt && at >= video.duration) video.pause();
        }
      }
      const time = video.currentTime;
      const frames = overlay?.evidence.frames ?? [];
      const index = nearestFrame(frames, time);
      if (index !== lastFrame || previewing !== lastPreview) {
        lastFrame = index;
        lastPreview = previewing;
        ctx.clearRect(0, 0, width, height);
        ctx.lineWidth = Math.max(2, width / 400);
        ctx.strokeStyle = '#F5C518';
        ctx.setLineDash([width / 70, width / 140]);
        ctx.beginPath();
        if (line) {
          ctx.moveTo(width * line[0], height * line[1]);
          ctx.lineTo(width * line[2], height * line[3]);
        } else {
          ctx.moveTo(axis === 'x' ? width * pos : 0, axis === 'y' ? height * pos : 0);
          ctx.lineTo(axis === 'x' ? width * pos : width, axis === 'y' ? height * pos : height);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        if (!previewing) frames[index]?.boxes.forEach(([x, y, w, h]) => {
          ctx.strokeStyle = 'rgba(11, 13, 16, .85)';
          ctx.lineWidth = Math.max(3, width / 260);
          ctx.strokeRect(x, y, w, h);
          ctx.strokeStyle = '#f2f4f7';
          ctx.lineWidth = Math.max(1.5, width / 520);
          ctx.strokeRect(x, y, w, h);
        });
      }
      const counter = counterRef.current;
      if (counter && overlay) {
        const count = String(overlay.result.crossings.filter(crossing => crossing.t <= time).length);
        if (counter.textContent !== count) counter.textContent = count;
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [overlay, startsAt, endsAt, preview, axis, pos, segment, width, height]);

  return (
    <div className="replay">
      <div className="replay-picture" style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, ${56.25 * width / height}cqw)` }}>
        <video ref={videoRef} src={clipUrl(clip)} muted playsInline
          onError={() => setError(true)} controls={startsAt === undefined && !loop} autoPlay={startsAt !== undefined || loop} loop={loop}
          aria-label={clip.title} />
        {previewSrc && <video ref={previewRef} src={previewSrc} muted playsInline loop autoPlay preload="auto"
          style={{ visibility: 'hidden' }} aria-hidden="true" />}
        <canvas ref={canvasRef} width={width} height={height} aria-hidden="true" />
      </div>
      <div className="counter" aria-live="polite" aria-atomic="true"><span>{t('live.count')}</span><strong ref={counterRef}>{overlay ? '0' : '—'}</strong></div>
      {children}
      {error && <p className="video-error" role="alert">{t('proof.clipError')}</p>}
    </div>
  );
}

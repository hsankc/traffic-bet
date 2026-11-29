// Deterministic vehicle tracking and line-crossing count.
//
// The oracle runs a detector on sampled frames and publishes the raw boxes
// as an evidence file. The count that settles a round is derived from those
// boxes by `trackAndCount` below — pure, dependency-free code that the web
// app re-runs in the browser, so anyone can check that the published boxes
// really produce the on-chain count. (Whether the boxes match the video is
// checked by eye in the replay; that is what the challenge window is for.)

/** [x, y, width, height, score] in source-video pixels. */
export type Box = [number, number, number, number, number];

export interface EvidenceFrame {
  /** Seconds from the start of the clip. */
  t: number;
  boxes: Box[];
}

export interface CountParams {
  /** Omitted in legacy evidence. Selects velocity-predicted box matching for new DEMO rounds. */
  tracker?: 'v1' | 'iou-v2';
  /** 'y' = horizontal line at y = pos * height; 'x' = vertical line at x = pos * width. */
  axis: 'x' | 'y';
  pos: number;
  /** Max centroid jump between samples, as a fraction of the frame diagonal. */
  maxStep: number;
  /** Samples a track may go undetected before it is dropped. */
  maxMissed: number;
  /** Detections a track needs before its crossing counts (filters flicker). */
  minHits: number;
  /** A crossing this close (seconds) to an earlier one... */
  mergeSecs: number;
  /** ...and this close along the line (fraction of the diagonal) is the same vehicle. */
  mergeDist: number;
  /**
   * Optional counting segment [x1, y1, x2, y2] as fractions of the frame. When
   * set it replaces axis/pos: a vehicle counts when its anchor moves across
   * this segment (an angled line laid across the lanes).
   */
  line?: [number, number, number, number];
  /** Point used for crossing, defaulting to the box centre. Matching uses centres. */
  anchor?: 'center' | 'bottom';
}

export interface Crossing {
  t: number;
  trackId: number;
  x: number;
  y: number;
}

export interface Evidence {
  version: 1;
  clipId: string;
  clipSha256: string;
  detector: string;
  sampleFps: number;
  frameSize: [number, number];
  params: CountParams;
  frames: EvidenceFrame[];
  crossings: Crossing[];
  count: number;
}

export interface CountResult {
  count: number;
  crossings: Crossing[];
  /** Track id of each box, frame by frame (same shape as frames[i].boxes). */
  trackIds: number[][];
}

export const DEFAULT_PARAMS: Omit<CountParams, 'axis' | 'pos'> = {
  maxStep: 0.08,
  maxMissed: 3,
  minHits: 3,
  mergeSecs: 0.6,
  mergeDist: 0.03,
};

interface Track {
  id: number;
  cx: number;
  cy: number;
  anchorY: number;
  missed: number;
  hits: number;
  counted: boolean;
  motion?: { w: number; h: number; vx: number; vy: number };
}

function predictedIou(cx: number, cy: number, w: number, h: number, [x, y, bw, bh]: Box) {
  const iw = Math.max(0, Math.min(cx + w / 2, x + bw) - Math.max(cx - w / 2, x));
  const ih = Math.max(0, Math.min(cy + h / 2, y + bh) - Math.max(cy - h / 2, y));
  const area = iw * ih;
  return area > 0 ? area / (w * h + bw * bh - area) : 0;
}

export function trackAndCount(
  frames: EvidenceFrame[],
  frameSize: [number, number],
  params: CountParams,
): CountResult {
  const [width, height] = frameSize;
  const diagonal = Math.hypot(width, height);
  const maxDist = params.maxStep * diagonal;
  const mergeDist = params.mergeDist * diagonal;
  const anchorOffset = params.anchor === 'bottom' ? 1 : 0.5;
  const v2 = params.tracker === 'iou-v2';
  const segment = params.line
    ? { ax: params.line[0] * width, ay: params.line[1] * height, bx: params.line[2] * width, by: params.line[3] * height }
    : undefined;
  /** Did the move (px,py) → (qx,qy) cross the counting line? */
  const crosses = (px: number, py: number, qx: number, qy: number) => {
    if (!segment) {
      const lineAt = params.axis === 'y' ? params.pos * height : params.pos * width;
      const before = params.axis === 'y' ? py : px;
      const after = params.axis === 'y' ? qy : qx;
      return (before < lineAt && after >= lineAt) || (before >= lineAt && after < lineAt);
    }
    const { ax, ay, bx, by } = segment;
    const side = (x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const s1 = side(px, py);
    const s2 = side(qx, qy);
    if ((s1 < 0 && s2 < 0) || (s1 >= 0 && s2 >= 0)) return false;
    // The move crosses the infinite line; check the crossing lies on the segment.
    const m1 = (qx - px) * (ay - py) - (qy - py) * (ax - px);
    const m2 = (qx - px) * (by - py) - (qy - py) * (bx - px);
    return (m1 < 0) !== (m2 < 0) || m1 === 0 || m2 === 0;
  };
  /** Position along the counting line, used to merge split blobs. */
  const alongOf = (x: number, y: number) => {
    if (!segment) return params.axis === 'y' ? x : y;
    const len = Math.hypot(segment.bx - segment.ax, segment.by - segment.ay) || 1;
    return ((x - segment.ax) * (segment.bx - segment.ax) + (y - segment.ay) * (segment.by - segment.ay)) / len;
  };
  let tracks: Track[] = [];
  let nextId = 1;
  const crossings: Crossing[] = [];
  const trackIds: number[][] = [];

  for (const frame of frames) {
    const centers = frame.boxes.map(([x, y, w, h]) => [x + w / 2, y + h / 2, y + h * anchorOffset] as const);

    // Positive overlap takes priority. Zero-overlap pairs use the nearest eligible centre.
    const pairs: { iou: number; d: number; ti: number; bi: number }[] = [];
    tracks.forEach((track, ti) => {
      const { motion } = track;
      const steps = track.missed + 1;
      const px = motion ? track.cx + motion.vx * steps : track.cx;
      const py = motion ? track.cy + motion.vy * steps : track.cy;
      centers.forEach(([cx, cy], bi) => {
        const iou = motion ? predictedIou(px, py, motion.w, motion.h, frame.boxes[bi]) : 0;
        const d = iou > 0 ? 0 : Math.hypot(cx - px, cy - py);
        if (iou > 0 || d <= maxDist) pairs.push({ iou, d, ti, bi });
      });
    });
    pairs.sort((a, b) => b.iou - a.iou || a.d - b.d || tracks[a.ti].id - tracks[b.ti].id || a.bi - b.bi);

    const boxTrack: number[] = new Array(centers.length).fill(0);
    const trackUsed = new Array(tracks.length).fill(false);
    for (const { ti, bi } of pairs) {
      if (trackUsed[ti] || boxTrack[bi] !== 0) continue;
      trackUsed[ti] = true;
      const track = tracks[ti];
      boxTrack[bi] = track.id;
      const [cx, cy, anchorY] = centers[bi];
      track.hits += 1;
      const crossed = crosses(track.cx, track.anchorY, cx, anchorY);
      if (crossed && !track.counted && track.hits >= params.minHits) {
        track.counted = true;
        // A vehicle split into two blobs crosses twice at nearly the same place and time.
        const along = alongOf(cx, anchorY);
        const duplicate = !v2 && crossings.some(
          (c) => frame.t - c.t <= params.mergeSecs && Math.abs(alongOf(c.x, c.y) - along) <= mergeDist,
        );
        if (!duplicate) crossings.push({ t: frame.t, trackId: track.id, x: cx, y: anchorY });
      }
      if (track.motion) {
        track.motion.vx = (cx - track.cx) / (track.missed + 1);
        track.motion.vy = (cy - track.cy) / (track.missed + 1);
        track.motion.w = frame.boxes[bi][2];
        track.motion.h = frame.boxes[bi][3];
      }
      track.cx = cx;
      track.cy = cy;
      track.anchorY = anchorY;
      track.missed = 0;
    }

    tracks.forEach((track, ti) => {
      if (!trackUsed[ti]) track.missed += 1;
    });
    tracks = tracks.filter((track) => track.missed <= params.maxMissed);

    centers.forEach(([cx, cy, anchorY], bi) => {
      if (boxTrack[bi] === 0) {
        const id = nextId++;
        boxTrack[bi] = id;
        const motion = v2 ? { w: frame.boxes[bi][2], h: frame.boxes[bi][3], vx: 0, vy: 0 } : undefined;
        tracks.push({ id, cx, cy, anchorY, missed: 0, hits: 1, counted: false, motion });
      }
    });
    trackIds.push(boxTrack);
  }

  return { count: crossings.length, crossings, trackIds };
}

/** Re-derives the count from an evidence file's boxes. */
export function recount(evidence: Evidence): CountResult {
  return trackAndCount(evidence.frames, evidence.frameSize, evidence.params);
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToHex(bytes: ArrayLike<number>): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

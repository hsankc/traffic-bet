// Night-time vehicle detection for the live show (lead-owned).
// YOLOX finds almost nothing in dark, low-resolution traffic frames (only headlight glare). When the
// region of interest is dark, moving objects are found by background subtraction instead: a running-
// average background per camera, |frame - background| above a threshold, dilation, connected
// components with area limits. Boxes are in source pixels, score 1, like every other detector.
import type { Box } from '@traffic-bet/client';
import { pixelRoi, type Frame, type Roi } from './frames.ts';

/** Mean ROI luminance (0-255) below which a frame counts as night. */
export const NIGHT_LUMA = Number(process.env.NIGHT_LUMA ?? 65);

const THRESHOLD = Number(process.env.NIGHT_THRESHOLD ?? 22); // |frame - background| on the 0-255 gray scale
const LEARN_RATE = 0.05;
const MIN_AREA = Number(process.env.NIGHT_MIN_AREA ?? 0.0012); // of the ROI area
const MAX_AREA = 0.2;
const GLOBAL_CHANGE = 0.35; // share of changed pixels that means "lighting changed", not vehicles

function gray(frame: Frame, roi: ReturnType<typeof pixelRoi>): Float32Array {
  const out = new Float32Array(roi.width * roi.height);
  for (let y = 0; y < roi.height; y++) {
    for (let x = 0; x < roi.width; x++) {
      const i = ((roi.y + y) * frame.width + roi.x + x) * 3;
      out[y * roi.width + x] = 0.299 * frame.data[i] + 0.587 * frame.data[i + 1] + 0.114 * frame.data[i + 2];
    }
  }
  return out;
}

export function meanLuminance(frame: Frame, fractions: Roi): number {
  const roi = pixelRoi(frame, fractions);
  let total = 0;
  let n = 0;
  for (let y = 0; y < roi.height; y += 3) {
    for (let x = 0; x < roi.width; x += 3) {
      const i = ((roi.y + y) * frame.width + roi.x + x) * 3;
      total += 0.299 * frame.data[i] + 0.587 * frame.data[i + 1] + 0.114 * frame.data[i + 2];
      n++;
    }
  }
  return n ? total / n : 255;
}

export class NightDetector {
  private background: Float32Array | undefined;
  private key = '';

  private prepare(frame: Frame, fractions: Roi) {
    const roi = pixelRoi(frame, fractions);
    const key = `${frame.width}x${frame.height}:${roi.x},${roi.y},${roi.width},${roi.height}`;
    const now = gray(frame, roi);
    if (key !== this.key || !this.background) {
      this.key = key;
      this.background = now.slice();
    }
    return { roi, now, background: this.background };
  }

  /** Keeps the background current without producing boxes (used while frames are only being watched). */
  learn(frame: Frame, fractions: Roi) {
    const { now, background } = this.prepare(frame, fractions);
    for (let i = 0; i < now.length; i++) background[i] += (now[i] - background[i]) * LEARN_RATE;
  }

  detect(frame: Frame, fractions: Roi): Box[] {
    const { roi, now, background } = this.prepare(frame, fractions);
    const { width, height } = roi;
    const mask = new Uint8Array(width * height);
    let changed = 0;
    for (let i = 0; i < now.length; i++) {
      if (Math.abs(now[i] - background[i]) > THRESHOLD) { mask[i] = 1; changed++; }
      background[i] += (now[i] - background[i]) * LEARN_RATE;
    }
    if (changed > now.length * GLOBAL_CHANGE) {
      background.set(now);
      return [];
    }
    // Dilate by one pixel so a vehicle's lights and body join into one blob.
    const dilated = new Uint8Array(mask.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!mask[y * width + x]) continue;
        for (let yy = Math.max(0, y - 1); yy <= Math.min(height - 1, y + 1); yy++) {
          dilated.fill(1, yy * width + Math.max(0, x - 1), yy * width + Math.min(width, x + 2));
        }
      }
    }
    const boxes: Box[] = [];
    const queue = new Int32Array(dilated.length);
    const area = width * height;
    for (let start = 0; start < dilated.length; start++) {
      if (!dilated[start]) continue;
      let size = 0;
      dilated[start] = 0;
      queue[size++] = start;
      let left = width, top = height, right = 0, bottom = 0;
      for (let head = 0; head < size; head++) {
        const index = queue[head];
        const x = index % width;
        const y = (index - x) / width;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        const push = (j: number) => { if (dilated[j]) { dilated[j] = 0; queue[size++] = j; } };
        if (x > 0) push(index - 1);
        if (x + 1 < width) push(index + 1);
        if (y > 0) push(index - width);
        if (y + 1 < height) push(index + width);
      }
      if (size < area * MIN_AREA || size > area * MAX_AREA) continue;
      boxes.push([roi.x + left, roi.y + top, right - left + 1, bottom - top + 1, 1]);
    }
    return boxes;
  }
}

/** Dark outside, by the camera's local clock (sunrise about 06:45 and sunset about 17:15 in late November). */
export function isLocalNight(timeZone: string, at = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const hours = Number(parts.find(p => p.type === 'hour')?.value) + Number(parts.find(p => p.type === 'minute')?.value) / 60;
  return hours < 6.75 || hours >= 17.25;
}

/** Sun below the horizon at this place and time (NOAA approximation, ±a few minutes): no fixed clock per country. */
export function isDarkAt(lat: number, lon: number, at = new Date()): boolean {
  const rad = Math.PI / 180;
  const day = (at.getTime() - Date.UTC(at.getUTCFullYear(), 0, 0)) / 86_400_000;
  const g = (2 * Math.PI / 365) * (day - 1 + (at.getUTCHours() - 12) / 24);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const minutes = at.getUTCHours() * 60 + at.getUTCMinutes() + at.getUTCSeconds() / 60;
  const hourAngle = ((minutes + eqTime + 4 * lon) / 4 - 180) * rad;
  const cosZenith = Math.sin(lat * rad) * Math.sin(decl) + Math.cos(lat * rad) * Math.cos(decl) * Math.cos(hourAngle);
  const elevation = 90 - Math.acos(Math.min(1, Math.max(-1, cosZenith))) / rad;
  return elevation < 2; // dusk and dawn count as dark: cameras switch to night exposure there
}

import type { Box, EvidenceFrame } from '@traffic-bet/client';
import { pixelRoi, type Frame, type Roi } from './frames.ts';

function grayscale(frame: Frame, roi: ReturnType<typeof pixelRoi>, factor: number) {
  const width = Math.ceil(roi.width / factor);
  const height = Math.ceil(roi.height / factor);
  const gray = new Float64Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const left = x * factor;
      const top = y * factor;
      const right = Math.min(left + factor, roi.width);
      const bottom = Math.min(top + factor, roi.height);
      let total = 0;
      for (let sy = top; sy < bottom; sy++) {
        for (let sx = left; sx < right; sx++) {
          const i = ((roi.y + sy) * frame.width + roi.x + sx) * 3;
          total += 0.299 * frame.data[i] + 0.587 * frame.data[i + 1] + 0.114 * frame.data[i + 2];
        }
      }
      gray[y * width + x] = total / ((right - left) * (bottom - top));
    }
  }
  return gray;
}

function dilate(mask: Uint8Array, width: number, height: number) {
  const dilated = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      for (let row = Math.max(0, y - 1); row <= Math.min(y + 1, height - 1); row++) {
        dilated.fill(1, row * width + Math.max(0, x - 1), row * width + Math.min(x + 2, width));
      }
    }
  }
  return dilated;
}

function components(
  mask: Uint8Array,
  width: number,
  height: number,
  roi: ReturnType<typeof pixelRoi>,
  factor: number,
): Box[] {
  const boxes: Box[] = [];
  const queue = new Int32Array(mask.length);
  const roiArea = roi.width * roi.height;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue;

    let size = 0;
    function enqueue(index: number) {
      if (!mask[index]) return;
      mask[index] = 0;
      queue[size++] = index;
    }

    let left = width;
    let top = height;
    let right = 0;
    let bottom = 0;
    let area = 0;
    enqueue(start);
    for (let head = 0; head < size; head++) {
      const index = queue[head];
      const x = index % width;
      const y = Math.floor(index / width);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      area += Math.min(factor, roi.width - x * factor) * Math.min(factor, roi.height - y * factor);
      if (x > 0) enqueue(index - 1);
      if (x + 1 < width) enqueue(index + 1);
      if (y > 0) enqueue(index - width);
      if (y + 1 < height) enqueue(index + width);
    }

    if (area < roiArea * 0.003 || area > roiArea * 0.05) continue;
    boxes.push([
      roi.x + left * factor,
      roi.y + top * factor,
      Math.min((right + 1) * factor, roi.width) - left * factor,
      Math.min((bottom + 1) * factor, roi.height) - top * factor,
      1,
    ]);
  }
  return boxes;
}

export function detectMotion(frames: Frame[], fractions: Roi): EvidenceFrame[] {
  if (frames.length === 0) return [];
  const roi = pixelRoi(frames[0], fractions);
  const factor = Math.ceil(roi.width / 320);
  const width = Math.ceil(roi.width / factor);
  const height = Math.ceil(roi.height / factor);
  const background = grayscale(frames[0], roi, factor);
  const mask = new Uint8Array(background.length);

  return frames.map((frame, index) => {
    if (index === 0) return { t: frame.t, boxes: [] };
    const gray = grayscale(frame, roi, factor);
    for (let i = 0; i < gray.length; i++) {
      mask[i] = Math.abs(gray[i] - background[i]) > 35 ? 1 : 0;
      background[i] = background[i] * 0.9 + gray[i] * 0.1;
    }
    const boxes = index < 3 ? [] : components(dilate(mask, width, height), width, height, roi, factor);
    return { t: frame.t, boxes };
  });
}

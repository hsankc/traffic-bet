// YOLOX-S vehicle detection for the DEMO clips.
import { fileURLToPath } from 'node:url';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import type { Box, EvidenceFrame } from '@traffic-bet/client';
import { pixelRoi, type Frame, type Roi } from './frames.ts';

// YOLOX_MODEL=s (default, 640 input) | tiny | nano (416 input, 3-5x faster on CPU). All Apache-2.0 Megvii releases.
export const yoloxModel = (['s', 'tiny', 'nano'] as const).find((m) => m === process.env.YOLOX_MODEL) ?? 's';
export const yoloxDetectorName = `yolox_${yoloxModel} (onnxruntime-node)`;
export type YoloxModel = typeof yoloxModel;
const rowSize = 85;
export const defaultYoloxMinScore = Number(process.env.YOLOX_MIN_SCORE ?? 0.3);
export const defaultNmsIou = Number(process.env.YOLOX_NMS_IOU ?? 0.45);
export const vehicleClasses = [2, 3, 5, 7]; // car, motorcycle, bus, truck

type PixelRect = ReturnType<typeof pixelRoi>;

interface DetectOptions {
  upscale?: number;
  minScore?: number;
  classes?: readonly number[];
  minScoreMoto?: number;
  nmsIou?: number;
}

type Candidate = { box: Box; classId: number };

function makeGrid(tileSize: number) {
  const grid: { x: number; y: number; stride: number }[] = [];
  for (const stride of [8, 16, 32]) {
    const side = tileSize / stride;
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) grid.push({ x, y, stride });
    }
  }
  return grid;
}

function tileOrigins(length: number, tileSize: number): number[] {
  const tileStep = Math.floor(tileSize * 0.8);
  const last = Math.max(0, length - tileSize);
  const origins = [0];
  // Anchor the last tile to the ROI edge so overlap is at least 20%.
  while (origins[origins.length - 1] < last) {
    origins.push(Math.min(origins[origins.length - 1] + tileStep, last));
  }
  return origins;
}

function preprocess(frame: Frame, tile: PixelRect, input: Float32Array, tileSize: number): number {
  const planeSize = tileSize * tileSize;
  const longestSide = Math.max(tile.width, tile.height);
  const width = Math.max(1, Math.floor(tile.width * tileSize / longestSide));
  const height = Math.max(1, Math.floor(tile.height * tileSize / longestSide));
  // YOLOX places the resized image at the top left and pads the right and bottom.
  input.fill(114);
  for (let y = 0; y < height; y++) {
    const sy = Math.max(0, (y + 0.5) * tile.height / height - 0.5);
    const y0 = Math.floor(sy);
    const y1 = Math.min(y0 + 1, tile.height - 1);
    const dy = sy - y0;
    const top = ((tile.y + y0) * frame.width + tile.x) * 3;
    const bottom = ((tile.y + y1) * frame.width + tile.x) * 3;
    for (let x = 0; x < width; x++) {
      const sx = Math.max(0, (x + 0.5) * tile.width / width - 0.5);
      const x0 = Math.floor(sx);
      const x1 = Math.min(x0 + 1, tile.width - 1);
      const dx = sx - x0;
      const dst = y * tileSize + x;
      for (let channel = 0; channel < 3; channel++) {
        const left = x0 * 3 + channel;
        const right = x1 * 3 + channel;
        const a = frame.data[top + left] * (1 - dx) + frame.data[top + right] * dx;
        const b = frame.data[bottom + left] * (1 - dx) + frame.data[bottom + right] * dx;
        input[(2 - channel) * planeSize + dst] = Math.round(a * (1 - dy) + b * dy);
      }
    }
  }
  return tileSize / longestSide;
}

function decode(output: Float32Array, grid: ReturnType<typeof makeGrid>, tile: PixelRect, scale: number,
  boxes: Candidate[], { classes = vehicleClasses, minScore = defaultYoloxMinScore, minScoreMoto = minScore }: DetectOptions) {
  for (let i = 0; i < grid.length; i++) {
    const offset = i * rowSize;
    let classId = classes[0];
    for (const id of classes) {
      if (output[offset + 5 + id] > output[offset + 5 + classId]) classId = id;
    }
    const score = output[offset + 4] * output[offset + 5 + classId];
    if (score < (classId === 3 ? minScoreMoto : minScore)) continue;

    const { x, y, stride } = grid[i];
    const cx = tile.x + (output[offset] + x) * stride / scale;
    const cy = tile.y + (output[offset + 1] + y) * stride / scale;
    const w = Math.exp(output[offset + 2]) * stride / scale;
    const h = Math.exp(output[offset + 3]) * stride / scale;
    boxes.push({ classId, box: [cx - w / 2, cy - h / 2, w, h, score] });
  }
}

function upscaleCrop(frame: Frame, roi: PixelRect, factor: number): Frame {
  const width = Math.round(roi.width * factor);
  const height = Math.round(roi.height * factor);
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const sy = Math.max(0, (y + 0.5) * roi.height / height - 0.5);
    const y0 = Math.floor(sy);
    const dy = sy - y0;
    const top = ((roi.y + y0) * frame.width + roi.x) * 3;
    const bottom = ((roi.y + Math.min(y0 + 1, roi.height - 1)) * frame.width + roi.x) * 3;
    for (let x = 0; x < width; x++) {
      const sx = Math.max(0, (x + 0.5) * roi.width / width - 0.5);
      const x0 = Math.floor(sx);
      const dx = sx - x0;
      const left = x0 * 3;
      const right = Math.min(x0 + 1, roi.width - 1) * 3;
      const dst = (y * width + x) * 3;
      for (let channel = 0; channel < 3; channel++) {
        const a = frame.data[top + left + channel] * (1 - dx) + frame.data[top + right + channel] * dx;
        const b = frame.data[bottom + left + channel] * (1 - dx) + frame.data[bottom + right + channel] * dx;
        data[dst + channel] = Math.round(a * (1 - dy) + b * dy);
      }
    }
  }
  return { t: frame.t, width, height, data };
}

function intersectionOverUnion([ax, ay, aw, ah]: Box, [bx, by, bw, bh]: Box): number {
  const width = Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx));
  const height = Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
  const intersection = width * height;
  return intersection / (aw * ah + bw * bh - intersection);
}

function suppressOverlaps(sorted: Candidate[], threshold: number): Box[] {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error('NMS IoU must be between 0 and 1');
  const kept: Candidate[] = [];
  for (const candidate of sorted) {
    if (!kept.some(other => candidate.classId === other.classId &&
        intersectionOverUnion(candidate.box, other.box) > threshold)) kept.push(candidate);
  }
  return kept.map(candidate => candidate.box);
}

/** Reuses the model and input tensor across frames. Call detect serially per session. */
const envThreads = process.env.YOLOX_THREADS ? Number(process.env.YOLOX_THREADS) : undefined;

export async function createYoloxDetector(intraOpNumThreads: number | undefined = envThreads, model: YoloxModel = yoloxModel) {
  const modelPath = fileURLToPath(new URL(`../models/yolox_${model}.onnx`, import.meta.url));
  const tileSize = model === 's' ? 640 : 416;
  const grid = makeGrid(tileSize);
  const pixels = new Float32Array(3 * tileSize * tileSize);
  const images = new Tensor('float32', pixels, [1, 3, tileSize, tileSize]);
  const session = await InferenceSession.create(modelPath, {
    intraOpNumThreads, interOpNumThreads: 1, graphOptimizationLevel: 'all',
  });
  async function prepare(frame: Frame, fractions: Roi, options: DetectOptions = {}) {
    const { upscale = 1 } = options;
    const { t } = frame;
    const roi = pixelRoi(frame, fractions);
    const source = upscale === 1 ? frame : upscaleCrop(frame, roi, upscale);
    const area = upscale === 1 ? roi : { x: 0, y: 0, width: source.width, height: source.height };
    const tiles = tileOrigins(area.height, tileSize).flatMap((y) => tileOrigins(area.width, tileSize).map((x) => ({
      x: area.x + x,
      y: area.y + y,
      width: Math.min(tileSize, area.width),
      height: Math.min(tileSize, area.height),
    })));
    const candidates: Candidate[] = [];
    for (const tile of tiles) {
      const scale = preprocess(source, tile, pixels, tileSize);
      const { output } = await session.run({ images });
      if (!(output.data instanceof Float32Array) || output.dims.length !== 3 ||
          output.dims[0] !== 1 || output.dims[1] !== grid.length || output.dims[2] !== rowSize) {
        throw new Error(`Expected YOLOX-${model} float32 output with shape [1, ${grid.length}, 85]`);
      }
      decode(output.data, grid, tile, scale, candidates, options);
    }
    candidates.sort((a, b) => b.box[4] - a.box[4]);
    // Apply several NMS thresholds to exactly the same inference in the offline eval.
    return (threshold = defaultNmsIou): EvidenceFrame => {
      const boxes = suppressOverlaps(candidates, threshold).filter(([x, y, w, h]) => {
        const cx = x + w / 2;
        const cy = y + h / 2;
        return cx >= area.x && cx < area.x + area.width && cy >= area.y && cy < area.y + area.height;
      });
      const scaleX = roi.width / area.width;
      const scaleY = roi.height / area.height;
      return { t, boxes: upscale === 1 ? boxes : boxes.map(([x, y, w, h, score]) => [
        roi.x + x * scaleX, roi.y + y * scaleY, w * scaleX, h * scaleY, score,
      ]) };
    };
  }
  return {
    prepare,
    async detect(frame: Frame, fractions: Roi, options: DetectOptions = {}): Promise<EvidenceFrame> {
      return (await prepare(frame, fractions, options))(options.nmsIou);
    },
    release: () => session.release(),
  };
}

export async function detectYolox(frames: Frame[], fractions: Roi, options?: DetectOptions): Promise<EvidenceFrame[]> {
  if (frames.length === 0) return [];
  const detector = await createYoloxDetector();
  try {
    const detections: EvidenceFrame[] = [];
    for (const frame of frames) detections.push(await detector.detect(frame, fractions, options));
    return detections;
  } finally {
    await detector.release();
  }
}

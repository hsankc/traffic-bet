// YOLOX counting and evidence for DEMO clips.
import { readFile } from 'node:fs/promises';
import { DEFAULT_PARAMS, sha256Hex, trackAndCount, type Box, type Evidence } from '@traffic-bet/client';
import { detectYolox, yoloxDetectorName } from './detect-yolox.ts';
import { readFrames, type Roi } from './frames.ts';

export interface CountJob {
  clipId: string;
  file: string;
  width: number;
  height: number;
  count: { axis: 'x' | 'y'; pos: number; roi: Roi };
  extra?: Record<string, unknown>;
}

export async function countClip(job: CountJob): Promise<{
  evidence: Evidence; bytes: Uint8Array; evidenceSha256: string; clipSha256: string;
}> {
  const { clipId, file, width, height, count: { axis, pos, roi }, extra } = job;
  const sampleFps = 10;
  const clipSha256 = await sha256Hex(await readFile(file));
  const decoded = await readFrames(file, width, height, sampleFps);
  const detections = await detectYolox(decoded, roi);
  const frames = detections.map(({ t, boxes }) => ({
    t: Math.round(t * 1000) / 1000,
    boxes: boxes.map((box) => box.map((value) => Math.round(value * 10) / 10) as Box),
  }));
  const frameSize: Evidence['frameSize'] = [width, height];
  const params = { ...DEFAULT_PARAMS, axis, pos };
  const { crossings, count } = trackAndCount(frames, frameSize, params);
  const evidence: Evidence = {
    version: 1, clipId, clipSha256, detector: yoloxDetectorName, sampleFps, frameSize, params, frames, crossings, count,
    ...extra,
  };
  const bytes = Buffer.from(JSON.stringify(evidence), 'utf8');
  return { evidence, bytes, evidenceSha256: await sha256Hex(bytes), clipSha256 };
}

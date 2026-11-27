// DEMO vehicle counting CLI for the clips bundled with the app.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULT_PARAMS, sha256Hex, trackAndCount } from '@traffic-bet/client';
import type { Box, CountParams, Evidence } from '@traffic-bet/client';
import { detectMotion } from './detect-motion.ts';
import { readFrames, type Roi } from './frames.ts';

interface ClipConfig {
  id: string;
  file: string;
  width: number;
  height: number;
  count: Pick<CountParams, 'axis' | 'pos'> & { roi: Roi };
}

const clipsDir = new URL('../../app/public/clips/', import.meta.url);
const evidenceDir = new URL('../../app/public/evidence/', import.meta.url);
const sampleFps = 10;

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { detector: { type: 'string', default: 'yolox' }, verbose: { type: 'boolean' } },
  });
  const [clipId] = positionals;
  const { detector, verbose } = values;
  if (positionals.length !== 1 || (detector !== 'yolox' && detector !== 'motion' && detector !== 'coco')) {
    throw new Error('Usage: npm -w oracle run count -- <clipId> [--detector yolox|coco|motion] [--verbose]');
  }

  const clips = JSON.parse(await readFile(new URL('clips.json', clipsDir), 'utf8')) as ClipConfig[];
  const clip = clips.find(({ id }) => id === clipId);
  if (!clip) throw new Error(`Unknown clip "${clipId}". Available clips: ${clips.map(({ id }) => id).join(', ')}`);

  const clipFile = new URL(clip.file, clipsDir);
  const clipSha256 = await sha256Hex(await readFile(clipFile));
  const decoded = await readFrames(fileURLToPath(clipFile), clip.width, clip.height, sampleFps);
  const { axis, pos, roi } = clip.count;
  let detections: Evidence['frames'];
  let detectorName: string = detector;
  switch (detector) {
    case 'yolox': {
      const { detectYolox, yoloxDetectorName } = await import('./detect-yolox.ts');
      detections = await detectYolox(decoded, roi);
      detectorName = yoloxDetectorName;
      break;
    }
    case 'motion':
      detections = detectMotion(decoded, roi);
      break;
    case 'coco':
      detections = await (await import('./detect-coco.ts')).detectCoco(decoded, roi);
      break;
  }
  const frames = detections.map(({ t, boxes }) => ({
    t: Math.round(t * 1000) / 1000,
    boxes: boxes.map((box) => box.map((value) => Math.round(value * 10) / 10) as Box),
  }));
  if (verbose) {
    for (const { t, boxes } of frames) {
      if (boxes.length > 0) console.log(`t=${t.toFixed(3)}s boxes=${boxes.length}`);
    }
  }

  const frameSize: Evidence['frameSize'] = [clip.width, clip.height];
  const params = { ...DEFAULT_PARAMS, axis, pos };
  const { crossings, count } = trackAndCount(frames, frameSize, params);
  const evidence: Evidence = {
    version: 1, clipId, clipSha256, detector: detectorName, sampleFps, frameSize, params, frames, crossings, count,
  };
  const bytes = Buffer.from(JSON.stringify(evidence), 'utf8');
  const evidenceSha256 = await sha256Hex(bytes);
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(new URL(`${clipId}.json`, evidenceDir), bytes);
  console.log(`DEMO ${clipId} count=${count} clip sha256=${clipSha256} evidence sha256=${evidenceSha256}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

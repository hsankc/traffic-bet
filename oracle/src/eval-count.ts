// Offline evaluation of DEMO vehicle counts on recorded clips.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { basename, matchesGlob, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULT_PARAMS, trackAndCount, type Box, type CountParams, type EvidenceFrame } from '../../client/src/counting.ts';
import { createYoloxDetector, defaultYoloxMinScore } from './detect-yolox.ts';
import type { Roi } from './frames.ts';
import { VIDEO_FPS, videoFrames } from './live-video-frames.ts';

type Zone = Pick<CountParams, 'axis' | 'pos' | 'line'> & { roi: Roi };
type Settings = {
  fps: number;
  upscale: number;
  minScore: number;
  anchor: NonNullable<CountParams['anchor']>;
  maxStep: number;
  maxMissed: number;
  minHits: number;
};
type Clip = { id: string; path: string; zone: Zone; truth?: number };
type Result = { count: number; truth?: number; frames: number; mean: number; realtime: boolean };

const evalDir = fileURLToPath(new URL('../../eval/', import.meta.url));
const duration = 30;
const headroom = 0.2;
const threads = 4; // Same ONNX Runtime thread count as live-video.ts.
const cli = parseArgs({
  options: {
    fps: { type: 'string' },
    upscale: { type: 'string' },
    'min-score': { type: 'string' },
    anchor: { type: 'string' },
    'max-step': { type: 'string' },
    'max-missed': { type: 'string' },
    'min-hits': { type: 'string' },
    clip: { type: 'string', default: '*.ts' },
    sweep: { type: 'boolean' },
    help: { type: 'boolean' },
  },
}).values;

function numeric(name: 'fps' | 'upscale' | 'min-score' | 'max-step' | 'max-missed' | 'min-hits',
  fallback: number, min: number, max = Infinity, integer = false): number {
  const raw = cli[name];
  const value = raw === undefined ? fallback : Number(raw);
  if (raw?.trim() === '' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new Error('--' + name + ' must be ' + (integer ? 'an integer' : 'a number') + ' between ' + min + ' and ' + max);
  }
  return value;
}

async function readTruth(): Promise<Record<string, number>> {
  const json = await readFile(resolve(evalDir, 'truth.json'), 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return '{}';
    throw error;
  });
  const truth = JSON.parse(json.replace(/^\uFEFF/, ''));
  if (!truth || typeof truth !== 'object' || Array.isArray(truth) ||
      !Object.values(truth).every(value => Number.isSafeInteger(value) && Number(value) >= 0)) {
    throw new Error('eval/truth.json must map clip IDs to nonnegative integer counts');
  }
  return truth;
}

async function findClips(): Promise<Clip[]> {
  const catalog = JSON.parse(await readFile(new URL('../../collab/streams.json', import.meta.url), 'utf8')) as
    { id: string; zone: Zone }[];
  const zones = new Map(catalog.map(({ id, zone }) => [id, zone]));
  const truth = await readTruth();
  const clipDir = resolve(evalDir, 'clips');
  const glob = cli.clip.replaceAll('\\', '/');
  const names = (await readdir(clipDir, { withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith('.ts'))
    .map(entry => entry.name)
    .sort();
  const clips = names.flatMap(name => {
    const path = resolve(clipDir, name);
    if (![name, 'clips/' + name, 'eval/clips/' + name, path.replaceAll('\\', '/')].some(
      candidate => matchesGlob(candidate, glob),
    )) return [];
    const id = basename(name, '.ts');
    const camera = /^(.*)-\d+$/.exec(id)?.[1];
    const zone = camera && zones.get(camera);
    if (!zone) throw new Error('No camera zone for ' + name + ' in collab/streams.json');
    return [{ id, zone, path, truth: Object.hasOwn(truth, id) ? truth[id] : undefined }];
  });
  if (!clips.length) throw new Error('No clips in eval/clips match ' + cli.clip);
  return clips;
}

// Mirrors detectRoi in live-video.ts. The zone ROI is the fallback for axis-based cameras.
function detectRoi({ line, roi }: Zone): Roi {
  if (!line) return roi;
  const clamp = (value: number, min = 0) => Math.min(1, Math.max(min, value));
  const [x1, y1, x2, y2] = line;
  return [
    clamp(Math.min(x1, x2) - 0.25), clamp(Math.min(y1, y2) - 0.25, 0.2),
    clamp(Math.max(x1, x2) + 0.25), clamp(Math.max(y1, y2) + 0.25),
  ];
}

async function evaluateClip(
  detector: Awaited<ReturnType<typeof createYoloxDetector>>, clip: Clip, settings: Settings[],
): Promise<Result[]> {
  const { fps, upscale } = settings[0];
  const roi = detectRoi(clip.zone);
  const minScore = Math.min(...settings.map(setting => setting.minScore));
  let commonMs = 0;
  let frameSize: [number, number] | undefined;
  const detections: EvidenceFrame[] = [];
  const frames = videoFrames(clip.path, false, duration, { fps, loop: false });
  try {
    // Decoder startup is a one-off cost. The live camera is warmed before counting.
    let sample = await frames.next();
    while (!sample.done) {
      const frame = sample.value;
      frameSize ??= [frame.width, frame.height];
      if (frameSize[0] !== frame.width || frameSize[1] !== frame.height) {
        throw new Error('Frame dimensions changed in ' + clip.id);
      }
      const start = performance.now();
      detections.push(await detector.detect(frame, roi, { minScore, upscale }));
      sample = await frames.next();
      commonMs += performance.now() - start;
    }
  } finally {
    await frames.return(undefined);
  }
  if (!frameSize || detections.length !== duration * fps) {
    throw new Error(clip.id + ' yielded ' + detections.length + ' frames, expected ' + duration * fps);
  }

  const size = frameSize;
  return settings.map(setting => {
    const { anchor, maxStep, maxMissed, minHits } = setting;
    const { axis, pos, line } = clip.zone;
    const params = { ...DEFAULT_PARAMS, axis, pos, line, anchor, maxStep, maxMissed, minHits };
    const evidence: EvidenceFrame[] = [];
    let count = 0;
    const start = performance.now();
    for (const { t, boxes } of detections) {
      // Greedy NMS processes high scores first, so later low scores cannot change the higher-score boxes.
      const rounded = boxes.filter(box => box[4] >= setting.minScore)
        .map(box => box.map(value => Math.round(value * 10) / 10) as Box);
      evidence.push({ t: Math.round(t * 1000) / 1000, boxes: rounded });
      // The live feed runs a recount on the growing evidence window at each sample.
      count = trackAndCount(evidence, size, params).count;
    }
    const mean = (commonMs + performance.now() - start) / evidence.length;
    return { count, truth: clip.truth, frames: evidence.length, mean, realtime: mean <= 1000 / fps };
  });
}

function settingLabel(s: Settings): string {
  return 'fps=' + s.fps + ' upscale=' + s.upscale + ' min-score=' + s.minScore + ' anchor=' + s.anchor +
    ' max-step=' + s.maxStep.toFixed(4) + ' max-missed=' + s.maxMissed + ' min-hits=' + s.minHits;
}

async function report(clips: Clip[], runs: { settings: Settings; results: Result[] }[]) {
  const labeled = clips.filter(clip => clip.truth !== undefined).length;
  const rows = runs.map(({ settings, results }) => {
    const budget = 1000 / settings.fps;
    const total = results.reduce((sum, result) => sum + result.count, 0);
    const error = results.reduce((sum, { count, truth }) => sum + (truth === undefined ? 0 : Math.abs(count - truth)), 0);
    const mean = results.reduce((sum, r) => sum + r.mean * r.frames, 0) /
      results.reduce((sum, r) => sum + r.frames, 0);
    const worst = Math.max(...results.map(r => r.mean));
    return { settings, total, mae: labeled ? error / labeled : undefined, mean, worst,
      realtime: worst <= budget, margin: 1 - worst / budget };
  }).sort((a, b) => (labeled ? a.mae! - b.mae! : b.total - a.total) || b.margin - a.margin);
  const best = rows.find(row => row.margin >= headroom);
  const recommendation = best
    ? (labeled ? '**Recommended** ' : '**Provisional setting** ') + settingLabel(best.settings) +
      '. The slowest clip averaged ' + best.worst.toFixed(1) + ' ms/frame, leaving ' + (best.margin * 100).toFixed(0) + '% headroom.'
    : '**Recommendation** No setting cleared the 20% headroom threshold on every clip.';
  const lines = [
    '# DEMO vehicle counting sweep',
    '',
    'CPU ' + (cpus()[0]?.model ?? 'unknown') + ' with four ONNX Runtime threads.',
    'Clips (' + labeled + '/' + clips.length + ' labeled) ' + clips.map(clip => '`' + clip.id + '`').join(', ') + '.',
    '',
    recommendation,
    labeled
      ? 'Ranked by mean absolute error on labeled clips. Total count includes every clip.'
      : 'Ranked by descending total count. Without human counts, the ranking cannot establish accuracy.',
    'Ties favor greater headroom. Real-time requires each clip mean to fit the frame interval. The recommendation reserves 20% of that interval.',
    '',
    'Timing includes file frame delivery, shared YOLOX inference at the lowest score threshold, and the per-sample recount. Decoder and model startup are excluded. Higher score settings therefore share the inference budget of the lowest score.',
    'This sweep measures the YOLOX path. Crossing timestamps from a human, HLS buffering, night detection and browser delivery are outside these measurements.',
    '',
    '| FPS | Upscale | Min score | Anchor | Max step | Max missed | Min hits | Total count | MAE | Mean ms/frame | Slowest clip ms/frame | Real-time |',
    '| ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |',
    ...rows.map(({ settings: s, total, mae, mean, worst, realtime }) =>
      [s.fps, s.upscale, s.minScore, s.anchor, s.maxStep.toFixed(4), s.maxMissed, s.minHits, total,
        mae?.toFixed(2) ?? '—', mean.toFixed(1), worst.toFixed(1), realtime ? 'yes' : 'no'].join(' | ')).map(row => '| ' + row + ' |'),
    '',
  ];
  await writeFile(resolve(evalDir, 'report.md'), lines.join('\n'), 'utf8');
  console.log('\n' + recommendation.replaceAll('**', '') + '\nWrote eval/report.md');
}

async function main() {
  if (cli.help) {
    console.log('npm -w oracle run eval:count -- [--sweep] [--clip <glob>] [--fps <n>] [--upscale <n>]\n' +
      '  [--min-score <0-1>] [--anchor center|bottom] [--max-step <n>] [--max-missed <n>] [--min-hits <n>]\n' +
      'Sweep varies fps, upscale, min-score and anchor, and scales max-step from its 3 fps value.');
    return;
  }
  const anchor = cli.anchor ?? 'center';
  if (anchor !== 'center' && anchor !== 'bottom') throw new Error('--anchor must be center or bottom');
  if (cli.sweep && (cli.fps !== undefined || cli.upscale !== undefined || cli['min-score'] !== undefined ||
      cli.anchor !== undefined)) {
    throw new Error('--sweep sets fps, upscale, min-score and anchor. Omit those flags.');
  }
  const fps = numeric('fps', VIDEO_FPS, 1, 60, true);
  const upscale = numeric('upscale', 1, 1, 8);
  const minScore = numeric('min-score', defaultYoloxMinScore, 0, 1);
  const maxStep = numeric('max-step', 0.25, 0);
  const maxMissed = numeric('max-missed', 4, 0, Infinity, true);
  const minHits = numeric('min-hits', 1, 1, Infinity, true);
  const anchors: Settings['anchor'][] = cli.sweep ? ['center', 'bottom'] : [anchor];
  const batches = (cli.sweep ? [3, 6, 10] : [fps]).flatMap(rate =>
    (cli.sweep ? [1, 2] : [upscale]).map(factor =>
      (cli.sweep ? [0.25, 0.35, 0.45] : [minScore]).flatMap(score => anchors.map(anchor => ({
        fps: rate, upscale: factor, minScore: score, anchor,
        maxStep: cli.sweep || cli['max-step'] === undefined ? maxStep * VIDEO_FPS / rate : maxStep,
        maxMissed, minHits,
      }))),
    ),
  );
  const clips = await findClips();
  const detector = await createYoloxDetector(threads);
  const runs = [];
  try {
    // Prime the runtime before measuring clip throughput.
    for await (const frame of videoFrames(clips[0].path, false, 1, { loop: false })) {
      await detector.detect(frame, detectRoi(clips[0].zone), batches[0][0]);
      break;
    }
    for (const batch of batches) {
      const resultsBySetting: Result[][] = batch.map(() => []);
      for (const clip of clips) {
        console.log('Evaluating ' + clip.id + ' at ' + batch[0].fps + ' fps, upscale ' + batch[0].upscale);
        const results = await evaluateClip(detector, clip, batch);
        results.forEach((result, i) => {
          const { count, truth, mean, realtime } = result;
          const comparison = truth === undefined ? 'truth=— diff=—' : 'truth=' + truth + ' diff=' + (count - truth);
          console.log('  ' + settingLabel(batch[i]) + ' count=' + count + ' ' + comparison +
            ' mean=' + mean.toFixed(1) + ' ms/frame real-time=' + (realtime ? 'yes' : 'no'));
          resultsBySetting[i].push(result);
        });
      }
      runs.push(...batch.map((settings, i) => ({ settings, results: resultsBySetting[i] })));
    }
  } finally {
    await detector.release();
  }
  if (cli.sweep) await report(clips, runs);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

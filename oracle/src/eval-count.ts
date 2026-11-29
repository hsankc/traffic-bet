// Offline evaluation of DEMO vehicle counts on recorded clips.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { basename, matchesGlob, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULT_PARAMS, trackAndCount, type Box, type CountParams, type EvidenceFrame } from '../../client/src/counting.ts';
import { createYoloxDetector, defaultNmsIou, defaultYoloxMinScore, vehicleClasses, yoloxModel, type YoloxModel } from './detect-yolox.ts';
import type { Frame, Roi } from './frames.ts';
import { VIDEO_FPS, videoFrames } from './live-video-frames.ts';

type Zone = Pick<CountParams, 'axis' | 'pos' | 'line'> & { roi: Roi };
type Settings = {
  model: YoloxModel;
  threads: number;
  nmsIou: number;
  tracker: NonNullable<CountParams['tracker']>;
  classes: number[];
  minScoreMoto?: number;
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
type Run = { settings: Settings; results: Result[] };
type Probe = { model: YoloxModel; threads: number; mean: number; frames: number };

const evalDir = fileURLToPath(new URL('../../eval/', import.meta.url));
const duration = 30;
const headroom = 0.2;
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
    sweep2: { type: 'boolean' },
    model: { type: 'string' },
    threads: { type: 'string' },
    'nms-iou': { type: 'string' },
    tracker: { type: 'string' },
    classes: { type: 'string' },
    'min-score-moto': { type: 'string' },
    help: { type: 'boolean' },
  },
}).values;

function numeric(name: 'fps' | 'upscale' | 'min-score' | 'max-step' | 'max-missed' | 'min-hits' | 'threads' | 'nms-iou' | 'min-score-moto',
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

type Detector = Awaited<ReturnType<typeof createYoloxDetector>>;

async function warmDetector(detector: Detector, clip: Clip, settings: Settings) {
  for await (const frame of videoFrames(clip.path, false, 1, { loop: false })) {
    await detector.detect(frame, detectRoi(clip.zone), settings);
    break;
  }
}

async function evaluateClip(detector: Detector, clip: Clip, settings: Settings[]): Promise<Result[]> {
  const { fps, upscale, classes, minScoreMoto } = settings[0];
  const roi = detectRoi(clip.zone);
  const minScore = Math.min(...settings.map(setting => setting.minScore));
  let commonMs = 0;
  let frameSize: [number, number] | undefined;
  const variants = new Map([...new Set(settings.map(s => s.nmsIou))].map(nms =>
    [nms, { detections: [] as EvidenceFrame[], ms: 0 }]));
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
      let start = performance.now();
      const finish = await detector.prepare(frame, roi, { minScore, upscale, classes, minScoreMoto });
      commonMs += performance.now() - start;
      for (const [nms, variant] of variants) {
        start = performance.now();
        variant.detections.push(finish(nms));
        variant.ms += performance.now() - start;
      }
      start = performance.now();
      sample = await frames.next();
      commonMs += performance.now() - start;
    }
  } finally {
    await frames.return(undefined);
  }
  if (!frameSize) throw new Error(clip.id + ' yielded no frames');

  const size = frameSize;
  return settings.map(setting => {
    const { anchor, maxStep, maxMissed, minHits } = setting;
    const { axis, pos, line } = clip.zone;
    const params = { ...DEFAULT_PARAMS, axis, pos, line, anchor, maxStep, maxMissed, minHits, tracker: setting.tracker };
    const { detections, ms } = variants.get(setting.nmsIou)!;
    const evidence: EvidenceFrame[] = [];
    let count = 0;
    const start = performance.now();
    for (const { t, boxes } of detections) {
      // Greedy NMS processes high scores first, so later low scores cannot change the higher-score boxes.
      const selected = setting.minScore === minScore ? boxes : boxes.filter(box => box[4] >= setting.minScore);
      const rounded = selected
        .map(box => box.map(value => Math.round(value * 10) / 10) as Box);
      evidence.push({ t: Math.round(t * 1000) / 1000, boxes: rounded });
      // The live feed runs a recount on the growing evidence window at each sample.
      count = trackAndCount(evidence, size, params).count;
    }
    const mean = (commonMs + ms + performance.now() - start) / evidence.length;
    return { count, truth: clip.truth, frames: evidence.length, mean, realtime: mean <= 1000 / fps };
  });
}

function settingLabel(s: Settings): string {
  return `model=${s.model} threads=${s.threads} nms-iou=${s.nmsIou} tracker=${s.tracker} classes=${s.classes} ` +
    `min-score-moto=${s.minScoreMoto ?? s.minScore} fps=${s.fps} upscale=${s.upscale} min-score=${s.minScore} anchor=${s.anchor}` +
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
    'CPU ' + (cpus()[0]?.model ?? 'unknown') + ' with ' + runs[0].settings.threads + ' ONNX Runtime threads.',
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

function threadCheckReport(clips: Clip[], { settings, results }: Run): string[] {
  const worst = Math.max(...results.map(r => r.mean));
  const margin = 1 - worst * settings.fps / 1000;
  const labeled = results.filter(r => r.truth !== undefined);
  const mae = labeled.length ? labeled.reduce((n, r) => n + Math.abs(r.count - r.truth!), 0) / labeled.length : undefined;
  return ['', '## Lower-thread full-clip check', '',
    `The 12-thread grid missed the reserve. This follow-up used \`${settingLabel(settings)}\`.`,
    (margin >= 0.25 ? '**Recommended for throughput.** ' : '') +
      `The slowest clip averaged ${worst.toFixed(1)} ms/frame, leaving ${(margin * 100).toFixed(1)}% headroom. ` +
      `Labeled MAE is ${mae?.toFixed(2) ?? 'unavailable'}.`, '',
    '| Clip | Count | Truth | Diff | ms/frame | Real-time |', '| --- | ---: | ---: | ---: | ---: | --- |',
    ...results.map((r, i) => `| ${clips[i].id} | ${r.count} | ${r.truth ?? '—'} | ${r.truth === undefined ? '—' : r.count - r.truth} | ${r.mean.toFixed(1)} | ${r.realtime ? 'yes' : 'no'} |`)];
}

async function reportCt2(clips: Clip[], runs: Run[], probes: Probe[], trials: Run[], followup?: Run) {
  const labeled = clips.filter(clip => clip.truth !== undefined).length;
  const rows = runs.map(({ settings, results }) => {
    const worst = Math.max(...results.map(r => r.mean));
    const frames = results.reduce((n, r) => n + r.frames, 0);
    const mean = results.reduce((n, r) => n + r.frames * r.mean, 0) / frames;
    const error = results.reduce((n, r) => n + (r.truth === undefined ? 0 : Math.abs(r.truth - r.count)), 0);
    return { settings, results, mae: labeled ? error / labeled : undefined, mean, worst,
      margin: 1 - worst * settings.fps / 1000 };
  });
  const eligible = rows.filter(row => row.margin >= 0.25)
    .sort((a, b) => (a.mae ?? 0) - (b.mae ?? 0) || b.margin - a.margin);
  const best = eligible[0];
  const lines = [
    '# CT2 · DEMO vehicle counting',
    '',
    `${clips.length} recorded clips on ${cpus()[0]?.model.trim()}, one camera at a time. Human totals cover ${labeled}/${clips.length} clips.`,
    '',
    best ? (labeled ? '**Recommended by labeled MAE**' : '**Provisional throughput choice**') + ' `' +
      settingLabel(best.settings) + '`. The slowest clip averaged ' + best.worst.toFixed(1) +
      ' ms/frame (' + (100 * best.margin).toFixed(1) + '% headroom).' :
      'No 12-thread grid setting leaves 25% of the frame interval free on every clip. See the [lower-thread full-clip check](#lower-thread-full-clip-check).',
    labeled ? 'Eligible settings are ranked by mean absolute error on labeled clips, then by worst-clip headroom.'
      : 'Accuracy and MAE require human totals in `eval/truth.json`. The throughput choice, when available, maximizes worst-clip headroom.',
    '',
    '## Full-clip grid',
    '',
    'The first configuration uses `' + settingLabel(runs[0].settings) + '`. The table lists the varied settings. ' +
      'See the [CT2 handoff](../collab/HANDOFF.md#ct2--dense-traffic-counting) for separate full-clip thread trials on the demo PC.',
    '',
    'All runs use 12 intra-op threads, one inter-op thread and full graph optimization. Frame delivery, YOLOX preprocessing and inference, class-aware NMS, evidence rounding and the growing-window recount are timed. Model and decoder startup are excluded. The decoder limits input width to 640 px. Variants at the same model and FPS share inference on identical frames.',
    '',
    'Real-time requires every clip mean to fit the frame interval. The 25% reserve allows 93.75 ms/frame at 8 fps or 75 ms/frame at 10 fps. Overall mean is frame-weighted. MAE gives each labeled clip equal weight.',
    '',
    '| Model | FPS | NMS IoU | Tracker | MAE | Mean ms/frame | Slowest ms/frame | Headroom | Real-time |',
    '| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |',
    ...rows.map(({ settings: s, mae, mean, worst, margin }) =>
      `| ${s.model} | ${s.fps} | ${s.nmsIou} | ${s.tracker} | ${mae?.toFixed(2) ?? '—'} | ${mean.toFixed(1)} | ${worst.toFixed(1)} | ${(100 * margin).toFixed(1)}% | ${margin >= 0 ? 'yes' : 'no'} |`),
  ];
  for (const [i, clip] of clips.entries()) {
    lines.push('', `### ${clip.id}`, '',
      '| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |',
      '| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |');
    for (const { settings: s, results } of rows) {
      const r = results[i];
      lines.push(`| ${s.model} | ${s.fps} | ${r.frames} | ${s.nmsIou} | ${s.tracker} | ${r.count} | ${r.truth ?? '—'} | ${r.truth === undefined ? '—' : r.count - r.truth} | ${r.mean.toFixed(1)} | ${r.realtime ? 'yes' : 'no'} |`);
    }
  }
  lines.push('', '## Detector thread comparison', '',
    `Same first ${probes[0].frames + 1} decoded samples from ${clips[0].id} at 8 fps. The first warms each session. Timings include detection and NMS at IoU 0.45.`, '',
    '| Model | Threads | Timed frames | Detector ms/frame |', '| --- | ---: | ---: | ---: |',
    ...probes.map(p => `| ${p.model} | ${p.threads} | ${p.frames} | ${p.mean.toFixed(1)} |`),
    '', '## Motorcycle NMS trial', '',
    `Full clip ${clips[0].id}, tiny, 12 threads, 8 fps, iou-v2. Only the suppression threshold varies.`, '',
    '| NMS IoU | Count | Truth | Diff | ms/frame |', '| ---: | ---: | ---: | ---: | ---: |');
  const baseline = runs.find(r => r.settings.model === 'tiny' && r.settings.fps === 8 &&
    r.settings.tracker === 'iou-v2' && r.settings.nmsIou === 0.45)!;
  for (const { settings, results: [r] } of [baseline, ...trials]) {
    lines.push(`| ${settings.nmsIou} | ${r.count} | ${r.truth ?? '—'} | ${r.truth === undefined ? '—' : r.count - r.truth} | ${r.mean.toFixed(1)} |`);
  }
  if (followup) lines.push(...threadCheckReport(clips, followup));
  await writeFile(resolve(evalDir, 'report-ct2.md'), lines.join('\n') + '\n', 'utf8');
  console.log('Wrote eval/report-ct2.md');
}

async function threadProbe(clip: Clip, settings: Settings): Promise<Probe[]> {
  // Feed each session the same decoded frames, with one untimed warm-up frame.
  const samples: Frame[] = [];
  for await (const frame of videoFrames(clip.path, false, 3, { fps: 8, loop: false })) samples.push(frame);
  if (samples.length < 2) throw new Error('Thread probe needs at least two samples');
  const roi = detectRoi(clip.zone);
  const probes: Probe[] = [];
  for (const model of ['s', 'tiny'] as const) {
    for (const threads of [4, 8, 12, 14]) {
      const detector = await createYoloxDetector(threads, model);
      try {
        await detector.detect(samples[0], roi, settings);
        const start = performance.now();
        for (const sample of samples.slice(1)) await detector.detect(sample, roi, settings);
        const frames = samples.length - 1;
        const mean = (performance.now() - start) / frames;
        probes.push({ model, threads, frames, mean });
        console.log(`Probe ${model}/${threads}: ${mean.toFixed(1)} detector ms/frame`);
      } finally {
        await detector.release();
      }
    }
  }
  return probes;
}

function sweepBatches(base: Settings): Run[][] {
  const batches: Run[][] = [];
  const rates = cli.sweep2 ? [8, 10] : cli.sweep ? [3, 6, 10] : [base.fps];
  for (const fps of rates) {
    const maxStep = cli.sweep || cli['max-step'] === undefined ? base.maxStep * 3 / fps : base.maxStep;
    for (const upscale of cli.sweep ? [1, 2] : [base.upscale]) {
      const fixed = { ...base, fps, upscale, maxStep };
      let settings: Settings[] = [fixed];
      if (cli.sweep) {
        settings = [0.25, 0.35, 0.45].flatMap(minScore =>
          (['center', 'bottom'] as const).map(anchor => ({ ...fixed, minScore, anchor })));
      }
      if (cli.sweep2) {
        settings = [0.45, 0.6].flatMap(nmsIou =>
          (['v1', 'iou-v2'] as const).map(tracker => ({ ...fixed, nmsIou, tracker })));
      }
      // Evidence has no class column. With a motorcycle override, apply each distinct
      // score in decode, where the winning class is still known.
      const groups = cli.sweep && base.minScoreMoto !== undefined
        ? [...new Set(settings.map(s => s.minScore))].map(score => settings.filter(s => s.minScore === score))
        : [settings];
      for (const group of groups) batches.push(group.map(settings => ({ settings, results: [] })));
    }
  }
  return batches;
}

async function main() {
  if (cli.help) {
    console.log('npm -w oracle run eval:count -- [--sweep] [--clip <glob>] [--fps <n>] [--upscale <n>]\n' +
      '  [--min-score <0-1>] [--anchor center|bottom] [--max-step <n>] [--max-missed <n>] [--min-hits <n>]\n' +
      '  [--model s|tiny|nano] [--threads N] [--nms-iou 0..1] [--classes 2,3,5,7] [--min-score-moto 0..1]\n' +
      '  [--tracker v1|iou-v2] [--sweep2]\n' +
      'Sweep2 compares S and tiny at 12 threads, IoU 0.45/0.60, both trackers and 8/10 fps.');
    return;
  }
  const anchor = cli.anchor ?? 'center';
  if (anchor !== 'center' && anchor !== 'bottom') throw new Error('--anchor must be center or bottom');
  const tracker = cli.tracker ?? 'v1';
  if (tracker !== 'v1' && tracker !== 'iou-v2') throw new Error('--tracker must be v1 or iou-v2');
  const model = cli.model ?? yoloxModel;
  if (model !== 's' && model !== 'tiny' && model !== 'nano') throw new Error('--model must be s, tiny or nano');
  const classes = cli.classes === undefined ? vehicleClasses : cli.classes.split(',').map(id => {
    if (!/^\d+$/.test(id.trim()) || Number(id) > 79) throw new Error('--classes requires comma-separated COCO IDs (0-79)');
    return Number(id);
  });
  if (cli.sweep2 && (cli.sweep || [cli.model, cli.threads, cli['nms-iou'], cli.tracker, cli.fps].some(x => x !== undefined))) {
    throw new Error('--sweep2 sets model, threads, nms-iou, tracker and fps. Omit --sweep and those flags.');
  }
  if (cli.sweep && (cli.fps !== undefined || cli.upscale !== undefined || cli['min-score'] !== undefined ||
      cli.anchor !== undefined)) {
    throw new Error('--sweep sets fps, upscale, min-score and anchor. Omit those flags.');
  }
  const fps = numeric('fps', VIDEO_FPS, 1, 60, true);
  const upscale = numeric('upscale', 1, 1, 8);
  const minScore = numeric('min-score', defaultYoloxMinScore, 0, 1);
  const minScoreMoto = cli['min-score-moto'] === undefined ? undefined : numeric('min-score-moto', minScore, 0, 1);
  const threads = numeric('threads', cli.sweep2 ? 12 : 4, 1, Infinity, true);
  const nmsIou = numeric('nms-iou', defaultNmsIou, 0, 1);
  const maxStep = numeric('max-step', 0.25, 0);
  const maxMissed = numeric('max-missed', 4, 0, Infinity, true);
  const minHits = numeric('min-hits', 1, 1, Infinity, true);
  const clips = await findClips();
  const base: Settings = { fps, model, threads, nmsIou, classes, minScoreMoto, tracker, upscale, minScore,
    anchor, maxStep, maxMissed, minHits };
  const probes = cli.sweep2 ? await threadProbe(clips[0], { ...base, nmsIou: 0.45 }) : [];
  const runs: Run[] = [];
  const trials: Run[] = [];
  const models: YoloxModel[] = cli.sweep2 ? ['s', 'tiny'] : [model];
  for (const model of models) {
    const detector = await createYoloxDetector(threads, model);
    try {
      await warmDetector(detector, clips[0], base);
      for (const batch of sweepBatches({ ...base, model })) {
        const first = batch[0].settings;
        for (const clip of clips) {
          const selected = [...batch];
          if (cli.sweep2 && clip === clips[0] && model === 'tiny' && first.fps === 8) {
            for (const nmsIou of [0.55, 0.65]) {
              const trial: Run = { settings: { ...first, tracker: 'iou-v2', nmsIou }, results: [] };
              selected.push(trial);
              trials.push(trial);
            }
          }
          console.log(`Evaluating ${clip.id}, ${model}, ${first.fps} fps, upscale ${first.upscale}`);
          const results = await evaluateClip(detector, clip, selected.map(run => run.settings));
          results.forEach((result, i) => {
            selected[i].results.push(result);
            const { count, truth, mean, realtime } = result;
            console.log(`${settingLabel(selected[i].settings)} count=${count} truth=${truth ?? '—'} ` +
              `diff=${truth === undefined ? '—' : count - truth} mean=${mean.toFixed(1)} ms/frame real-time=${realtime ? 'yes' : 'no'}`);
          });
        }
        runs.push(...batch);
      }
    } finally {
      await detector.release();
    }
  }
  if (cli.sweep2) {
    let followup: Run | undefined;
    if (!runs.some(run => run.results.every(r => r.mean <= 750 / run.settings.fps))) {
      // Try half the grid's thread count if CPU contention leaves too little time for the next frame.
      const baseline = runs.find(r => r.settings.model === 'tiny' && r.settings.fps === 8 &&
        r.settings.tracker === 'iou-v2' && r.settings.nmsIou === 0.45)!;
      followup = { settings: { ...baseline.settings, threads: 6 }, results: [] };
      const detector = await createYoloxDetector(6, 'tiny');
      try {
        await warmDetector(detector, clips[0], followup.settings);
        for (const clip of clips) {
          console.log('Checking tiny at 6 threads on ' + clip.id);
          followup.results.push(...await evaluateClip(detector, clip, [followup.settings]));
        }
      } finally {
        await detector.release();
      }
    }
    await reportCt2(clips, runs, probes, trials, followup);
  }
  if (cli.sweep) await report(clips, runs);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

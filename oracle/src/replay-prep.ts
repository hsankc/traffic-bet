// Prepares the pre-recorded world clips for replay shows (lead-owned). For every clip listed in
// the meta file it detects vehicles with YOLOX offline, picks the straight counting line that the
// most vehicles cross (so a 30 s round has a real count, not 1 or 2), and writes
//   app/public/evidence/world-<id>.json   (all detections + crossings, same format as live evidence)
//   app/public/clips/world.json           (catalog: place, license, zone, precomputed count, hashes)
// DEMO: pre-recorded footage, counts are known before the round starts.
//
// Usage: npx tsx oracle/src/replay-prep.ts <meta.json> [--only id1,id2]
import { readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_PARAMS, sha256Hex, trackAndCount, type Box, type Evidence, type EvidenceFrame } from '@traffic-bet/client';
import { createYoloxDetector, yoloxDetectorName } from './detect-yolox.ts';
import { probeVideo, readFrames, type Roi } from './frames.ts';
import { PUBLIC_DIR } from './chain.ts';

const SAMPLE_FPS = 5;
const ROI: Roi = [0, 0.04, 1, 1];
const MAX_COUNT = 24;
const metaFile = process.argv[2];
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : undefined;
const meta = JSON.parse(readFileSync(metaFile, 'utf8')) as {
  id: string; file: string; title: string; city: string; country: string; lat: number; lon: number; tz: string; place: string;
  duration: number; license: string; artist: string; source: string;
  /** Counting segment [x1, y1, x2, y2] (fractions) laid across the road, edge to edge, square to the traffic. */
  line?: [number, number, number, number];
}[];
const catalogUrl = new URL('clips/world.json', PUBLIC_DIR);
let catalog: Record<string, unknown>[] = [];
try { catalog = JSON.parse(readFileSync(catalogUrl, 'utf8')); } catch { /* first run */ }

const detector = await createYoloxDetector(4);
for (const clip of meta) {
  if (only && !only.includes(clip.id)) continue;
  const path = new URL(`clips/${clip.file}`, PUBLIC_DIR);
  const file = path.pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const bytes = readFileSync(path);
  const probe = await probeVideo(file);
  const frames = await readFrames(file, probe.width, probe.height, SAMPLE_FPS);
  const detected: EvidenceFrame[] = [];
  for (const frame of frames) {
    const { boxes } = await detector.detect(frame, ROI);
    detected.push({ t: Math.round(frame.t * 1000) / 1000, boxes: boxes.map(b => b.map(v => Math.round(v * 10) / 10) as Box) });
  }
  const frameSize: Evidence['frameSize'] = [probe.width, probe.height];
  const base = { ...DEFAULT_PARAMS, maxStep: 0.12, maxMissed: 3, minHits: 2 };
  // Try straight lines across the frame; keep the one with the most crossings (capped), nearest the middle on ties.
  let best: { axis: 'x' | 'y'; pos: number; count: number } | undefined;
  if (clip.line) best = { axis: 'y', pos: clip.line[1], count: 0 };
  for (const axis of clip.line ? [] : ['y', 'x'] as const) {
    for (let pos = 0.25; pos <= 0.751; pos += 0.05) {
      const count = trackAndCount(detected, frameSize, { ...base, axis, pos }).count;
      const better = !best || (count <= MAX_COUNT && (best.count > MAX_COUNT || count > best.count
        || (count === best.count && Math.abs(pos - 0.5) < Math.abs(best.pos - 0.5))));
      if (better) best = { axis, pos: Math.round(pos * 100) / 100, count };
    }
  }
  const params = { ...base, axis: best!.axis, pos: best!.pos, ...(clip.line ? { line: clip.line } : {}) };
  const { crossings, count } = trackAndCount(detected, frameSize, params);
  const clipSha256 = await sha256Hex(bytes);
  const evidence: Evidence & { source: object } = {
    version: 1, clipId: `world-${clip.id}`, clipSha256, detector: yoloxDetectorName, sampleFps: SAMPLE_FPS, frameSize, params,
    frames: detected, crossings, count,
    source: { provider: 'replay', note: 'Pre-recorded footage (DEMO), counted offline before the round', place: clip.place, license: clip.license, sourceUrl: clip.source },
  };
  const evidenceBytes = Buffer.from(JSON.stringify(evidence), 'utf8');
  writeFileSync(new URL(`evidence/world-${clip.id}.json`, PUBLIC_DIR), evidenceBytes);
  const entry = {
    id: `world-${clip.id}`, file: clip.file, name: `world-${clip.id}`, title: `${clip.place}, ${clip.city}`, city: clip.city, country: clip.country,
    lat: clip.lat, lon: clip.lon, tz: clip.tz, width: probe.width, height: probe.height, duration: clip.duration,
    count: { axis: best!.axis, pos: best!.pos, roi: ROI, ...(clip.line ? { line: clip.line } : {}) }, expected: count, sha256: clipSha256, evidenceSha256: await sha256Hex(evidenceBytes),
    license: clip.license, artist: clip.artist, source: clip.source, attribution: `${clip.artist || 'Wikimedia Commons'} · ${clip.license} · Wikimedia Commons`,
  };
  catalog = [...catalog.filter(c => c.id !== entry.id), entry];
  writeFileSync(catalogUrl, JSON.stringify(catalog, null, 2) + '\n');
  console.log(`${entry.id.padEnd(22)} ${probe.width}x${probe.height} ${clip.duration}s  line ${best!.axis}=${best!.pos}  vehicles ${count}  boxes/frame ${(detected.reduce((a, f) => a + f.boxes.length, 0) / detected.length).toFixed(1)}`);
}
await detector.release();

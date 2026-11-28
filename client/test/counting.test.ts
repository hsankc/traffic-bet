import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  DEFAULT_PARAMS,
  recount,
  sha256Hex,
  trackAndCount,
  type Box,
  type CountParams,
  type Evidence,
  type EvidenceFrame,
} from '../src/counting.ts';

const frameSize: Evidence['frameSize'] = [100, 100];
const horizontal: CountParams = { ...DEFAULT_PARAMS, axis: 'y', pos: 0.5 };

function boxAt(x: number, y: number): Box {
  return [x - 1, y - 1, 2, 2, 1];
}

function at(t: number, ...boxes: Box[]): EvidenceFrame {
  return { t, boxes };
}

test('a track crossing a horizontal line counts once even when it crosses back', () => {
  const frames = [
    at(0, boxAt(30, 38)),
    at(1, boxAt(30, 45)),
    at(2, boxAt(30, 52)),
    at(3, boxAt(30, 45)),
  ];
  const result = trackAndCount(frames, frameSize, horizontal);

  assert.equal(result.count, 1);
  assert.deepEqual(result.crossings, [{ t: 2, trackId: 1, x: 30, y: 52 }]);
  assert.deepEqual(result.trackIds, [[1], [1], [1], [1]]);
});

test('a track crossing a vertical line counts once', () => {
  const frames = [at(0, boxAt(62, 30)), at(1, boxAt(55, 30)), at(2, boxAt(48, 30))];
  const result = trackAndCount(frames, frameSize, { ...horizontal, axis: 'x' });

  assert.equal(result.count, 1);
  assert.deepEqual(result.crossings, [{ t: 2, trackId: 1, x: 48, y: 30 }]);
});

test('a bottom-centre crossing counts while the box centre stays above the segment', () => {
  const frames = [37, 43, 48].map((y, t) => at(t, [26, y - 5, 8, 10, 1]));
  const params: CountParams = { ...horizontal, line: [0.2, 0.5, 0.8, 0.5] };

  assert.equal(trackAndCount(frames, frameSize, params).count, 0);
  const result = trackAndCount(frames, frameSize, { ...params, anchor: 'bottom' });
  assert.deepEqual(result.crossings, [{ t: 2, trackId: 1, x: 30, y: 53 }]);
});

test('a flickering track crossing before minHits does not count', () => {
  const frames = [at(0, boxAt(30, 45)), at(1, boxAt(30, 52)), at(2)];
  const result = trackAndCount(frames, frameSize, horizontal);

  assert.deepEqual(result.trackIds, [[1], [1], []]);
  assert.equal(result.count, 0);
});

test('simultaneous nearby crossings by two blobs merge into one count', () => {
  const frames = [38, 45, 52].map((y, t) => at(t, boxAt(30, y), boxAt(33, y)));
  const result = trackAndCount(frames, frameSize, horizontal);

  assert.deepEqual(result.trackIds, [[1, 2], [1, 2], [1, 2]]);
  assert.equal(result.count, 1);
});

test('simultaneous crossings at different places count as two vehicles', () => {
  const frames = [38, 45, 52].map((y, t) => at(t, boxAt(30, y), boxAt(70, y)));
  const result = trackAndCount(frames, frameSize, horizontal);

  assert.equal(result.count, 2);
  assert.deepEqual(result.crossings.map(({ x }) => x), [30, 70]);
});

test('a track survives maxMissed empty frames and is dropped after one more', () => {
  const params = { ...horizontal, maxMissed: 2 };
  const frames = [
    at(0, boxAt(30, 45)),
    at(1),
    at(2),
    at(3, boxAt(30, 45)),
    at(4),
    at(5),
    at(6),
    at(7, boxAt(30, 52)),
  ];
  const result = trackAndCount(frames, frameSize, params);

  assert.deepEqual(result.trackIds, [[1], [], [], [1], [], [], [], [2]]);
  assert.equal(result.count, 0);
});

for (const clipId of ['highway-a', 'istanbul-e', 'nyc-d']) {
  test(`recount reproduces the stored count for ${clipId}`, async () => {
    const path = new URL(`../../app/public/evidence/${clipId}.json`, import.meta.url);
    const evidence = JSON.parse(await readFile(path, 'utf8')) as Evidence;

    assert.equal(recount(evidence).count, evidence.count);
  });
}

test('sha256Hex returns the known SHA-256 digest of abc', async () => {
  const bytes = new TextEncoder().encode('abc');

  assert.equal(
    await sha256Hex(bytes),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
});

test('an angled counting segment counts a vehicle crossing it once and ignores moves beside it', () => {
  const params = { ...DEFAULT_PARAMS, axis: 'y' as const, pos: 0.5, minHits: 1, line: [0.2, 0.2, 0.8, 0.8] as [number, number, number, number] };
  // Crosses the diagonal segment near its middle (moving right to left above → below).
  const across = [0.7, 0.6, 0.5, 0.4].map((x, i) => ({ t: i * 0.2, boxes: [[x * 1000 - 10, 500 - 10, 20, 20, 1] as [number, number, number, number, number]] }));
  assert.equal(trackAndCount(across, [1000, 1000], params).count, 1);
  // Same move but far outside the segment's extent does not count.
  const beside = [0.1, 0.05, 0.0].map((y, i) => ({ t: i * 0.2, boxes: [[950 - i * 40, y * 1000 + 900, 20, 20, 1] as [number, number, number, number, number]] }));
  assert.equal(trackAndCount(beside, [1000, 1000], params).count, 0);
});

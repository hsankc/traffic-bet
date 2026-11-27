import assert from 'node:assert/strict';
import { addResult, parseStats, statsPath, suggestLine, type RoundResult } from './stats.ts';

const cameraId = '00001.08750';
const round = (roundId: number, count: number, clipLastModified: number): RoundResult => ({
  roundId, count, line: 4, clipLastModified, settledAt: clipLastModified + 30, evidenceSha256: '',
});

assert.equal(suggestLine([], 5), 5);
assert.equal(suggestLine([20, 40], 0), 1);
assert.equal(suggestLine([0, 0, 0], 5), 1);
assert.equal(suggestLine([8, 2, 4], 5), 4);
assert.equal(suggestLine([6, 2, 4, 5], 5), 5);

let stats = addResult(undefined, cameraId, round(1, 4, 1000));
assert.equal(stats.overRate, 0);
stats = addResult(stats, cameraId, round(2, 5, 1300));
assert.equal(stats.median, 4.5);
assert.equal(stats.cadenceSecs, 300);
stats = addResult(stats, cameraId, round(3, 1, 1620));
assert.equal(stats.median, 4);
assert.equal(stats.mean, 3.3);
assert.equal(stats.overRate, 0.33);
assert.equal(stats.cadenceSecs, 310);
stats = addResult(stats, cameraId, round(4, 6, 1920));
assert.equal(stats.cadenceSecs, 300);
assert.equal(addResult(stats, cameraId, round(2, 20, 2000)), stats);

for (let id = 5; id <= 25; id++) stats = addResult(stats, cameraId, round(id, id, 2000 + id * 300));
assert.equal(stats.n, 20);
assert.deepEqual(stats.counts, Array.from({ length: 20 }, (_, i) => i + 6));
assert.equal(stats.results.at(-1)?.roundId, 25);
assert.equal(stats.updatedAt, stats.results.at(-1)?.settledAt);
assert.deepEqual(parseStats(Buffer.from(JSON.stringify(stats))), stats);
assert.equal(parseStats(undefined), undefined);
assert.equal(parseStats(Buffer.from('{')), undefined);
assert.equal(parseStats(Buffer.from('{"version":2}')), undefined);
assert.equal(statsPath(cameraId), 'live/00001.08750/stats.json');
console.log('Stats self-test passed');

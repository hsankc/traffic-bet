export interface RoundResult {
  roundId: number;
  count: number;
  line: number;
  settledAt: number;
  clipLastModified: number;
  evidenceSha256: string;
}

export interface CameraStats {
  version: 1;
  cameraId: string;
  updatedAt: number;
  n: number;
  results: RoundResult[];
  counts: number[];
  mean: number;
  median: number;
  overRate: number;
  cadenceSecs: number;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function suggestRange(counts: number[], width: number, fallback: number): [number, number] {
  const center = counts.length ? Math.round(median(counts)) : fallback;
  const lo = Math.max(1, center - width);
  return [lo, Math.max(lo, center + width)];
}

export function suggestLine(counts: number[], fallback: number): number {
  return Math.max(1, counts.length < 3 ? fallback : Math.round(median(counts)));
}

export function addResult(previous: CameraStats | undefined, cameraId: string, result: RoundResult): CameraStats {
  if (previous?.results.some(({ roundId }) => roundId === result.roundId)) return previous;
  const results = [...(previous?.results ?? []), result].slice(-20);
  const counts = results.map(({ count }) => count);
  const n = results.length;
  const total = counts.reduce((sum, count) => sum + count, 0);
  const overs = results.filter(({ count, line }) => count > line).length;
  const gaps = results.slice(1).map(({ clipLastModified }, i) => clipLastModified - results[i].clipLastModified);
  return {
    version: 1,
    cameraId,
    updatedAt: result.settledAt,
    n,
    results,
    counts,
    mean: Math.round(total / n * 10) / 10,
    median: Math.round(median(counts) * 10) / 10,
    overRate: Math.round(overs / n * 100) / 100,
    cadenceSecs: n < 3 ? 300 : median(gaps),
  };
}

export function parseStats(bytes: Uint8Array | undefined): CameraStats | undefined {
  if (!bytes) return undefined;
  try {
    const stats = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as CameraStats | null;
    return stats?.version === 1 && Array.isArray(stats.results) ? stats : undefined;
  } catch {
    return undefined;
  }
}

export const statsPath = (cameraId: string) => `live/${cameraId}/stats.json`;

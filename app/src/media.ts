import { useMemo } from 'react';
import useSWR from 'swr';
import { bytesToHex, recount, RoundStatus, sha256Hex, type Evidence, type Round } from '../../client/src/index';
import { streamCommitment, trafficStreams, type TrafficStream } from '../../client/src/live-video';
import { preview } from './config';
import { useCamera, useCameras } from './chain';
import { cameraCountry, isNearby, viewerCountry } from './geo';

export interface Clip {
  id: string;
  file: string;
  name: string;
  city: string;
  country: string;
  title: string;
  sha256?: string;
  width: number;
  height: number;
  count: Pick<Evidence['params'], 'axis' | 'pos'>;
  /** DEMO world clips: footage from just before the counted window, looped while betting is open. */
  preview?: string;
  /** Live-mode clips live on the public evidence branch instead of the app bundle. */
  url?: string;
  evidenceUrl?: string;
}

/** A real traffic camera used by live mode (TfL JamCams, "Powered by TfL Open Data"). */
export interface LiveCamera {
  id: string;
  name: string;
  title: string;
  view: string;
  city: string;
  country: string;
  videoUrl: string;
  width: number;
  height: number;
  count: Pick<Evidence['params'], 'axis' | 'pos'> & { roi: number[] };
}

export interface CameraStats {
  version: 1;
  cameraId: string;
  updatedAt: number;
  n: number;
  results: { roundId: number; count: number; line: number; settledAt: number; clipLastModified: number; evidenceSha256: string }[];
  counts: number[];
  mean: number;
  median: number;
  overRate: number;
  cadenceSecs: number;
}

/** Public archive written by the oracle: clips, evidence and per-camera stats. */
export const EVIDENCE_BASE = import.meta.env.VITE_EVIDENCE_BASE
  ?? 'https://raw.githubusercontent.com/hsankc/traffic-bet/evidence/';
const archivePath = (cam: LiveCamera, name: string) => `${EVIDENCE_BASE}live/${cam.id}/${name}`;
export const tflImageUrl = (cam: LiveCamera) => cam.videoUrl.replace(/.mp4$/, '.jpg');

/** The clip the oracle counted for a settled live round. */
export const liveClip = (cam: LiveCamera, roundId: bigint): Clip => ({
  id: `tfl-${cam.id}-${roundId}`, file: `${roundId}.mp4`, name: cam.name, city: cam.city, country: cam.country,
  title: cam.title, width: cam.width, height: cam.height, count: { axis: cam.count.axis, pos: cam.count.pos },
  url: archivePath(cam, `${roundId}.mp4`), evidenceUrl: archivePath(cam, `${roundId}.json`),
});

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
export const clipUrl = (clip: Clip) => clip.url ?? asset(`clips/${encodeURIComponent(clip.file)}`);
export const previewUrl = (clip: Clip) => clip.preview ? asset(`clips/${encodeURIComponent(clip.preview)}`) : undefined;

async function fetchAsset(url: string) {
  // The archive sits behind a CDN that caches misses; a fresh query string skips that cache.
  const archived = url.startsWith(EVIDENCE_BASE);
  const response = await fetch(archived ? `${url}?t=${Date.now()}` : url, archived ? { cache: 'no-store' } : undefined);
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`File unavailable (${response.status}): ${url.split('/').pop()}`);
  }
  return response;
}

const staticOptions = { revalidateOnFocus: false, shouldRetryOnError: false };

/** DEMO: pre-recorded, openly licensed clips the oracle plays as camera rounds (replay:show). */
export interface WorldClip extends Clip {
  lat: number;
  lon: number;
  tz: string;
  duration: number;
  expected: number;
  attribution: string;
}

export function useWorldClips() {
  return useSWR(asset('clips/world.json'), async url => (await fetchAsset(url)).json() as Promise<WorldClip[]>, staticOptions);
}
const streamByName = new Map(trafficStreams.map(stream => [stream.name, stream]));

export function useClipCatalog(enabled = true) {
  return useSWR(enabled ? asset('clips/clips.json') : null, async url =>
    (await fetchAsset(url)).json() as Promise<Clip[]>, staticOptions);
}

export function useLiveCameras() {
  return useSWR(asset('live/cameras.json'), async url => (await fetchAsset(url)).json() as Promise<LiveCamera[]>, staticOptions);
}

export function useCameraStats(cam: LiveCamera | undefined) {
  return useSWR(cam ? ['camera-stats', cam.id] as const : null, async ([, id]) => {
    const response = await fetch(`${EVIDENCE_BASE}live/${id}/stats.json?t=${Math.floor(Date.now() / 20000)}`, { cache: 'no-store' });
    if (!response.ok) return null;
    const stats = await response.json() as CameraStats;
    return stats.version === 1 && Array.isArray(stats.results) ? stats : null;
  }, { revalidateOnFocus: false, refreshInterval: 20000 });
}

export function useCameraDirectory() {
  const cameras = useCameras();
  const catalog = useClipCatalog();
  const liveCameras = useLiveCameras();
  const byName = new Map(catalog.data?.map(clip => [clip.name, clip]));
  const liveByName = new Map(liveCameras.data?.map(cam => [cam.name, cam]));
  const rows = (cameras.data ?? []).map(({ publicKey, data }) => {
    const clip = byName.get(data.name);
    const live = liveByName.get(data.name);
    const stream = streamByName.get(data.name);
    return { publicKey, data, clip, live, stream, hidden: isNearby(cameraCountry(data.country)) || isNearby(clip?.country ?? live?.country ?? stream?.country) };
  });
  return { rows, isLoading: cameras.isLoading, cameraError: cameras.error, catalogError: catalog.error ?? liveCameras.error };
}

export function useRoundFeed(round: Round) {
  const camera = useCamera(round.camera);
  const catalog = useClipCatalog();
  const liveCameras = useLiveCameras();
  const catalogReady = Boolean(catalog.data && liveCameras.data);
  const liveCam = liveCameras.data?.find(cam => cam.name === camera.data?.name);
  const stream = camera.data && streamByName.get(camera.data.name);
  const commitment = bytesToHex(round.clipHash);
  const catalogClip = catalog.data?.find(clip => preview
    ? clip.name === camera.data?.name
    : clip.sha256?.toLowerCase() === commitment);
  // Live rounds have no clip until the oracle has counted and archived it.
  const clip = liveCam ? (round.status === RoundStatus.Settled ? liveClip(liveCam, round.id) : undefined) : catalogClip;
  const country = camera.data ? cameraCountry(camera.data.country) : undefined;
  const hidden = isNearby(country) || isNearby(clip?.country ?? liveCam?.country ?? stream?.country);
  const checking = Boolean(viewerCountry && (!camera.data || !catalogReady));
  const locationLoading = camera.isLoading || catalog.isLoading || liveCameras.isLoading;
  return {
    clip: hidden || checking ? undefined : clip, liveCam: hidden || checking ? undefined : liveCam,
    stream: hidden || checking ? undefined : stream || undefined, country, hidden, checking, catalogReady,
    name: hidden || checking ? undefined : camera.data?.name, error: camera.error ?? catalog.error ?? liveCameras.error, locationLoading,
  };
}

export function useEvidence(clip: Clip | undefined, enabled: boolean, streamRound?: bigint) {
  const streamPath = streamRound === undefined ? undefined : `live/${streamRound}.json`;
  const url = streamPath ? `${EVIDENCE_BASE}${streamPath}` : clip?.evidenceUrl ?? (clip && asset(`evidence/${encodeURIComponent(clip.id)}.json`));
  const { data: bytes, error } = useSWR(enabled ? url : null, async url => {
    if (streamPath) {
      const local = await fetch(asset(`evidence/${streamPath}`));
      if (local.ok && local.headers.get('content-type')?.includes('json')) return local.arrayBuffer();
    }
    return (await fetchAsset(url)).arrayBuffer();
  },
    { ...staticOptions, refreshInterval: current => current ? 0 : 2000 });
  const parsed = useMemo(() => {
    if (!bytes) return {};
    try {
      const evidence = JSON.parse(new TextDecoder().decode(bytes)) as Evidence;
      if (evidence.version !== 1 || !evidence.frameSize?.every(size => Number.isFinite(size) && size > 0)
        || evidence.frameSize.length !== 2 || !Array.isArray(evidence.frames)
        || !['x', 'y'].includes(evidence.params?.axis) || !Number.isFinite(evidence.params.pos)) {
        throw new Error('Evidence file has an unsupported format.');
      }
      return { data: { evidence, result: recount(evidence) } };
    } catch (error) {
      return { error };
    }
  }, [bytes]);
  return { data: parsed.data, bytes, error: error ?? parsed.error };
}

export function useClipHash(clip: Clip | undefined) {
  return useSWR(clip ? ['clip-hash', clipUrl(clip)] as const : null, async ([, url]) => {
    return sha256Hex(await (await fetchAsset(url)).arrayBuffer());
  }, staticOptions);
}

/** Live rounds commit to the source and the bet cut-off in Unix seconds. */
export function useSourceCommitment(cam: LiveCamera | undefined, round: Round, stream?: TrafficStream) {
  const id = stream?.id ?? cam?.id;
  return useSWR(id ? ['source-commit', id, round.betsCloseAt.toString(), Boolean(stream)] as const : null,
    ([, id, closeAt, hls]) => hls ? streamCommitment(id, closeAt)
      : sha256Hex(new TextEncoder().encode(`tfl:${id}:${closeAt}`)), staticOptions);
}

export function useEvidenceHash(bytes: ArrayBuffer | undefined) {
  return useSWR(bytes ? ['evidence-hash', bytes] as const : null,
    ([, bytes]) => sha256Hex(bytes), staticOptions);
}

export type OverlayData = NonNullable<ReturnType<typeof useEvidence>['data']>;

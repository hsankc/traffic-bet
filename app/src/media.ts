import { useMemo } from 'react';
import useSWR from 'swr';
import { bytesToHex, recount, sha256Hex, type Evidence, type Round } from '../../client/src/index';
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
}

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
export const clipUrl = (clip: Clip) => asset(`clips/${encodeURIComponent(clip.file)}`);

async function fetchAsset(url: string) {
  const response = await fetch(url);
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`File unavailable (${response.status}): ${url.split('/').pop()}`);
  }
  return response;
}

const staticOptions = { revalidateOnFocus: false, shouldRetryOnError: false };

export function useClipCatalog(enabled = true) {
  return useSWR(enabled ? asset('clips/clips.json') : null, async url =>
    (await fetchAsset(url)).json() as Promise<Clip[]>, staticOptions);
}

export function useCameraDirectory() {
  const cameras = useCameras();
  const catalog = useClipCatalog();
  const byName = new Map(catalog.data?.map(clip => [clip.name, clip]));
  const rows = (cameras.data ?? []).map(({ publicKey, data }) => {
    const clip = byName.get(data.name);
    return { publicKey, data, clip, hidden: isNearby(cameraCountry(data.country)) || isNearby(clip?.country) };
  });
  return { rows, isLoading: cameras.isLoading, cameraError: cameras.error, catalogError: catalog.error };
}

export function useRoundFeed(round: Round) {
  const camera = useCamera(round.camera);
  const catalog = useClipCatalog();
  const catalogReady = Boolean(catalog.data);
  const commitment = bytesToHex(round.clipHash);
  const clip = catalog.data?.find(clip => preview
    ? clip.name === camera.data?.name
    : clip.sha256?.toLowerCase() === commitment);
  const country = camera.data ? cameraCountry(camera.data.country) : undefined;
  const hidden = isNearby(country) || isNearby(clip?.country);
  const checking = Boolean(viewerCountry && (!camera.data || !catalogReady));
  const locationLoading = camera.isLoading || catalog.isLoading;
  return {
    clip: hidden || checking ? undefined : clip, country, hidden, checking, catalogReady,
    name: hidden || checking ? undefined : camera.data?.name, error: camera.error ?? catalog.error, locationLoading,
  };
}

export function useEvidence(clip: Clip | undefined, enabled: boolean) {
  const { data: bytes, error } = useSWR(clip && enabled ? asset(`evidence/${encodeURIComponent(clip.id)}.json`) : null,
    async url => (await fetchAsset(url)).arrayBuffer(),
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

export function useEvidenceHash(bytes: ArrayBuffer | undefined) {
  return useSWR(bytes ? ['evidence-hash', bytes] as const : null,
    ([, bytes]) => sha256Hex(bytes), staticOptions);
}

export type OverlayData = NonNullable<ReturnType<typeof useEvidence>['data']>;

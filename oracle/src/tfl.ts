// DEMO live camera feed. Powered by TfL Open Data.
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

export interface TflCamera {
  id: string;
  name: string;
  view: string;
  lat: number;
  lon: number;
  videoUrl: string;
  imageUrl: string;
  available: boolean;
}

export interface ClipHead {
  lastModified: number;
  etag: string;
  contentLength: number;
}

export interface DownloadedClip extends ClipHead {
  bytes: Uint8Array;
  sha256: string;
}

interface JamCamPlace {
  id: string;
  commonName: string;
  lat: number;
  lon: number;
  additionalProperties?: { key: string; value: string }[];
}

const camerasUrl = 'https://api.tfl.gov.uk/Place/Type/JamCam';
const cacheMs = 60 * 60 * 1000;
const backoffMs = [1000, 2000, 4000, 8000];
let cameraCache: { expiresAt: number; cameras: TflCamera[] } | undefined;
let cameraRequest: Promise<TflCamera[]> | undefined;

async function request<T>(
  url: string,
  method: 'GET' | 'HEAD',
  read: (response: Response) => Promise<T> | T,
  signal?: AbortSignal,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const timeout = AbortSignal.timeout(20_000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    signal?.throwIfAborted();
    let response: Response | undefined;
    let failure: unknown;
    try {
      response = await fetch(url, {
        method,
        signal: requestSignal,
        headers: { 'User-Agent': 'crossline-demo' },
      });
      if (response.ok) return await read(response);
      failure = new Error(`${method} ${url}: HTTP ${response.status}`);
    } catch (error) {
      failure = error;
    }
    const status = response?.status ?? 0;
    if (response && !response.ok) await response.body?.cancel().catch(() => {});
    const retryable = !response || response.ok || status === 429 || (status >= 500 && status < 600);
    if (!retryable || attempt === backoffMs.length) throw failure;
    await sleep(backoffMs[attempt], undefined, { signal });
  }
}

export async function listCameras(): Promise<TflCamera[]> {
  if (cameraCache && Date.now() < cameraCache.expiresAt) return cameraCache.cameras;
  cameraRequest ??= (async () => {
    const json = await request(camerasUrl, 'GET', (response) => response.text());
    const places = JSON.parse(json) as JamCamPlace[];
    const cameras = places.map((place): TflCamera => {
      const properties = new Map(place.additionalProperties?.map(({ key, value }) => [key, value]));
      return {
        id: place.id.replace(/^JamCams_/, ''),
        name: place.commonName,
        view: properties.get('view') ?? '',
        lat: place.lat,
        lon: place.lon,
        videoUrl: properties.get('videoUrl') ?? '',
        imageUrl: properties.get('imageUrl') ?? '',
        available: properties.get('available') === 'true',
      };
    });
    cameraCache = { expiresAt: Date.now() + cacheMs, cameras };
    return cameras;
  })().finally(() => { cameraRequest = undefined; });
  return cameraRequest;
}

export async function getCamera(id: string): Promise<TflCamera> {
  const camera = (await listCameras()).find((entry) => entry.id === id);
  if (!camera) throw new Error(`Unknown TfL JamCam "${id}"`);
  if (!camera.available) throw new Error(`TfL JamCam "${id}" is unavailable`);
  return camera;
}

function clipHead(headers: Headers): ClipHead {
  const lastModified = Date.parse(headers.get('Last-Modified') ?? '');
  if (!Number.isFinite(lastModified)) throw new Error('TfL clip has no valid Last-Modified header');
  return {
    lastModified: Math.floor(lastModified / 1000),
    etag: headers.get('ETag') ?? '',
    contentLength: Number(headers.get('Content-Length') ?? 0),
  };
}

function fetchClipHead(videoUrl: string, signal?: AbortSignal): Promise<ClipHead> {
  return request(videoUrl, 'HEAD', (response) => response.headers, signal).then(clipHead);
}

export async function headClip(videoUrl: string): Promise<ClipHead> {
  return fetchClipHead(videoUrl);
}

export async function downloadClip(videoUrl: string): Promise<DownloadedClip> {
  const { headers, bytes } = await request(videoUrl, 'GET', async (response) => ({
    headers: response.headers,
    bytes: new Uint8Array(await response.arrayBuffer()),
  }));
  return { ...clipHead(headers), bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
}

/** Polls for a clip newer than afterSecs until the deadline. */
export async function waitForNewClip(
  videoUrl: string,
  afterSecs: number,
  { pollMs = 10_000, deadlineMs, onPoll }: { pollMs?: number; deadlineMs: number; onPoll?: (head: ClipHead) => void },
): Promise<ClipHead | null> {
  while (Date.now() < deadlineMs) {
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 0) break;
    let head: ClipHead | undefined;
    try {
      head = await fetchClipHead(videoUrl, AbortSignal.timeout(Math.min(remainingMs, 2_147_483_647)));
    } catch (error) {
      if (Date.now() >= deadlineMs) break;
      console.warn(`TfL clip HEAD failed for ${videoUrl}`, error);
    }
    if (Date.now() >= deadlineMs) break;
    if (head) {
      onPoll?.(head);
      if (head.lastModified > afterSecs) return head;
    }
    await sleep(Math.min(pollMs, Math.max(0, deadlineMs - Date.now())));
  }
  return null;
}

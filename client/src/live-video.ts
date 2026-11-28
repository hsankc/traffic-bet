import catalog from '../../collab/streams.json';
import { sha256Hex, type CountParams } from './counting.ts';

export type StreamZone = Pick<CountParams, 'axis' | 'pos' | 'line'> & { roi: [number, number, number, number] };

export interface TrafficStream {
  id: string;
  name: string;
  title: string;
  city: string;
  country: string;
  hlsUrl: string;
  attribution: string;
  sourceUrl: string;
  zone: StreamZone;
  lat: number;
  lon: number;
  /** IANA time zone, for the camera local time shown next to the city. */
  tz: string;
}

export interface LiveCount {
  cameraId: string;
  windowStart: number;
  count: number;
  /** Unix seconds when the oracle published this display-only update. */
  t: number;
}

export const trafficStreams = catalog as TrafficStream[];
export const LIVE_WINDOW_SECS = 60;
export const liveWindowStart = (unixSeconds: number) => Math.floor(unixSeconds / LIVE_WINDOW_SECS) * LIVE_WINDOW_SECS;
export const streamCommitment = (id: string, start: number | bigint | string) =>
  sha256Hex(new TextEncoder().encode(`stream:${id}:${start}`));

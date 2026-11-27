// Live-mode camera list (lead-owned). Shared with the web app: app/public/live/cameras.json.
// DEMO: devnet test SOL only. Data: TfL JamCams, "Powered by TfL Open Data".
import { readFileSync } from 'node:fs';
import { demoKeypair, PUBLIC_DIR } from './chain.ts';

export interface LiveCamera {
  /** TfL camera id without the "JamCams_" prefix, e.g. 00001.08750. */
  id: string;
  /** On-chain camera name (PDA seed with the host key). */
  name: string;
  title: string;
  view: string;
  city: string;
  country: string;
  videoUrl: string;
  width: number;
  height: number;
  /** Line for the first rounds, before the camera has any history. */
  fallbackLine: number;
  count: { axis: 'x' | 'y'; pos: number; roi: [number, number, number, number] };
}

export function loadLiveCameras(): LiveCamera[] {
  return JSON.parse(readFileSync(new URL('live/cameras.json', PUBLIC_DIR), 'utf8'));
}

/** Each live camera has its own host wallet under keys/hosts/ (gitignored). */
export const liveHostKeypair = (cam: LiveCamera) => demoKeypair('hosts', cam.name);

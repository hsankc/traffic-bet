import { existsSync, readFileSync } from 'node:fs';
import { loadClips, PUBLIC_DIR } from './chain.ts';

export interface ReplayClip {
  id: string;
  file: string;
  name: string;
  country: string;
  duration: number;
  sha256?: string;
  evidenceSha256: string;
  expected: number;
}

export function loadWorldClips(): ReplayClip[] {
  const url = new URL('clips/world.json', PUBLIC_DIR);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : [];
}

// Pin the bundled evidence independently of the files being verified. The legacy
// catalog has the clip hashes but predates the expected/evidenceSha256 fields.
const legacyEvidence = new Map([
  ['highway-a', { expected: 4, evidenceSha256: '4128497026ae438b54599eaf012383ccf83835fb683864df7e1787e9cba2fc83' }],
  ['istanbul-e', { expected: 32, evidenceSha256: 'f1895c49c7b8bffd80733c269be3d3b41239607c67f9f96a1883fa9f4a3286bf' }],
  ['nyc-d', { expected: 5, evidenceSha256: '9d2a93ecdc455a92541c4235920a88324b064f9401fc59cbaea2d8eabd4d2fd5' }],
]);

export function loadLegacyClips(): ReplayClip[] {
  return loadClips().flatMap(clip => {
    const evidence = legacyEvidence.get(clip.id);
    return evidence ? [{ ...clip, ...evidence }] : [];
  });
}

// Narration with ElevenLabs (ELEVENLABS_API_KEY in the git-ignored .env): one WAV per scene in out/vo
// (out/vo-tr with DEMO_LANG=tr). Usage: node demo/tts-eleven.mjs [--voice <voice id>]
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { demo, scenes, seconds, voicePath } from './common.mjs';

const { values } = parseArgs({ options: { voice: { type: 'string', default: 'nPczCjzI2devNBz1zQrb' } } }); // "Brian"
const env = await readFile(path.join(demo, '..', '.env'), 'utf8');
const key = process.env.ELEVENLABS_API_KEY ?? env.match(/^ELEVENLABS_API_KEY=(.+)$/m)?.[1]?.trim();
if (!key) throw new Error('Set ELEVENLABS_API_KEY in .env');

function wav(pcm, rate = 24_000) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

const narration = await scenes();
await mkdir(path.dirname(voicePath(narration[0].id)), { recursive: true });
let previous;
for (const { id, text, silent } of narration) {
  if (silent) continue;
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${values.voice}?output_format=pcm_24000`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'xi-api-key': key },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true },
      ...(previous ? { previous_text: previous } : {}),
    }),
  });
  if (!response.ok) throw new Error(`ElevenLabs ${response.status}: ${(await response.text()).slice(0, 200)}`);
  await writeFile(voicePath(id), wav(Buffer.from(await response.arrayBuffer())));
  previous = text;
  console.log(`${id}: ${(await seconds(voicePath(id))).toFixed(2)} s`);
}

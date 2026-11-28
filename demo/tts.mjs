import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, parseEnv } from 'node:util';
import { demo, run, scenes, seconds, voicePath } from './common.mjs';

const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';

async function apiKey() {
  if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim();
  try {
    return parseEnv(await readFile(path.join(demo, '..', '.env'), 'utf8')).GEMINI_API_KEY?.trim();
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw new Error('Could not read the repository .env file');
  }
}

function wav(pcm) {
  if (pcm.length === 0 || pcm.length % 2 !== 0) throw new Error('Invalid PCM data');
  const header = Buffer.alloc(44);
  header.write('RIFF');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(24_000, 24);
  header.writeUInt32LE(48_000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function gemini(text, key, voiceName) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({
      contents: [{ parts: [{ text: `Read this English narration as written, calmly and clearly, around 150 words per minute:\n\n${text}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
      },
    }),
  });
  if (!response.ok) throw new Error(`Gemini returned HTTP ${response.status}`);
  const result = await response.json();
  const parts = result.candidates?.[0]?.content?.parts ?? [];
  const pcm = parts.filter((part) => part.inlineData?.data)
    .map((part) => Buffer.from(part.inlineData.data, 'base64'));
  return wav(Buffer.concat(pcm));
}

const speechCommand = Buffer.from(`
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
$scene = [Console]::In.ReadToEnd() | ConvertFrom-Json
Add-Type -AssemblyName System.Speech
$speech = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $speech.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::NotSet, [System.Speech.Synthesis.VoiceAge]::NotSet, 0, [cultureinfo]'en-US')
  $speech.Rate = 0
  $speech.SetOutputToWaveFile($scene.file)
  $speech.Speak($scene.text)
} finally {
  $speech.Dispose()
}
`, 'utf16le').toString('base64');

async function windows(text, file) {
  const { code, stderr } = await run('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-EncodedCommand', speechCommand,
  ], { input: JSON.stringify({ text, file }) });
  if (code !== 0) throw new Error(`Windows speech exited with code ${code}\n${stderr.trim()}`);
}

async function main() {
  const { values } = parseArgs({ options: {
    engine: { type: 'string' },
    voice: { type: 'string', default: 'Kore' },
  } });
  if (values.engine && !['gemini', 'windows'].includes(values.engine)) {
    throw new Error('--engine must be gemini or windows');
  }
  const narration = await scenes();
  await mkdir(path.dirname(voicePath(narration[0].id)), { recursive: true });
  const key = values.engine === 'windows' ? undefined : await apiKey();
  if (values.engine === 'gemini' && !key) throw new Error('Set GEMINI_API_KEY to use --engine gemini');

  if (key) {
    try {
      // Synthesize the whole take before writing it so fallback uses one voice throughout.
      const takes = [];
      for (const { id, text } of narration) {
        console.log(`Synthesizing ${id} with Gemini`);
        takes.push(await gemini(text, key, values.voice));
      }
      for (const [index, { id }] of narration.entries()) await writeFile(voicePath(id), takes[index]);
    } catch (error) {
      const status = /^Gemini returned HTTP \d{3}$/.test(error.message) ? ` (${error.message})` : '';
      if (values.engine === 'gemini') throw new Error(`Gemini synthesis failed${status}`);
      console.warn(`Gemini synthesis failed${status}. Using Windows speech for all scenes.`);
      for (const { id, text } of narration) await windows(text, voicePath(id));
    }
  } else {
    for (const { id, text } of narration) await windows(text, voicePath(id));
  }

  for (const { id } of narration) console.log(`${id}: ${(await seconds(voicePath(id))).toFixed(2)} s`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

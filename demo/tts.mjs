import { lang } from './common.mjs';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, parseEnv } from 'node:util';
import { demo, run, scenes, seconds, voicePath } from './common.mjs';

const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';

// GEMINI_API_KEY, then GEMINI_API_KEY_2, _3 ... as fallbacks when a key hits its daily quota.
const keysOf = (env) => Object.entries(env).filter(([name, value]) => /^GEMINI_API_KEY(_\d+)?$/.test(name) && value?.trim())
  .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([, value]) => value.trim());

async function apiKey() {
  if (keysOf(process.env).length) return keysOf(process.env);
  try {
    const keys = keysOf(parseEnv(await readFile(path.join(demo, '..', '.env'), 'utf8')));
    return keys.length ? keys : undefined;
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

async function gemini(text, keys, voiceName) {
  for (const [index, key] of keys.entries()) {
    try {
      const take = await geminiWith(text, key, voiceName);
      await new Promise((resolve) => setTimeout(resolve, 22_000)); // stay under the free-tier per-minute limit
      return take;
    } catch (error) {
      if (index === keys.length - 1 || !/HTTP (401|403|429)$/.test(error.message)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      console.warn(`Gemini key ${index + 1}: ${error.message}, trying the next key`);
    }
  }
}

async function geminiWith(text, key, voiceName) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({
      contents: [{ parts: [{ text: lang === 'tr'
        ? `Aşağıdaki Türkçe anlatımı yazıldığı gibi, doğal, sıcak ve profesyonel bir belgesel anlatıcısı tonuyla, net ve akıcı oku:\n\n${text}`
        : `Read this English narration as written, calmly and clearly, around 150 words per minute:\n\n${text}` }] }],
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
    // Keep scenes already synthesized (daily quotas are small): only the missing ones are requested.
    resume: { type: 'boolean', default: false },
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
      // With --resume each take is written as soon as it arrives, so a quota error loses nothing.
      const takes = [];
      for (const [index, { id, text }] of narration.entries()) {
        if (values.resume && existsSync(voicePath(id))) {
          console.log(`Keeping ${id}`);
          takes.push(undefined);
          continue;
        }
        console.log(`Synthesizing ${id} with Gemini`);
        // Rotate the starting key so each key stays under its per-minute limit.
        const turn = index % key.length;
        const take = await gemini(text, [...key.slice(turn), ...key.slice(0, turn)], values.voice);
        if (values.resume) await writeFile(voicePath(id), take);
        takes.push(take);
      }
      for (const [index, { id }] of narration.entries()) if (takes[index]) await writeFile(voicePath(id), takes[index]);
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

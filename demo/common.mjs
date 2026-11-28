import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';

export const demo = fileURLToPath(new URL('.', import.meta.url));
export const out = path.join(demo, 'out');
export const fps = 30;
export const liveUrl = 'https://hsankc.github.io/traffic-bet/';
// DEMO_LANG=tr builds the Turkish cut: Turkish UI, narration, captions and file names.
export const lang = process.env.DEMO_LANG === 'tr' ? 'tr' : 'en';
const suffix = lang === 'en' ? '' : `-${lang}`;
export const videoName = `crossline-demo${suffix}.mp4`;
export const voicePath = (id) => path.join(out, `vo${suffix}`, `${id}.wav`);
// DEMO_SCENES=en reuses the English screen recordings for another narration.
const sceneSuffix = process.env.DEMO_SCENES === 'en' ? '' : suffix;
export const scenePath = (id) => path.join(out, `scenes${sceneSuffix}`, `${id}.mp4`);

export async function scenes() {
  return JSON.parse(await readFile(path.join(demo, lang === 'en' ? 'voiceover.json' : `voiceover.${lang}.json`), 'utf8'));
}

export function run(command, args, { input, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-16_384); });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stderr }));
    child.stdin.on('error', (error) => { if (error.code !== 'EPIPE') reject(error); });
    child.stdin.end(input);
  });
}

export async function encode(args, options) {
  const { code, stderr } = await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], options);
  if (code !== 0) throw new Error(`FFmpeg exited with code ${code}\n${stderr.trim()}`);
}

export async function seconds(file) {
  // ffmpeg-static bundles FFmpeg only. An input-only invocation reports the duration.
  const { stderr } = await run(ffmpeg, ['-hide_banner', '-i', file]);
  const match = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
  if (!match) throw new Error(`Could not read duration of ${file}\n${stderr.trim()}`);
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

// Each scene runs at least its narration plus room for the cross-fade into the next scene.
export const TRANSITION = 0.5;
export const framesFor = (minimum, voice) => Math.ceil(Math.max(minimum, voice + TRANSITION + 0.3) * fps);

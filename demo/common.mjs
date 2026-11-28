import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';

export const demo = fileURLToPath(new URL('.', import.meta.url));
export const out = path.join(demo, 'out');
export const fps = 30;
export const liveUrl = 'https://hsankc.github.io/traffic-bet/';
export const voicePath = (id) => path.join(out, 'vo', `${id}.wav`);
export const scenePath = (id) => path.join(out, 'scenes', `${id}.mp4`);

export async function scenes() {
  return JSON.parse(await readFile(path.join(demo, 'voiceover.json'), 'utf8'));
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

// FFmpeg reports hundredths of a second. Allow for its rounding before snapping to frames.
export const framesFor = (minimum, voice) => Math.ceil(Math.max(minimum, voice + 0.005) * fps);

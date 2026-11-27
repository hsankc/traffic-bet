import { spawn } from 'node:child_process';
import { once } from 'node:events';
import ffmpegPath from 'ffmpeg-static';

export interface Frame {
  t: number;
  width: number;
  height: number;
  data: Uint8Array;
}

export type Roi = [x0: number, y0: number, x1: number, y1: number];

export async function probeVideo(path: string): Promise<{ width: number; height: number; duration: number }> {
  if (!ffmpegPath) throw new Error('ffmpeg-static has no binary for this platform');

  const ffmpeg = spawn(ffmpegPath, ['-hide_banner', '-i', path], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  ffmpeg.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });
  // With no output specified, ffmpeg exits non-zero after printing stream metadata.
  await once(ffmpeg, 'close');
  const duration = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
  const stream = /^\s*Stream #.*?: Video: ([^\r\n]*)/m.exec(stderr);
  const size = /,\s+(\d+)x(\d+)(?=[\s,]|$)/.exec(stream?.[1] ?? '');
  if (!duration || !size) throw new Error(`Cannot probe video "${path}": ${stderr.trim()}`);
  return {
    width: Number(size[1]),
    height: Number(size[2]),
    duration: Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3]),
  };
}

export function pixelRoi({ width, height }: Frame, [x0, y0, x1, y1]: Roi) {
  const left = Math.floor(x0 * width);
  const top = Math.floor(y0 * height);
  return {
    x: left,
    y: top,
    width: Math.ceil(x1 * width) - left,
    height: Math.ceil(y1 * height) - top,
  };
}

export async function readFrames(
  path: string,
  width: number,
  height: number,
  sampleFps = 10,
): Promise<Frame[]> {
  if (!ffmpegPath) throw new Error('ffmpeg-static has no binary for this platform');

  const ffmpeg = spawn(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-nostdin',
    '-i', path, '-map', '0:v:0', '-vf', `fps=${sampleFps}`,
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  ffmpeg.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });

  const frameBytes = width * height * 3;
  const frames: Frame[] = [];
  let data = new Uint8Array(frameBytes);
  let filled = 0;
  async function readOutput() {
    for await (const chunk of ffmpeg.stdout as AsyncIterable<Buffer>) {
      let offset = 0;
      while (offset < chunk.length) {
        const length = Math.min(frameBytes - filled, chunk.length - offset);
        data.set(chunk.subarray(offset, offset + length), filled);
        offset += length;
        filled += length;
        if (filled === frameBytes) {
          frames.push({ t: frames.length / sampleFps, width, height, data });
          data = new Uint8Array(frameBytes);
          filled = 0;
        }
      }
    }
  }

  const [[code, signal]] = await Promise.all([once(ffmpeg, 'close'), readOutput()]);
  if (code !== 0) throw new Error(`ffmpeg failed (${signal ?? code}): ${stderr.trim()}`);
  if (filled !== 0) throw new Error('ffmpeg emitted an incomplete RGB frame');
  if (frames.length === 0) throw new Error('ffmpeg emitted no frames');
  return frames;
}

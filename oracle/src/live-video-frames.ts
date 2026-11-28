import { spawn } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import type { Frame } from './frames.ts';

// Frames per second sampled for counting. 3 fits YOLOX-S on this CPU; YOLOX_MODEL=nano/tiny allow 10.
export const VIDEO_FPS = Number(process.env.VIDEO_FPS ?? 3);

/** PPM supplies the decoded dimensions without a second connection to the camera. */
export async function* videoFrames(
  input: string, live: boolean, duration = 60, { fps = VIDEO_FPS, loop = true } = {},
): AsyncGenerator<Frame> {
  if (!ffmpegPath) throw new Error('ffmpeg-static has no binary for this platform');
  const inputOptions = live
    ? ['-rw_timeout', '10000000', '-live_start_index', '-2', '-readrate', '1']
    : loop ? ['-stream_loop', '-1'] : [];
  const ffmpeg = spawn(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-threads', '1', ...inputOptions,
    '-i', input, '-map', '0:v:0', '-an', '-filter_threads', '1',
    '-vf', `fps=${fps},scale='min(640,iw)':-1`,
    ...(!live ? ['-t', String(duration)] : []),
    '-c:v', 'ppm', '-threads:v', '1', '-f', 'image2pipe', 'pipe:1',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  let spawnError: Error | undefined;
  ffmpeg.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr = (stderr + chunk).slice(-2000); });
  ffmpeg.on('error', error => { spawnError = error; });
  const exited = new Promise<number | null>(resolve => ffmpeg.once('close', resolve));
  const watchdog = live ? setTimeout(() => ffmpeg.kill(), 25_000) : undefined;
  let buffer: Buffer = Buffer.alloc(0);
  let width = 0;
  let height = 0;
  let frameBytes = 0;
  let index = 0;
  try {
    for await (const chunk of ffmpeg.stdout as AsyncIterable<Buffer>) {
      buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
      for (;;) {
        if (!frameBytes) {
          const header = /^P6\s+(\d+)\s+(\d+)\s+255\n/.exec(buffer.toString('ascii', 0, 64));
          if (!header) {
            if (buffer.length >= 64) throw new Error('Invalid ffmpeg PPM header');
            break;
          }
          [, width, height] = header.map(Number);
          if (width < 1 || width > 640 || height < 1 || height > 2160) throw new Error('Invalid video dimensions');
          frameBytes = width * height * 3;
          buffer = buffer.subarray(header[0].length);
        }
        if (buffer.length < frameBytes) break;
        const data = buffer.subarray(0, frameBytes);
        buffer = buffer.subarray(frameBytes);
        frameBytes = 0;
        watchdog?.refresh();
        const t = live ? Date.now() / 1000 : index / fps;
        index++;
        yield { t, width, height, data };
        if (!buffer.length) break;
      }
    }
    const code = await exited;
    if (spawnError) throw spawnError;
    if (code !== 0 || buffer.length || frameBytes || !index) {
      throw new Error(`ffmpeg stopped (${code ?? 'signal'}): ${stderr.trim() || 'incomplete or missing frames'}`);
    }
  } finally {
    clearTimeout(watchdog);
    if (ffmpeg.exitCode === null && ffmpeg.signalCode === null) ffmpeg.kill();
    await exited;
  }
}

import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { encode, fps, framesFor, liveUrl, out, scenePath, scenes, seconds, voicePath } from './common.mjs';

const repoUrl = 'https://github.com/hsankc/traffic-bet';
const program = 'DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D';
const cards = {
  title: ["Crossline — bet on the world's traffic", 'DEMO  /  SOLANA DEVNET  /  TEST SOL'],
  why: ['Why Solana', 'Fast confirmations  ·  Sub-cent fees  ·  Auditable escrow'],
  closing: ['Crossline', repoUrl, liveUrl, `Devnet program  ${program}`, 'DEMO  /  TEST SOL ONLY'],
};
const captions = {
  intro: 'Crossline  /  Solana devnet demo',
  landing: 'One round about every minute',
  live: 'Live round  /  Under, Range or Over',
  proof: 'Round proof  /  Evidence hash and browser recount',
  cameras: 'Louisiana DOTD  /  Public traffic cameras',
  host: 'Host a camera  /  50% of the round fee',
  how: 'Fair play  /  Challenge window and refunds',
};

function draw(file, { size, x = '(w-tw)/2', y, bold = false, color = '0xf5e9d5' }) {
  const font = bold ? 'segoeuib.ttf' : 'segoeui.ttf';
  return `drawtext=fontfile='C\\:/Windows/Fonts/${font}':textfile=${file}:expansion=none:fontsize=${size}:fontcolor=${color}:x=${x}:y=${y}`;
}

async function decorate(folder, id) {
  if (!Object.hasOwn(cards, id)) {
    const file = `${id}.txt`;
    await writeFile(path.join(folder, file), captions[id]);
    return [
      'drawbox=x=48:y=h-76:w=600:h=44:color=0x090909@0.9:t=fill',
      'drawbox=x=48:y=h-76:w=3:h=44:color=0xe5b75f:t=fill',
      draw(file, { size: 24, x: 65, y: 'h-65' }),
    ];
  }

  const lines = cards[id];
  const start = id === 'closing' ? 320 : 442;
  const filters = [`drawbox=x=904:y=${start - 42}:w=112:h=3:color=0xe5b75f:t=fill`];
  for (const [index, line] of lines.entries()) {
    const file = `${id}-${index}.txt`;
    await writeFile(path.join(folder, file), line);
    filters.push(draw(file, index === 0
      ? { size: id === 'title' ? 78 : 92, y: start, bold: true, color: '0xe5b75f' }
      : { size: id === 'closing' ? 34 : 36, y: start + 130 + (index - 1) * 58 }));
  }
  return filters;
}

async function main() {
  const timeline = await Promise.all((await scenes()).map(async ({ id, minSeconds }) => {
    const voice = await seconds(voicePath(id));
    const expected = framesFor(minSeconds, voice);
    if (Object.hasOwn(cards, id)) return { id, frames: expected, card: true };
    const frames = Math.round(await seconds(scenePath(id)) * fps);
    if (frames !== expected) throw new Error(`${id}: scene length does not match the narration. Re-run record.mjs.`);
    return { id, frames, card: false };
  }));
  const totalFrames = timeline.reduce((sum, scene) => sum + scene.frames, 0);
  const total = totalFrames / fps;
  if (total > 175) throw new Error(`Run time ${total.toFixed(2)} s exceeds the 175 s limit`);

  const folder = await mkdtemp(path.join(out, 'build-'));
  try {
    const inputs = [];
    const tracks = [];
    for (const [index, { id, frames, card }] of timeline.entries()) {
      const duration = frames / fps;
      const samples = frames * (48_000 / fps);
      if (card) {
        inputs.push('-f', 'lavfi', '-i', `color=c=0x090909:s=1920x1080:r=${fps}:d=${duration.toFixed(6)}`);
      } else {
        inputs.push('-i', scenePath(id));
      }
      inputs.push('-i', voicePath(id));
      const filters = await decorate(folder, id);
      tracks.push(`[${index * 2}:v]setsar=1,format=yuv420p,trim=end_frame=${frames},settb=1/${fps},setpts=N,${filters.join(',')}[v${index}]`);
      tracks.push(`[${index * 2 + 1}:a]aresample=48000,aformat=channel_layouts=mono,apad=whole_len=${samples},atrim=end_sample=${samples},asetpts=N/SR/TB[a${index}]`);
    }
    const pairs = timeline.map((_, index) => `[v${index}][a${index}]`).join('');
    tracks.push(`${pairs}concat=n=${timeline.length}:v=1:a=1[video][audio]`);
    tracks.push(`[video]fps=${fps},fade=t=in:d=0.4,fade=t=out:st=${(total - 0.5).toFixed(6)}:d=0.5[v]`);
    tracks.push(`[audio]loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000,afade=t=in:d=0.08,afade=t=out:st=${(total - 0.35).toFixed(6)}:d=0.35[a]`);
    await writeFile(path.join(folder, 'filters.txt'), tracks.join(';\n'));
    console.log(`Building ${total.toFixed(2)} s at 1920×1080`);
    await encode([
      ...inputs, '-filter_complex_threads', '2', '-filter_complex_script', 'filters.txt', '-map', '[v]', '-map', '[a]',
      '-t', total.toFixed(6),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', 'crossline-demo.mp4',
    ], { cwd: folder });
    const rendered = path.join(folder, 'crossline-demo.mp4');
    if (await seconds(rendered) > 175) throw new Error('Encoded video exceeds the 175 s limit');
    const result = path.join(out, 'crossline-demo.mp4');
    await rename(rendered, result);
    console.log(result);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

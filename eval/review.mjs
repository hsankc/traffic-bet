// Builds eval/review/sayim-klipleri.mp4: every clip in eval/clips, enlarged, with its camera's gold
// counting line drawn and a label, for a person to count vehicles crossing the line (ground truth).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import ffmpeg from 'ffmpeg-static';

const root = path.resolve(import.meta.dirname, '..');
const clips = path.join(root, 'eval', 'clips');
const out = path.join(root, 'eval', 'review');
mkdirSync(out, { recursive: true });
const streams = JSON.parse(readFileSync(path.join(root, 'collab', 'streams.json'), 'utf8'));
const zones = new Map((Array.isArray(streams) ? streams : streams.streams).map((s) => [s.id, s]));
const W = 960, H = 720;
const run = (args) => execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

const parts = [];
// Optional argument: only clips whose name starts with it (e.g. id-yogya).
const only = process.argv[2] ?? '';
for (const file of readdirSync(clips).filter((f) => f.endsWith('.ts') && f.startsWith(only)).sort()) {
  const id = file.replace(/-\d+\.ts$/, '');
  const n = file.match(/-(\d+)\.ts$/)[1];
  const cam = zones.get(id);
  if (!cam?.zone?.line) continue;
  const [a, b, c, d] = cam.zone.line;
  const [x1, y1, x2, y2] = [a * W, b * H, c * W, d * H];
  const len = Math.hypot(x2 - x1, y2 - y1);
  // Transparent overlay with a 4 px gold segment.
  const line = path.join(out, `${id}-line.png`);
  const near = `lt(abs((${x2 - x1})*(${y1}-Y)-(${x1}-X)*(${y2 - y1}))/${len},2.5)*between(X,${Math.min(x1, x2) - 2},${Math.max(x1, x2) + 2})*between(Y,${Math.min(y1, y2) - 3},${Math.max(y1, y2) + 3})`;
  run(['-f', 'lavfi', '-i', `color=c=black:s=${W}x${H}`, '-frames:v', '1', '-vf',
    `format=rgba,geq=r='245':g='197':b='24':a='255*${near}'`, line]);
  const label = path.join(out, `${id}-${n}.txt`);
  writeFileSync(label, `${cam.city}  ·  ${cam.title}  ·  Klip ${n}`);
  const part = path.join(out, `${id}-${n}.mp4`);
  run(['-i', path.join(clips, file), '-i', line, '-filter_complex',
    `[0:v]scale=${W}:${H},setsar=1[v];[v][1:v]overlay=0:0,drawtext=fontfile='C\\:/Windows/Fonts/segoeuib.ttf':textfile='${label.replace(/\\/g, '/').replace(':', '\\:')}':fontsize=30:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=10:x=20:y=H-60,fps=30,format=yuv420p[o]`,
    '-map', '[o]', '-an', '-t', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', part]);
  parts.push(part);
  console.log(`ready ${id}-${n}`);
}
writeFileSync(path.join(out, 'list.txt'), parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
run(['-f', 'concat', '-safe', '0', '-i', path.join(out, 'list.txt'), '-c', 'copy', '-movflags', '+faststart',
  path.join(out, `sayim-klipleri${only ? '-' + only : ''}.mp4`)]);
console.log(path.join(out, `sayim-klipleri${only ? '-' + only : ''}.mp4`));

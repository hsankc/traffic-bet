// README images in docs/images: banner, logo, QR code, screenshots, card frames and two GIFs,
// all taken from the demo recordings in out/. Run after record.mjs, cards.mjs and brand-images.
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { demo, encode, liveUrl, out } from './common.mjs';

const images = path.join(demo, '..', 'docs', 'images');
await mkdir(images, { recursive: true });
const to = (name) => path.join(images, name);

await encode(['-i', path.join(out, 'brand', 'banner3.png'), '-vf', 'scale=1800:-2', to('banner.png')]);
await encode(['-i', path.join(out, 'brand', 'logo2.png'), '-vf', 'scale=320:-1', to('logo.png')]);
await encode(['-i', path.join(out, 'brand', 'thumbnail.jpg'), '-q:v', '3', to('thumbnail.jpg')]);
await QRCode.toFile(to('qr.png'), liveUrl, { width: 360, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0b0a08', light: '#f5efe2' } });

// Screenshots of the deployed site (devnet, test SOL), one frame from each recorded scene.
const shots = { live: ['wallet', 6], replay: ['replay', 9], history: ['history', 3], proof: ['proof', 6], explorer: ['explorer', 5], leaderboard: ['leaderboard', 3], landing: ['landing', 2.5] };
for (const [name, [scene, at]] of Object.entries(shots)) {
  await encode(['-ss', String(at), '-i', path.join(out, 'scenes', `${scene}.mp4`), '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3', to(`shot-${name}.jpg`)]);
}
// Motion-graphics cards from the demo video, on their last frame.
const cards = { how: 320, why: 320, roadmap: ['future', 400], closing: 300 };
for (const [name, frame] of Object.entries(cards)) {
  const [scene, n] = Array.isArray(frame) ? frame : [name, frame];
  await encode(['-i', path.join(out, 'scenes-cards', `${scene}.mp4`), '-vf', `select='eq(n\\,${n})',scale=1280:-2`, '-frames:v', '1', '-q:v', '3', to(`card-${name}.jpg`)]);
}

// GIFs: the vision count on the recorded replay (cropped to the camera), and the pipeline card animating.
const gif = (input, start, secs, filter, name) => encode(['-ss', String(start), '-t', String(secs), '-i', input, '-filter_complex',
  `[0:v]${filter},fps=12,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, '-loop', '0', to(name)]);
await gif(path.join(out, 'scenes', 'replay.mp4'), 1.5, 8, 'crop=iw*0.47:ih*0.47:iw*0.168:ih*0.095,scale=720:-2:flags=lanczos', 'counting.gif');
await gif(path.join(out, 'scenes-cards', 'how.mp4'), 0.6, 5.4, 'scale=880:-2:flags=lanczos', 'pipeline.gif');
console.log(images);

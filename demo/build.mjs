import { existsSync } from 'node:fs';
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { lang, videoName, encode, fps, framesFor, liveUrl, out, scenePath, scenes, seconds, TRANSITION, voicePath } from './common.mjs';

const repoUrl = 'https://github.com/hsankc/traffic-bet';
const program = 'DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D';
const cardsEn = {
  title: ["Crossline — bet on the world's traffic", 'DEMO  /  SOLANA DEVNET  /  TEST SOL'],
  why: ['Why Solana', 'Fast confirmations  ·  Sub-cent fees  ·  Auditable escrow'],
  closing: ['Crossline', repoUrl, liveUrl, `Devnet program  ${program}`, 'DEMO  /  TEST SOL ONLY'],
};
const captionsEn = {
  intro: 'Crossline  /  Solana devnet demo',
  landing: 'One round about every minute',
  live: 'Live round  /  Under, Range or Over',
  wallet: 'Wallet bet  /  Real devnet transaction, test SOL',
  replay: 'Recorded replay  /  How the count works',
  proof: 'Round proof  /  Evidence hash and browser recount',
  cameras: 'Public traffic cameras',
  host: 'Host a camera  /  50% of the round fee',
  how: 'Fair play  /  Challenge window and refunds',
};
const cardsTr = {
  title: ['Crossline — dünyanın trafiğine bahis', 'DEMO  /  SOLANA DEVNET  /  TEST SOL'],
  why: ['Neden Solana', 'Hızlı onay  ·  Kuruştan düşük ücret  ·  Denetlenebilir kasa'],
  closing: ['Crossline', repoUrl, liveUrl, `Devnet programı  ${program}`, 'DEMO  /  YALNIZCA TEST SOL'],
};
const captionsTr = {
  intro: 'Crossline  /  Solana devnet demosu',
  landing: 'Yaklaşık her dakika bir tur',
  live: 'Canlı tur  /  Alt, Aralık veya Üst',
  wallet: 'Cüzdanla bahis  /  Gerçek devnet işlemi, test SOL',
  replay: 'Kayıtlı tekrar  /  Sayım nasıl çalışır',
  proof: 'Tur kanıtı  /  Kanıt özeti ve tarayıcıda yeniden sayım',
  cameras: 'Halka açık trafik kameraları',
  host: 'Kamera ekle  /  Tur ücretinin yüzde 50’si',
  how: 'Adil oyun  /  İtiraz süresi ve iadeler',
};
const cards = lang === 'tr' ? cardsTr : cardsEn;
const captions = lang === 'tr' ? captionsTr : captionsEn;

// Camera move per screen recording: zoom and focus point (fractions of the frame), start -> end.
const moves = {
  intro: [[1, 0.5, 0.5], [1.06, 0.5, 0.48]],
  landing: [[1.05, 0.5, 0.45], [1, 0.5, 0.5]],
  live: [[1, 0.5, 0.45], [1.14, 0.5, 0.36]],
  wallet: [[1.02, 0.55, 0.45], [1.08, 0.52, 0.6]],
  replay: [[1.02, 0.5, 0.42], [1.16, 0.5, 0.36]],
  proof: [[1.08, 0.5, 0.45], [1.02, 0.5, 0.5]],
  cameras: [[1, 0.5, 0.5], [1.07, 0.5, 0.42]],
  host: [[1.06, 0.62, 0.45], [1, 0.5, 0.5]],
  how: [[1, 0.5, 0.5], [1.07, 0.45, 0.45]],
};
// Transition into each scene.
const into = {
  intro: 'fadeblack', landing: 'smoothup', live: 'smoothleft', wallet: 'slideleft', replay: 'circleopen',
  proof: 'smoothleft', cameras: 'smoothup', host: 'smoothleft', how: 'smoothleft', why: 'fadeblack', closing: 'fade',
};

const font = (bold) => `fontfile='C\\:/Windows/Fonts/${bold ? 'segoeuib.ttf' : 'segoeui.ttf'}'`;
const ease = (p) => `(${p})*(${p})*(3-2*(${p}))`;
const ramp = (from, secs) => `min(1,max(0,(t-${from})/${secs}))`;

function zoom(id, frames) {
  const [[z0, x0, y0], [z1, x1, y1]] = moves[id] ?? [[1, 0.5, 0.5], [1.05, 0.5, 0.5]];
  const e = ease(`on/${Math.max(1, frames - 1)}`);
  const lerp = (a, b) => `(${a}+(${b - a})*${e})`;
  // Upscale first so the slow move lands on sub-pixel positions instead of stepping.
  return [
    'scale=2880:1620:flags=bicubic',
    `zoompan=z='${lerp(z0, z1)}':x='max(0,min(iw-iw/zoom,${lerp(x0, x1)}*iw-iw/zoom/2))':y='max(0,min(ih-ih/zoom,${lerp(y0, y1)}*ih-ih/zoom/2))':d=1:s=1920x1080:fps=${fps}`,
  ];
}

async function decorate(folder, id, duration) {
  if (!Object.hasOwn(cards, id)) {
    const file = `${id}.txt`;
    await writeFile(path.join(folder, file), captions[id]);
    // Lower third slides in after the transition and fades before the next one.
    const show = `min(${ramp(0.7, 0.45)},max(0,(${(duration - TRANSITION - 0.1).toFixed(3)}-t)/0.35))`;
    return [
      `drawtext=${font(false)}:textfile=${file}:expansion=none:fontsize=26:fontcolor=0xf5e9d5:box=1:boxcolor=0x090909@0.88:boxborderw=18:x='74-48*(1-${show})':y=h-92:alpha='${show}'`,
      `drawbox=x=56:y=h-110:w=4:h=62:color=0xe5b75f:t=fill:enable='between(t,1.15,${(duration - TRANSITION - 0.4).toFixed(3)})'`,
    ];
  }
  const lines = cards[id];
  const start = id === 'closing' ? 320 : 442;
  const filters = [`drawbox=x=904:y=${start - 42}:w=112:h=3:color=0xe5b75f:t=fill:enable='gte(t,0.25)'`];
  for (const [index, line] of lines.entries()) {
    const file = `${id}-${index}.txt`;
    await writeFile(path.join(folder, file), line);
    const a = ramp((0.35 + index * 0.28).toFixed(2), 0.5);
    const y = index === 0 ? start : start + 130 + (index - 1) * 58;
    const size = index === 0 ? (id === 'title' ? 78 : 92) : (id === 'closing' ? 34 : 36);
    filters.push(`drawtext=${font(index === 0)}:textfile=${file}:expansion=none:fontsize=${size}:fontcolor=${index === 0 ? '0xe5b75f' : '0xf5e9d5'}:x=(w-tw)/2:y='${y}+28*(1-${ease(a)})':alpha='${a}'`);
  }
  return filters;
}

async function main() {
  let timeline = await Promise.all((await scenes()).map(async ({ id, minSeconds }) => {
    const voice = await seconds(voicePath(id));
    const expected = framesFor(minSeconds, voice);
    if (Object.hasOwn(cards, id)) return { id, frames: expected, card: true };
    if (id === 'wallet' && !existsSync(scenePath(id))) { console.warn('No wallet scene recorded; leaving it out'); return null; }
    // A recording shorter than its narration holds its last frame (the camera move keeps going); a longer one is cut.
    return { id, frames: expected, card: false };
  }));
  timeline = timeline.filter(Boolean);
  // Scenes overlap by one transition each; narration starts once the transition has finished.
  let cursor = 0;
  for (const scene of timeline) {
    scene.start = cursor;
    cursor += scene.frames / fps - TRANSITION;
  }
  const total = cursor + TRANSITION;
  if (total > 175) throw new Error(`Run time ${total.toFixed(2)} s exceeds the 175 s limit`);

  const folder = await mkdtemp(path.join(out, 'build-'));
  try {
    // 1) Each scene on its own: camera move, captions, constant 1080p30. Keeps memory low.
    for (const [index, { id, frames, card }] of timeline.entries()) {
      const duration = frames / fps;
      const source = card
        ? ['-f', 'lavfi', '-i', `gradients=s=1920x1080:r=${fps}:d=${duration.toFixed(6)}:c0=0x070707:c1=0x241c0c:x0=0:y0=0:x1=1920:y1=1080:speed=0.004`]
        : ['-i', scenePath(id)];
      const filters = [...(card ? [] : zoom(id, frames)), ...await decorate(folder, id, duration)];
      await writeFile(path.join(folder, `scene-${index}.txt`),
        `[0:v]setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=30,trim=end_frame=${frames},setpts=N/(${fps}*TB),${filters.join(',')},fps=${fps},format=yuv420p,setsar=1[v]`);
      console.log(`Rendering ${id}`);
      await encode([...source, '-filter_complex_script', `scene-${index}.txt`, '-map', '[v]', '-frames:v', String(frames),
        '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', `scene-${index}.mp4`], { cwd: folder });
    }

    // 2) Transitions between the rendered scenes (video only).
    const chain = timeline.map((_, index) => `[${index}:v]settb=1/${fps},setpts=N[v${index}]`);
    let video = 'v0';
    for (let index = 1; index < timeline.length; index++) {
      chain.push(`[${video}][v${index}]xfade=transition=${into[timeline[index].id] ?? 'fade'}:duration=${TRANSITION}:offset=${timeline[index].start.toFixed(6)}[x${index}]`);
      video = `x${index}`;
    }
    chain.push(`[${video}]fade=t=in:d=0.15,fade=t=out:st=${(total - 0.6).toFixed(6)}:d=0.6[v]`);
    await writeFile(path.join(folder, 'video.txt'), chain.join(';\n'));
    console.log(`Joining ${timeline.length} scenes, ${total.toFixed(2)} s`);
    await encode([...timeline.flatMap((_, index) => ['-i', `scene-${index}.mp4`]), '-filter_complex_script', 'video.txt',
      '-map', '[v]', '-t', total.toFixed(6), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', 'video.mp4'],
    { cwd: folder });

    // 3) Narration: each scene's voice starts once the transition into it has finished.
    const voices = timeline.map(({ start }, index) =>
      `[${index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,adelay=${Math.round((index === 0 ? 0.3 : start + TRANSITION) * 1000)}[a${index}]`);
    voices.push(`${timeline.map((_, index) => `[a${index}]`).join('')}amix=inputs=${timeline.length}:normalize=0:duration=longest,apad,atrim=end=${total.toFixed(6)},loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000,afade=t=in:d=0.08,afade=t=out:st=${(total - 0.4).toFixed(6)}:d=0.4[a]`);
    await writeFile(path.join(folder, 'audio.txt'), voices.join(';\n'));
    await encode([...timeline.flatMap(({ id }) => ['-i', voicePath(id)]), '-filter_complex_script', 'audio.txt',
      '-map', '[a]', '-t', total.toFixed(6), '-c:a', 'aac', '-b:a', '160k', 'audio.m4a'], { cwd: folder });

    // 4) Mux.
    await encode(['-i', 'video.mp4', '-i', 'audio.m4a', '-map', '0:v', '-map', '1:a', '-c', 'copy', '-t', total.toFixed(6),
      '-movflags', '+faststart', videoName], { cwd: folder });
    const rendered = path.join(folder, videoName);
    if (await seconds(rendered) > 175.5) throw new Error('Encoded video exceeds the 175 s limit');
    const result = path.join(out, videoName);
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

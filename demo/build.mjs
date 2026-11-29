import { existsSync } from 'node:fs';
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { lang, videoName, encode, fps, framesFor, out, scenePath, scenes, seconds, TRANSITION, voicePath } from './common.mjs';

// Designed motion-graphics scenes come from cards.mjs; the rest are screen recordings from record.mjs.
const designed = new Set(['trailer', 'how', 'why', 'future', 'closing']);
// DEMO_SCENES=en also keeps the English cards and labels (Turkish narration over the English visuals).
const sfx = lang === 'en' || process.env.DEMO_SCENES === 'en' ? '' : `-${lang}`;
const cardPath = (id) => path.join(out, `scenes-cards${sfx}`, `${id}.mp4`);
const lowerThird = (id) => path.join(out, `lt${sfx}`, `${id}.png`);

// Camera move per screen recording: zoom and focus point (fractions of the frame), start -> end.
const moves = {
  intro: [[1, 0.5, 0.5], [1.08, 0.5, 0.46]],
  landing: [[1.06, 0.5, 0.45], [1, 0.5, 0.5]],
  live: [[1, 0.5, 0.45], [1.14, 0.5, 0.36]],
  wallet: [[1.02, 0.55, 0.45], [1.1, 0.52, 0.6]],
  replay: [[1.02, 0.5, 0.42], [1.18, 0.5, 0.36]],
  history: [[1.1, 0.42, 0.3], [1.02, 0.5, 0.5]],
  proof: [[1.1, 0.4, 0.35], [1.04, 0.55, 0.45]],
  explorer: [[1.12, 0.36, 0.3], [1.04, 0.45, 0.55]],
  leaderboard: [[1.12, 0.45, 0.32], [1.02, 0.5, 0.45]],
  cameras: [[1, 0.5, 0.5], [1.1, 0.5, 0.42]],
  host: [[1.08, 0.62, 0.45], [1, 0.5, 0.5]],
};
// Transition into each scene.
const into = {
  intro: 'zoomin', landing: 'smoothup', live: 'smoothleft', wallet: 'slideleft', replay: 'circleopen', history: 'smoothleft',
  proof: 'smoothup', explorer: 'smoothleft', leaderboard: 'slideup', cameras: 'circleopen', host: 'smoothleft',
  how: 'fadeblack', why: 'smoothup', future: 'smoothleft', closing: 'fadeblack',
};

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

async function main() {
  let timeline = await Promise.all((await scenes()).map(async ({ id, minSeconds, silent }) => {
    const voice = silent ? 0 : await seconds(voicePath(id));
    const frames = framesFor(minSeconds, voice);
    if (designed.has(id)) return { id, frames, silent, source: cardPath(id), card: true };
    if (id === 'wallet' && !existsSync(scenePath(id))) { console.warn('No wallet scene recorded; leaving it out'); return null; }
    // A recording shorter than its narration holds its last frame (the camera move keeps going); a longer one is cut.
    return { id, frames, silent, source: scenePath(id), card: false };
  }));
  timeline = timeline.filter(Boolean);
  // Scenes overlap by one transition each; narration starts once the transition has finished.
  let cursor = 0;
  for (const scene of timeline) {
    scene.start = cursor;
    cursor += scene.frames / fps - TRANSITION;
  }
  const total = cursor + TRANSITION;
  if (total > 178) throw new Error(`Run time ${total.toFixed(2)} s exceeds the 178 s limit`);

  const folder = await mkdtemp(path.join(out, 'build-'));
  try {
    // 1) Each scene on its own: camera move, chapter label, constant 1080p30. Keeps memory low.
    for (const [index, { id, frames, card, source }] of timeline.entries()) {
      const duration = frames / fps;
      const head = `[0:v]setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=30,trim=end_frame=${frames},setpts=N/(${fps}*TB)`;
      const label = !card && existsSync(lowerThird(id));
      let graph;
      if (card) graph = `${head},fps=${fps},format=yuv420p[v]`;
      else if (!label) graph = `${head},${zoom(id, frames).join(',')},fps=${fps},format=yuv420p[v]`;
      else {
        // Chapter label slides in after the transition and leaves after about five seconds.
        const hide = Math.min(duration - TRANSITION - 0.6, 5.2).toFixed(2);
        graph = `${head},${zoom(id, frames).join(',')},fps=${fps},format=yuv420p[base];`
          + `[1:v]format=rgba,fade=t=in:st=0.65:d=0.4:alpha=1,fade=t=out:st=${hide}:d=0.35:alpha=1[lt];`
          + `[base][lt]overlay=x='26-70*(1-${ease(ramp(0.65, 0.5))})':y=H-h-12:shortest=1,format=yuv420p[v]`;
      }
      await writeFile(path.join(folder, `scene-${index}.txt`), graph);
      console.log(`Rendering ${id}`);
      await encode(['-i', source, ...(label ? ['-loop', '1', '-framerate', String(fps), '-i', lowerThird(id)] : []),
        '-filter_complex_script', `scene-${index}.txt`, '-map', '[v]', '-frames:v', String(frames),
        '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', `scene-${index}.mp4`], { cwd: folder });
    }

    // 2) Transitions between the rendered scenes (video only).
    const chain = timeline.map((_, index) => `[${index}:v]settb=1/${fps},setpts=N[v${index}]`);
    let video = 'v0';
    for (let index = 1; index < timeline.length; index++) {
      chain.push(`[${video}][v${index}]xfade=transition=${into[timeline[index].id] ?? 'fade'}:duration=${TRANSITION}:offset=${timeline[index].start.toFixed(6)}[x${index}]`);
      video = `x${index}`;
    }
    chain.push(`[${video}]fade=t=in:d=0.15,fade=t=out:st=${(total - 0.8).toFixed(6)}:d=0.8[v]`);
    await writeFile(path.join(folder, 'video.txt'), chain.join(';\n'));
    console.log(`Joining ${timeline.length} scenes, ${total.toFixed(2)} s`);
    await encode([...timeline.flatMap((_, index) => ['-i', `scene-${index}.mp4`]), '-filter_complex_script', 'video.txt',
      '-map', '[v]', '-t', total.toFixed(6), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', 'video.mp4'],
    { cwd: folder });

    // 3) Sound: narration (each voice starts once the transition into its scene has finished), a whoosh on every
    // transition and trailer cut, an impact on the trailer logo, and a quiet synth pad that ducks under the voice.
    const voiced = timeline.filter((scene) => !scene.silent);
    const graph = voiced.map(({ start }, index) =>
      `[${index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,adelay=${Math.round((start === 0 ? 0.3 : start + TRANSITION) * 1000)}[a${index}]`);
    graph.push(`${voiced.map((_, index) => `[a${index}]`).join('')}amix=inputs=${voiced.length}:normalize=0:duration=longest,apad,atrim=end=${total.toFixed(6)},loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000,asplit=2[vo][key]`);
    const trailer = timeline[0].id === 'trailer' ? [0.05, 0.4, 1.65, 2.9, 4.15] : [];
    const whooshes = [...trailer, ...timeline.slice(1).map(({ start }) => Math.max(0, start - 0.2))];
    const [noise, boom, pad] = [voiced.length, voiced.length + 1, voiced.length + 2];
    graph.push(`[${noise}:a]highpass=f=380,lowpass=f=5200,afade=t=in:d=0.42:curve=qsin,afade=t=out:st=0.42:d=0.42:curve=qsin,volume=0.2,asplit=${whooshes.length}${whooshes.map((_, i) => `[w${i}]`).join('')}`);
    whooshes.forEach((at, i) => graph.push(`[w${i}]adelay=${Math.round(at * 1000)}[wd${i}]`));
    graph.push(`[${boom}:a]afade=t=out:st=0.03:d=1.5:curve=exp,volume=0.75,adelay=${trailer.length ? 5550 : 0}[boom]`);
    graph.push(`${whooshes.map((_, i) => `[wd${i}]`).join('')}${trailer.length ? '[boom]' : ''}amix=inputs=${whooshes.length + (trailer.length ? 1 : 0)}:normalize=0:duration=longest,apad,atrim=end=${total.toFixed(6)}[sfx]`);
    graph.push(`[${pad}:a]lowpass=f=1500,aecho=0.8:0.7:60|130:0.25|0.18,volume=0.55,afade=t=in:d=2.5,afade=t=out:st=${(total - 3).toFixed(3)}:d=3[padin]`);
    graph.push('[padin][key]sidechaincompress=threshold=0.02:ratio=6:attack=30:release=500[bed]');
    graph.push(`[vo][bed][sfx]amix=inputs=3:normalize=0:duration=first,alimiter=limit=0.95,afade=t=in:d=0.08,afade=t=out:st=${(total - 0.8).toFixed(6)}:d=0.8,aformat=channel_layouts=stereo[a]`);
    await writeFile(path.join(folder, 'audio.txt'), graph.join(';\n'));
    const chord = (weight, notes) => `(${weight})*(${notes.map(([f, g]) => `${g}*sin(2*PI*${f}*t)`).join('+')})`;
    const padExpr = `0.05*(${chord('0.5+0.5*cos(2*PI*t/16)', [[110, 1], [164.81, 0.7], [220, 0.5], [261.63, 0.35], [329.63, 0.15]])}+${chord('0.5-0.5*cos(2*PI*t/16)', [[87.31, 1], [130.81, 0.7], [174.61, 0.5], [220, 0.35], [261.63, 0.15]])})`;
    await encode([...voiced.flatMap(({ id }) => ['-i', voicePath(id)]),
      '-f', 'lavfi', '-i', 'anoisesrc=d=0.9:c=pink:r=48000:a=0.8',
      '-f', 'lavfi', '-i', 'sine=f=58:d=1.6:r=48000',
      '-f', 'lavfi', '-i', `aevalsrc='${padExpr}':s=48000:d=${total.toFixed(3)}`,
      '-filter_complex_script', 'audio.txt', '-map', '[a]', '-t', total.toFixed(6), '-c:a', 'aac', '-b:a', '192k', 'audio.m4a'], { cwd: folder });

    // 4) Mux.
    await encode(['-i', 'video.mp4', '-i', 'audio.m4a', '-map', '0:v', '-map', '1:a', '-c', 'copy', '-t', total.toFixed(6),
      '-movflags', '+faststart', videoName], { cwd: folder });
    const rendered = path.join(folder, videoName);
    if (await seconds(rendered) > 178.5) throw new Error('Encoded video exceeds the 178 s limit');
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

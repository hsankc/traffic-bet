// Burns Turkish subtitles onto the English cut: each scene's Turkish text, split into short
// lines and timed across that scene's English narration. Output: out/crossline-demo-en-tr-altyazi.mp4
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { demo, encode, fps, framesFor, out, scenePath, seconds, TRANSITION, voicePath } from './common.mjs';
import { existsSync } from 'node:fs';

const en = JSON.parse(await readFile(path.join(demo, 'voiceover.json'), 'utf8'));
const tr = new Map(JSON.parse(await readFile(path.join(demo, 'voiceover.tr.json'), 'utf8')).map((s) => [s.id, s.text]));
const cards = new Set(['trailer', 'how', 'why', 'future', 'closing']);

// Same timeline as build.mjs: scenes overlap by one transition; narration starts after it.
let cursor = 0;
const cues = [];
for (const [index, { id, minSeconds, silent }] of en.entries()) {
  if (id === 'wallet' && !existsSync(scenePath(id))) continue;
  const voice = silent ? 0 : await seconds(voicePath(id));
  const frames = framesFor(minSeconds, voice);
  const start = index === 0 ? 0.3 : cursor + TRANSITION;
  cursor += frames / fps - TRANSITION;
  const text = tr.get(id);
  if (!text) continue;
  // Sentences, then long sentences at commas, so each line stays readable.
  const parts = text.split(/(?<=[.!?:;])\s+/).flatMap((sentence) => {
    if (sentence.length <= 84) return [sentence];
    const pieces = [];
    let line = '';
    for (const word of sentence.split(/(?<=,)\s+/)) {
      if (line && (line + ' ' + word).length > 84) { pieces.push(line); line = word; } else line = line ? `${line} ${word}` : word;
    }
    if (line) pieces.push(line);
    return pieces;
  });
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  let at = start;
  for (const part of parts) {
    const span = voice * (part.length / total);
    cues.push({ from: at, to: at + span, text: part, card: cards.has(id) });
    at += span;
  }
}

const stamp = (t) => {
  const cs = Math.round(t * 100);
  const h = Math.floor(cs / 360000);
  const m = Math.floor(cs / 6000) % 60;
  const s = Math.floor(cs / 100) % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
};
const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Segoe UI Semibold,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,0,0,0,0,100,100,0,0,3,10,0,2,240,240,152,162
Style: Card,Segoe UI Semibold,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,0,0,0,0,100,100,0,0,3,10,0,2,240,240,56,162

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${cues.map((cue) => `Dialogue: 0,${stamp(cue.from)},${stamp(cue.to)},${cue.card ? 'Card' : 'Sub'},,0,0,0,,{\\fad(120,120)}${cue.text}`).join('\n')}
`;
await writeFile(path.join(out, 'altyazi-tr.ass'), ass, 'utf8');
console.log(`${cues.length} subtitle lines`);
await encode(['-i', 'crossline-demo.mp4', '-vf', "subtitles=altyazi-tr.ass:fontsdir='C\\:/Windows/Fonts'",
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-c:a', 'copy', '-movflags', '+faststart',
  'crossline-demo-en-tr-altyazi.mp4'], { cwd: out });
console.log(path.join(out, 'crossline-demo-en-tr-altyazi.mp4'));

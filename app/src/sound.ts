// Small game sounds made with Web Audio (no files): countdown beeps as betting closes and a tick each
// time the live count goes up, plus a short vibration on phones. Off until the player turns it on.
import { useEffect, useState } from 'react';

const KEY = 'crossline-sound';
let context: AudioContext | undefined;
const listeners = new Set<(on: boolean) => void>();

export const soundOn = () => localStorage.getItem(KEY) === 'on';

export function setSound(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (on) beep(880, 0.08, 0.05); // unlock audio inside the click
  listeners.forEach((listener) => listener(on));
}

export function useSound() {
  const [on, setOn] = useState(soundOn);
  useEffect(() => {
    listeners.add(setOn);
    return () => void listeners.delete(setOn);
  }, []);
  return on;
}

export function beep(frequency: number, seconds = 0.09, volume = 0.08) {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    const now = context.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.02);
  } catch { /* no audio available */ }
}

export function buzz(ms: number | number[]) {
  try { navigator.vibrate?.(ms); } catch { /* not supported */ }
}

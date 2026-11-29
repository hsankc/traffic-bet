import { writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import { hasDemoWallet, installDemoWallet, walletBet } from './demo-wallet.mjs';
import { lang, encode, fps, framesFor, liveUrl, out, scenePath, scenes, seconds, voicePath } from './common.mjs';

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const viewport = { width: 1920, height: 1080, deviceScaleFactor: 1 };
const recordings = ['intro', 'landing', 'live', 'wallet', 'replay', 'history', 'proof', 'explorer', 'leaderboard', 'cameras', 'host', 'how'];
const timeout = 90_000;

async function scroll(page, selector, duration, hold = 1000, align = 24) {
  await delay(hold);
  await page.evaluate(({ selector, duration, align }) => new Promise((resolve) => {
    const from = window.scrollY;
    const target = selector ? document.querySelector(selector).getBoundingClientRect().top + from - align
      : document.documentElement.scrollHeight - window.innerHeight;
    const to = Math.max(0, Math.min(target, document.documentElement.scrollHeight - window.innerHeight));
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      window.scrollTo({ top: from + (to - from) * (0.5 - 0.5 * Math.cos(progress * Math.PI)), behavior: 'instant' });
      if (progress < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  }), { selector, duration, align });
}

async function capture(page, id, frames, action) {
  const folder = await mkdtemp(path.join(out, `frames-${id}-`));
  const cdp = await page.createCDPSession();
  const shots = new Map();
  let failure;
  let start = Date.now() / 1000;
  const onFrame = ({ data, metadata, sessionId }) => {
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (failure) return;
    const time = Math.max(0, (metadata.timestamp ?? Date.now() / 1000) - start);
    const slot = Math.round(time * fps);
    if (slot >= frames || shots.has(slot)) return;
    const name = `${slot}-${Math.round(time * 1000)}.jpg`;
    try {
      writeFileSync(path.join(folder, name), Buffer.from(data, 'base64'));
      shots.set(slot, name);
    } catch (error) {
      failure = error;
    }
  };
  cdp.on('Page.screencastFrame', onFrame);

  try {
    try {
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85,
        maxWidth: viewport.width, maxHeight: viewport.height, everyNthFrame: 1 });
      start = Date.now() / 1000;
      await Promise.all([delay(1000 * frames / fps), action()]);
    } finally {
      await cdp.send('Page.stopScreencast').catch(() => {});
      cdp.off('Page.screencastFrame', onFrame);
      await cdp.detach().catch(() => {});
    }
    if (failure) throw failure;
    if (!shots.size) throw new Error(`${id}: Chrome produced no screencast frames`);

    // Quantize CDP timestamps onto the output grid and hold the latest image across gaps.
    const timed = [...shots.entries()].sort(([first], [second]) => first - second);
    timed[0][0] = 0;
    const list = timed.map(([slot, name], index) => {
      const end = timed[index + 1]?.[0] ?? frames;
      return `file '${name}'\noption framerate ${fps}\nduration ${((end - slot) / fps).toFixed(6)}`;
    });
    list.push(`file '${timed.at(-1)[1]}'\noption framerate ${fps}`);
    await writeFile(path.join(folder, 'frames.ffconcat'), `ffconcat version 1.0\n${list.join('\n')}\n`);
    await encode([
      '-f', 'concat', '-safe', '0', '-i', 'frames.ffconcat', '-vf', `fps=${fps}`,
      '-frames:v', String(frames), '-an', '-c:v', 'libx264', '-preset', 'veryfast',
      '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', scenePath(id),
    ], { cwd: folder });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function freshRound(page) {
  const round = await page.waitForFunction(() => {
    const timer = document.querySelector('.gs-ring')?.getAttribute('aria-label') ?? '';
    const match = /^(?:Closes in|Kapanış) (\d+)s$/.exec(timer);
    const remaining = Number(match?.[1]);
    const id = document.querySelector('.gs-cam-round')?.textContent?.match(/\d+$/)?.[0];
    // DEMO clips hold their first frame while betting is open, so only the video's presence is required.
    const video = document.querySelector('.gs-stage video');
    return id && remaining >= 18 && remaining <= 40 && video?.readyState >= 2
      && !document.querySelector('.gs-stage .wm') ? id : false;
  }, { timeout: 200_000 });
  try {
    return await round.jsonValue();
  } finally {
    await round.dispose();
  }
}

async function showLive(page, roundId, duration, requireSlip) {
  const deadline = performance.now() + duration * 1000;
  // Collect only actual UI states from this round and the transition into its successor.
  await page.evaluate((id) => {
    const observed = { counting: false, result: false, transition: false };
    const observer = new MutationObserver(() => {
      const current = document.querySelector('.gs-cam-round')?.textContent?.match(/\d+$/)?.[0];
      if (current === id) {
        observed.counting ||= Boolean(document.querySelector('.gs-counter'));
        observed.result ||= Boolean(document.querySelector('.gs-result'));
      } else if (current) {
        observed.transition ||= Boolean(document.querySelector('.gs-stage .wm'));
      }
    });
    observer.observe(document.querySelector('.gs'), { childList: true, subtree: true, characterData: true });
    window.crosslineDemoObservation = { observed, observer };
  }, roundId);

  const range = await page.$('.gs-card.gs-range:enabled');
  if (range) {
    try {
      await delay(7000);
      await range.click();
      await page.locator('.gs-chips button:enabled').filter((button) => button.textContent === '+0.05')
        .setTimeout(3000).click();
      await page.waitForSelector('.gs-card.gs-range[aria-checked="true"]', { timeout: 3000 });
      await scroll(page, '.gs', 750, 2700, 84);
    } finally {
      await range.dispose();
    }
  } else if (requireSlip) {
    throw new Error('Range is disabled. Connect an eligible non-host devnet wallet before recording.');
  } else {
    console.warn('Range is disabled in guest Chrome. Use --browser-url for the bet slip shot.');
  }

  // Last ~24 s: a recorded daytime clip in the same game screen, so the counting is visible.
  await delay(Math.max(0, deadline - 24000 - performance.now()));
  await page.evaluate(() => { location.hash = '#/demo-replay'; });
  await delay(Math.max(0, deadline - performance.now()));
  const seen = await page.evaluate(() => {
    const { observed, observer } = window.crosslineDemoObservation;
    observer.disconnect();
    delete window.crosslineDemoObservation;
    return observed;
  });
  const missing = Object.entries(seen).filter(([, seen]) => !seen).map(([event]) => event);
  if (missing.length) console.warn(`Round ${roundId}: not seen in the live shot: ${missing.join(', ')}`);
}

async function main() {
  const { values } = parseArgs({ options: { base: { type: 'string' }, 'browser-url': { type: 'string' }, only: { type: 'string' }, 'proof-round': { type: 'string' } } });
  const base = new URL(values.base ?? liveUrl);
  if (base.searchParams.get('mock') === '1') throw new Error('Use the live app for this DEMO recording');
  const browserURL = values['browser-url'];
  // --only wallet,replay re-records just those scenes and keeps the others.
  const only = values.only?.split(',').map((id) => id.trim());
  const want = (id) => !only || only.includes(id);
  const narration = await scenes();
  const durations = new Map(await Promise.all(narration.filter(({ id }) => recordings.includes(id))
    .map(async ({ id, minSeconds }) => [id, framesFor(minSeconds, await seconds(voicePath(id)))])));
  await mkdir(path.dirname(scenePath('intro')), { recursive: true });

  const browser = browserURL ? await puppeteer.connect({ browserURL, defaultViewport: viewport }) :
    await puppeteer.launch({ executablePath: chrome, headless: true, defaultViewport: viewport });
  let page;
  try {
    page = await browser.newPage();
    await page.setViewport(viewport);
    await page.bringToFront();
    if (hasDemoWallet()) console.log('Demo wallet', await installDemoWallet(page));
    await page.evaluateOnNewDocument((origin, lang) => {
      if (location.origin !== origin) return;
      localStorage.setItem('crossline-lang', lang);
      localStorage.setItem('crossline-theme', 'dark');
    }, base.origin, lang);
    const go = async (route, ready) => {
      base.hash = route;
      const response = await page.goto(base.href, { waitUntil: 'domcontentloaded' });
      if (response && !response.ok()) throw new Error(`${route}: HTTP ${response.status()}`);
      await page.waitForSelector(ready, { visible: true, timeout });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    };
    const shot = async (id, action = async () => {}) => {
      const frames = durations.get(id);
      console.log(`Recording ${id} (${(frames / fps).toFixed(2)} s)`);
      await capture(page, id, frames, () => action(frames / fps));
    };

    if (want('intro') || want('landing')) {
      await go('/', '.hero');
      await page.waitForSelector('.intro', { hidden: true });
      await page.evaluate(() => sessionStorage.clear());
      if (want('intro')) await shot('intro', async () => { await page.reload({ waitUntil: 'domcontentloaded' }); });
      if (want('landing')) await shot('landing', (duration) => scroll(page, null, duration * 1000 - 3500, 1500));
    }

    let roundId = '';
    if (want('live') || want('wallet')) await go('/live', '.gs');
    if (want('live')) {
      console.log('Waiting for an open devnet round with live video');
      roundId = await freshRound(page).catch((error) => { console.warn('No fresh round, recording anyway:', error.message); return ''; });
      console.log(`Capturing round ${roundId}`);
      await shot('live');
    }
    if (want('wallet')) await rm(scenePath('wallet'), { force: true });
    if (want('wallet') && hasDemoWallet()) {
      console.log('Waiting for the next round for the wallet bet');
      const open = await freshRound(page).then(() => true, (error) => { console.warn('No fresh round, skipping the wallet bet:', error.message); return false; });
      if (open) await shot('wallet', () => walletBet(page).catch((error) => console.warn('Wallet bet:', error.message)));
    }
    if (want('replay')) {
      await go('/demo-replay', '.gs');
      await shot('replay');
    }

    if (want('history')) {
      await go('/rounds', '.round-row2');
      await shot('history', (duration) => scroll(page, null, duration * 1000 - 3500, 1500));
    }
    if (want('proof')) {
      const proofRound = values['proof-round'] ?? roundId;
      await go(`/rounds/${proofRound}`, 'main');
      const checks = await page.waitForFunction(() => {
        const displayed = [...document.querySelectorAll('.proof-checks .check')];
        return displayed.filter((check) => check.querySelectorAll('dd code').length >= 2).length >= 3;
      }, { timeout: 30_000 }).catch(() => { console.warn(`Round ${proofRound}: proof comparisons did not load; recording the page as it is`); });
      await checks?.dispose();
      await delay(1500);
      await shot('proof', (duration) => scroll(page, null, duration * 1000 - 4000, 2500));
    }
    if (want('explorer')) {
      const response = await page.goto('https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet', { waitUntil: 'networkidle2', timeout: 60_000 }).catch(() => undefined);
      if (!response) console.warn('Explorer did not finish loading');
      await delay(2500);
      await shot('explorer', (duration) => scroll(page, null, duration * 1000 - 3000, 2000));
    }
    if (want('leaderboard')) {
      await go('/leaderboard', 'main');
      await delay(2500);
      await shot('leaderboard', (duration) => scroll(page, null, duration * 1000 - 3000, 1500));
    }

    if (want('cameras')) {
      await go('/cameras', '.camera-card');
      await shot('cameras', (duration) => scroll(page, null, duration * 1000 - 3500, 1500));
    }
    if (want('host')) {
      await go('/host', '.host-form');
      await shot('host');
    }
    if (want('how')) {
      await go('/how', '.trust');
      await shot('how', (duration) => scroll(page, '.tech', duration * 1000 - 3000, 1500, 80));
    }
  } finally {
    if (browserURL) {
      await page?.close().catch(() => {});
      await browser.disconnect();
    } else {
      await browser.close();
    }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

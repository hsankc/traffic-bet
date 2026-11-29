// Renders submission images from the live site's own logo and styles:
// out/brand/logo.png (1024x1024), out/brand/banner.png (1500x500) and JPEG screenshots under 1 MB.
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { liveUrl, out } from './common.mjs';
import { encode } from './common.mjs';

const dir = path.join(out, 'brand');
mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('crossline-theme', 'dark');
    localStorage.setItem('crossline-lang', 'en');
    sessionStorage.setItem('crossline-intro', 'seen');
  });
  await page.goto(`${liveUrl}#/`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('header .logo-mark');
  // The site's stylesheet and the header logo mark, reused in a standalone page.
  const css = await page.evaluate(() => [...document.styleSheets].flatMap((sheet) => {
    try { return [...sheet.cssRules].map((rule) => rule.cssText); } catch { return []; }
  }).join('\n'));
  const mark = await page.$eval('header .logo-mark', (svg) => svg.outerHTML);
  const shot = readFileSync(path.resolve(out, '..', '..', 'docs', 'images', 'live.png')).toString('base64');
  const base = `<style>${css}
    body { margin: 0; background: #0b0a08; font-family: 'Inter Variable', Inter, system-ui, sans-serif; }
    .logo-mark { overflow: visible; }
  </style>`;

  await page.setViewport({ width: 1024, height: 1024 });
  await page.setContent(`<html class="dark" data-theme="dark"><head>${base}</head><body>
    <div style="width:1024px;height:1024px;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,#2a210d,#0b0a08 70%)">
      <div style="width:640px;height:640px">${mark.replace('<svg', '<svg width="640" height="640"')}</div>
    </div></body></html>`);
  await page.screenshot({ path: path.join(dir, 'logo.png') });

  await page.setViewport({ width: 1500, height: 500 });
  await page.setContent(`<html class="dark" data-theme="dark"><head>${base}</head><body>
    <div style="position:relative;width:1500px;height:500px;overflow:hidden;background:radial-gradient(circle at 20% 30%,#2e240e,#0b0a08 65%);color:#f5efe2">
      <div style="position:absolute;left:90px;top:120px;display:flex;align-items:center;gap:28px">
        <div style="width:150px;height:150px">${mark.replace('<svg', '<svg width="150" height="150"')}</div>
        <div>
          <div style="font-size:96px;font-weight:800;letter-spacing:-.045em;line-height:1">Cross<span style="color:#d9b13a">line</span></div>
          <div style="margin-top:14px;font-size:30px;color:#cfc6b4">Bet on the world's live traffic, settled on Solana</div>
        </div>
      </div>
      <div style="position:absolute;left:96px;bottom:70px;display:flex;gap:12px;font-size:20px;font-weight:700;color:#e5b75f">
        <span style="padding:6px 14px;border:1px solid #6b5520;border-radius:999px">18 live cameras</span>
        <span style="padding:6px 14px;border:1px solid #6b5520;border-radius:999px">AI vehicle counting</span>
        <span style="padding:6px 14px;border:1px solid #6b5520;border-radius:999px">Paid by the program</span>
      </div>
      <img src="data:image/png;base64,${shot}" style="position:absolute;right:-60px;top:60px;width:640px;border-radius:18px;box-shadow:0 30px 80px rgba(0,0,0,.6);transform:perspective(1200px) rotateY(-14deg);border:1px solid #3a3020">
    </div></body></html>`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  await page.screenshot({ path: path.join(dir, 'banner.png') });
} finally {
  await browser.close();
}
// Screenshots: JPEG under 1 MB each.
for (const name of ['live', 'cameras', 'rounds']) {
  await encode(['-i', path.resolve(out, '..', '..', 'docs', 'images', `${name}.png`), '-q:v', '4', path.join(dir, `${name}.jpg`)]);
}
console.log(dir);

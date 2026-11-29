// Banner (1500x500) from a real frame of the bundled NYC clip (Pexels, free licence) with its published
// detection boxes and gold counting line, plus the Crossline mark and title. Output: out/brand/banner3.png
import { readFileSync } from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { liveUrl, out } from './common.mjs';

const dir = path.join(out, 'brand');
const frame = readFileSync(path.join(dir, 'nyc-frame.png')).toString('base64');
const { size: [fw, fh], line, boxes } = JSON.parse(readFileSync(path.join(dir, 'nyc-boxes.json'), 'utf8'));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => { localStorage.setItem('crossline-theme', 'dark'); sessionStorage.setItem('crossline-intro', 'seen'); });
  await page.goto(`${liveUrl}#/`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('header .logo-mark');
  const css = await page.evaluate(() => [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; } }).join('\n'));
  const mark = await page.$eval('header .logo-mark', (svg) => svg.outerHTML);
  // The frame fills the banner width (1500 px); scale boxes and line the same way.
  const W = 1500, H = 500, scale = W / fw, offsetY = (H - fh * scale) / 2 + 40, left = 0;
  const box = boxes.filter(([x, y, w, h]) => { const bx = x * scale + left, by = y * scale + offsetY; return bx + w * scale < 380 || bx > 1120 || by > 430; }).map(([x, y, w, h]) => `<rect x="${x * scale + left}" y="${y * scale + offsetY}" width="${w * scale}" height="${h * scale}" rx="4" fill="none" stroke="#f5efe2" stroke-opacity=".85" stroke-width="2"/>`).join('');
  const [x1, y1, x2, y2] = line;
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 2 });
  await page.setContent(`<html class="dark" data-theme="dark"><head><style>${css}
    body{margin:0;font-family:'Inter Variable',Inter,system-ui,sans-serif} .logo-mark{overflow:visible}</style></head><body>
    <div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#070707">
      <img src="data:image/png;base64,${frame}" style="position:absolute;left:${left}px;top:${offsetY}px;width:${W}px;filter:saturate(.85) contrast(1.05)">
      <div style="position:absolute;inset:0;background:radial-gradient(ellipse 34% 62% at 50% 50%,rgba(7,7,7,.94) 0%,rgba(7,7,7,.86) 55%,rgba(7,7,7,.35) 100%)"></div>
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,rgba(217,177,58,.20),transparent 40%)"></div>
      <svg width="${W}" height="${H}" style="position:absolute;inset:0">
        ${box}
        <line x1="${x1 * fw * scale + left}" y1="${y1 * fh * scale + offsetY}" x2="${x2 * fw * scale + left}" y2="${y2 * fh * scale + offsetY}" stroke="#f5c518" stroke-width="6" stroke-linecap="round" style="filter:drop-shadow(0 0 10px #f5c518)"/>
      </svg>
      <div style="position:absolute;left:0;right:0;top:86px;display:flex;justify-content:center;align-items:center;gap:22px;color:#f5efe2">
        <div style="width:112px;height:112px">${mark.replace('<svg', '<svg width="112" height="112"')}</div>
        <div>
          <div style="font-size:84px;font-weight:800;letter-spacing:-.045em;line-height:1">Cross<span style="color:#d9b13a">line</span></div>
          
        </div>
      </div>
      <div style="position:absolute;left:0;right:0;top:232px;text-align:center;font-size:27px;color:#d8cfbd">How many vehicles cross the line? Bet on it live.</div>
      <div style="position:absolute;left:0;right:0;top:300px;display:flex;justify-content:center;gap:12px;font-size:19px;font-weight:700;color:#e5b75f">
        <span style="padding:7px 15px;border:1px solid rgba(229,183,95,.45);border-radius:999px;background:rgba(10,8,4,.6)">Live traffic cameras</span>
        <span style="padding:7px 15px;border:1px solid rgba(229,183,95,.45);border-radius:999px;background:rgba(10,8,4,.6)">AI vehicle counting</span>
        <span style="padding:7px 15px;border:1px solid rgba(229,183,95,.45);border-radius:999px;background:rgba(10,8,4,.6)">Settled on Solana</span>
      </div>
      <div style="position:absolute;right:22px;bottom:16px;font-size:13px;color:rgba(245,239,226,.55)">Clip: Pexels (free licence) · detections from the published evidence</div>
    </div></body></html>`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  await page.screenshot({ path: path.join(dir, 'banner3.png') });
} finally {
  await browser.close();
}
console.log(path.join(dir, 'banner3.png'));

// Square logo with the project name under the mark (1024x1024): out/brand/logo2.png
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { liveUrl, out } from './common.mjs';

const dir = path.join(out, 'brand');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => { localStorage.setItem('crossline-theme', 'dark'); sessionStorage.setItem('crossline-intro', 'seen'); });
  await page.goto(`${liveUrl}#/`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('header .logo-mark');
  const css = await page.evaluate(() => [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; } }).join('\n'));
  const mark = await page.$eval('header .logo-mark', (svg) => svg.outerHTML);
  await page.setViewport({ width: 1024, height: 1024 });
  await page.setContent(`<html class="dark" data-theme="dark"><head><style>${css}
    body{margin:0;font-family:'Inter Variable',Inter,system-ui,sans-serif} .logo-mark{overflow:visible}</style></head><body>
    <div style="width:1024px;height:1024px;display:grid;place-items:center;background:radial-gradient(circle at 50% 38%,#2a210d,#0b0a08 72%)">
      <div style="display:grid;justify-items:center;gap:6px">
        <div style="width:520px;height:520px">${mark.replace('<svg', '<svg width="520" height="520"')}</div>
        <div style="font-size:150px;font-weight:800;letter-spacing:-.045em;line-height:1;color:#f5efe2">Cross<span style="color:#d9b13a">line</span></div>
      </div>
    </div></body></html>`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  await page.screenshot({ path: path.join(dir, 'logo2.png') });
} finally {
  await browser.close();
}
console.log(path.join(dir, 'logo2.png'));

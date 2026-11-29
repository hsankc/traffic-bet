// YouTube thumbnail (1280x720): out/brand/thumbnail.jpg. Uses a real replay frame from out/stills.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { liveUrl, out } from './common.mjs';

const frame = `data:image/jpeg;base64,${(await readFile(path.join(out, 'stills', 'trail-vision.jpg'))).toString('base64')}`;
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const site = await browser.newPage();
  await site.evaluateOnNewDocument(() => { localStorage.setItem('crossline-theme', 'dark'); sessionStorage.setItem('crossline-intro', 'seen'); });
  await site.goto(`${liveUrl}#/how`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await site.waitForSelector('header .logo-mark');
  const logo = await site.$eval('header .logo-mark', (svg) => {
    const clone = svg.cloneNode(true);
    const from = [svg, ...svg.querySelectorAll('*')];
    const to = [clone, ...clone.querySelectorAll('*')];
    const props = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity'];
    from.forEach((el, i) => { const style = getComputedStyle(el); to[i].setAttribute('style', props.map((p) => `${p}:${style.getPropertyValue(p)}`).join(';')); });
    clone.removeAttribute('class'); clone.removeAttribute('width'); clone.removeAttribute('height');
    return clone.outerHTML;
  });
  const fontFaces = await site.evaluate(() => [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((rule) => rule instanceof CSSFontFaceRule)
        .map((rule) => rule.cssText.replace(/url\((["']?)([^"')]+)\1\)/g, (_, quote, url) => `url("${new URL(url, sheet.href ?? location.href)}")`));
    } catch { return []; }
  }).join('\n'));
  await site.close();

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${fontFaces}
    *{margin:0;padding:0;box-sizing:border-box}
    body{width:1280px;height:720px;overflow:hidden;background:#0b0a08;font-family:'Inter Variable',Inter,'Segoe UI',sans-serif;color:#f5efe2}
    .shot{position:absolute;right:-40px;top:70px;width:820px;height:520px;border-radius:22px;overflow:hidden;transform:perspective(1600px) rotateY(-14deg) rotateX(3deg);
      box-shadow:0 0 0 2px rgba(229,183,95,.7),0 0 80px rgba(229,183,95,.35),0 40px 100px rgba(0,0,0,.8)}
    .shot img{width:100%;height:100%;object-fit:cover}
    .fade{position:absolute;inset:0;background:linear-gradient(90deg,#0b0a08 0%,#0b0a08 38%,rgba(11,10,8,.65) 55%,rgba(11,10,8,0) 75%)}
    .glow{position:absolute;inset:0;background:radial-gradient(700px 500px at 20% 30%,rgba(217,177,58,.2),transparent 65%)}
    .line{position:absolute;left:0;right:0;top:470px;height:6px;background:linear-gradient(90deg,#d9b13a,#ffe08a 45%,#e5b75f 70%,rgba(229,183,95,0));box-shadow:0 0 30px rgba(229,183,95,.9)}
    .brand{position:absolute;left:60px;top:52px;display:flex;align-items:center;gap:14px;font-size:44px;font-weight:800;letter-spacing:-.04em}
    .brand svg{width:64px;height:64px}
    .gold{color:#e5b75f}
    .head{position:absolute;left:56px;top:150px;font-size:118px;font-weight:900;line-height:.92;letter-spacing:-.055em;text-shadow:0 8px 30px rgba(0,0,0,.6)}
    .sub{position:absolute;left:60px;top:520px;font-size:34px;font-weight:700;letter-spacing:-.01em}
    .sub span{color:#a89f8c;margin:0 10px}
    .sol{position:absolute;left:60px;top:590px;display:flex;gap:12px}
    .pill{padding:10px 20px;border-radius:999px;font-size:22px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
    .p1{background:linear-gradient(90deg,#9945FF,#14F195);color:#0b0a08}
    .p2{border:2px solid rgba(229,183,95,.7);color:#e5b75f}
    .count{position:absolute;right:70px;bottom:46px;width:150px;height:150px;border-radius:50%;background:#0b0a08;border:5px solid #e5b75f;display:grid;place-items:center;
      font-size:84px;font-weight:900;color:#e5b75f;box-shadow:0 0 50px rgba(229,183,95,.6)}
  </style></head><body>
    <div class="shot"><img src="${frame}"></div><div class="fade"></div><div class="glow"></div><div class="line"></div>
    <div class="brand">${logo}<div>Cross<span class="gold">line</span></div></div>
    <div class="head">BET ON<br>THE <span class="gold">TRAFFIC</span></div>
    <div class="sub">Live cameras<span>·</span>AI counts cars<span>·</span>On-chain</div>
    <div class="sol"><div class="pill p1">Solana</div><div class="pill p2">Devnet demo</div></div>
    <div class="count">12</div>
  </body></html>`, { waitUntil: 'load' });
  await page.evaluate(async () => { await document.fonts.load('900 118px "Inter Variable"'); await document.fonts.ready; });
  await page.screenshot({ path: path.join(out, 'brand', 'thumbnail.jpg'), type: 'jpeg', quality: 92 });
} finally {
  await browser.close();
}
console.log(path.join(out, 'brand', 'thumbnail.jpg'));

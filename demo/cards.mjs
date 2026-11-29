// Motion-graphics scenes for the demo (trailer, how, why, future, closing) and the lower-third chapter
// labels. Cards are rendered frame by frame in Chrome, so every animation lands on the same frame each run.
// Output: out/scenes-cards/<id>.mp4 and out/lt/<id>.png. Usage: node demo/cards.mjs [id,id,...]
import { writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import QRCode from 'qrcode';
import { encode, fps, framesFor, lang, liveUrl, out, scenes, seconds, voicePath } from './common.mjs';

// DEMO_LANG=tr: Turkish text on every card and label, written to out/scenes-cards-tr and out/lt-tr.
const sfx = lang === 'en' ? '' : `-${lang}`;
const turkish = [
  ['The game', 'Oyun'], ['Real public cameras · a new round about every 90 s', 'Gerçek, halka açık kameralar · yaklaşık 90 sn’de bir tur'],
  ['Live round', 'Canlı tur'], ['Under, Range or Over · pari-mutuel pools', 'Alt, Aralık veya Üst · ortak havuzlar'],
  ['Place a bet', 'Bahis yap'], ['Real devnet transaction · test SOL', 'Gerçek devnet işlemi · test SOL'],
  ['Computer vision', 'Görüntü işleme'], ['Recorded replay · YOLOX at 8 fps · gold-line count', 'Kayıtlı tekrar · saniyede 8 kare YOLOX · altın çizgide sayım'],
  ['Round history', 'Tur geçmişi'], ['Every round settled on-chain', 'Her tur zincirde sonuçlanır'],
  ['>Proof<', '>Kanıt<'], ['Evidence hash match · browser recount', 'Özet eşleşmesi · tarayıcıda yeniden sayım'],
  ['On-chain', 'Zincir üstü'], ['Anchor program on Solana devnet', 'Solana devnet’teki Anchor programı'],
  ['Payouts', 'Ödemeler'], ['Winners paid automatically · demo bots labeled', 'Kazananlara otomatik ödeme · demo botlar etiketli'],
  ['>Cameras<', '>Kameralar<'], ['18 public cameras in 2 countries', '2 ülkede 18 halka açık kamera'],
  ['Host a camera', 'Kamera ekle'], ['Hosts earn 20% of every round fee', 'Kamera sahipleri tur ücretinin %20’sini kazanır'],
  ['<span class="gold">18</span> live traffic cameras', '<span class="gold">18</span> canlı trafik kamerası'],
  ['Computer vision <span class="gold">counts</span> the cars', 'Görüntü işleme araçları <span class="gold">sayar</span>'],
  ['Every bet settles on <span class="gold">Solana</span>', 'Her bahis <span class="gold">Solana</span>’da sonuçlanır'],
  ['Every round leaves a <span class="gold">proof</span>', 'Her turun bir <span class="gold">kanıtı</span> var'],
  ["Bet on the world's traffic.", 'Dünyanın trafiğine bahis yap.'],
  ['Under the hood', 'Perde arkası'], ['From camera frame to <span class="gold">payout</span>', 'Kamera karesinden <span class="gold">ödemeye</span>'],
  ['>Camera<', '>Kamera<'], ['Public HLS stream', 'Halka açık HLS yayını'], ['18 cameras · 2 countries', '18 kamera · 2 ülke'],
  ['Decodes the live stream', 'Canlı yayını çözer'], ['>Vision<', '>Görüntü<'], ['Detects vehicles 8× a second', 'Saniyede 8 kez araç tespiti'],
  ['>Count<', '>Sayım<'], ['Tracker + gold line', 'Takipçi + altın çizgi'], ['Each vehicle counted once', 'Her araç bir kez sayılır'],
  ['>Anchor program<', '>Anchor programı<'], ['Escrow · settle · payout', 'Kasa · sonuç · ödeme'],
  ['>Evidence<', '>Kanıt<'],
  ['Every detection is hashed with SHA-256. The hash goes on-chain, the boxes go public, and any browser can recount.',
    'Her tespit SHA-256 ile özetlenir. Özet zincire yazılır, kutular herkese açılır ve her tarayıcı araçları yeniden sayabilir.'],
  ['LiteSVM · 15 tests', 'LiteSVM · 15 test'],
  ['The chain', 'Zincir'], ['Why <span class="sol">Solana</span>', 'Neden <span class="sol">Solana</span>'],
  ['Slot time', 'Slot süresi'], ['Fast enough for one-minute rounds and live betting.', 'Dakikalık turlar ve canlı bahis için yeterince hızlı.'],
  ['SOL base fee per signature', 'SOL, imza başına temel ücret'], ['So small that tiny stakes still make sense.', 'Küçük bahisler bile anlamlı kalır.'],
  ['>Custodians<', '>Aracı<'], ['A program-owned escrow holds every pool and pays the winners.', 'Programın kasası tüm havuzları tutar ve kazananlara öder.'],
  ['>Roadmap<', '>Yol haritası<'], ['What\'s <span class="gold">next</span>', 'Sırada <span class="gold">ne var</span>'],
  ['>Today<', '>Bugün<'], ['One machine', 'Tek bilgisayar'],
  ['The oracle and the vision model run on our own PC. When it is off, rounds pause.', 'Oracle ve görüntü işleme modeli kendi bilgisayarımızda çalışıyor. Kapanınca turlar durur.'],
  ['>Next<', '>Sırada<'], ['GPU server, 24/7', 'GPU sunucu, 7/24'],
  ['Rounds around the clock, more cameras and bigger vision models.', 'Günün her saati tur, daha çok kamera ve daha büyük modeller.'],
  ['Agents play', 'Ajanlar oynar'], ['An open API and live count feed so AI agents can read rounds and bet.', 'Açık API ve canlı sayım akışı: yapay zekâ ajanları turları okuyup bahis yapar.'],
  ['>Data<', '>Veri<'], ['Traffic intelligence', 'Trafik zekâsı'],
  ['Verified vehicle counts as open data for cities and researchers.', 'Doğrulanmış araç sayımları şehirler ve araştırmacılar için açık veri olur.'],
  ['>Beyond<', '>Ötesi<'], ['Independent oracles, staked challenges and a camera-host marketplace.', 'Bağımsız oracle’lar, teminatlı itirazlar ve kamera sahipleri pazarı.'],
  ['Watch the count.', 'Sayımı izle.'], ['>Open source<', '>Açık kaynak<'], ['>Network<', '>Ağ<'],
  ['Solana devnet · DEMO · test SOL only', 'Solana devnet · DEMO · yalnızca test SOL'], ['>Scan to play<', '>Oynamak için tara<'],
  ['Built by Hasan Kaşıkcı · Dev3pack 2026', 'Hasan Kaşıkcı · Dev3pack 2026'],
];
const used = new Set();
const longestFirst = [...turkish].sort(([a], [b]) => b.length - a.length);
const localize = (html) => lang !== 'tr' ? html : longestFirst.reduce((text, [en, tr]) => {
  if (!text.includes(en)) return text;
  used.add(en);
  return text.split(en).join(tr);
}, html);

const only = process.argv[2]?.split(',');
const program = 'DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D';
const still = async (id) => `data:image/jpeg;base64,${(await readFile(path.join(out, 'stills', `${id}.jpg`))).toString('base64')}`;

// Chapter label for each screen recording: number, kicker, line.
export const chapters = {
  landing: ['01', 'The game', 'Real public cameras · a new round about every 90 s'],
  live: ['02', 'Live round', 'Under, Range or Over · pari-mutuel pools'],
  wallet: ['03', 'Place a bet', 'Real devnet transaction · test SOL'],
  replay: ['04', 'Computer vision', 'Recorded replay · YOLOX at 8 fps · gold-line count'],
  history: ['05', 'Round history', 'Every round settled on-chain'],
  proof: ['06', 'Proof', 'Evidence hash match · browser recount'],
  explorer: ['07', 'On-chain', 'Anchor program on Solana devnet'],
  leaderboard: ['08', 'Payouts', 'Winners paid automatically · demo bots labeled'],
  cameras: ['09', 'Cameras', '18 public cameras in 2 countries'],
  host: ['10', 'Host a camera', 'Hosts earn 20% of every round fee'],
};

const base = (fontFaces) => `${fontFaces}
:root{--gold:#e5b75f;--gold2:#d9b13a;--cream:#f5efe2;--muted:#a89f8c}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:#0b0a08}
body{font-family:'Inter Variable',Inter,'Segoe UI',system-ui,sans-serif;color:var(--cream);-webkit-font-smoothing:antialiased}
.stage{position:absolute;inset:0;overflow:hidden;background:radial-gradient(1100px 650px at 78% 10%,rgba(217,177,58,.17),transparent 62%),radial-gradient(900px 600px at 6% 108%,rgba(217,177,58,.11),transparent 60%),#0b0a08}
.stage::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.55));pointer-events:none}
.grid{position:absolute;inset:-160px;background-image:linear-gradient(rgba(229,183,95,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(229,183,95,.05) 1px,transparent 1px);background-size:80px 80px;animation:drift 20s linear both}
@keyframes drift{to{transform:translate(-80px,-48px)}}
.kicker{font-size:22px;font-weight:700;letter-spacing:.3em;text-transform:uppercase;color:var(--gold)}
.h1{font-size:84px;font-weight:800;letter-spacing:-.035em;line-height:1.02}
.gold{color:var(--gold)}
.a{animation:up .8s cubic-bezier(.16,.84,.3,1) var(--d,0s) both}
.f{animation:fade .8s ease var(--d,0s) both}
.w{animation:wipe 1s cubic-bezier(.6,0,.2,1) var(--d,0s) both}
.p{animation:pop .75s cubic-bezier(.2,.9,.25,1.15) var(--d,0s) both}
@keyframes up{from{opacity:0;transform:translateY(46px);filter:blur(8px)}to{opacity:1;transform:none;filter:blur(0)}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes wipe{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 -5% 0 0)}}
@keyframes pop{from{opacity:0;transform:scale(.84) translateY(30px)}to{opacity:1;transform:none}}
@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes glow{0%{box-shadow:0 0 0 1px rgba(229,183,95,0),0 30px 80px rgba(0,0,0,.45)}25%{box-shadow:0 0 0 2px rgba(229,183,95,.95),0 0 70px rgba(229,183,95,.45)}100%{box-shadow:0 0 0 1px rgba(229,183,95,.32),0 30px 80px rgba(0,0,0,.45)}}
.card{background:linear-gradient(180deg,#1a1712,#110f0c);border:1px solid rgba(245,239,226,.1);border-radius:24px;box-shadow:0 30px 80px rgba(0,0,0,.45)}

/* trailer */
.sweep{position:absolute;left:0;right:0;top:539px;height:3px;background:linear-gradient(90deg,transparent,var(--gold) 20%,#fff3c4 50%,var(--gold) 80%,transparent);transform-origin:0 50%;animation:sweep 1.3s cubic-bezier(.7,0,.2,1) .05s both;box-shadow:0 0 24px rgba(229,183,95,.8)}
@keyframes sweep{0%{transform:scaleX(0);opacity:1}55%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
.shot{position:absolute;right:70px;top:210px;width:1060px;height:600px;border-radius:20px;overflow:hidden;box-shadow:0 50px 140px rgba(0,0,0,.8),0 0 0 1px rgba(229,183,95,.45);animation:shot 1.5s cubic-bezier(.25,.7,.3,1) var(--d) both}
.shot img{width:100%;height:100%;object-fit:cover;object-position:center}
@keyframes shot{0%{opacity:0;transform:perspective(1800px) rotateY(-24deg) translateX(260px) scale(.88)}14%{opacity:1}82%{opacity:1}100%{opacity:0;transform:perspective(1800px) rotateY(-8deg) translateX(-140px) scale(1.03)}}
.punch{position:absolute;left:110px;top:380px;width:660px;animation:punch 1.4s cubic-bezier(.2,.8,.2,1) var(--d) both}
.pt{font-size:80px;font-weight:800;letter-spacing:-.04em;line-height:1.02;margin-top:18px}
@keyframes punch{0%{opacity:0;transform:translateY(50px);filter:blur(14px)}18%{opacity:1;transform:none;filter:blur(0)}80%{opacity:1;transform:none;filter:blur(0)}100%{opacity:0;transform:translateY(-24px);filter:blur(6px)}}
.flash{position:absolute;inset:0;background:radial-gradient(circle,#fff6d8,#e5b75f 55%,rgba(229,183,95,0) 100%);animation:flash .55s ease-out var(--d) both}
@keyframes flash{0%{opacity:0}20%{opacity:.85}100%{opacity:0}}
.slam{position:absolute;left:0;right:0;top:250px;display:flex;flex-direction:column;align-items:center;gap:10px;animation:slam .8s cubic-bezier(.2,.9,.2,1) var(--d) both}
.slam .mark svg{width:250px;height:250px}
.word{font-size:150px;font-weight:800;letter-spacing:-.05em;line-height:1}
@keyframes slam{0%{opacity:0;transform:scale(1.7);filter:blur(10px)}45%{opacity:1;transform:scale(.97);filter:blur(0)}100%{opacity:1;transform:scale(1);filter:blur(0)}}
.tagline{position:absolute;left:0;right:0;top:720px;text-align:center;font-size:46px;font-weight:600;letter-spacing:-.01em}

/* how */
.nodes{position:absolute;left:110px;right:110px;top:330px;display:flex;justify-content:space-between}
.node{width:304px;height:220px;padding:26px 28px;display:flex;flex-direction:column;gap:6px}
.nt{font-size:40px;font-weight:800;letter-spacing:-.03em;margin-top:4px}
.na{font-size:21px;font-weight:600;color:var(--gold)}
.nb{font-size:20px;color:var(--muted)}
.track{position:absolute;left:262px;right:262px;top:439px;height:3px;background:rgba(245,239,226,.08)}
.fill{position:absolute;inset:0;background:linear-gradient(90deg,var(--gold2),var(--gold));transform-origin:0 50%;animation:grow 3.4s linear .9s both;box-shadow:0 0 18px rgba(229,183,95,.7)}
.dot{position:absolute;top:-7px;width:17px;height:17px;border-radius:50%;background:#fff3c4;box-shadow:0 0 24px 6px rgba(229,183,95,.8);animation:travel 3.4s linear .9s both}
@keyframes travel{from{left:0;opacity:1}95%{opacity:1}to{left:100%;opacity:0}}
.evidence{position:absolute;left:110px;right:110px;top:600px;padding:26px 34px;display:flex;gap:28px;align-items:center;font-size:26px;font-weight:500}
.chips{position:absolute;left:110px;right:110px;top:742px;display:flex;flex-wrap:wrap;gap:16px;justify-content:center}
.chip{padding:14px 26px;border-radius:999px;border:1px solid rgba(245,239,226,.18);background:rgba(255,255,255,.03);font-size:25px;font-weight:600}
@keyframes hl{to{border-color:var(--gold);background:rgba(229,183,95,.16);color:#ffe6a6;box-shadow:0 0 30px rgba(229,183,95,.35)}}

/* why */
.sol{background:linear-gradient(90deg,#9945FF,#14F195);-webkit-background-clip:text;background-clip:text;color:transparent}
.solbar{margin:26px auto 0;width:200px;height:4px;border-radius:4px;background:linear-gradient(90deg,#9945FF,#14F195);animation:grow .9s cubic-bezier(.6,0,.2,1) .6s both}
.cols{position:absolute;left:110px;right:110px;top:420px;display:flex;gap:40px}
.col{flex:1;height:420px;padding:44px;display:flex;flex-direction:column}
.big{font-size:104px;font-weight:800;letter-spacing:-.045em;color:var(--gold);line-height:1;font-variant-numeric:tabular-nums;height:104px;display:flex;align-items:flex-end}
.big small{font-size:44px;letter-spacing:-.02em;margin:0 0 10px 8px}
.cl{font-size:30px;font-weight:700;margin-top:22px}
.ct{font-size:26px;color:var(--muted);margin-top:auto;line-height:1.38}

/* future */
.tl{position:absolute;left:110px;right:110px;top:380px;height:3px;background:rgba(245,239,226,.08)}
.seg{position:absolute;top:0;height:3px;background:linear-gradient(90deg,var(--gold2),var(--gold));transform-origin:0 50%;box-shadow:0 0 18px rgba(229,183,95,.6)}
.steps{position:absolute;left:110px;right:110px;top:366px;display:flex;gap:22px}
.step{flex:1;display:flex;flex-direction:column;align-items:flex-start}
.pin{width:30px;height:30px;border-radius:50%;background:#0b0a08;border:3px solid var(--gold);box-shadow:0 0 22px rgba(229,183,95,.7);margin-left:28px}
@keyframes pinpop{from{transform:scale(0)}to{transform:scale(1)}}
.sc{margin-top:34px;width:100%;height:410px;padding:30px 28px;display:flex;flex-direction:column;gap:12px}
.st{font-size:34px;font-weight:800;letter-spacing:-.03em;line-height:1.1}
.sx{font-size:23px;color:var(--muted);line-height:1.42}

/* closing */
.cl-left{position:absolute;left:130px;top:190px;width:1060px}
.cmark svg{width:170px;height:170px}
.cword{font-size:150px;font-weight:800;letter-spacing:-.05em;line-height:1}
.slogan{font-size:70px;font-weight:700;letter-spacing:-.03em;margin-top:46px}
.watch{font-size:46px;font-weight:600;color:var(--gold);margin-top:14px}
.meta{margin-top:58px;display:grid;gap:12px;font-size:21px;color:var(--muted)}
.meta .kicker{display:inline-block;width:210px;font-size:16px;white-space:nowrap}
.qrwrap{position:absolute;right:150px;top:180px;width:520px;display:flex;flex-direction:column;align-items:center;gap:22px}
.qr{position:relative;width:480px;height:480px;padding:40px;background:#f5efe2;border-radius:28px;box-shadow:0 0 0 1px rgba(229,183,95,.5),0 0 90px rgba(229,183,95,.28),0 40px 100px rgba(0,0,0,.6)}
.qr svg{width:100%;height:100%;display:block}
.scan{position:absolute;left:24px;right:24px;height:4px;top:18px;background:linear-gradient(90deg,transparent,#e5b75f,transparent);box-shadow:0 0 18px #e5b75f;animation:scan 1.5s ease-in-out 1s 2 both}
@keyframes scan{0%{top:18px}50%{top:458px}100%{top:18px}}
.url{font-size:30px;font-weight:700}
.credit{position:absolute;left:0;right:0;top:880px;text-align:center;font-size:20px;color:var(--muted);letter-spacing:.04em}
`;

const designs = {
  trailer: async (logo) => {
    const shots = [
      [await still('trail-cams'), '<span class="gold">18</span> live traffic cameras'],
      [await still('trail-vision'), 'Computer vision <span class="gold">counts</span> the cars'],
      [await still('trail-chain'), 'Every bet settles on <span class="gold">Solana</span>'],
      [await still('trail-proof'), 'Every round leaves a <span class="gold">proof</span>'],
    ];
    return `<div class="stage" style="background:#060605"><div class="grid" style="opacity:.6"></div><div class="sweep"></div>
      ${shots.map(([img, text], i) => {
        const d = 0.5 + i * 1.25;
        return `<div class="shot" style="--d:${d}s"><img src="${img}"></div>
          <div class="punch" style="--d:${(d + 0.08).toFixed(2)}s"><div class="kicker">0${i + 1} / 04</div><div class="pt">${text}</div></div>`;
      }).join('')}
      <div class="flash" style="--d:5.55s"></div>
      <div class="slam" style="--d:5.6s"><div class="mark">${logo}</div><div class="word">Cross<span class="gold">line</span></div></div>
      <div class="tagline a" style="--d:6.1s">Bet on the world's traffic.</div></div>`;
  },
  how: async () => {
    const nodes = [
      ['Camera', 'Public HLS stream', '18 cameras · 2 countries'],
      ['Oracle', 'TypeScript · ffmpeg', 'Decodes the live stream'],
      ['Vision', 'YOLOX-tiny · ONNX', 'Detects vehicles 8× a second'],
      ['Count', 'Tracker + gold line', 'Each vehicle counted once'],
      ['Solana', 'Anchor program', 'Escrow · settle · payout'],
    ];
    const chips = [['Rust + Anchor', 2.0], ['LiteSVM · 15 tests', 2.8], ['ffmpeg'], ['TypeScript oracle', 4.0], ['YOLOX-tiny'], ['ONNX Runtime', 5.3],
      ['React + Vite', 6.8], ['@solana/kit'], ['Wallet Standard'], ['hls.js'], ['Helius RPC', 8.3], ['GitHub Pages']];
    return `<div class="stage"><div class="grid"></div>
      <div style="position:absolute;left:110px;top:96px"><div class="kicker a" style="--d:.15s">Under the hood</div>
        <div class="h1 a" style="--d:.3s;margin-top:14px">From camera frame to <span class="gold">payout</span></div></div>
      <div class="track"><div class="fill"></div><div class="dot"></div></div>
      <div class="nodes">${nodes.map(([title, tech, text], i) => {
        const d = (0.9 + i * 0.85).toFixed(2);
        return `<div class="node card" style="animation:pop .7s cubic-bezier(.2,.9,.25,1.15) ${d}s both,glow 1.8s ease-out ${d}s both">
          <div class="kicker" style="font-size:18px">0${i + 1}</div><div class="nt">${title}</div><div class="na">${tech}</div><div class="nb">${text}</div></div>`;
      }).join('')}</div>
      <div class="evidence card w" style="--d:5.6s"><span class="kicker" style="font-size:18px">Evidence</span>
        <span>Every detection is hashed with SHA-256. The hash goes on-chain, the boxes go public, and any browser can recount.</span></div>
      <div class="chips">${chips.map(([chip, at], i) => `<div class="chip" style="animation:up .6s cubic-bezier(.16,.84,.3,1) ${(1.1 + i * 0.22).toFixed(2)}s both${at ? `,hl .45s ease ${at}s both` : ''}">${chip}</div>`).join('')}</div></div>`;
  },
  why: async () => {
    const cols = [
      [1.3, '<span data-count="400" data-from="1.5" data-dur="1.1">0</span><small>ms</small>', 'Slot time', 'Fast enough for one-minute rounds and live betting.'],
      [4.8, '<span style="font-size:80px">0.000005</span>', 'SOL base fee per signature', 'So small that tiny stakes still make sense.'],
      [7.4, '0', 'Custodians', 'A program-owned escrow holds every pool and pays the winners.'],
    ];
    return `<div class="stage"><div class="grid"></div>
      <div style="position:absolute;left:0;right:0;top:100px;text-align:center"><div class="kicker a" style="--d:.1s">The chain</div>
        <div class="h1 a" style="--d:.25s;margin-top:14px;font-size:104px">Why <span class="sol">Solana</span></div><div class="solbar"></div></div>
      <div class="cols">${cols.map(([d, value, label, text]) => `<div class="col card" style="animation:pop .75s cubic-bezier(.2,.9,.25,1.15) ${d}s both,glow 1.8s ease-out ${d}s both">
        <div class="big">${value}</div><div class="cl">${label}</div><div class="ct">${text}</div></div>`).join('')}</div></div>`;
  },
  future: async () => {
    const steps = [
      [1.3, 'Today', 'One machine', 'The oracle and the vision model run on our own PC. When it is off, rounds pause.'],
      [4.0, 'Next', 'GPU server, 24/7', 'Rounds around the clock, more cameras and bigger vision models.'],
      [6.7, 'Byte', 'Agents play', 'An open API and live count feed so AI agents can read rounds and bet.'],
      [9.2, 'Data', 'Traffic intelligence', 'Verified vehicle counts as open data for cities and researchers.'],
      [10.9, 'Beyond', 'Mainnet + USDC', 'Independent oracles, staked challenges and a camera-host marketplace.'],
    ];
    const pitch = (1700 + 22) / 5;
    const segs = steps.slice(0, -1).map(([d], i) => {
      const next = steps[i + 1][0];
      return `<div class="seg" style="left:${(43 + i * pitch).toFixed(1)}px;width:${pitch.toFixed(1)}px;animation:grow ${(next - d - 0.15).toFixed(2)}s linear ${(d + 0.15).toFixed(2)}s both"></div>`;
    }).join('');
    return `<div class="stage"><div class="grid"></div>
      <div style="position:absolute;left:110px;top:96px"><div class="kicker a" style="--d:.1s">Roadmap</div>
        <div class="h1 a" style="--d:.25s;margin-top:14px">What's <span class="gold">next</span></div></div>
      <div class="tl">${segs}</div>
      <div class="steps">${steps.map(([d, kicker, title, text]) => `<div class="step"><div class="pin" style="animation:pinpop .5s cubic-bezier(.2,.9,.25,1.4) ${d}s both"></div>
        <div class="card sc" style="animation:pop .7s cubic-bezier(.2,.9,.25,1.15) ${(d + 0.1).toFixed(2)}s both,glow 1.8s ease-out ${(d + 0.1).toFixed(2)}s both">
        <div class="kicker" style="font-size:18px">${kicker}</div><div class="st">${title}</div><div class="sx">${text}</div></div></div>`).join('')}</div></div>`;
  },
  closing: async (logo) => {
    const qr = await QRCode.toString(liveUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0b0a08', light: '#f5efe2' } });
    return `<div class="stage"><div class="grid"></div>
      <div class="cl-left">
        <div class="p" style="--d:.15s;display:flex;align-items:center;gap:28px"><div class="cmark">${logo}</div><div class="cword">Cross<span class="gold">line</span></div></div>
        <div class="slogan w" style="--d:2.9s">Bet on the world's traffic.</div>
        <div class="watch a" style="--d:5.6s">Watch the count.</div>
        <div class="meta a" style="--d:6.6s">
          <div><span class="kicker">Open source</span>github.com/hsankc/traffic-bet</div>
          <div><span class="kicker">Program</span>${program}</div>
          <div><span class="kicker">Network</span>Solana devnet · DEMO · test SOL only</div>
        </div>
      </div>
      <div class="qrwrap p" style="--d:.45s"><div class="kicker">Scan to play</div><div class="qr">${qr}<div class="scan"></div></div><div class="url">hsankc.github.io/traffic-bet</div></div>
      <div class="credit f" style="--d:7.4s">Built by Hasan Kaşıkcı · Dev3pack 2026</div></div>`;
  },
};

// Headless Chrome only paints when something changes, so a screenshot per seek waits about a second.
// Instead the animations play in real time at half speed while the screencast records every painted frame;
// frame timestamps map back onto the 30 fps grid, so the output still runs at full speed.
const rate = 0.5;
const player = `const counters = (ms) => {
  for (const el of document.querySelectorAll('[data-count]')) {
    const p = Math.min(1, Math.max(0, (ms / 1000 - Number(el.dataset.from)) / Number(el.dataset.dur)));
    el.textContent = Math.round(Number(el.dataset.count) * (1 - Math.pow(1 - p, 3)));
  }
};
window.__hold = () => { for (const animation of document.getAnimations()) { animation.pause(); animation.currentTime = 0; } counters(0); };
window.__play = (rate) => {
  const start = performance.now();
  for (const animation of document.getAnimations()) { animation.playbackRate = rate; animation.play(); }
  const tick = () => { counters((performance.now() - start) * rate); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return performance.timeOrigin + start;
};`;

async function render(browser, css, id, body, frames, stretch = 1) {
  body = localize(body);
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${body}<script>${player}</script></body></html>`, { waitUntil: 'load' });
  const fontOk = await page.evaluate(async () => {
    await document.fonts.load('800 80px "Inter Variable"');
    await document.fonts.load('600 30px "Inter Variable"');
    await document.fonts.ready;
    return document.fonts.check('800 80px "Inter Variable"');
  });
  if (!fontOk) console.warn(`${id}: Inter did not load, using the fallback font`);
  await page.evaluate(() => window.__hold());
  await page.bringToFront();
  const folder = await mkdtemp(path.join(out, `card-${id}-`));
  const cdp = await page.createCDPSession();
  const shots = new Map();
  let origin = Infinity;
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const slot = Math.round((metadata.timestamp - origin) * rate * fps);
    if (!(slot >= 0) || slot >= frames || shots.has(slot)) return;
    const name = `${slot}.jpg`;
    writeFileSync(path.join(folder, name), Buffer.from(data, 'base64'));
    shots.set(slot, name);
  });
  try {
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    await delay(400);
    origin = (await page.evaluate((r) => window.__play(r), rate / stretch)) / 1000;
    await delay((1000 * frames) / fps / rate + 500);
    await cdp.send('Page.stopScreencast').catch(() => {});
    if (!shots.size) throw new Error(`${id}: no frames`);
    const timed = [...shots.entries()].sort(([first], [second]) => first - second);
    timed[0][0] = 0;
    const list = timed.map(([slot, name], index) => {
      const end = timed[index + 1]?.[0] ?? frames;
      return `file '${name}'\noption framerate ${fps}\nduration ${((end - slot) / fps).toFixed(6)}`;
    });
    list.push(`file '${timed.at(-1)[1]}'\noption framerate ${fps}`);
    await writeFile(path.join(folder, 'frames.ffconcat'), `ffconcat version 1.0\n${list.join('\n')}\n`);
    await encode(['-f', 'concat', '-safe', '0', '-i', 'frames.ffconcat', '-vf', `fps=${fps}`, '-frames:v', String(frames), '-an',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', path.join(out, `scenes-cards${sfx}`, `${id}.mp4`)], { cwd: folder });
    console.log(`${id}: ${shots.size} of ${frames} frames painted`);
  } finally {
    await cdp.detach().catch(() => {});
    await rm(folder, { recursive: true, force: true });
    await page.close();
  }
}

async function lowerThirds(browser, fontFaces) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 400, deviceScaleFactor: 1 });
  for (const [id, [number, kicker, text]] of Object.entries(chapters)) {
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${fontFaces}
      html,body{margin:0;background:transparent}body{font-family:'Inter Variable','Segoe UI',sans-serif}
      .wrap{display:inline-block;padding:30px}
      .lt{display:flex;align-items:center;gap:22px;padding:18px 36px 18px 24px;border-radius:16px;background:linear-gradient(90deg,rgba(11,10,8,.95),rgba(22,19,13,.88));border:1px solid rgba(229,183,95,.38);box-shadow:0 20px 50px rgba(0,0,0,.55)}
      .n{font-size:46px;font-weight:800;color:#e5b75f;letter-spacing:-.04em;padding-right:22px;border-right:2px solid rgba(229,183,95,.45);line-height:1}
      .k{font-size:15px;font-weight:700;letter-spacing:.3em;text-transform:uppercase;color:#e5b75f}
      .t{font-size:27px;font-weight:600;color:#f5efe2;margin-top:4px;letter-spacing:-.01em}
      </style></head><body><div class="wrap"><div class="lt"><div class="n">${number}</div><div><div class="k">${localize(kicker)}</div><div class="t">${localize(text)}</div></div></div></div></body></html>`, { waitUntil: 'load' });
    await page.evaluate(async () => { await document.fonts.load('800 46px "Inter Variable"'); await document.fonts.ready; });
    await (await page.$('.wrap')).screenshot({ path: path.join(out, `lt${sfx}`, `${id}.png`), omitBackground: true });
  }
  await page.close();
  console.log(`${Object.keys(chapters).length} lower thirds`);
}

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--hide-scrollbars'] });
try {
  await mkdir(path.join(out, `scenes-cards${sfx}`), { recursive: true });
  await mkdir(path.join(out, `lt${sfx}`), { recursive: true });
  // Logo and fonts come from the live site so the cards match the app.
  const site = await browser.newPage();
  await site.evaluateOnNewDocument(() => { localStorage.setItem('crossline-theme', 'dark'); sessionStorage.setItem('crossline-intro', 'seen'); });
  await site.goto(`${liveUrl}#/how`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await site.waitForSelector('header .logo-mark');
  const logo = await site.$eval('header .logo-mark', (svg) => {
    const clone = svg.cloneNode(true);
    const from = [svg, ...svg.querySelectorAll('*')];
    const to = [clone, ...clone.querySelectorAll('*')];
    const props = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'fill-opacity', 'stroke-opacity'];
    from.forEach((el, i) => {
      const style = getComputedStyle(el);
      to[i].setAttribute('style', props.map((p) => `${p}:${style.getPropertyValue(p)}`).join(';'));
    });
    clone.removeAttribute('class');
    clone.removeAttribute('width');
    clone.removeAttribute('height');
    return clone.outerHTML;
  });
  const fontFaces = await site.evaluate(() => [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((rule) => rule instanceof CSSFontFaceRule)
        .map((rule) => rule.cssText.replace(/url\((["']?)([^"')]+)\1\)/g, (_, quote, url) => `url("${new URL(url, sheet.href ?? location.href)}")`));
    } catch { return []; }
  }).join('\n'));
  await site.close();
  const css = base(fontFaces);

  if (!only || only.includes('lt')) await lowerThirds(browser, fontFaces);
  const timing = new Map();
  for (const scene of await scenes()) timing.set(scene.id, framesFor(scene.minSeconds, scene.silent ? 0 : await seconds(voicePath(scene.id))));
  const jobs = Object.keys(designs).filter((id) => timing.has(id) && (!only || only.includes(id)));
  // One card at a time: only the front tab gets painted.
  const stretch = async (id) => {
    const scene = (await scenes()).find((entry) => entry.id === id);
    if (lang === 'en' || scene.silent) return 1;
    const english = await seconds(path.join(out, 'vo', `${id}.wav`));
    return Math.min(1.4, Math.max(0.85, (await seconds(voicePath(id))) / english));
  };
  for (const id of jobs) await render(browser, css, id, await designs[id](logo), timing.get(id), await stretch(id));
  if (lang === 'tr') for (const [en] of turkish) if (!used.has(en) && (!only || only.length > 2)) console.warn(`Not translated: ${en}`);
} finally {
  await browser.close();
}

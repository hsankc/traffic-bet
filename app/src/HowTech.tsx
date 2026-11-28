// "How it works" technical section: a round's timeline and what each part of the system does.
import { usePrefs } from './prefs';

type Text = {
  title: string; lead: string; timelineTitle: string; systemsTitle: string;
  timeline: [string, string, string][];
  systems: [string, string, string[]][];
};

const en: Text = {
  title: 'Under the hood',
  lead: 'Crossline is a Solana program, an oracle service, an AI vehicle counter and a web app. This is what each one does in a round.',
  timelineTitle: 'One round, step by step',
  timeline: [
    ['0 s', 'Round opens', 'The oracle picks a random live camera, posts a range from its recent traffic and creates the round on Solana. The camera and the timing are fixed on-chain before anyone bets.'],
    ['0–45 s', 'Betting', 'Players pick Under, Range or Over. Each stake moves into the round’s escrow account, owned by the program. Bets after the cutoff are rejected by the chain clock.'],
    ['45–75 s', 'Counting', 'The oracle reads the camera stream 10 times a second. The AI detector finds vehicles and the tracker counts each one once as it crosses the gold line. The count streams live to the site.'],
    ['≈ 77 s', 'Settlement', 'The oracle writes the count and the SHA-256 of the evidence on-chain. The program compares the count with the range, picks the winning side and records the 2% fee.'],
    ['+30 s', 'Challenge window', 'A disputed round can be voided, which refunds every stake. Anyone can check the evidence on the proof page in the meantime.'],
    ['then', 'Paid to wallets', 'The oracle calls the program’s payout for every bet: winners receive their share, the camera host 20% of the fee, the treasury the rest.'],
  ],
  systemsTitle: 'What each part does',
  systems: [
    ['Solana program', 'Holds the stakes in escrow, enforces the timing, picks the winner from the count, splits the fee and pays out. Nobody, including us, can move the money outside these rules.', ['Anchor (Rust)', 'PDA escrow', '15 LiteSVM tests', 'devnet']],
    ['Oracle', 'A Node.js service that opens rounds on random cameras, reads their video, runs the counter, settles the round on-chain and sends the payouts.', ['TypeScript', '@solana/kit', 'ffmpeg']],
    ['AI vehicle detector', 'Finds cars, motorcycles, buses and trucks inside each camera’s counting zone, 10 frames per second in real time, with a separate detector for night footage.', ['YOLOX-tiny', 'ONNX Runtime', 'night mode']],
    ['Tracker and gold line', 'Follows every vehicle from frame to frame and counts it once when it crosses the line drawn for that camera. The same code runs in your browser for the recount.', ['counting.ts', 'deterministic', 'segment crossing']],
    ['Evidence and proof', 'Every detection box of the counting window is published as JSON and its SHA-256 goes on-chain. The proof page re-hashes the file, replays the boxes and recounts.', ['SHA-256', 'public evidence', 'browser recount']],
    ['Live count feed', 'Count updates stream to the site as they happen. The video player sits at the same point in the stream as the oracle, so the counter ticks as the car crosses.', ['Server-Sent Events', 'hls.js', 'live HLS']],
    ['RPC infrastructure', 'The oracle and bots talk to Solana through a private Helius devnet RPC; the site uses the public devnet RPC and retries when it is busy.', ['Helius', 'Solana devnet']],
    ['Web app and wallet', 'Connect any Solana wallet (Phantom and others). Bets, payouts and refunds are real devnet transactions with test SOL.', ['React + Vite', 'Wallet Standard', 'Codama client']],
  ],
};

const tr: Text = {
  title: 'Teknik olarak nasıl çalışıyor',
  lead: 'Crossline; bir Solana programı, bir oracle servisi, yapay zekâ ile araç sayan bir sistem ve bir web uygulamasından oluşur. Bir turda her biri şunu yapar.',
  timelineTitle: 'Bir tur, adım adım',
  timeline: [
    ['0 sn', 'Tur açılır', 'Oracle rastgele bir canlı kamera seçer, son trafiğine göre bir aralık belirler ve turu Solana’da açar. Kamera ve süreler, kimse bahis yapmadan önce zincire kilitlenir.'],
    ['0–45 sn', 'Bahis', 'Oyuncular ALT, ARALIK ya da ÜST seçer. Her bahis, programa ait turun emanet hesabına geçer. Kapanıştan sonraki bahisleri zincir saati reddeder.'],
    ['45–75 sn', 'Sayım', 'Oracle kamera yayınını saniyede 10 kez okur. Yapay zekâ araçları bulur, takipçi her aracı altın çizgiyi geçtiğinde bir kez sayar. Sayı siteye canlı akar.'],
    ['≈ 77 sn', 'Sonuç', 'Oracle sayıyı ve kanıtın SHA-256 özetini zincire yazar. Program sayıyı aralıkla karşılaştırır, kazanan tarafı belirler ve %2 kesintiyi kaydeder.'],
    ['+30 sn', 'İtiraz süresi', 'Tartışmalı bir tur iptal edilebilir; o zaman her bahis iade edilir. Bu sırada herkes kanıt sayfasından kanıtı kontrol edebilir.'],
    ['sonra', 'Cüzdana ödeme', 'Oracle programın ödeme talimatını her bahis için çağırır: kazananlar paylarını, kamera sahibi kesintinin %20’sini, hazine kalanını alır.'],
  ],
  systemsTitle: 'Hangi parça ne yapıyor',
  systems: [
    ['Solana programı', 'Bahisleri emanette tutar, süreleri uygular, sayıya göre kazananı belirler, kesintiyi böler ve ödemeyi yapar. Biz dahil kimse parayı bu kuralların dışında hareket ettiremez.', ['Anchor (Rust)', 'PDA emanet', '15 LiteSVM testi', 'devnet']],
    ['Oracle', 'Rastgele kameralarda tur açan, videolarını okuyan, sayımı çalıştıran, turu zincirde sonuçlandıran ve ödemeleri gönderen Node.js servisi.', ['TypeScript', '@solana/kit', 'ffmpeg']],
    ['Yapay zekâ araç tespiti', 'Her kameranın sayım bölgesindeki otomobil, motosiklet, otobüs ve kamyonları saniyede 10 karede, gerçek zamanlı bulur. Gece görüntüleri için ayrı bir tespit yöntemi vardır.', ['YOLOX-tiny', 'ONNX Runtime', 'gece modu']],
    ['Takipçi ve altın çizgi', 'Her aracı kareden kareye izler ve o kamera için çizilen çizgiyi geçtiğinde bir kez sayar. Aynı kod yeniden sayım için senin tarayıcında da çalışır.', ['counting.ts', 'deterministik', 'çizgi kesişimi']],
    ['Kanıt ve doğrulama', 'Sayım penceresindeki tüm tespit kutuları JSON olarak yayınlanır, SHA-256 özeti zincire yazılır. Kanıt sayfası dosyanın özetini yeniden çıkarır, kutuları tekrar oynatır ve yeniden sayar.', ['SHA-256', 'açık kanıt', 'tarayıcıda yeniden sayım']],
    ['Canlı sayım akışı', 'Sayım güncellemeleri siteye anında akar. Video oynatıcı yayında oracle ile aynı noktada durur, sayaç araç çizgiyi geçtiği an artar.', ['Server-Sent Events', 'hls.js', 'canlı HLS']],
    ['RPC altyapısı', 'Oracle ve botlar Solana’ya özel bir Helius devnet RPC’si üzerinden bağlanır; site herkese açık devnet RPC’sini kullanır ve yoğunlukta yeniden dener.', ['Helius', 'Solana devnet']],
    ['Web uygulaması ve cüzdan', 'Herhangi bir Solana cüzdanını (Phantom vb.) bağla. Bahisler, ödemeler ve iadeler test SOL ile gerçek devnet işlemleridir.', ['React + Vite', 'Wallet Standard', 'Codama istemcisi']],
  ],
};

export function HowTech() {
  const x = usePrefs().lang === 'tr' ? tr : en;
  return (
    <section className="tech">
      <h2 className="section-title">{x.title}</h2>
      <p className="tech-lead">{x.lead}</p>
      <h3 className="tech-sub">{x.timelineTitle}</h3>
      <ol className="tech-timeline">
        {x.timeline.map(([time, title, text]) => (
          <li key={title}>
            <span className="tech-time">{time}</span>
            <div><strong>{title}</strong><p>{text}</p></div>
          </li>
        ))}
      </ol>
      <h3 className="tech-sub">{x.systemsTitle}</h3>
      <div className="tech-grid">
        {x.systems.map(([title, text, tags]) => (
          <article key={title} className="why-card tech-card">
            <h3>{title}</h3>
            <p>{text}</p>
            <ul className="tech-tags">{tags.map((tag) => <li key={tag}>{tag}</li>)}</ul>
          </article>
        ))}
      </div>
    </section>
  );
}

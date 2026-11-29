# Crossline

[English](README.md) · **Türkçe**

Crossline, Solana **devnet** üzerinde çalışan bir oyun. Oyuncular, bir sonraki turda halka açık gerçek bir trafik kamerasının canlı görüntüsünde çizgiyi kaç aracın geçeceğine test SOL ile bahis yapıyor. Yaklaşık 55 saniyede bir rastgele seçilen bir kamerada yeni tur açılıyor. **Under (Alt)**, **Range (Aralık)** veya **Over (Üst)** seçeneklerinden birini seçip canlı sayımı izliyorsun. Kazananlara havuzdan ödeme yapan ve bahis tutarını elinde tutan tek taraf program.

> **DEMO.** Yalnızca devnet ve test SOL kullanılır. Kumar hizmeti sunulmaz, gerçek para kullanılmaz.

- [Canlı uygulama](https://hsankc.github.io/traffic-bet/)
- Program kimliği `DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D` · [Explorer (devnet)](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet)
- Program devnet'te yayında (v3: Under / Range / Over). Yükseltme yetkisi `BuiNfCgpr2LH4qhxGomdaEW5FYpPFUJhYdstkeWUfbb1` operatör cüzdanında. ProgramData [`3fHvQSSB…`](https://explorer.solana.com/address/3fHvQSSB9apgKsm5occf5qATYH318ZX6J6JPAYdXnWfH?cluster=devnet), son dağıtım slotu 527126308 ([yükseltme işlemi](https://explorer.solana.com/tx/3Vgj2CR2tgSdEBXgk3MaiAj2kP5LqY6CpM4mhk6djtUbUipipw1JMKsgZPgedXZmWX95cRvrkwKxBV1xzQsADP5W?cluster=devnet)). [Config hesabı](https://explorer.solana.com/address/HPciMxxfksY56GKFxXRa1aWrVmv8SiL2MzU73RhQeSF6?cluster=devnet).
- Canlı video Louisiana DOTD'nin halka açık trafik kameralarından (511LA) geliyor. Yedek kaynaklar Londra TfL JamCam klipleri ve projeye dahil edilen dört tekrar klibi.
- Ekip: Hasan Kaşıkcı (tek kişi)

## Ekran görüntüleri

| Canlı oyun (masaüstü) | Canlı oyun (telefon) |
| --- | --- |
| ![Sayım çizgisi, Under / Range / Over kartları ve canlı bahislerle oyun ekranı](docs/images/live.png) | <img src="docs/images/live-mobile.png" alt="Telefonda canlı oyun ekranı" width="260"> |

| Kameralar | Turlar ve sonuçlar |
| --- | --- |
| ![Canlı önizlemeleri, şehirleri ve yerel saatleriyle kameralar](docs/images/cameras.png) | ![Aralık, sayım, sonuç ve havuz bilgileriyle tur listesi](docs/images/rounds.png) |

![Nasıl çalışır sayfası](docs/images/how.png)

*Yayındaki sitenin ekran görüntüleri (devnet, test SOL). Kamera görüntüleri Louisiana DOTD, 511LA kaynaklıdır.*

## Bir tur nasıl işler?

Turlar arka arkaya, birer birer oynanır.

1. **Açılış (yaklaşık 45 saniye bahis süresi).** Oracle rastgele bir kamera seçer. Aynı kamerayı üst üste seçmez. Son sayımların medyanının bir altından bir üstüne uzanan `lo–hi` **aralığıyla** ve `sha256("stream:<camera id>:<bets close, unix seconds>")` taahhüdüyle turu açar.
2. **Bahis.** Son sayım `< lo` ise Under, `lo ≤ count ≤ hi` ise Range, `count > hi` ise Over kazanır. En az 0.001 SOL olan bahis tutarları tur hesabında tutulur. Her cüzdan tur başına bir bahis yapabilir. Kamera sahibi kendi kamerasına bahis yapamaz.
3. **Sayım (30 saniye).** Oracle canlı HLS akışını okur, örneklenen her karede YOLOX-tiny'yi çalıştırır ve takip edilen araçlardan yola çizilen çizgiyi geçenleri sayar.
4. **Sonuçlandırma.** Oracle, sayımı ve sayım süresindeki tüm tespitleri içeren kanıt dosyasının SHA-256 özetini zincire yazar. Program kazanan seçeneği belirler.
5. **İtiraz süresi (varsayılan 30 saniye).** Yönetici, itiraz edilen turu iptal edebilir. Bu durumda herkese iade yapılır. Süre dolunca kazananlar ödemelerini alabilir ve herkes ücretin paylaştırılmasını başlatabilir.
6. **Aksaklık durumları.** Sayım için alınan görüntü kullanılamazsa yönetici turu hemen iptal eder. Oracle turu son tarihe kadar sonuçlandırmazsa herkes turu süre aşımı nedeniyle kapatabilir ve bahis yapan herkes tutarının tamamını geri alabilir.

```mermaid
sequenceDiagram
    participant O as Oracle
    participant P as Program
    participant U as Oyuncu
    participant H as Kamera sahibi
    participant A as Yönetici

    H->>P: Kamerayı kaydet
    A->>P: Kamerayı onayla
    O->>P: create_round(commitment, range lo-hi, schedule)
    U->>P: Bahisler açıkken place_bet(Under | Range | Over)
    Note over O,U: Yaklaşık 30 saniye boyunca akış çözülür, YOLOX kutuları ve çizgi geçişleri belirlenir, canlı sayım yapılır
    alt Oracle turu süresinde sonuçlandırır
        O->>P: settle_round(count, evidence hash)
        alt Yönetici itiraz süresi içinde turu iptal eder
            A->>P: void_round
            U->>P: Bahis tutarının tamamını geri al
        else İtiraz süresi dolar
            U->>P: Kazancı al
            U->>P: collect_fee (kamera sahibi payı + hazine)
        end
    else Süre dolar veya görüntü kullanılamaz
        U->>P: expire_round / yönetici iptali
        U->>P: Bahis tutarının tamamını geri al
    end
```

## Neden Solana?

- Kısa slotlar ve hızlı işlem onayı sayesinde 45 saniyelik bahis süresi yeterli oluyor. Bahsin zincirde belirlenen kapanıştan önce programa ulaşması gerekiyor. [Solana'da işlem onayı](https://solana.com/developers/docs/core/transactions/confirmation)
- İmza başına 5.000 lamport temel ücret, 0.001 SOL tutarında bahis yapmayı mümkün kılıyor. [Solana ücretleri](https://solana.com/docs/core/fees)
- Bahis tutarları bir aracıya ihtiyaç duyulmadan programın sahip olduğu bir hesapta tutulur. Program, talimatlarındaki kurallara göre ödemeleri hesaplar ve yapar.
- Programdan türetilen adresler sayesinde herkes herkese açık seed değerleriyle kameraları, turları ve bahisleri bulabilir ve kendi istemcisini geliştirebilir.

Zincir dışında çalışan bir sürümde hesapları operatör tutardı. Crossline bahis tutarlarının saklanmasını, ödemeleri ve iadeleri program içinde yürütür. Yalnızca video işleme zincir dışında kalır. Oracle sayımı sağlar ve herkesin yeniden kontrol edebileceği kanıtı yayımlar.

## Roller ve kazançlar

| Rol | Sorumluluk | Kazanç |
| --- | --- | --- |
| Oyuncu | Under, Range veya Over seçeneğine test SOL ile bahis yapar. Kazancını veya iadesini alır. | Ücret düşüldükten sonra kazananlar havuzu bahis tutarları oranında paylaşır. |
| Kamera sahibi | Yönetici onayına sunmak üzere kamera kaydeder. | Tur ücretinin %20'si (demo yapılandırması). |
| Oracle | Turları açar, araçları sayar, sayımı ve kanıt özetini gönderir. | Ücretten pay almaz. |
| Yönetici | Programı yapılandırır, kameraları onaylar ve turları iptal edebilir. | Ücretin kalan %80'i hazineye gider. |

Demo ücreti, turda hem kazanan hem kaybeden varsa toplam havuzun %2'sidir. Kurulum betiği tek bir operatör cüzdanını yönetici, oracle, hazine ve canlı kameraların sahibi olarak kullanır. Bu yüzden o cüzdan bahis yapamaz. Demo botları kendi cüzdanlarını kullanır.

## Zincir üstü program

### Hesaplar

Seed olarak açık anahtarın ham baytları, adın UTF-8 baytları ve sekiz baytlık little-endian tur kimliği (`u64_le`) kullanılır.

| Hesap | PDA seed değerleri | Başlıca alanlar |
| --- | --- | --- |
| `Config` | `["config"]` | Yönetici, oracle, hazine, `fee_bps`, `host_share_bps`, `challenge_secs`, `round_count`. |
| `Camera` | `["camera", host, name_bytes]` | Kamera sahibi, ad, ülke kodu, durum (`Pending`, `Approved`, `Suspended`), turlar, kazançlar. |
| `Round` | `["round", u64_le(id)]` | Kimlik, kamera, kamera sahibi, kaynak taahhüdü (`clip_hash`), `range_lo`, `range_hi`, zamanlar ve son tarihler, durum (`Open`, `Settled`, `Void`), sayım, kanıt özeti, kazanan seçenek, `pool_under`, `pool_range` ve `pool_over` havuzları, ücret, bahis yapanların sayısı. Asgari kira bakiyesinin üzerinde kalan kısımda bahis tutarlarını tutar. |
| `Bet` | `["bet", round, owner]` | Tur, bahis sahibi, seçenek (`Under`, `Range`, `Over`), tutar, bahis zamanı. Tur başına her cüzdan için bir tane. |

### Talimatlar

| Talimat | Kim | Program neyi kontrol eder? |
| --- | --- | --- |
| `init_config`, `update_config` | Yönetici | Ücret ≤ %10, kamera sahibi payı ≤ %100, itiraz süresi 0–86.400 saniye. |
| `register_camera` | Kamera sahibinin cüzdanı | Ad 1–32 bayt, ülke kodu iki harf olmalı. Başlangıç durumu `Pending`. |
| `set_camera_status` | Yönetici | Kamerayı onaylar veya askıya alır. |
| `create_round(clip_hash, range_lo, range_hi, bets_close_at, window_end_at, settle_deadline)` | Oracle | Kamera onaylı, `range_lo <= range_hi`, `now < bets_close_at < window_end_at < settle_deadline`. |
| `place_bet(side, amount)` | Oyuncu | Tur açık, bahis süresi dolmamış, tutar ≥ 1.000.000 lamport, Bet PDA'sı yeni ve imzalayan cüzdan kamera sahibine ait değil. |
| `settle_round(count, evidence_hash)` | Oracle | Tur açık, `window_end_at <= now <= settle_deadline`. Kazanan seçeneği ve ücreti hesaplar. |
| `void_round` | Yönetici | Tur açık veya sonuçlandırılmış ve itiraz süresi devam ediyor. |
| `expire_round` | Herkes | Tur açık ve `now > settle_deadline`. |
| `claim` | Bahis sahibi | Tur iptal edilmiş veya itiraz süresi dolmuş. Bet hesabını kapatır ve kira bakiyesini iade eder. |
| `collect_fee` | Herkes | Tur sonuçlanmış, itiraz süresi dolmuş ve tahsil edilmemiş ücret sıfırdan büyük. |

### Ödemeler

Tutarlar tam sayı olarak lamport cinsinden tutulur ve bölme sonuçları aşağı yuvarlanır. `total_pool` = Under + Range + Over. `winning_pool` kazanan seçeneğin havuzudur.

```text
fee            = floor(total_pool * fee_bps / 10,000)   if the winning pool is non-empty and not the whole pool, else 0
winning payout = floor(stake * (total_pool - fee) / winning_pool)
host share     = floor(fee * host_share_bps / 10,000)
treasury share = fee - host share
```

İptal edilen turlarda ve sonuçlandığı hâlde kazanan seçeneğe hiç bahis yapılmayan turlarda tüm bahis tutarları iade edilir. Tüm bahisler kazanan seçeneğe yapıldıysa oyuncular bahis tutarlarını geri alır ve ücret alınmaz.

Ödemeler otomatiktir. İtiraz süresi bitince oracle, turun her bahsi için izinsiz çağrılabilen `payout` talimatını (işlem başına dört bahis) çağırır. Ödeme ve bahis hesabının kirası yalnızca `bet.owner`'a gider; hesabın kapanması ikinci bir ödemeyi engeller. `claim` elle kullanılabilecek yedek olarak kalır. `npm -w oracle run payout:sweep` ödenmemiş eski bahisleri öder. Demo yapılandırması `fee_bps` 200 (%2) ve `host_share_bps` 2000'dir (kesintinin %20'si kamera sahibine). Pay `npm -w oracle run set:host-share -- --bps <n>` ile değiştirilir.

### Olaylar ve hatalar

Olaylar şunlardır: `CameraRegistered`, `CameraStatusChanged`, `RoundCreated` (`range_lo` ve `range_hi` ile birlikte), `BetPlaced`, `RoundSettled`, `RoundVoided`, `Claimed`, `FeeCollected`. Özel hata kodları 6000'den başlar (`Unauthorized`, `FeeTooHigh`, `InvalidChallengeWindow`, `InvalidCamera`, `InvalidSchedule`, `RoundNotOpen`, `BettingClosed`, `BetTooSmall`, `WindowNotOver`, `SettleDeadlinePassed`, `DeadlineNotPassed`, `CannotVoid`, `ChallengeWindowActive`, `RoundStillOpen`, `NoFeeToCollect`, `InvalidCountry`, `CameraNotApproved`, `HostCannotBet`, `HostShareTooHigh`, `InvalidRange`, `MathOverflow`). Kodların tamamı `idl/traffic_bet.json` dosyasındadır.

## Güven modeli ve adil oyun

- **Oracle yetkisi.** Yapılandırmada belirtilen oracle kamerayı ve tur zamanlarını seçer, sayımı ve kanıt özetini gönderir. Program zaman kurallarını uygular, kazanan seçeneği ve ödemeleri hesaplar. Oracle'ın bahis tutarlarını çekmesini veya ödemeleri başka bir adrese yönlendirmesini sağlayan bir talimat yoktur.
- **Bahis öncesi taahhüt.** Turun `clip_hash` değeri `sha256("stream:<camera id>:<bets close>")` olarak ilk bahisten önce zincirde sabitlenir. Sayıma yalnızca bahisler kapandıktan sonra alınan kareler girer. Tarayıcıdaki HLS oynatıcısı genellikle canlı yayının birkaç saniye gerisinde kaldığı için oyuncular bahis kapanırken sayılan kareleri çoğunlukla henüz görmemiş olur. Bu durum kriptografik güvence sağlamaz. Kanıtta sayım aralığının başlangıcı ve bitişi kaydedilir.
- **Kanıt.** Kanıt JSON'unun birebir SHA-256 özeti tur sonuçlandırılırken zincire yazılır ve dosya bu deponun herkese açık `evidence` dalında (`live/<round id>.json`) arşivlenir. JSON, 30 saniyelik aralıktaki tüm tespit kutularını ve çizgi geçişlerini, çizginin geometrisini ve tespit modelinin adını içerir. Tarayıcı özeti yeniden hesaplar ve paylaşılan sayacı yayımlanan kutular üzerinde tekrar çalıştırır. Özetlerin eşleşmesi taahhütle tutarlılığı gösterir. Kutuların gerçek araçları takip edip etmediği tekrar görüntüsünden gözle kontrol edilir. Kararı yine tek bir oracle verir. İtiraz süresi ve yöneticinin iptal yetkisi bu yüzden vardır.
- **Kullanılamayan sayım aralıkları.** Yayın takılırsa veya görüntü eksikse yönetici turu hemen iptal eder ve herkese iade yapılır. Süresi dolan, sonuçlandırılmamış bir turu da herkes kapatabilir.
- **Kamera sahibine uygulanan kısıt.** Program, kamera sahibinin cüzdanıyla kendi kamerasına bahis yapılmasını engeller. Kısıtlama yalnızca o açık anahtar için geçerlidir.
- **Coğrafi filtre.** Site, izleyicinin ülkesini tarayıcının saat diliminden tahmin eder ve o ülkedeki kameraları gizler. IP sorgulaması yapılmaz. Bu, istemci tarafında çalışan ve yalnızca görünümü etkileyen bir filtredir.
- **Canlı sayım akışı.** Tur sırasında gösterilen sayım, oracle'ın sunduğu salt okunur bir Server-Sent Events uç noktasından gelir. Akış yalnızca ekranda gösterim içindir. Sonuçlandırmada zincirdeki sayım ve kanıt özeti kullanılır. Bkz. [Canlı sayım akışı ve tünel](#live-count-feed-and-tunnel).

**Yol haritası.** Kamera sahiplerinden teminat alınması ve gerektiğinde teminattan kesinti yapılması (slashing), birden fazla bağımsız sayaç, tam araç sayısı üzerine bahis seçeneği ve doğrulanabilir sayım (TEE veya ZK).

## Araç sayımı

1. `ffmpeg-static` HLS akışını RGB karelerine dönüştürür (canlı modda saniyede 8 örnek, `VIDEO_FPS`; YOLOX 6 iş parçacığı kullanır, `YOLOX_THREADS`). Tespit, [`collab/streams.json`](collab/streams.json) dosyasında her kamera için belirlenen ilgi bölgesinde çalışır.
2. YOLOX-tiny (ONNX, `onnxruntime-node`; `YOLOX_MODEL=s|tiny|nano`) otomobilleri, motosikletleri, otobüsleri ve kamyonları tespit eder. Güven skoru 0.3'ün altında kalan kutular elenir. Demo bilgisayarında YOLOX-S kare başına ~270 ms, tiny ~80 ms sürer; bu sayede gerçek zamanlı çalışır. Kayıtlı altı adet 30 saniyelik Louisiana klibinde tiny, çevrimdışı YOLOX-S (saniyede 15 kare) referansına klip başına yaklaşık bir araç farkla yaklaştı (`npm -w oracle run eval:count`). 720p Yogyakarta yayınlarında kare başına ~124 ms’ye çıkabildiği için canlı sayım saniyede 8 kare örnekler; her kamerada en az %25 pay kalır ([`eval/report-ct2.md`](eval/report-ct2.md)). Kutu örtüşmesi ve hız tahminiyle çalışan isteğe bağlı bir takipçi (`params.tracker: "iou-v2"`) yazıldı ve test edildi ama kapalı: elle sayım olmadan yoğun Louisiana yollarında referansın belirgin şekilde üstünde saydı.
3. [`client/src/counting.ts`](client/src/counting.ts) dosyasındaki ortak takip kodu, kutu merkezlerini en yakın araç izleriyle eşleştirir ve eşit uzaklıkta her seferinde aynı kuralla seçim yapar. Birkaç örnek boyunca eşleşmeyen izleri bırakır. Bir izin merkezi sayım çizgisini geçtiğinde o iz bir kez sayılır. Çizgi, eksenlerden birine paralel olabilir veya şeritlerin üzerinden geçen `line: [x1, y1, x2, y2]` doğru parçası olarak tanımlanabilir.
4. `recount(evidence)` aynı kodu tarayıcıda yayımlanan kutular üzerinde çalıştırır. Böylece herkes zincirdeki sayımı yeniden yapabilir.

Kanıt, `1` sürümünde bir JSON nesnesidir. Alanları `clipId`, `clipSha256` (canlı sayım aralıklarında kaynak taahhüdü), `detector`, `sampleFps`, `frameSize`, `params` (çizgi, `maxStep`, `maxMissed`, `minHits`), `frames` (aralığın başlangıcından itibaren saniye cinsinden `t` ve `boxes` alanında `[x, y, w, h, score]` biçimindeki kutular), `crossings`, `count` ve `source` bloğudur (kamera, akış URL'si, sayımın başlangıcı ve bitişi, kaynak bilgisi).

## Depo yapısı

```text
.
├── app/                     Vite + React web istemcisi (oyun ekranı, tekrarlar, kameralar, kanıt sayfaları)
├── client/                  @traffic-bet/client: üretilen @solana/kit istemcisi, ortak sayaç, yayın kataloğu
├── collab/                  Plan, görev tanımları ve kamera kataloğu (streams.json)
├── docs/                    Mimari, demo senaryosu, başvuru metni, işletim kılavuzu
├── idl/                     Codama'nın kullandığı, depoya eklenmiş Anchor IDL
├── oracle/                  Operatör çalışma alanı: kurulum, canlı tur döngüsü, botlar, tünel, sayım CLI'ı
│   └── src/
├── programs/traffic_bet/    Anchor programı (src/ ve LiteSVM testleri)
└── scripts/                 Devnet'e dağıtım yardımcı betiği
```

## Yerelde çalıştırma

Rust **1.89.0** (`rust-toolchain.toml`), Solana CLI **4.3.x**, Anchor CLI **1.2.2**, Node.js **24**. Windows'ta depoyu kısa bir dizin yoluna alın. PowerShell engeliyle karşılaşırsanız `npm.cmd` kullanın. Bu, `npm.ps1` çalıştırılamadığında işe yarar.

```sh
anchor build
cargo test -p traffic_bet      # 14 LiteSVM testi
npm install
npm run client:gen             # client/gen dizinini idl/traffic_bet.json üzerinden yeniden üretir
npm run dev                    # web uygulaması: http://localhost:5173/traffic-bet/
```

Örnek turlara cüzdan işlemleri kapalıyken göz atmak için adrese `?mock=1` ekleyin. GitHub Pages iş akışı, `app/` dalına her push yapıldığında `app/dist` dizinindeki uygulamayı derler ve `main` dizinini yayımlar.

## Devnet'te çalıştırma

Operatör cüzdanı `KEYPAIR` ile belirtilir veya `~/.config/solana/id.json` kullanılır. Anahtar çiftleri yalnızca Git'in yok saydığı `keys/` ve `target/` klasörlerinde tutulur. Adım adım işletim, yeniden başlatma ve sorun giderme bilgileri [`docs/RUNBOOK.md`](docs/RUNBOOK.md) dosyasındadır.

```sh
CLUSTER=devnet npm -w oracle run setup                          # config ve kamera hesapları, tekrar çalıştırılabilir
CLUSTER=devnet npm -w oracle run live:video -- --publish --tunnel ssh   # canlı yayın (aşağıya bakın)
CLUSTER=devnet npm -w oracle run bots                           # her turda bahis yapan demo botları
CLUSTER=devnet npm -w oracle run live                           # yedek: Londra TfL JamCam turları
CLUSTER=devnet npm -w oracle start                              # yedek: projeye dahil edilen demo klipleriyle turlar
```

`live:video` seçenekleri: `--publish` kanıtı `evidence` dalında arşivler (push yetkisi gerekir), `--tunnel ssh|cloudflared` sayım akışını dışarıya açar, `--camera <id>` tek kamerayla sınırlar. Diğer seçenekler `--bet-secs`, `--count-secs`, `--range-width` ve `--rounds N`. `npm -w oracle run live:video -- --file app/public/clips/nyc-d.mp4` komutu, sayım hattını çevrimdışı denemek için kullanılır.

RPC: Oracle ve botlar `RPC_URL` değerini git'e girmeyen `.env` dosyasından okur. Biz bir [Helius](https://www.helius.dev/) devnet adresi kullanıyoruz (`https://devnet.helius-rpc.com/?api-key=…`); `scripts/show.sh` bu değeri yükler. Herkese açık devnet RPC'de HTTP 429 hız sınırları yeni turları ~45 saniyeye kadar geciktiriyor, ücret ve ödeme işlemlerini düşürüyordu. Helius ile yeni tur, sonuçlandırmadan yaklaşık 2 saniye sonra açılıyor. Web uygulaması herkese açık devnet RPC'yi kullanır ve 429 yanıtlarında bekleyip yeniden dener.

Program yükseltmeleri: Herkese açık devnet RPC, toplu yüklemelere hız sınırı uygular (HTTP 429). Bu yüzden `npx tsx oracle/src/upload-buffer.ts` program tamponunu hız sınırına uyarak parça parça yazar ve doğrular. Ardından `solana program deploy --buffer keys/deploy-buffer.json --program-id target/deploy/traffic_bet-keypair.json --url devnet --use-rpc` dağıtımı tamamlar.

### Tekrar yayını

**DEMO** tekrar yayını, sayımları katalogda zaten herkese açık olan önceden kaydedilmiş trafik kliplerini sırayla oynatır. Tekrar oracle'ını başlatmadan önce canlı yayın oracle'ını durdurun.

```sh
npm -w oracle run replay:show -- --dry
CLUSTER=devnet npm -w oracle run setup -- --live-video-only
CLUSTER=devnet npm -w oracle run replay:show
```

Projeye dahil edilen eski kameraları ilk sahipleriyle birlikte eklemek için tam devnet kurulumunu kullanın. Canlı Oyun oynatıcısı dünyanın farklı yerlerinden görüntüler gösterir. Eski klipler Tekrarlar sayfasındadır. Tekrar yayını `/events` ve `/state` uç noktalarını `127.0.0.1:8787` adresinde sunar. N tur sonunda çıkmak için `-- --rounds N` ile çalıştırın. Durdurmak için tur sonuçlandıktan sonra **Ctrl+C** tuşlarına basın. Yayın tur ortasında kesilirse yeniden başlatmadan önce açık turu kapatın.

### Kameralar

Louisiana DOTD'nin halka açık trafik kameralarına [511LA](https://511la.org/) üzerinden erişilir (CORS destekli açık HLS akışları). Kaynak **Louisiana DOTD · 511LA** olarak belirtilir. Bu kameralar devnet'te operatör cüzdanıyla kayıtlıdır. Ülke kodu `US`, kamera adı ise katalogdaki kimlikle aynıdır.

| id | Kamera |
| --- | --- |
| `la-us61-goodwood` | US 61 ile Goodwood Blvd kesişimi, Baton Rouge |
| `la-i10-highland` | I-10 ile Highland Rd kesişimi, Baton Rouge |
| `la-i310-us61` | I-310 ile US 61 kesişimi, LaPlace |
| `la-i20-i49` | I-20 ile I-49 kesişimi, Shreveport |
| `la-i220-us79` | I-220 ile US 79/80 kesişimi, Shreveport |
| `la-i20-barksdale` | I-20 ile Barksdale Ave kesişimi, Bossier City |

Yedek kaynaklar Londra'daki altı TfL JamCam kamerası (ülke kodu `GB`, klipler yaklaşık beş dakikada bir yenilenir, “Powered by TfL Open Data”) ve projeye dahil edilen dört Pexels klibidir.

### Canlı sayım akışı ve tünel <a id="live-count-feed-and-tunnel"></a>

Oracle, `127.0.0.1:8787` adresinde salt okunur bir Server-Sent Events akışı sunar (canlı sayım için `/events`, son tur ve sayım için `/state`). Sayım mesajları `data: {"round","camera","count","t"}` biçimindedir. Tur ve sonuç değişiklikleri adlandırılmış olaylar olarak gönderilir. Tarayıcıların akışa erişmesi için `--tunnel` bu yerel porta giden **tek bir** dış bağlantı tüneli açar ve tünelin herkese açık adresini `live/endpoint.json` dalındaki `evidence` dosyasına yazar:

- `--tunnel cloudflared`: Git'in yok saydığı `cloudflared` dizinindeki resmî `oracle/bin/` çalıştırılabilir dosyasıyla açılan Cloudflare hızlı tüneli. Cloudflare edge ağına 7844 numaralı port üzerinden dışarıya bağlantı gerekir.
- `--tunnel ssh`: [localhost.run](https://localhost.run/) servisine ters SSH tüneli (dış bağlantı portu 22), adres `https://<id>.app.lhr.life`. 7844 numaralı port engellendiğinde kullanılır.

**Güvenlik notu.** Tünel yalnızca oracle'ın SSE portunu dışarıya açar. Sunucu yalnızca `GET /events` ve `GET /state` isteklerine yanıt verir ve CORS için `*` kullanır. Bilgisayarın kendisi, diğer portlar, anahtarlar ve dosyalar dışarıya açılmaz. Adres rastgele verilir ve tünel yeniden başlatıldığında değişir. Ücretsiz tünel hizmetlerinde erişim garantisi yoktur. Tüneli kapatmak için oracle'ı durdurun. Akışa erişilemiyorsa site canlı sayıyı gizler ve zincirdeki sonucu gösterir.

## Uygulamayı kullanma

Solana sürüm 0 işlemlerini destekleyen bir Wallet Standard cüzdanını devnet'e ayarlayın ve [Solana Devnet Faucet](https://faucet.solana.com/) üzerinden test SOL alın.

| Ekran | Yapabilecekleriniz |
| --- | --- |
| **Canlı** | Kamera görüntüsünde sayım çizgisi, soru, geri sayım ve canlı çarpanlarıyla Under / Range / Over kartları yer alır. Bir tutar seçip açık tura bahis yapın. Sonuç, turlar arasında görünür. |
| **Tekrarlar** | Projeye dahil edilen klipleri sayım katmanıyla izleyin. Bu yedek mod oracle olmadan çalışır. |
| **Kameralar** | Kayıtlı kameraları ve durumlarını görün. |
| **Bahislerim** | Bağlı cüzdanın bahislerini, alınabilecek kazançları ve iadeleri görün. |
| **Turlar / kanıt** | Her turun taahhüdünü, kanıt özetini ve yeniden sayımını inceleyin. Solana Explorer bağlantıları da burada yer alır. |
| **Kamera ekle** | Yönetici onayına sunmak üzere kamera kaydedin. |

## Hackathon sırasında geliştirildi

Bu depodaki her şey Dev3pack Solana hackathon'u (27–29 Kasım 2026) sırasında yazıldı. Önceden hazırlanmış proje kodu yoktu. Projede Anchor, `@solana/kit`, Codama, LiteSVM, YOLOX ve hls.js kullanıldı. Kodu, proje sahibinin yönlendirmesiyle yapay zekâ kodlama ajanları Claude (teknik lider) ve Codex (geliştirici) yazdı.

Etkinlik sırasında eklenen öne çıkan özellikler:

- **Otomatik ödeme.** İzinsiz çağrılabilen `payout` talimatı, bir bahsin kazancını (ya da iadesini) ve hesap kirasını yalnızca `bet.owner`'a gönderir. Oracle itiraz süresi bitince bunu her bahis için çağırır; kazananın "claim" yapmasına gerek kalmaz. `claim` yedek olarak durur.
- **Gerçek zamanlı sayım.** Sayım artık 6 iş parçacığıyla saniyede 8 karede YOLOX-tiny ile yapılıyor (önceden saniyede 3 karede YOLOX-S). Model, kayıtlı klipler üzerinde çevrimdışı ölçüm düzeneğiyle (`npm -w oracle run eval:count`) seçildi. Sitedeki oynatıcı, oracle'ın yayında okuduğu noktayla hizalı; sayaç, araç ekranda çizgiyi geçtiği anda artar.
- **2 ülkede 18 canlı kamera.** Louisiana DOTD otoyolları ve Yogyakarta (Endonezya) şehir kavşakları. Sayım çizgilerinin hepsini proje sahibi işaretleme sayfasında çizdi. İzleyicinin kendi ülkesindeki kameralar gizlenir.
- **Oyun ekranı.** Kamera ve bahis paneli yan yana durur. Turlar arasında Crossline logo animasyonu oynar, harita her yeni kameraya uçar. Sonuç kartında kazanan taraf, cüzdanın kazanıp kaybettiği, tur kanıtı linki ve paylaş butonu bulunur. Ses ve titreşim isteğe bağlıdır: geri sayım bipleri ve sayılan her araç için bir tık sesi.
- **Tur kanıtı.** Canlı turların kanıt sayfasında tespitlerin kutulu tekrarı, kanıt özeti ve tarayıcıda yeniden sayım bulunur.
- **Liderlik tablosu.** Sonuçlanan her tur liderlik tablosunu günceller; demo botlar ayrıca işaretlenir.
- **Ekonomi.** Turda hem kazanan hem kaybeden varsa %2 kesinti alınır. Bunun %20'si kamera sahibine, %80'i hazineye gider. Ana sayfa bu modeli anlatır.
- **Altyapı.** Oracle ve botlar özel bir Helius devnet RPC'si kullanır (`RPC_URL`, git'e girmeyen `.env` dosyasında). Web uygulaması herkese açık RPC'nin 429 yanıtlarında bekleyip yeniden dener.
- **Sunum.** Arayüz İngilizce ve Türkçe, açık ve koyu temalıdır. Demo videoları (İngilizce, Türkçe ve Türkçe altyazılı İngilizce) `demo/` klasöründeki betiklerle üretilir.

## Kaynaklar ve sorumluluk açıklaması

- Canlı video ve kamera adları, [511LA](https://511la.org/) üzerinden Louisiana Ulaştırma ve Kalkınma Bakanlığına (Louisiana Department of Transportation and Development) aittir. Yedek klipler [TfL Open Data](https://tfl.gov.uk/info-for/open-data-users/) kaynaklıdır (Open Government Licence). “Powered by TfL Open Data”.
- Tekrar klipleri ([Pexels lisansı](https://www.pexels.com/license/)): `highway-a` (video 33763771), `street-b` (12294370), `nyc-d` (31936642), `istanbul-e` (35723393).
- YOLOX, Megvii tarafından geliştirildi (Apache-2.0).

Crossline, Solana devnet için hazırlanmış bir **DEMO** ve yalnızca test SOL kullanır. Kumar hizmeti sunmaz veya yasal düzenlemelere tabi olan gerçek parayla bahis imkânı sağlamaz.

Proje kodu [MIT Lisansı](LICENSE) ile lisanslanmıştır.

Tekrar yayınında önceden kaydedilmiş, çevrimdışı sayımı yapılmış görüntüler kullanılır ve yayın DEMO olarak etiketlenir.

| Yer | Ülke | Lisans | Eser sahibi | Wikimedia Commons |
| --- | --- | --- | --- | --- |
| Kavşak, Chiang Mai | TH | CC BY-SA 4.0 | Amada44 | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AA_intersection_with_traffic_in_Chiang_Mai%2C_Thailand.ogv>) |
| Otoyol, Augsburg | DE | CC0 | Sillerkiil | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AKiirtee_Autobahn.ogv>) |
| M62 otoyolu, Liverpool | GB | CC BY-SA 3.0 | Rept0n1x | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AM62_motorway_from_the_Greystone_Road_footbridge.ogv>) |
| Zocalo, Meksiko | MX | CC BY-SA 3.0 | Uwebart | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3ATraffic_control_in_Mexico_City.ogv>) |
| Şehir caddesi, Kum | IR | CC BY-SA 4.0 | Mostafameraji | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3ALife_in_Qom_%D8%B2%D9%86%D8%AF%DA%AF%DB%8C_%D8%AF%D8%B1_%D8%B4%D9%87%D8%B1_%D9%82%D9%85_09.ogv>) |
| 52 numaralı yolda dönel kavşak, Dunaföldvár | HU | CC BY-SA 4.0 | Elekes Andor | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AK%C3%B6rforgalom_az_52-es_%C3%BAtn%C3%A1l%2C_2023-07-20_Dunaf%C3%B6ldv%C3%A1r_(2).ogv>) |
| Dönel kavşak, Tomaszów Mazowiecki | PL | Kamu malı | Doğrulanmamış (kaynağa bakın) | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3ANat%C4%99%C5%BCenie_ruchu_na_Rondzie_Tomaszowskich_Olimpijczyk%C3%B3w_przy_Osiedlach_Hubala_I_i_II_w_godzinach_popo%C5%82udniowych_w_dzie%C5%84_powszedni._Tomasz%C3%B3w_Mazowiecki%2C_marzec_2020.ogv>) |
| Makedonya Meydanı, Sofya | BG | CC BY-SA 3.0 | Bin im Garten | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AMacedonia_square_in_Sofia_Video_2012_PD_Alles_7_min.ogv>) |
| Sokak, Hastings-on-Hudson | US | CC BY 2.0 | Marco Arment (New York, NY, ABD) | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AMarco_Arment_-_Timelapse_over_Hastings_on_Hudson_(by).ogv>) |
| Dönel kavşak, Londra | GB | CC BY-SA 4.0 | Vcohen | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3ALondon_roundabout.ogg>) |
| Wilhelmshöher Allee, Kassel | DE | Kamu malı | Arne Groh | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3A1_hour_Wilhelmshoeher_Allee.ogv>) |

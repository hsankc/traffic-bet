<p align="center">
  <img src="docs/images/banner.png" alt="Crossline oyununda çizgiden kaç aracın geçeceğine canlı bahis yapın" width="100%">
</p>

<h3 align="center">Dünyanın dört bir yanındaki trafiğe bahis yapın. Sayımı canlı izleyin.</h3>

<p align="center">
  <img src="https://img.shields.io/badge/Solana-devnet-9945FF?logo=solana&logoColor=white" alt="Solana test ağı">
  <img src="https://img.shields.io/badge/Anchor-1.2.2-1f6feb" alt="Anchor 1.2.2">
  <img src="https://img.shields.io/badge/Rust-1.89-orange?logo=rust" alt="Rust 1.89">
  <img src="https://img.shields.io/badge/LiteSVM-15_tests-2ea44f" alt="15 LiteSVM testi">
  <img src="https://img.shields.io/badge/vision-YOLOX--tiny_%C2%B7_ONNX-e5b75f" alt="ONNX Runtime üzerinde YOLOX-tiny">
  <img src="https://img.shields.io/badge/React-Vite-61DAFB?logo=react&logoColor=black" alt="React ve Vite">
  <img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT lisansı">
  <img src="https://img.shields.io/badge/DEMO-test_SOL_only-red" alt="DEMO, yalnızca test SOL">
</p>

<p align="center">
  <b><a href="https://hsankc.github.io/traffic-bet/">▶ Şimdi oyna</a></b> ·
  <a href="#how-a-round-works">Nasıl çalışır</a> ·
  <a href="#the-smart-contract">Akıllı sözleşme</a> ·
  <a href="#architecture">Mimari</a> ·
  <a href="#roadmap">Yol haritası</a> ·
  <a href="README.md">İngilizce</a>
</p>

---

**Crossline**, Solana üzerinde çalışan bir canlı tahmin oyunu. Herkese açık bir trafik kamerasının görüntüsünde yolun üzerinde altın renkli bir çizgi var. Önümüzdeki 30 saniyede kaç aracın bu çizgiyi geçeceğini tahmin edip **Alt**, **Aralık** veya **Üst** seçeneğine bahis yaparsınız. Bahis tutarınız akıllı sözleşmenin (programın) emanet kasasına gider. Bilgisayarlı görü kullanan bir oracle araçları sayar. Sayı ve kanıtın özeti zincire yazılır, program da kazançları doğrudan kazananların cüzdanlarına gönderir. Parayı yalnızca program tutar ve herkes her sayımı yeniden kontrol edebilir.

> **DEMO.** Solana test ağında yalnızca test SOL ile çalışır. Kumar hizmeti sunmaz ve gerçek para kabul etmez.

<table>
<tr>
<td width="62%" valign="top">

### Kısaca

- **İki ülkede herkese açık 18 canlı kamera.** ABD'nin Louisiana eyaletindeki eyaletler arası otoyollar ve Endonezya'nın Yogyakarta kentindeki kavşaklar.
- **Yaklaşık her 80 saniyede yeni tur.** Bahis için 45 saniye, sayım için 30 saniye ayrılır. Ardından sonuç zincire işlenir.
- **Gerçek zamanlı bilgisayarlı görü.** ONNX Runtime üzerinde çalışan YOLOX-tiny saniyede 8 kare işler ve altın renkli çizgiyi geçen her aracı bir kez sayar.
- **Her turun kanıtı var.** Kanıtın özeti zincirde, araç tespit kutuları herkese açık. Tarayıcınız bu kutulardan araçları yeniden sayar.
- **Otomatik ödemeler.** 30 saniyelik itiraz süresinin ardından program her kazananın cüzdanına kazancını gönderir.
- **Kamera sahipleri tur ücretinin %20'sini alır.**

</td>
<td width="38%" align="center" valign="top">

<img src="docs/images/qr.png" alt="hsankc.github.io/traffic-bet adresine yönlendiren QR kodu" width="210"><br>
<b>Oynamak için kodu okutun</b><br>
<a href="https://hsankc.github.io/traffic-bet/">hsankc.github.io/traffic-bet</a>

</td>
</tr>
</table>

<p align="center">
  <img src="docs/images/counting.gif" alt="YOLOX kutularını gösteren kayıtta altın renkli çizgiyi geçen her araçla sayaç artıyor" width="720"><br>
  <sub>Bir trafik kaydında araç tespiti ve sayımı (Pexels, ücretsiz lisans). Canlı turlarda aynı yöntem canlı kamera yayınlarına uygulanır.</sub>
</p>

## İçindekiler

- [Bağlantılar](#links)
- [Ekran görüntüleri](#screens)
- [Bir tur nasıl çalışır](#how-a-round-works)
- [Mimari](#architecture)
- [Akıllı sözleşme (program)](#the-smart-contract)
- [Neden Solana](#why-solana)
- [İş modeli](#business-model)
- [Güven modeli ve adil oyun](#trust-model-and-fair-play)
- [Araç sayımı](#vehicle-counting)
- [Teknoloji yığını](#tech-stack)
- [Yol haritası](#roadmap)
- [Yerelde çalıştırma](#run-it-locally)
- [Devnet üzerinde işletim](#operating-it-on-devnet)
- [Hackathon sırasında geliştirilenler](#built-during-the-hackathon)
- [Kaynaklar ve yasal açıklama](#credits-and-disclaimer)

<a id="links"></a>
## Bağlantılar

| Kaynak | Adres |
| --- | --- |
| Canlı uygulama | [hsankc.github.io/traffic-bet](https://hsankc.github.io/traffic-bet/) |
| Anchor akıllı sözleşmesi (devnet) | [`DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D`](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet) |
| Program verileri | [`3fHvQSSB9apgKsm5occf5qATYH318ZX6J6JPAYdXnWfH`](https://explorer.solana.com/address/3fHvQSSB9apgKsm5occf5qATYH318ZX6J6JPAYdXnWfH?cluster=devnet) |
| Yapılandırma hesabı | [`HPciMxxfksY56GKFxXRa1aWrVmv8SiL2MzU73RhQeSF6`](https://explorer.solana.com/address/HPciMxxfksY56GKFxXRa1aWrVmv8SiL2MzU73RhQeSF6?cluster=devnet) |
| Operatör / yükseltme yetkilisi | [`BuiNfCgpr2LH4qhxGomdaEW5FYpPFUJhYdstkeWUfbb1`](https://explorer.solana.com/address/BuiNfCgpr2LH4qhxGomdaEW5FYpPFUJhYdstkeWUfbb1?cluster=devnet) |
| Programın kaynak kodu | [`programs/traffic_bet/src`](programs/traffic_bet/src) · testler [`tests/flow.rs`](programs/traffic_bet/tests/flow.rs) dosyasında |
| IDL | [`idl/traffic_bet.json`](idl/traffic_bet.json) |
| Tur kanıtları | [`evidence` dalı](https://github.com/hsankc/traffic-bet/tree/evidence), `live/` altında her canlı tur için bir JSON dosyası |
| Örnek tur kanıtı | [#1360 numaralı tur](https://hsankc.github.io/traffic-bet/#/rounds/1360) |
| Ekip | Hasan Kaşıkcı (tek kişilik ekip) |

<a id="screens"></a>
## Ekran görüntüleri

| Canlı tur ve bahis paneli | Araç tespitlerinin gösterildiği kayıt |
| --- | --- |
| ![Canlı Yogyakarta kamerası, altın renkli çizgi, Alt / Aralık / Üst kartları ve bağlı cüzdan](docs/images/shot-live.jpg) | ![YOLOX kutularını ve araç sayacını gösteren New York kaydı](docs/images/shot-replay.jpg) |
| **Tur geçmişi** | **Tur kanıtı** |
| ![Kamera, aralık, sayım, sonuç ve havuz bilgilerini içeren tur listesi](docs/images/shot-history.jpg) | ![Tur kanıtı ekranında kaynak taahhüdü, kanıt özeti ve yeniden sayım eşleşiyor](docs/images/shot-proof.jpg) |
| **Solana Explorer'da program** | **Sıralama** |
| ![Solana Explorer'da program hesabı ve işlem geçmişi](docs/images/shot-explorer.jpg) | ![Net kazanca göre cüzdan sıralaması, demo botları etiketli](docs/images/shot-leaderboard.jpg) |

<details>
<summary><b>Diğer ekran görüntüleri</b> — ana sayfa, kameralar ve telefon</summary>

![Canlı tur kartını, kameraları, ülkeleri, tur süresini ve ücreti gösteren ana sayfa](docs/images/shot-landing.jpg)

| Kameralar | Telefonda canlı oyun |
| --- | --- |
| ![Şehir, yerel saat, tur sayısı ve kamera sahibi kazancıyla birlikte kameralar](docs/images/cameras.png) | <img src="docs/images/live-mobile.png" alt="Telefonda canlı oyun" width="260"> |

</details>

*Solana test ağında çalışan sitenin ekran görüntüleri. Kamera yayınları Louisiana DOTD (511LA) ve Pemerintah Kota Yogyakarta tarafından sağlanır.*

<a id="how-a-round-works"></a>
## Bir tur nasıl çalışır

1. **Turu açma (45 saniye bahis süresi).** Oracle, bir önceki turunkinden farklı, onaylı bir kamerayı rastgele seçer. Kameranın son sayımlarının ortanca değerinden bir çıkarıp bir ekleyerek `lo–hi` **aralığını** belirler ve turu `sha256("stream:<camera id>:<bets close, unix seconds>")` taahhüdüyle açar.
2. **Bahis.** Son sayım `< lo` ise Alt, `lo ≤ count ≤ hi` ise Aralık, `count > hi` ise Üst kazanır. En az 0.001 test SOL tutarındaki bahisler tur hesabında tutulur. Her cüzdan tur başına bir bahis yapabilir. Kamera sahibi kendi kamerasına bahis yapamaz.
3. **Sayım (30 saniye).** Oracle canlı HLS yayınını okur, YOLOX-tiny ile saniyede 8 kare işler ve izlediği araçları altın renkli çizgiyi geçtiklerinde sayar. Site sayımı anlık gösterir.
4. **Sonucu işleme.** Oracle, sayıyı ve sayım süresindeki tüm tespitleri içeren kanıt dosyasının SHA-256 özetini zincire yazar. Program kazanan seçeneği ve ücreti hesaplar.
5. **İtiraz süresi (30 saniye).** Yönetici, itiraz edilen bir turu iptal edebilir. Bu durumda herkes bahis tutarını geri alır. Süre dolduğunda oracle, herkesin çağırabildiği `payout` talimatını çağırır ve kazananlara otomatik ödeme yapılır.
6. **Aksaklık durumunda.** Görüntü kullanılamıyorsa tur hemen iptal edilir. Oracle sonucu zamanında işleyemezse herkes turu zaman aşımına uğratabilir ve bahis tutarlarının tamamı iade edilir.

```mermaid
sequenceDiagram
    participant O as Oracle
    participant P as Program
    participant U as Oyuncu
    participant H as Kamera sahibi
    participant A as Yönetici

    H->>P: register_camera
    A->>P: set_camera_status(Approved)
    O->>P: create_round(taahhüt, lo-hi aralığı, zamanlama)
    U->>P: place_bet(Alt | Aralık | Üst), bahisler açıkken
    Note over O,U: 30 saniye boyunca yayın çözülür, YOLOX kutuları ve çizgiyi geçen araçların anlık sayısı çıkarılır
    alt Oracle sonucu zamanında işler
        O->>P: settle_round(sayım, kanıt özeti)
        alt Yönetici itiraz süresinde turu iptal eder
            A->>P: void_round
            O->>P: payout (tam iade)
        else İtiraz süresi dolar
            O->>P: payout (kazanç bet.owner adresine)
            O->>P: collect_fee (kamera sahibi payı + hazine)
        end
    else Süre dolar veya görüntü kullanılamaz
        U->>P: expire_round / yönetici void_round
        O->>P: payout (tam iade)
    end
```

Tur hesabı üç durumdan birinde bulunur.

```mermaid
stateDiagram-v2
    [*] --> Open: create_round
    Open --> Open: bets_close_at öncesinde place_bet
    Open --> Settled: settle_round(sayım, kanıt özeti)
    Open --> Void: void_round (yönetici) ya da expire_round (süre dolduktan sonra herkes)
    Settled --> Void: itiraz süresi içinde void_round
    Settled --> [*]: kazananlara payout, ardından collect_fee
    Void --> [*]: payout ile tüm bahisler iade edilir
```

<a id="architecture"></a>
## Mimari

<p align="center">
  <img src="docs/images/pipeline.gif" alt="Kameradan Solana'ya görüntü işleme ve sayım akışını gösteren animasyon" width="880">
</p>

```mermaid
flowchart LR
    subgraph oracle["Oracle (TypeScript, operatörün bilgisayarı)"]
        CAM["Herkese açık trafik kamerası<br/>HLS yayını"] --> FF["ffmpeg<br/>saniyede 8 kareyi çözer"]
        FF --> YX["YOLOX-tiny<br/>ONNX Runtime"]
        YX --> TR["Araç takibi<br/>altın renkli çizgiden geçişler"]
        TR --> EV["Kanıt JSON dosyası<br/>SHA-256"]
    end
    subgraph chain["Solana test ağı"]
        PRG["Anchor akıllı sözleşmesi<br/>traffic_bet"] --- PDA[("Config · Camera<br/>Round · Bet hesaplarının PDA'ları")]
    end
    TR -- "canlı sayım (SSE)" --> APP
    EV -- "arşivleme" --> GH[("GitHub<br/>evidence dalı")]
    EV -- "settle_round(sayım, özet)" --> PRG
    APP["Web uygulaması<br/>React + @solana/kit"] -- "place_bet" --> PRG
    GH -- "tarayıcıda yeniden sayım" --> APP
    PRG -- "payout" --> W["Kazananların cüzdanları"]
```

| Bileşen | Görevi | Konumu |
| --- | --- | --- |
| **Anchor akıllı sözleşmesi** | Bahis tutarlarını emanet kasasında tutar, sürelere uyulmasını sağlar, kazanan seçeneği belirler, ücreti paylaştırır ve ödemeleri yapar. | [`programs/traffic_bet`](programs/traffic_bet) |
| **Oracle** | Turları açar, kamera yayınını çözer, araçları tespit edip sayar, kanıtı yayımlar, sonucu işler ve ödemeleri başlatır. | [`oracle/src/live-video.ts`](oracle/src/live-video.ts) |
| **Ortak sayaç** | Oracle ve tarayıcı aynı araç takip kodunu kullanır. Yeniden sayım aynı sonucu verir. | [`client/src/counting.ts`](client/src/counting.ts) |
| **Üretilen istemci** | Codama, IDL'den `@solana/kit` için tür bilgisi içeren talimatlar ve hesaplar üretir. | [`client/gen`](client/gen) |
| **Web uygulaması** | Canlı oyun, cüzdanla bahis, tur geçmişi ve kanıtları, kameralar, sıralama ve kamera sahibi sayfası sunar. Türkçe ve İngilizce dil seçenekleri ile açık ve koyu temaları vardır. | [`app/src`](app/src) |
| **Canlı sayım akışı** | Oracle, canlı sayımı dışa açılan bir tünel üzerinden salt okunur sunucu kaynaklı olaylarla (SSE) iletir. Bu akış yalnızca ekranda gösterim için kullanılır. | [Canlı sayım akışı ve tünel](#live-count-feed-and-tunnel) |
| **Kanıt arşivi** | `evidence` dalında her tur için herkese açık bir JSON dosyası bulunur. Dosyanın özeti zincire yazılır. | [`evidence` dalı](https://github.com/hsankc/traffic-bet/tree/evidence) |

Ayrıntılar [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) dosyasında.

<a id="the-smart-contract"></a>
## Akıllı sözleşme (program)

`traffic_bet` akıllı sözleşmesi (program) oyunun kurallarını uygular ve parayı tutar. [Solana Explorer'da `DMJqUq…MtC3D`](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet)

- **Parayı tutar.** Her bahis tutarı programın sahip olduğu tur hesabında durur. Operatör dahil hiç kimse bu parayı çekmek için bir talimat kullanamaz.
- **Süreleri uygular.** Zincirin saatine göre `bets_close_at` sonrasında gelen bahisleri ve son tarihi geçmiş sonuç bildirimlerini reddeder.
- **Kazananı belirler.** Oracle sayımı ve kanıt özetini iletir. Program Alt, Aralık ve Üst seçeneklerinden hangisinin kazandığını ve ödemeleri hesaplar.
- **Ödemeleri yapar.** Kazançlar ve iadeler yalnızca `bet.owner` adresine gider. Çift ödemeyi önlemek için bahis hesabı kapatılır.
- **Kamera sahiplerine pay verir.** Her ücretin %20'si kamera sahibine, %80'i hazineye gider.
- **Oyuncuları korur.** Kamera sahipleri kendi kameralarına bahis yapamaz. İtiraz edilen turlar iptal edilip bahisler iade edilebilir. Sonucu vaktinde işlenmeyen turlarda bahislerin tamamı iade edilir.

### Hesaplar

PDA adresleri türetilirken açık anahtarın ham baytları, adın UTF-8 baytları ve en düşük anlamlı baytı başta olan sekiz baytlık tur kimliği (`u64_le`) kullanılır.

| Hesap | PDA türetme girdileri | Başlıca alanlar |
| --- | --- | --- |
| `Config` | `["config"]` | Yönetici, oracle, hazine, `fee_bps`, `host_share_bps`, `challenge_secs`, `round_count`. |
| `Camera` | `["camera", host, name_bytes]` | Kamera sahibi, ad, ülke kodu, durum (`Pending`, `Approved`, `Suspended`), tur sayısı ve kazanç. |
| `Round` | `["round", u64_le(id)]` | Kimlik, kamera, kamera sahibi, kaynak taahhüdü (`clip_hash`), `range_lo`, `range_hi`, zamanlar ve son tarihler, durum (`Open`, `Settled`, `Void`), sayım, kanıt özeti, kazanan seçenek, `pool_under`, `pool_range` ve `pool_over` havuzları, ücret ve bahisçi sayısı. Hesap, bahis tutarlarını kira için ayrılan bakiyenin üzerinde tutar. |
| `Bet` | `["bet", round, owner]` | Tur, bahis sahibi, seçenek (`Under`, `Range`, `Over`), tutar ve bahis zamanı. Tur başına her cüzdan için bir hesap açılır. |

### Talimatlar

| Talimat | Kim çağırabilir | Programın denetlediği koşullar |
| --- | --- | --- |
| `init_config`, `update_config` | Yönetici | Ücret en fazla %10, kamera sahibinin payı en fazla %100, itiraz süresi 0–86.400 saniye. |
| `register_camera` | Kamera sahibinin cüzdanı | Ad 1–32 bayt, ülke kodu iki harf. İlk durum `Pending` olur. |
| `set_camera_status` | Yönetici | Kamerayı onaylar veya askıya alır. |
| `create_round(clip_hash, range_lo, range_hi, bets_close_at, window_end_at, settle_deadline)` | Oracle | Kamera onaylı, `range_lo <= range_hi` ve `now < bets_close_at < window_end_at < settle_deadline`. |
| `place_bet(side, amount)` | Oyuncu | Tur açık, bahis süresi dolmamış, tutar en az 1.000.000 lamport, bahis hesabının PDA'sı yeni ve imzalayan kamera sahibi dışında biri. |
| `settle_round(count, evidence_hash)` | Oracle | Tur açık ve `window_end_at <= now <= settle_deadline`. Kazanan seçenek ve ücret hesaplanır. |
| `void_round` | Yönetici | Tur ya açık ya da sonucu işlenmiş ve itiraz süresi hâlâ devam ediyor. |
| `expire_round` | Herkes | Tur açık ve `now > settle_deadline`. |
| `payout` | Herkes | Tur iptal edilmiş veya itiraz süresi dolmuş. Kazancı veya iadeyi ve hesap için ayrılan kira tutarını `bet.owner` adresine gönderip bahis hesabını kapatır. |
| `claim` | Bahis sahibi | `payout` ile aynı koşullar geçerli. Ödemeyi elle almak için kullanılabilir. |
| `collect_fee` | Herkes | Sonuç işlenmiş, itiraz süresi dolmuş ve henüz tahsil edilmemiş pozitif bir ücret var. Ücreti kamera sahibi ile hazine arasında paylaştırır. |

### Ödeme hesabı

Tutarlar tam sayı lamport cinsindendir ve bölme sonuçları aşağı yuvarlanır. Alt, Aralık ve Üst havuzlarının toplamı `total_pool` değerini verir. `winning_pool` kazanan seçeneğin havuzudur.

```text
fee            = floor(total_pool * fee_bps / 10,000)   if the winning pool is non-empty and not the whole pool, else 0
winning payout = floor(stake * (total_pool - fee) / winning_pool)
host share     = floor(fee * host_share_bps / 10,000)
treasury share = fee - host share
```

İptal edilen turlarda ve kazanan seçeneğe kimsenin bahis yapmadığı sonuçlanmış turlarda tüm bahisler iade edilir. Tüm bahisler kazanan seçenekteyse oyuncular yatırdıkları tutarı geri alır ve ücret kesilmez. Oracle, itiraz süresi dolduktan sonra işlem başına dört bahsin ödemesini yapar. Daha eski, ödenmemiş bahisleri `npm -w oracle run payout:sweep` öder. Demo ayarlarında `fee_bps` 200 (%2), `host_share_bps` ise 2000 (ücretin %20'si) olarak belirlenmiştir.

### Olaylar ve hatalar

Programın yayımladığı olaylar `CameraRegistered`, `CameraStatusChanged`, `RoundCreated` (`range_lo` ve `range_hi` ile), `BetPlaced`, `RoundSettled`, `RoundVoided`, `Claimed`, `FeeCollected`. Özel hata kodları 6000'den başlar (`Unauthorized`, `FeeTooHigh`, `InvalidChallengeWindow`, `InvalidCamera`, `InvalidSchedule`, `RoundNotOpen`, `BettingClosed`, `BetTooSmall`, `WindowNotOver`, `SettleDeadlinePassed`, `DeadlineNotPassed`, `CannotVoid`, `ChallengeWindowActive`, `RoundStillOpen`, `NoFeeToCollect`, `InvalidCountry`, `CameraNotApproved`, `HostCannotBet`, `HostShareTooHigh`, `InvalidRange`, `MathOverflow`). Hata kodlarının tamamı [`idl/traffic_bet.json`](idl/traffic_bet.json) dosyasında yer alır.

### Testler

[`programs/traffic_bet/tests/flow.rs`](programs/traffic_bet/tests/flow.rs) dosyasındaki 15 LiteSVM testi, programı aynı süreçte çalışan bir Solana sanal makinesinde sınar. Testler itiraz süresi bitince havuzun kazananlara dağıtılması, yöneticinin süre içinde ve sonrasında turu iptal etmeye çalışması, zaman aşımında iade, kazanan seçeneğe bahis yapılmadığında tam iade, Aralık seçeneğinin sınır değerleri ve ters sıralanmış aralıklar, üç ayrı havuz, geçerli zamanlamayla yalnızca oracle'ın tur açabilmesi, kamera kaydı ve onayı, kamera sahibinin kendi kamerasına bahis yapamaması ve ödemelerin yalnızca bahis sahibine gitmesi gibi durumları kapsar.

<a id="why-solana"></a>
## Neden Solana

<p align="center"><img src="docs/images/card-why.jpg" alt="Solana'nın avantajları arasında yaklaşık 400 ms'lik slotlar, 0.000005 SOL taban ücret ve üçüncü bir emanetçiye ihtiyaç duyulmaması var" width="820"></p>

- **Hız.** Kısa slotlar ve hızlı onay sayesinde 45 saniyelik bahis süresi yeterli olur. Bahsin, zincirde belirtilen kapanıştan önce işlenmesi gerekir. [İşlem onayı](https://solana.com/developers/docs/core/transactions/confirmation)
- **Maliyet.** İmza başına 5.000 lamport taban ücret sayesinde 0.001 test SOL tutarında bahis yapmak ve yaklaşık bir buçuk dakikada bir tur açmak düşük maliyetlidir. [Ücretler](https://solana.com/docs/core/fees)
- **Programın emanet kasası.** Bahis tutarları programın hesabında tutulur. Ödemeler ve iadeler programın kurallarına göre yapılır.
- **Herkese açık hesaplar.** Herkes, program adreslerini türetmek için kullanılan açık girdilerden kameraları, turları ve bahisleri bulabilir, kendi istemcisini veya botunu geliştirebilir.

Zincir dışında çalışan bir sürümde para hareketlerinin kaydını operatör tutardı. Crossline, emanet kasasını, ödemeleri ve iadeleri programda yönetir. Yalnızca video işleme zincir dışında yapılır ve oracle herkesin yeniden kontrol edebileceği kanıtlar yayımlar.

<a id="business-model"></a>
## İş modeli

| Rol | Görevi | Kazancı |
| --- | --- | --- |
| **Oyuncu** | Alt, Aralık veya Üst seçeneğine test SOL ile bahis yapar. | Kazananlar, ücret kesildikten sonra havuzu bahis tutarlarıyla orantılı olarak paylaşır. |
| **Kamera sahibi** | Herkese açık kamerasını onaya sunar. Kendi kamerasına bahis yapamaz. | Kendi kamerasındaki **her tur ücretinin %20'si**. |
| **Oracle** | Turları açar, sayım yapar, kanıtı yayımlar ve sonucu işler. | Ücretten pay almaz. |
| **Hazine (Crossline)** | Platformu işletir, kameraları onaylar ve itiraz edilen turları iptal edebilir. | **Ücretin %80'i.** |

```mermaid
pie showData title Yüzde 2'lik tur ücretinin dağılımı
    "Kamera sahibi" : 20
    "Hazine" : 80
```

Ücret, toplam havuzun %2'sidir ve yalnızca turda hem kazanan hem kaybeden varsa alınır. Demoda aynı operatör cüzdanı yönetici, oracle, hazine ve canlı kameraların sahibi olarak kullanılır. Bu cüzdan bahis yapamaz. Demo botları kendi cüzdanlarını kullanır. Trafik verileri, sponsorlu kameralar ve ajan API'si gibi ileride gelir getirebilecek çalışmalar [yol haritasında](#roadmap) yer alır.

<a id="trust-model-and-fair-play"></a>
## Güven modeli ve adil oyun

- **Oracle'ın yetkisi.** Yapılandırmada belirtilen oracle kamerayı ve zamanlamayı seçer, sayımı ve kanıt özetini iletir. Program süreleri uygular, kazanan seçeneği belirler ve ödemeleri hesaplar. Oracle, bahis tutarlarını çekemez veya ödemeleri başka bir adrese yönlendiremez.
- **Bahislerden önce kaynak taahhüdü.** Turun `clip_hash` değeri `sha256("stream:<camera id>:<bets close>")` olarak hesaplanır ve ilk bahisten önce zincire yazılır. Yalnızca bahisler kapandıktan sonra alınan kareler sayılır. Tarayıcıdaki HLS oynatıcı canlı yayının birkaç saniye gerisinde olduğundan oyuncular genellikle bahisler kapanırken sayılacak kareleri henüz görmemiş olur. Bu gecikme kriptografik güvence sağlamaz. Kanıtta sayımın başlangıç ve bitiş zamanı kayıtlıdır.
- **Kanıt.** Kanıt JSON dosyası, 30 saniyelik sayımdaki tüm tespit kutularını ve geçişleri, çizginin konumunu ve tespit modelinin adını içerir. Dosyanın SHA-256 özeti sonuç işlenirken zincire yazılır. Dosyanın kendisi herkese açık `evidence` dalında arşivlenir (`live/<round id>.json`). Kanıt sayfası dosyanın özetini yeniden hesaplar ve yayımlanan kutular üzerinde ortak sayacı çalıştırır. Eşleşme, verilerin taahhütle tutarlı olduğunu gösterir. Kutuların gerçekten araçları izleyip izlemediği, kutuların gösterildiği kayıt izlenerek kontrol edilir. Sayımı tek bir oracle belirlediği için itiraz süresi ve yöneticinin iptal yetkisi vardır.
- **Kullanılamayan yayınlar.** Yayın takılır veya görüntü eksik kalırsa yönetici turu iptal eder ve tüm bahisler iade edilir. Ayrıca sonucu zamanında işlenmeyen bir turu, süre dolduktan sonra herkes zaman aşımına uğratabilir.
- **Kamera sahibine uygulanan kısıtlama.** Program, kamera sahibinin cüzdanından kendi kamerasına bahis yapılmasını engeller. Kısıtlama yalnızca bu açık anahtar için geçerlidir.
- **Coğrafi filtre.** Site, izleyicinin ülkesini IP adresine bakmadan tarayıcının saat diliminden tahmin eder ve o ülkedeki kameraları gizler. Böylece izleyicinin penceresinden görebileceği bir yola bahis yapması önlenmeye çalışılır. Bu filtre tarayıcıda uygulanır ve kesin bir engel değildir.
- **Canlı sayım akışı.** Tur sırasında gösterilen sayı, salt okunur sunucu kaynaklı olay (SSE) uç noktasından gelir. Canlı akış yalnızca ekranda gösterim içindir. Sonuç işlemede zincirdeki sayım ve kanıt özeti esas alınır.

<a id="vehicle-counting"></a>
## Araç sayımı

1. `ffmpeg-static`, HLS yayınını saniyede 8 örnekle (`VIDEO_FPS`) RGB karelerine dönüştürür. Sitenin oynatıcısı ile oracle'ın aynı anı görmesi için yayın canlı akışın iki parça gerisinden işlenir. Araç tespiti, [`collab/streams.json`](collab/streams.json) dosyasında her kamera için belirlenen görüntü alanında yapılır.
2. **YOLOX-tiny**, ONNX ve `onnxruntime-node` ile altı iş parçacığında çalışır (`YOLOX_MODEL=s|tiny|nano`). Otomobil, motosiklet, otobüs ve kamyonları tespit eder. Güven puanı 0,3'ün altındaki kutular elenir. Demo bilgisayarında kare başına YOLOX-S yaklaşık 270 ms, YOLOX-tiny ise yaklaşık 80 ms sürer. Bu sayede YOLOX-tiny gerçek zamanlı çalışır. Louisiana'dan alınan 30 saniyelik altı kayıtta YOLOX-tiny'nin sayımı, YOLOX-S ile çevrimdışı olarak saniyede 15 karede yapılan referans sayımdan kayıt başına yaklaşık bir araç farklı çıktı (`npm -w oracle run eval:count`). Yogyakarta'nın 720p yayınlarında bir karenin işlenmesi yaklaşık 124 ms'ye kadar sürer. Saniyede 8 karede en az %25 işlem payı kalır ([`eval/report-ct2.md`](eval/report-ct2.md)).
3. [`client/src/counting.ts`](client/src/counting.ts) dosyasındaki ortak takip kodu, tespit kutularının merkezlerini en kısa mesafeye göre mevcut araç izleriyle eşleştirir. Mesafeler eşitse her seferinde aynı seçim yapılır. Birkaç örnek boyunca tespit edilemeyen izler bırakılır. Bir aracın izinin merkezi sayım çizgisini geçtiğinde araç bir kez sayılır. Her kameranın sayım çizgisi şeritler üzerinden elle çizildi (`line: [x1, y1, x2, y2]`).
4. `recount(evidence)`, yayımlanan kutular üzerinde aynı kodu tarayıcıda çalıştırır. Böylece herkes zincirdeki sayımı yeniden elde edebilir. Kutu örtüşmesini (IoU) ve hızı kullanan isteğe bağlı takip yöntemi (`params.tracker: "iou-v2"`) uygulanıp test edildi. Şu anda kapalıdır.

Kanıt, `1` sürümünde bir JSON nesnesidir. `clipId`, `clipSha256` (canlı sayımlarda kaynak taahhüdü), `detector`, `sampleFps`, `frameSize`, `params` (çizgi, `maxStep`, `maxMissed`, `minHits`), `frames` (sayım başından itibaren saniye olarak `t` ve `[x, y, w, h, score]` biçiminde `boxes`), `crossings`, `count` ve kamera, yayın adresi, sayımın başlangıcı ve bitişi ile kaynak bilgilerini içeren `source` alanlarından oluşur.

<a id="tech-stack"></a>
## Teknoloji yığını

| Katman | Teknoloji | Görevi |
| --- | --- | --- |
| Akıllı sözleşme (program) | Rust 1.89, **Anchor 1.2.2** | Emanet kasası, kurallar, sonuç işleme, ödemeler ve ücret paylaşımı |
| Program testleri | **LiteSVM** | Aynı süreçte çalışan bir sanal makinede tüm tur akışını kapsayan 15 test |
| İstemci | **Codama**, **@solana/kit** | IDL'den üretilen, tür bilgisine sahip ortak uygulama ve oracle istemcisi |
| Oracle | Node.js 24 üzerinde TypeScript | Tur döngüsü, sonuç işleme, ödemeler ve kanıt yayımlama |
| Video | **ffmpeg** (`ffmpeg-static`) | Herkese açık HLS kamera yayınlarını çözer |
| Bilgisayarlı görü | **YOLOX-tiny**, **ONNX Runtime** | İşlemcide saniyede 8 kareyle araç tespiti |
| Sayım | Projeye özel araç takibi (`client/src/counting.ts`) | Çizgiyi geçen araçları oracle'da ve tarayıcıda aynı şekilde sayar |
| Web uygulaması | **React**, **Vite**, **hls.js**, Wallet Standard | Oyun ekranı, cüzdanla bahis, kanıtlar, kameralar ve sıralama |
| RPC | **Helius** devnet (oracle ve botlar), herkese açık devnet (web uygulaması, yeniden denemeli) | Yük altında işlemlerin güvenilir biçimde yürütülmesi |
| Canlı akış | Sunucu kaynaklı olaylar (SSE), localhost.run tüneli | Sayımın ekranda anlık gösterimi |
| Kanıt | GitHub'da `evidence` dalı, zincirde SHA-256 özeti | Her turun herkese açık, kontrol edilebilir kaydı |
| Barındırma | GitHub Pages, GitHub Actions | Her kod gönderiminde uygulamayı derler ve yayımlar |
| Demo videosu | Puppeteer, FFmpeg, ElevenLabs | Ekran kaydı, hareketli grafikler ve seslendirme ([`demo/`](demo)) |

<a id="roadmap"></a>
## Yol haritası

<p align="center"><img src="docs/images/card-roadmap.jpg" alt="Yol haritası bugün tek bilgisayarla başlıyor, 7/24 GPU sunucusu, Byte ajanları, trafik verileri, ana ağ ve USDC ile devam ediyor" width="820"></p>

```mermaid
flowchart LR
    P0["Aşama 0<br/>İlk hackathon sürümü<br/>✅ tamamlandı"] --> P1["Aşama 1<br/>Kesintisiz çalışma"] --> P2["Aşama 2<br/>Ajanlar (Byte)"] --> P3["Aşama 3<br/>Daha güçlü güvenceler"] --> P4["Aşama 4<br/>Daha fazla oyun"] --> P5["Aşama 5<br/>Ana ağ"] --> P6["Aşama 6<br/>Trafik veri ağı"]
```

### Aşama 0 — İlk hackathon sürümü ✅ (27–29 Kasım 2026)

- [x] Emanet kasası, üç seçenekli bahisler, sonuç işleme, iptal, zaman aşımı, ücret paylaşımı ve otomatik ödemeler içeren Anchor akıllı sözleşmesi ve 15 LiteSVM testi
- [x] Solana test ağına dağıtım, `Config` hesabı, 18 onaylı kamera ve oynanmış 1.300'den fazla tur
- [x] Elle çizilen sayım çizgilerinde, YOLOX-tiny ile saniyede 8 karede gerçek zamanlı sayım
- [x] Zincirde kanıt özeti, herkese açık kanıt dosyaları, tarayıcıda yeniden sayım ve tespit kutularını gösteren kayıt
- [x] Canlı oyun, cüzdanla bahis, tur geçmişi, kanıtlar, sıralama, kamera sahibi sayfası ve Türkçe ile İngilizce dil seçenekleri sunan web uygulaması

**Bugünkü durum.** Oracle ve bilgisayarlı görü modeli geliştiricinin kendi bilgisayarında çalışıyor. Bilgisayar kapalıyken yeni tur açılmıyor. Site, tur geçmişi ve kanıtlar erişilebilir kalıyor.

### Aşama 1 — Kesintisiz çalışma (ilk ay)

- [ ] Turların 7/24 çalışması için oracle'ı bulutta GPU'lu bir sunucuya taşımak
- [ ] Canlı sayımı kalıcı bir HTTPS uç noktasından sunmak
- [ ] Her kamera için çalışma durumu denetimleri, otomatik yeniden başlatma, uyarılar ve herkese açık durum sayfası eklemek
- [ ] Gece ve yağmurda daha doğru sayım için GPU üzerinde daha büyük modeller (YOLOX-S/M) kullanmak
- [ ] Kamera sahibi sayfası üzerinden daha fazla ülkeden 50'den fazla kamerayı sisteme almak

### Aşama 2 — Ajanlar oyuna katılıyor (Byte kategorisi)

- [ ] Açık turları, canlı sayım akışını ve tur geçmişini JSON ve SSE ile sunan herkese açık bir ajan API'si hazırlamak
- [ ] TypeScript SDK'sı ve turları okuyup kendi anahtarlarıyla bahis yapan örnek botlar hazırlamak
- [ ] İnsan oyuncuların sıralamasının yanına ajan sıralaması eklemek
- [ ] Botların ve insanların eşit koşullarda oynaması için istek sınırları ve ajan başına istatistikler eklemek

### Aşama 3 — Daha güçlü güvenceler

- [ ] Aynı zaman aralığında birden fazla bağımsız oracle'a sayım yaptırmak ve programda sonucu işlemek için n oracle'dan en az k tanesinin aynı sayıyı vermesini şart koşmak
- [ ] Herkesin SOL teminatı yatırarak sayıma itiraz edebilmesini ve hatalı sayım yapan oracle'ın teminatından kesinti yapılmasını sağlamak
- [ ] Kamera sahiplerinden teminat almak ve kuralları ihlal ettiklerinde teminatlarından kesinti yapmak
- [ ] Kanıtları kalıcı depolamaya (Arweave veya IPFS) taşımak
- [ ] Önce güvenilir yürütme ortamında doğrulamalı sayım yapmak, daha sonra sayım için sıfır bilgi kanıtları üretmek

### Aşama 4 — Daha fazla oyun ve daha geniş erişim

- [ ] Tam araç sayısına ve birden fazla tura yönelik bahisler ile arkadaşlar için özel odalar eklemek
- [ ] Paylaşılan bir bağlantıdan tura katılmak için Solana Actions ve Blinks desteği eklemek
- [ ] Sonuç ve ödeme bildirimleri gönderen, telefona kurulabilir bir web uygulaması hazırlamak
- [ ] Daha fazla dil eklemek

### Aşama 5 — Ana ağ

- [ ] Programın bağımsız güvenlik denetimini yaptırmak
- [ ] SOL'un yanı sıra USDC ile bahis seçeneği eklemek
- [ ] Her pazar için hukuki inceleme yapmak, izin verilen yerlerde gerçek parayla oyun, diğer yerlerde ise ücretsiz puan modu sunmak
- [ ] Yükseltme yetkisini ve hazineyi çoklu imzayla yönetmek

### Aşama 6 — Trafik veri ağı

- [ ] Şehir yönetimleri, araştırmacılar ve lojistik sektörü için doğrulanmış araç sayılarını açık veri akışı ve ücretli API olarak sunmak
- [ ] Kamera sahiplerinin turlardan ve kameralarının ürettiği verilerden gelir elde edebileceği bir pazar yeri kurmak
- [ ] Sponsorlu kameralar ve şehir yönetimleriyle ortaklıklar oluşturmak

<a id="run-it-locally"></a>
## Yerelde çalıştırma

Gereken sürümler Rust **1.89.0** (`rust-toolchain.toml`), Solana CLI **4.3.x**, Anchor CLI **1.2.2** ve Node.js **24**. Windows'ta depoyu kısa bir dizin yoluna alın. PowerShell `npm.ps1` betiğini engellerse `npm.cmd` kullanın.

```sh
anchor build
cargo test -p traffic_bet      # 15 LiteSVM tests
npm install
npm run client:gen             # regenerates client/gen from idl/traffic_bet.json
npm run dev                    # web app at http://localhost:5173/traffic-bet/
```

Cüzdan işlemleri kapalıyken örnek turlara göz atmak için adrese `?mock=1` ekleyin. GitHub Pages iş akışı `app/` dizinini derler ve `app/dist` dizinini `main` dalına her kod gönderildiğinde yayımlar.

Test ağında oynamak için sürüm 0 işlemlerini destekleyen bir Wallet Standard cüzdanı kullanın. Cüzdanı test ağına geçirin ve [Solana test SOL dağıtım sayfasından](https://faucet.solana.com/) test SOL alın.

### Depo yapısı

```text
.
├── app/                     Vite + React web client (game screen, replays, cameras, proof pages)
├── client/                  @traffic-bet/client: generated @solana/kit client, shared counter, stream catalog
├── collab/                  Plan, task specs and the camera catalog (streams.json)
├── demo/                    Demo video pipeline: screen capture, motion-graphics cards, narration, README images
├── docs/                    Architecture, runbook, submission text, images
├── eval/                    Counting accuracy and speed reports
├── idl/                     Checked-in Anchor IDL used by Codama
├── oracle/                  Operator workspace: setup, live show loop, bots, payouts, tunnel, counting CLI
├── programs/traffic_bet/    Anchor program (src/ and LiteSVM tests)
└── scripts/                 Devnet deployment and show helpers
```

<a id="operating-it-on-devnet"></a>
## Devnet üzerinde işletim

Operatör cüzdanı `KEYPAIR` ile belirtilir veya `~/.config/solana/id.json` yolundan okunur. Anahtar çiftleri yalnızca Git'in izlemediği `keys/` ve `target/` dizinlerinde tutulur. İşletim, yeniden başlatma ve sorun giderme adımları [`docs/RUNBOOK.md`](docs/RUNBOOK.md) dosyasında yer alır.

```sh
bash scripts/show.sh live                                       # the live show: oracle (YOLOX-tiny, 8 fps) + demo bots
CLUSTER=devnet npm -w oracle run setup                          # config + camera accounts, idempotent
CLUSTER=devnet npm -w oracle run live:video -- --publish --tunnel ssh   # the oracle on its own
CLUSTER=devnet npm -w oracle run bots                           # demo bettors on every round
CLUSTER=devnet npm -w oracle run payout:sweep                   # pay any older unpaid bets
```

<details>
<summary><b>Oracle seçenekleri, RPC ve program yükseltmeleri</b></summary>

`live:video` için `--publish` seçeneği kanıtı `evidence` dalında arşivler ve bu dala yazma yetkisi gerektirir. `--tunnel ssh|cloudflared` sayım akışını dışarıya açar. `--camera <id>` yayını tek kamerayla sınırlar. Diğer seçenekler `--bet-secs`, `--count-secs`, `--range-width` ve `--rounds N`. Sayım akışını çevrimdışı denemek için `npm -w oracle run live:video -- --file app/public/clips/nyc-d.mp4` komutunu çalıştırın.

**RPC.** Oracle ve botlar `RPC_URL` değerini Git'in izlemediği `.env` dosyasından okur. [Helius](https://www.helius.dev/) test ağı uç noktasını kullanıyoruz ve `scripts/show.sh` bu ayarı yükler. Herkese açık test ağı RPC'sinde HTTP 429 istek sınırı, yeni turları yaklaşık 45 saniyeye kadar geciktirdi ve ücret tahsilatı ile ödeme işlemlerinin başarısız olmasına yol açtı. Helius ile yeni tur, sonuç işlendikten yaklaşık 2 saniye sonra açılıyor. Web uygulaması herkese açık test ağı RPC'sini kullanır ve 429 yanıtı aldığında bekleme süresini artırarak yeniden dener.

**Program yükseltmeleri.** Herkese açık test ağı RPC'si toplu yüklemelere istek sınırı uygular. Bu yüzden `npx tsx oracle/src/upload-buffer.ts` program verisini hız sınırına uyarak parçalar hâlinde ara belleğe yükler ve doğrular. Ardından `solana program deploy --buffer keys/deploy-buffer.json --program-id target/deploy/traffic_bet-keypair.json --url devnet --use-rpc` dağıtımı tamamlar.

</details>

<details>
<summary><b>Kayıttan yayın</b></summary>

Kayıttan yayın **DEMO** olarak işaretlenir ve araç sayıları katalogda zaten herkese açık olan trafik kayıtlarını sırayla oynatır. Kayıttan yayın oracle'ını başlatmadan önce canlı yayın oracle'ını durdurun.

```sh
npm -w oracle run replay:show -- --dry
CLUSTER=devnet npm -w oracle run setup -- --live-video-only
CLUSTER=devnet npm -w oracle run replay:show
```

Kayıttan yayın akışı `/events` ve `/state` uç noktalarını `127.0.0.1:8787` adresinde sunar. N turdan sonra bitirmek için `-- --rounds N` ile çalıştırın. Durdurmak için sonuç işlendikten sonra **Ctrl+C** tuşlarına basın. Yayın tur ortasında kesilirse yeniden başlatmadan önce açık turu kapatın.

</details>

<details>
<summary><b>Kameralar (18)</b></summary>

Kameralar, katalog kimlikleri kamera adı olarak kullanılarak operatör cüzdanı altında Solana test ağına kaydedildi. Görüntü kaynakları **Louisiana DOTD · 511LA** ve **Pemerintah Kota Yogyakarta · cctv.jogjakota.go.id**.

| Kimlik | Kamera | Şehir | Ülke |
| --- | --- | --- | --- |
| `la-us61-goodwood` | US 61 at Goodwood Blvd | Baton Rouge | US |
| `la-i10-highland` | I-10 at Highland Rd | Baton Rouge | US |
| `la-i20-barksdale` | I-20 at Barksdale Avenue | Bossier City | US |
| `la-i10-split` | I-10 at I-10/I-12 Split | Baton Rouge | US |
| `la-i10-la73` | I-10 at LA 73 | Prairieville | US |
| `la-i10-la30` | I-10 at LA 30 | Gonzales | US |
| `la-i110-florida` | I-110 at Florida St | Baton Rouge | US |
| `id-yogya-kyaimojo` | Simpang Kiai Mojo | Yogyakarta | ID |
| `id-yogya-gambiran` | Simpang Gambiran, Jl. Veteran | Yogyakarta | ID |
| `id-yogya-glagahsari` | Simpang Glagahsari | Yogyakarta | ID |
| `id-yogya-pingit` | Simpang Pingit, Jl. Tentara Pelajar | Yogyakarta | ID |
| `id-yogya-wirosaban` | Simpang Wirosaban | Yogyakarta | ID |
| `id-yogya-joktengwetan` | Simpang Jokteng Wetan | Yogyakarta | ID |
| `id-yogya-demangan` | Simpang Demangan | Yogyakarta | ID |
| `id-yogya-gondomanan` | Simpang Gondomanan | Yogyakarta | ID |
| `id-yogya-terban` | Simpang Terban | Yogyakarta | ID |
| `id-yogya-tegalgendu` | Simpang Tegalgendu | Yogyakarta | ID |
| `id-yogya-pasargading` | Simpang Pasar Gading | Yogyakarta | ID |

Yedek kaynaklar arasında London TfL JamCams ve projeyle birlikte gelen dört Pexels kaydı bulunur. JamCams görüntüleri TfL Open Data verileriyle sunulur.

</details>

<a id="live-count-feed-and-tunnel"></a>
### Canlı sayım akışı ve tünel

Oracle, `127.0.0.1:8787` adresinde salt okunur bir sunucu kaynaklı olay (SSE) akışı sunar (`/events` canlı sayımı, `/state` son turu ve sayımı verir). Sayım mesajları `data: {"round","camera","count","t"}` biçimindedir. Tur ve sonuç değişiklikleri adlandırılmış olaylar olarak iletilir. Tarayıcıların akışa erişebilmesi için `--tunnel` bu yerel bağlantı noktasına **tek bir** dış tünel açar ve tünelin herkese açık adresini `live/endpoint.json` dosyasına (`evidence` dalı) yazar.

- `--tunnel ssh` seçeneği [localhost.run](https://localhost.run/) adresine ters SSH tüneli açar (dışa giden bağlantı noktası 22). Tünel adresi `https://<id>.app.lhr.life` biçimindedir.
- `--tunnel cloudflared` seçeneği, resmî `cloudflared` ikili dosyasını (`oracle/bin/` dizininde, Git tarafından izlenmez) kullanarak hızlı bir Cloudflare tüneli açar. Dışa giden 7844 numaralı bağlantı noktasını gerektirir.

**Güvenlik notu.** Tünel yalnızca oracle'ın SSE bağlantı noktasını dışarıya açar. Sunucu yalnızca `GET /events` ve `GET /state` isteklerini yanıtlar. CORS ayarı `*` değerindedir. Tünel üzerinden bilgisayara, diğer bağlantı noktalarına, anahtarlara ve dosyalara erişilemez. Adres rastgele belirlenir ve tünel yeniden başlatılınca değişir. Akışa erişilemezse site canlı sayımı gizler ve zincirdeki sonucu gösterir.

<a id="built-during-the-hackathon"></a>
## Hackathon sırasında geliştirilenler

Bu depodaki kodun tamamı 27–29 Kasım 2026'da düzenlenen Dev3pack Solana hackathonunda yazıldı. Projenin önceden yazılmış bir kod tabanı yoktu. Projede Anchor, `@solana/kit`, Codama, LiteSVM, YOLOX ve hls.js kullanıldı. Proje sahibinin yönlendirmesiyle kodu yapay zekâ ajanları Claude (teknik lider) ve Codex (geliştirici) yazdı.

Etkinlik sırasında eklenen başlıca özellikler aşağıda yer alıyor.

- **Otomatik ödemeler.** Herkesin çağırabildiği `payout` talimatı, kazancı veya iadeyi ve hesap için ayrılan kira tutarını yalnızca `bet.owner` adresine gönderir. Oracle, itiraz süresi dolduğunda her bahis için bu talimatı çağırır. Kazananlar böylece ödeme talep etmek zorunda kalmaz. Elle ödeme almak için `claim` kullanılabilir.
- **Gerçek zamanlı sayım.** YOLOX-tiny, altı iş parçacığında saniyede 8 kare işler. Önceki sürüm YOLOX-S ile saniyede 3 kare işliyordu. Model, trafik kayıtları üzerinde çalışan `npm -w oracle run eval:count` çevrimdışı değerlendirmesiyle seçildi. Sitenin oynatıcısı oracle ile yayının aynı anını gösterir. Böylece ekranda araç çizgiyi geçerken sayaç artar.
- **İki ülkede 18 canlı kamera.** Louisiana DOTD'nin eyaletler arası otoyol kameraları ve Endonezya'nın Yogyakarta kentindeki kavşak kameraları kullanılıyor. Proje sahibi her sayım çizgisini işaretleme sayfasında elle çizdi. İzleyicinin ülkesindeki kameralar gizlenir.
- **Oyun ekranı.** Kamera görüntüsü ve bahis paneli yan yana durur. Turlar arasında Crossline logosunun kısa animasyonu oynar ve harita sıradaki kameraya doğru kayar. Sonuç kartı kazanan seçeneği, cüzdanın kazanç veya kaybını, tur kanıtına giden bağlantıyı ve paylaşım düğmesini gösterir. Ses ve titreşim isteğe bağlıdır.
- **Tur kanıtı.** Canlı turların kanıt sayfasında tespit kutularını gösteren bir kayıt, kanıt özeti ve tarayıcıda yeniden sayım bulunur.
- **Sıralama.** Sonucu işlenen her tur sıralamaya yansır. Demo botları etiketlenir.
- **Ücret paylaşımı.** Yalnızca hem kazanan hem kaybeden bulunan turlarda %2 ücret kesilir. Ücretin %20'si kamera sahibine, %80'i hazineye gider.
- **Altyapı.** Oracle ve botlar özel bir Helius test ağı RPC'si kullanır. Web uygulaması, herkese açık RPC'den 429 yanıtı aldığında bekleme süresini artırarak yeniden dener.
- **Sunum.** Türkçe ve İngilizce arayüz, açık ve koyu temalar ve [`demo/`](demo) dizinindeki betiklerle üretilen hareketli grafik kartları içeren bir demo videosu.

<a id="credits-and-disclaimer"></a>
## Kaynaklar ve yasal açıklama

- Canlı görüntüler ve kamera adları [511LA](https://511la.org/) üzerinden Louisiana Department of Transportation and Development, [cctv.jogjakota.go.id](https://cctv.jogjakota.go.id/) üzerinden Pemerintah Kota Yogyakarta tarafından sağlanır. Yedek görüntüler [TfL Open Data](https://tfl.gov.uk/info-for/open-data-users/) (Open Government Licence) verileriyle sunulur.
- Kayıttan oynatılan görüntüler ([Pexels lisansı](https://www.pexels.com/license/)) arasında `highway-a` (video 33763771), `street-b` (12294370), `nyc-d` (31936642) ve `istanbul-e` (35723393) bulunur.
- YOLOX, Megvii tarafından geliştirildi (Apache-2.0).

<details>
<summary><b>Kayıttan yayın görüntüleri (Wikimedia Commons)</b></summary>

Araçlar önceden kaydedilmiş görüntülerde çevrimdışı sayıldı. Görüntüler DEMO olarak işaretlenir.

| Yer | Ülke | Lisans | Eser sahibi | Wikimedia Commons |
| --- | --- | --- | --- | --- |
| Kavşak, Chiang Mai | TH | CC BY-SA 4.0 | Amada44 | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AA_intersection_with_traffic_in_Chiang_Mai%2C_Thailand.ogv>) |
| Otoyol, Augsburg | DE | CC0 | Sillerkiil | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AKiirtee_Autobahn.ogv>) |
| M62 otoyolu, Liverpool | GB | CC BY-SA 3.0 | Rept0n1x | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AM62_motorway_from_the_Greystone_Road_footbridge.ogv>) |
| Zocalo, Meksiko | MX | CC BY-SA 3.0 | Uwebart | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3ATraffic_control_in_Mexico_City.ogv>) |
| Şehir sokağı, Kum | IR | CC BY-SA 4.0 | Mostafameraji | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3ALife_in_Qom_%D8%B2%D9%86%D8%AF%DA%AF%DB%8C_%D8%AF%D8%B1_%D8%B4%D9%87%D8%B1_%D9%82%D9%85_09.ogv>) |
| 52 numaralı yolda dönel kavşak, Dunaföldvár | HU | CC BY-SA 4.0 | Elekes Andor | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AK%C3%B6rforgalom_az_52-es_%C3%BAtn%C3%A1l%2C_2023-07-20_Dunaf%C3%B6ldv%C3%A1r_(2).ogv>) |
| Dönel kavşak, Tomaszów Mazowiecki | PL | Kamu malı | Teyit edilmemiş (kaynağa bakın) | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3ANat%C4%99%C5%BCenie_ruchu_na_Rondzie_Tomaszowskich_Olimpijczyk%C3%B3w_przy_Osiedlach_Hubala_I_i_II_w_godzinach_popo%C5%82udniowych_w_dzie%C5%84_powszedni._Tomasz%C3%B3w_Mazowiecki%2C_marzec_2020.ogv>) |
| Makedonya Meydanı, Sofya | BG | CC BY-SA 3.0 | Bin im Garten | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AMacedonia_square_in_Sofia_Video_2012_PD_Alles_7_min.ogv>) |
| Sokak, Hastings-on-Hudson | US | CC BY 2.0 | Marco Arment (New York, NY, ABD) | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3AMarco_Arment_-_Timelapse_over_Hastings_on_Hudson_(by).ogv>) |
| Dönel kavşak, Londra | GB | CC BY-SA 4.0 | Vcohen | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3ALondon_roundabout.ogg>) |
| Wilhelmshöher Allee, Kassel | DE | Kamu malı | Arne Groh | [Dosya sayfası](<https://commons.wikimedia.org/wiki/File%3A1_hour_Wilhelmshoeher_Allee.ogv>) |

</details>

Crossline, Solana test ağında yalnızca test SOL kullanan bir **DEMO**. Kumar hizmeti sunmaz ve yasal düzenlemeye tabi olan gerçek parayla bahis kabul etmez.

<p align="center">
  <img src="docs/images/logo.png" alt="Crossline logosu" width="120"><br>
  <sub>Projenin kodu <a href="LICENSE">MIT License</a> kapsamında lisanslanmıştır. Hasan Kaşıkcı, projeyi Dev3pack 2026 için tek başına geliştirdi.</sub>
</p>

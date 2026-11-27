# Crossline — Plan

Crossline: dünyanın dört bir yanındaki trafik kameralarında kısa turlar. "Bu turda çizgiden X'ten fazla araç geçer mi?" ÜST / ALT. Solana devnet, sadece test SOL (DEMO). Claude API kullanılmıyor.

## 1. Roller
| Rol | Ne yapar | Ne kazanır |
|---|---|---|
| Oyuncu | Cüzdan bağlar, tura ÜST/ALT bahis koyar, kazanırsa payını çeker | Havuzdan pay |
| Kamera sahibi (host) | Kendi kamerasını kaydeder; onaylanınca turlarında yayın yapılır | Her turun kesintisinin %50'si |
| Oracle (operatör) | Turu açar (klip parmak izini zincire yazar), araçları sayar, sonucu ve kanıt dosyasının parmak izini yazar | — |
| Yönetici (admin) | Kameraları onaylar ya da askıya alır; itiraz süresinde hatalı turu iptal eder | Kesintinin diğer %50'si hazineye |

## 2. Bir turun akışı
1. Oracle onaylı kameralardan rastgele birini seçer, turu açar: kamera, sınır sayı, klip hash'i, saatler.
2. Bahis süresi (45 sn): oyuncular ÜST ya da ALT seçer. Para program hesabında emanette bekler.
3. Sayım penceresi: klip yayınlanır, sayaç çizgiyi geçen araçları canlı sayar.
4. Oracle sayıyı ve kanıt dosyasının hash'ini zincire yazar.
5. İtiraz süresi (30 sn): yönetici hatalı sonucu iptal edebilir, iptalde herkese tam iade yapılır.
6. Kazananlar payını çeker. Kesinti yarı yarıya kamera sahibine ve hazineye gider.
7. Oracle zamanında sonuç yazmazsa herkes turu iptal ettirip parasını geri alabilir.

## 3. Hile önleme
- **Yakındaki kamera gizli:** site, ziyaretçinin ülkesindeki kameraları göstermez. Ülke, tarayıcının saat diliminden çıkarılır; IP'ye bakılmaz, gizlilik dostu. README'de "yumuşak koruma" diye açıkça yazar.
- **Kamera sahibi kendi turuna bahis koyamaz:** bu kural zincirde, programın içinde.
- **Kamera rastgele seçilir:** hangi kameranın sıradaki tur olacağı önceden bilinmez.
- **Kanıt herkese açık:** klip hash'i tur açılırken zincire yazılır. Sayım kanıtı (her karedeki kutular) yayınlanır. Site sayımı tarayıcıda yeniden hesaplar ve zincirdeki sayıyla karşılaştırır.
- **Güvenlik ağı:** itiraz süresi, yönetici iptali, oracle sonuç yazmazsa herkes için iade.
- **Yol haritası:** kamera sahibinden teminat (hile çıkarsa kesilir), birden çok bağımsız sayıcı, canlı yayın.

## 4. Program (Solana, Anchor v1) — Claude
- Mevcut: config, tur açma, bahis, sonuç yazma, iptal, süresi dolan turu iptal, ödeme çekme, kesinti toplama. 8 test geçiyor.
- **v2 (bu gece):** Camera hesabı (sahibi, adı, ülke kodu, onay durumu, tur sayısı, kazanç). Komutlar: `register_camera`, `set_camera_status`. Kesinti kamera sahibi ile hazine arasında paylaşılır. Kamera sahibinin bahsi zincirde engellenir. Testler güncellenecek.

## 5. Oracle (Node) — Claude
- `setup`: config ve demo kameralarını kurar.
- `run`: tur açar ve kapatır.
- `bots`: demo bahisçileri.
- `count`: sayım kanıtı üretir.

## 6. Web (Vite + React) — Codex yazar, Claude inceler
Sayfalar:
- **Canlı:** video, çizgi, sayaç, geri sayım, havuzlar, bahis.
- **Kameralar:** dünya listesi; ülke bayrağı yok, ülke kodu var; yakındakiler gizli.
- **Bahislerim:** bahis listesi ve ödeme çekme.
- **Kanıt:** hash karşılaştırma, yeniden sayım, tekrar oynatma.
- **Kamera sahibi ol:** kayıt, durum ve kazanç.
- **Nasıl çalışır.**

Tasarım: profesyonel, sade, yapay zekâ işi gibi görünmeyen bir arayüz. Taşma olmamalı; telefonda ve 1080p'de kusursuz görünmeli.

## 7. README — Codex yazar, Claude inceler
Ne, neden, nasıl kullanılır, neden Solana, mimari şeması, hesaplar ve komutlar, güven modeli, hile önleme, kurulum, test, devnet adresleri, demo, yol haritası, hackathon öncesi/sırası ayrımı, lisans ve klip kaynakları.

## 8. İş sırası
1. Sayıcı kalibrasyonu: makul sayılar (Claude).
2. Program v2 ve testler, istemci yeniden üretimi (Claude).
3. W1 web incelemesi, W2 tasarım ve yeni sayfalar (Codex).
4. R1 README (Codex).
5. Sahip test SOL'ü aldıktan sonra: devnet'e yükleme, setup, run ve bots (Claude).
6. Pages'te yayın, uçtan uca kontrol, ekran görüntüleri (Claude).
7. Demo video senaryosu (Codex) ve kayıt (sahip).

## 9. Kesintisiz devam
Claude'un token'ı biterse `collab/run-queue.sh`, `collab/queue.txt` içindeki Codex görevlerini sırayla çalıştırmaya devam eder. Her görevin notu `collab/HANDOFF.md`'ye düşer.

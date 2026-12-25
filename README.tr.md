# Sundial chess

[English](README.md)

Dev bir güneş saatinin üstünde 3D satranç. Oyun ilerledikçe güneş yer değiştirir, taşların gölgeleri de onunla döner. React ve Three.js ile yapıldı.

![Sekiz hamle sonra bir oyun, tahtanın arkasında kum saatleri](docs/screenshot.jpg)

## Oyna

**[arsalan7861.github.io/sundial-chess](https://arsalan7861.github.io/sundial-chess/)**

Bilgisayarda ve telefonda, tarayıcıda çalışır. Kurulum yok.

Bilgisayara karşı üç zorlukta, aynı bilgisayarda bir arkadaşınla ya da online oynayabilirsin. Oyun Türkçe ve İngilizce. Dört dünyası ve kendi müzikleri var; biten oyunu hızlı tekrar olarak izleyebilirsin.

### Online

**Online arkadaşım**ı, sonra **Arkadaşını davet et**i seç ve linki arkadaşına gönder. Arkadaşın linki açınca oyun başlar.

İkiniz de adınızı yazabilirsiniz. Adını arkadaşın görür; oyun sırasında yanındaki kalemle değiştirebilirsin.

Arkadaşın linkin sonundaki 10 karakterlik kodu kendi başlangıç ekranına da yazabilir. İki sayfa birbirini anlamayan sürümlerdense oyun bunu söyler ve ikinizden de sayfayı yenilemenizi ister.

Oyunun kendi sunucusu yok. İki sayfa, herkese açık ücretsiz MQTT servisleri (HiveMQ, EMQX ve shiftr.io) üzerinden mesajlaşır. Mesajlar koddan üretilen bir anahtarla şifrelenir; kod, linkin son kısmıdır. Kodu ya da linki bilen herkes oyunu açabilir, o yüzden yalnızca arkadaşına gönder. Bu servisler kesintisiz çalışma sözü vermediği için oyun üçünü birden kullanır.

## Kurallar

Standart satranç kuralları geçerli: rok, geçerken alma, terfi, pat ve mat edilemeyen konumlar dahil.

| | |
|---|---|
| Anlaşmalı beraberlik | Oyuncular her hamleleri için bir kez beraberlik teklif edebilir. |
| Beraberlik alma | Aynı konum üç kez oluşunca ya da elli hamle boyunca taş alınmayıp piyon oynanmayınca. |
| Kendiliğinden beraberlik | Aynı konum beş kez oluşunca ya da bu durum yetmiş beş hamle sürünce. |
| Süre | Kişi başı 3, 5 veya 10 dakika ya da sınırsız. Süren biterse kaybedersin; rakibinin mat etme imkânı kalmadıysa oyun berabere biter. |
| Durdurma | İki saati de durdurur. Online oyunda durdurmak ve devam etmek için iki oyuncunun da onayı gerekir. |
| Geri alma | Online oyunda arkadaşının izin vermesi gerekir. |

Hamle başına ek süre yok. Bir taşa dokunmak da onu oynamaya zorlamaz.

## Geliştir

Node.js 20.19 ya da daha yenisi gerekiyor.

```bash
npm install
```

```bash
npm run dev
```

Bu komut oyunu yerel bir adreste açar ve kaydettiğin her değişikliği hemen gösterir. `npm run build` yayınlanacak siteyi `dist/` klasörüne koyar. `main` dalına gönderilen her değişikliği [GitHub Actions](.github/workflows/publish.yml) test eder, derler ve yayınlar.

| Komut | Neyi test eder |
|---|---|
| `npm test` | Tarayıcı olmadan kurallar, bilgisayar oyuncu, şifreleme, bağlantı, metinler ve müzik |
| `npm run test:scene` | Görüntü: oyuncu düşünürken sürmesi, uzun süre kimse yokken durması, çok oyundan sonra belleğin artmaması, ekran kartı görüntüyü bırakırsa geri gelmesi |
| `npm run test:players` | Gerçek tarayıcı pencereleri arasında online oyun |

Son ikisi tarayıcı ister: `npx playwright install chromium`. Testlerin hiçbiri ses çıkarmaz.

| Klasör | İçindekiler |
|---|---|
| `src/logic/` | Kurallar, bilgisayar oyuncu, online bağlantı ve şifreleme, müzik, iki dildeki bütün metinler |
| `src/game/` | Oyunun akışı: hamleler, saatler, bitişler, online oyun, ses, dört dünya |
| `src/ui/` | React ile yazılmış arayüz |
| `src/scene/` | React Three Fiber ile yazılmış 3D sahne |

Sen hamleni düşünürken dünya canlı kalır. Üç dakika boyunca hamle ya da dokunma olmazsa sahne yarı sayıda kareyle çizilir, on beş dakika daha geçerse yeni bir şey olana kadar durur. Gizli sekmede hiç çizim yapılmaz.

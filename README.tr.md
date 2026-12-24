# Sundial chess

[English](README.md)

Dev bir güneş saatinin üstünde 3D satranç. Oyun ilerledikçe güneş yer değiştirir, taşların gölgeleri de onunla döner. Oyunun tamamı tek bir HTML dosyası.

![Sekiz hamle sonra bir oyun, tahtanın arkasında kum saatleri](docs/screenshot.jpg)

## Oyna

[sundial.html](sundial.html) dosyasını indir (indirme düğmesi sayfanın sağ üstünde) ve tarayıcıda aç. Kurulum yok. Three.js ve yazı tipleri internetten geldiği için bağlantı gerekiyor.

Bilgisayara karşı üç zorlukta, aynı bilgisayarda bir arkadaşınla ya da online oynayabilirsin. Oyun Türkçe ve İngilizce. Dört dünyası ve kendi müzikleri var; biten oyunu hızlı tekrar olarak izleyebilirsin.

### Online

**Online arkadaşım**ı, sonra **Arkadaşını davet et**i seç ve 10 karakterlik kodu arkadaşına gönder. Arkadaşın aynı dosyayı açıp kodu yapıştırır. İkinizde de `sundial.html` dosyasının aynı sürümü olmalı.

Oyunun kendi sunucusu yok. İki sayfa, herkese açık ücretsiz MQTT servisleri (HiveMQ, EMQX ve shiftr.io) üzerinden mesajlaşır. Mesajlar koddan üretilen bir anahtarla şifrelenir. Kodu bilen herkes oyunu açabilir, o yüzden kodu yalnızca arkadaşına gönder. Bu servisler kesintisiz çalışma sözü vermediği için oyun üçünü birden kullanır.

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

Node.js gerekiyor. Oyunun kuracağı bir paket yok.

```bash
node build.js
```

Bu komut `src/` içindeki dosyaları `sundial.html` olarak birleştirir.

```bash
npm test
```

Bu komut oyunu oluşturur ve tarayıcı gerektirmeyen testleri çalıştırır. `npm run test:players` gerçek tarayıcı pencereleri arasında online oynar; ne gerektiği [test/players.js](test/players.js) dosyasının başında yazıyor.

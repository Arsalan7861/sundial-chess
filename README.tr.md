# Sundial chess

[English](README.md)

Dev bir güneş saatinin üstünde 3D satranç. Oyun ilerledikçe güneş yer değiştirir, taşların gölgeleri de onunla döner. Oyunun tamamı tek bir HTML dosyası.

![Sekiz hamle sonra bir oyun, tahtanın arkasında kum saatleri](docs/screenshot.jpg)

## Oyna

**[arsalan7861.github.io/sundial-chess](https://arsalan7861.github.io/sundial-chess/)**

İstersen [sundial.html](sundial.html) dosyasını indirip (indirme düğmesi sayfanın sağ üstünde) tarayıcıda da açabilirsin. Kurulum yok. Three.js ve yazı tipleri internetten geldiği için iki durumda da bağlantı gerekiyor.

Bilgisayara karşı üç zorlukta, aynı bilgisayarda bir arkadaşınla ya da online oynayabilirsin. Oyun Türkçe ve İngilizce. Dört dünyası ve kendi müzikleri var; biten oyunu hızlı tekrar olarak izleyebilirsin.

### Online

**Online arkadaşım**ı, sonra **Arkadaşını davet et**i seç ve linki arkadaşına gönder. Arkadaşın linki açınca oyun başlar.

İkiniz de adınızı yazabilirsiniz. Adını arkadaşın görür; oyun sırasında yanındaki kalemle değiştirebilirsin.

İndirilen dosyada link yerine 10 karakterlik bir kod çıkar. Arkadaşın oyunu açıp kodu yapıştırır. İkinizde de aynı sürüm olmalı.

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

Node.js gerekiyor. Oyunun kuracağı bir paket yok.

```bash
node build.js
```

Bu komut `src/` içindeki dosyaları `sundial.html` olarak birleştirir.

```bash
npm test
```

Bu komut oyunu oluşturur ve tarayıcı gerektirmeyen testleri çalıştırır. `npm run test:players` gerçek tarayıcı pencereleri arasında online oynar; ne gerektiği [test/players.js](test/players.js) dosyasının başında yazıyor.

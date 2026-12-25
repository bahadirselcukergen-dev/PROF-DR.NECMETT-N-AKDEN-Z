# Oje provası

Tırnak stüdyosunun müşterileri için: elinin fotoğrafını çek, stüdyodaki ojeleri gelmeden önce kendi tırnağında gör.

- `index.html`: müşterinin kullandığı uygulama. Çekim şekli müşteriye bırakılmaz: ekrandaki el kalıbına elini koyar, fotoğrafı uygulama çeker. Telefonda tarayıcıdan açılır, "Ana ekrana ekle" ile uygulama gibi durur.
- `studyo.html`: stüdyonun renklerini eklediği, biten rengi kapattığı ekran. Müşteri ekranında bağlantısı yoktur.
- `renkler.json`: müşterilerin gördüğü kartela, stüdyo adı ve WhatsApp numarası.

## Yayınlama

Kurulum ya da derleme yok; bu klasör olduğu gibi yayınlanır (GitHub Pages, herhangi bir hosting). Kamera ve ana ekrana ekleme için adresin **https** olması gerekir.

## Renkleri değiştirme

1. `studyo.html` sayfasını aç, renkleri ekle. Rengi elle seçebilir ya da sürülmüş kartela çubuğunun fotoğrafından alabilirsin.
2. "Uygulamada dene" ile kontrol et.
3. "renkler.json indir"e bas ve inen dosyayı bu klasördeki `renkler.json` yerine yükle.

Şu anki renkler, stüdyo adı ve kodlar örnektir.

## Sabit çekim

Müşteriye seçenek bırakılmaz; elle çekme düğmesi yoktur. `cekim.js` arka kamerayı açar, `durus.js` içindeki el kalıbını çizer ve dört şeyi canlı ölçer:

| Ölçer | Ne zaman tamam |
|---|---|
| Işık | Kare yeterince aydınlık; ışık arkadan gelmiyor, elin yarısı gölgede değil, el parlamıyor |
| Uzaklık | Avuç, kalıptaki avucun 0,88 ile 1,14 katı arasında |
| Duruş | Elin sırtı görünüyor, parmaklar düz ve aralık, beş uç da kalıptaki tırnak yuvasında |
| Sabit | El 0,9 saniye kıpırdamadı |

Telefon yan tutulursa ölçüm başlamaz, "Telefonu dik tut" yazar. Dördü birden tamam olunca uygulama kendisi çeker. Çekilen karede tırnaklar hemen aranır; en az dört parmak tırnağı net değilse kamera kapanmaz, nedeni yazılır ve yeniden çekilir. Üçüncü denemede en iyi kareyle yetinilir, seçilemeyen tırnak boyanmaz.

Kalıbın duruşu herkeste aynıdır, parmak boyu müşterinin eline göre uzar ya da kısalır. Sınır değerleri `durus.js` içindedir (`UZAKLIK`, `ISIK`, `kalibaUyum`).

Canlı kamera açılamazsa (izin verilmedi, uygulama içi tarayıcı) resimli rehber çıkar ve telefonun kendi kamerası kullanılır. O fotoğrafa da aynı ışık, uzaklık ve duruş kuralları uygulanır; uymayan fotoğraf kabul edilmez.

## Nasıl çalışır

Her fotoğrafta tırnaklar baştan aranır, sabit bir tırnak ölçüsü kullanılmaz:

1. `tirnak-bul.js`, MediaPipe el modeliyle parmak uçlarını bulur.
2. Her uçta `tirnak-agi.js` içindeki küçük sinir ağı (~420 KB, `modeller/tirnak-1.js`) tırnağın dış hattını çizer: önce geniş, sonra yakın bakar. Uzun, kısa, yan duran tırnak kendi biçimiyle boyanır.
3. Emin olmadığı tırnağı boyamaz. Küçük kayma "Düzelt" ile ayarlanır.

Sinir ağı bu uygulama için eğitildi. Eğitim görselleri yapay zekâ ile üretilmiş ellerdir, gerçek müşteri fotoğrafı kullanılmadı. Avuç içi, eklem ve eldiven görselleriyle "burada tırnak yok" demeyi de öğrendi. Yeniden eğitilirse dosya yeni numarayla eklenmeli (`tirnak-2.js`), çünkü `modeller/` telefonda kalıcı saklanır.

`boya.js` rengi fotoğrafın ışığını ve gölgesini koruyarak sürer. Bitişler: krem, jel, mat, simli, sedefli, metalik, kedi gözü, french.

Fotoğraf cihazdan çıkmaz; sunucu yoktur. MediaPipe normalde Google'a kullanım ölçümü (fotoğraf değil) göndermek ister; `index.html` içindeki `Content-Security-Policy` satırı bunu engeller, o satırı kaldırma. İlk kullanımda yaklaşık 12 MB'lık el modeli iner, sonra cihazda saklanır.

## Kullanılanlar

MediaPipe Tasks Vision 1.3.0 ve el modeli (Google, Apache 2.0), Onest yazı tipi (SIL OFL 1.1). `ornek.jpg` yapay zekâ ile üretilmiş bir el görselidir.

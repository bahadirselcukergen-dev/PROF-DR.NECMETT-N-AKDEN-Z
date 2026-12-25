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

`cekim.js` arka kamerayı açar ve `durus.js` içindeki el kalıbını ekrana çizer. El modeli canlı görüntüde çalışır ve tek tek söyler: yaklaştır, uzaklaştır, parmaklarını düz uzat, biraz aç, elini çevir, ışık az, sabit tut. El kalıpta kısa süre sabit durunca birkaç kare alınır, en neti kullanılır. Sol ve sağ eli kendisi anlar.

Kamera açılamazsa (izin verilmedi, tarayıcı desteklemiyor) resimli rehber çıkar ve telefonun kendi kamerası kullanılır. O fotoğrafın duruşu da denetlenir; uygun değilse boyamak yerine neyin düzeltileceği söylenir.

## Nasıl çalışır

Her fotoğrafta tırnaklar baştan aranır, sabit bir tırnak ölçüsü kullanılmaz:

1. `tirnak-bul.js`, MediaPipe el modeliyle parmak uçlarını bulur.
2. Avuç genişliğinden kaba bir başlangıç boyu çıkarır.
3. Her uçta tırnak biçimli bir çerçeveyi, tırnak ile derinin renk farkına bakarak gerçek kenara oturtur.
4. Oturmayan tırnağı müşteri "Düzelt" ile çekip ayarlar.

`boya.js` rengi fotoğrafın ışığını ve gölgesini koruyarak sürer. Bitişler: krem, jel, mat, simli, sedefli, metalik, kedi gözü, french.

Fotoğraf cihazdan çıkmaz; sunucu yoktur. MediaPipe normalde Google'a kullanım ölçümü (fotoğraf değil) göndermek ister; `index.html` içindeki `Content-Security-Policy` satırı bunu engeller, o satırı kaldırma. İlk kullanımda yaklaşık 12 MB'lık el modeli iner, sonra cihazda saklanır.

## Kullanılanlar

MediaPipe Tasks Vision 1.3.0 ve el modeli (Google, Apache 2.0), Onest yazı tipi (SIL OFL 1.1). `ornek.jpg` yapay zekâ ile üretilmiş bir el görselidir.

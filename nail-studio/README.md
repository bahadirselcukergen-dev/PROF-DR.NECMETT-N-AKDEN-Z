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

## Dükkânda kullanım

Çalışan, işleme başlamadan önce sonucu müşterinin kendi elinde gösterir:

1. **Elini çek:** müşterinin eli kalıba yerleşir, uygulama kendisi çeker.
2. **Renk ve Şekil:** bütün tırnaklara ya da tek parmağa renk, şekil (oval, kare, badem, balerin, sivri) ve boy (kısa, orta, uzun) verilir.
3. **Önizle:** sonuç tam ekran açılır, müşteri çizgiyi kaydırarak öncesini ve sonrasını görür. İstemediği yer için "Değiştir". Baktığı her görünüm altta küçük resim olarak kalır; iki renk arasında kalan müşteri dokunarak ikisini karşılaştırır.
4. **Onayla:** hazırlık kartı çıkar. Hangi parmağa hangi kod, bitiş, şekil ve boy yapılacağı yazar. "Kartı kaydet" fotoğraflı kartı kaydeder ya da gönderir.
5. **Yeni müşteri:** önceki el ve seçimler ekrandan kalkar, kamera açılır. Aynı müşteri için "Yeniden çek" kullanılırsa seçilen renk ve şekiller yeni fotoğrafa taşınır.

Evden deneyen müşteri de aynı yolu izler, kartı stüdyoya gönderebilir. Şekil verilen tırnak yalnız uzayabilir: müşterinin uzun tırnağı ya da protezi ekranda kısaltılmaz.

## Model yükleme

Müşteri beğendiği tırnağı **Model** bölümünde kendi elinde görür. Model üç yoldan gelir:

- **Kalıpla çek:** Ustanın yaptığı örnek ya da arkadaşının eli, müşterinin eliyle aynı kalıpta çekilir (kuşbakışı, ölçülü uzaklık ve ışık). En güvenilir yol budur; stüdyonun kendi örneklerini de böyle çekmesi önerilir.
- **Fotoğraf yükle:** Galeriden ya da Instagram ekran görüntüsünden. Tırnakları uygulama bulur.
- **Tırnakları göster** (`goster.js`): Parmaklar kıvrıksa ya da kadraj çok yakınsa el tanınmaz. O zaman müşteri tırnağın dibinden ucuna parmağını kaydırır, kenarını uygulama bulur. Eksik kalan tırnak da böyle eklenir.

Sonrası aynıdır:

- `model.js` fotoğraftaki tırnakları bulur, her tırnağın desenini fotoğrafın ışığından arındırarak alır, şekle en yakın biçimi ve boyu seçer. Aynı parmak aynı deseni alır; fotoğrafta görünmeyen parmağa komşusununki sürülür.
- Şekil bölümünden biçim ve boy değiştirilebilir, tek parmağa kartela rengi verilebilir.
- Hazırlık kartında modelin fotoğrafı da durur, usta aslına bakarak çalışır.
- Fotoğraf hiçbir yere gönderilmez. Son 12 model telefonda saklanır (IndexedDB), "Modeli sil" ile silinir.
- Kabartma taş ve fiyonk fotoğraftaki gölgesiyle gelir, tırnağın dışına taşan ucu kesilir. Küçük fotoğrafta desen bulanık çıkar, uygulama bunu söyler.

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
2. Her uçta `tirnak-agi.js` içindeki küçük sinir ağı (iki ağın ortalaması, ~850 KB, `modeller/tirnak-3.js`) tırnağın dış hattını çizer: önce geniş, sonra yakın bakar. Uzun, kısa, yan duran tırnak kendi biçimiyle boyanır.
3. Tırnakta eski oje varsa dış hat, ojenin gerçekten bittiği yere oturtulur ki yeni rengin kenarından eskisi sızmasın. Protezli tırnak da uçtan uca bulunur.
4. Emin olmadığı tırnağı boyamaz. Küçük kayma "Düzelt" ile ayarlanır.

Sinir ağı bu uygulama için eğitildi. Eğitim görselleri yapay zekâ ile üretilmiş ellerdir, gerçek müşteri fotoğrafı kullanılmadı. Ojeli, simli, french, uzun protezli ve desenli (benek, ombre, mermer, taş) tırnaklarla da çalıştırıldı. Avuç içi, eklem ve eldiven görselleriyle "burada tırnak yok" demeyi de öğrendi. Yeniden eğitilirse dosya yeni numarayla eklenmeli (`tirnak-4.js`), çünkü `modeller/` telefonda kalıcı saklanır.

`boya.js` ojeyi gerçekteki gibi sürer: tırnağı bombeli bir yüzey sayar, ışığın yönünü ve rengini fotoğraftan ölçer (eski ojeli tırnakta, tırnağın dibindeki deriden), pencere yansımasını, oje kalınlığını ve gölgesini ona göre çizer. Oje, fotoğrafın netliğine ve kumlanmasına uydurulur ki yapıştırma gibi durmasın. Bitişler: krem, jel, mat, simli, sedefli, metalik, kedi gözü, french.

Fotoğraf cihazdan çıkmaz; sunucu yoktur. MediaPipe normalde Google'a kullanım ölçümü (fotoğraf değil) göndermek ister; `index.html` içindeki `Content-Security-Policy` satırı bunu engeller, o satırı kaldırma. İlk kullanımda yaklaşık 12 MB'lık el modeli iner, sonra cihazda saklanır.

## Kullanılanlar

MediaPipe Tasks Vision 1.3.0 ve el modeli (Google, Apache 2.0), Onest yazı tipi (SIL OFL 1.1). `ornek.jpg` yapay zekâ ile üretilmiş bir el görselidir.

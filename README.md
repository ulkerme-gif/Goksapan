# GökSapan: Uçak Evrimi

![GökSapan](img/kapak.jpg)

Uçağını dev sapanla fırlat, süzül, altın topla, yükselt. Kâğıt uçaktan Altın Anka'ya 22 evrim basamağı ve 11 bölüm. Tarayıcıda çalışır, kurulum ya da derleme gerekmez.

**Bölümler:** Yeşil Vadi, Turkuaz Adalar, İstanbul, Kızıl Kanyon, Kahire, Buzul Geçidi, Paris, Tokyo, New York, Dubai, Neon Şehir

**Uçaklar:** Kâğıt Uçak, Karton Planör, Balsa Planör, Öncü, Çift Kanatlı, Üç Kanatlı, Deniz Uçağı, Gümüş Avcı, Çift Gövde, Hava Yarışçısı, Gümüş Yolcu, İş Jeti, Akrobasi Jeti, Jumbo, Savaş Jeti, Değişken Kanat, Süpersonik Yolcu, Kara Ok, Hayalet, Uzay Uçağı, Yıldız Avcısı, Altın Anka

## GitHub Pages'e koymak

1. Bu klasördeki **bütün dosyaları** reponun köküne koy (`index.html` en üstte dursun). Eski `img/map0.jpg` … `map4.jpg` dosyaları artık kullanılmıyor, silebilirsin.
2. Repoda **Settings → Pages → Source: Deploy from a branch → Branch: main, / (root) → Save**.
3. Bir iki dakika sonra oyun `https://KULLANICI.github.io/REPO/` adresinde açılır.

Bilgisayarda denemek için klasörde `python3 -m http.server` çalıştırıp `http://localhost:8000` adresini aç. `index.html` dosyasına çift tıklamak yetmez, tarayıcı modülleri dosyadan yüklemez.

## Kontroller

| | Dokunmatik | Klavye |
|---|---|---|
| Fırlat | Uçağı aşağı çek, ibre yeşildeyken bırak | Space'i basılı tut, bırak |
| Yönlendir | Ekranda herhangi bir yere basıp kaydır | Ok tuşları ya da WASD |
| Turbo | TURBO düğmesi | Space |

Dalınca hızlanır, tırmanınca yavaşlarsın. Mavi halka hız, ışıklı sütun (termik) yükseklik, kırmızı bidon yakıt verir. Kaya kemerlerinin, köprülerin, Eyfel Kulesi'nin, zafer kemerinin, torii kapısının ve Dubai çerçevesinin içinden geçmek ek para kazandırır.

## Kayıt

Üstteki disket düğmesi ya da **Ayarlar → İlerleme** kayıt penceresini açar.

- **Otomatik:** Her uçuştan ve satın almadan sonra tarayıcıya (`localStorage`) yazılır.
- **Kayıt yerleri:** Üç ayrı yere kaydedip istediğini geri yükleyebilirsin.
- **Dosya:** İlerlemeyi `.json` dosyası olarak indirir, başka cihazda geri yükler.
- **Sıfırlama:** Yalnız rekorlar, uçak ve para, ya da her şey. Son yükleme ve sıfırlama geri alınabilir.

İlk sürümün kaydı otomatik tanınır ve yeni uçak sırasına taşınır.

## Deneme modu

Her uçağı ve bölümü görmek için adresin sonuna `?tier=21&m=2` ekle (`tier` 0–21 uçak, `m` 0–10 bölüm). Bu modda ilerleme kaydedilmez, gerçek kaydına dokunulmaz.

## Dosyalar

| Dosya | Ne işe yarar |
|---|---|
| `js/flight.js` | **Denge burada:** uçuş fiziği, uçak sırası (`TIERS`), bölüm uzunluğu ve kazancı (`STAGES`), fiyatlar (`UPG`) |
| `js/maps.js` | Doğa bölümleri ve Neon Şehir: arazi, renk, ışık, yerleşim |
| `js/cities.js` | İstanbul, Kahire, Paris, Tokyo, New York, Dubai |
| `js/city.js` | Bina cepheleri, bina tipleri ve simge yapılar |
| `js/planes.js` | İlk on uçak, turbo roketleri ve yakıt tankı |
| `js/planes2.js` | Yeni on iki uçak |
| `js/planekit.js` | Uçak modelleme araçları ve kedi pilot |
| `js/life.js` | Kuşlar, Tokyo treni, Fuji, uçuşan yapraklar |
| `js/save.js` | Kayıt, dosya, sıfırlama |
| `js/pad.js` | Platform ve sapan |
| `js/props.js` | Ağaç, ev, kaya, bina, balon modelleri |
| `js/world.js` | Arazi akışı, su, çarpışma, bitiş pisti |
| `js/sky.js` | Gökyüzü ve bulutlar |
| `js/fx.js` | Parçacıklar, altınlar, halkalar, parlama ve ışık huzmeleri |
| `js/audio.js` | Sesler (dosya yok, kodla üretilir) |
| `js/main.js` | Oyun döngüsü, kamera, arayüz |

Oyun kolay ya da zor gelirse `flight.js` içinde `UPG` satırlarındaki `k` (fiyatın büyüme hızı) değerini 0,01 değiştirmek yeter.

## Lisans notu

[three.js](https://threejs.org) MIT lisanslıdır. Baloo 2 ve Nunito yazı tipleri SIL Open Font License ile dağıtılır. Oyunun modelleri, dokuları ve sesleri bu projeye özeldir.

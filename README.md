# GökSapan: Uçak Evrimi

![GökSapan](img/kapak.jpg)

Uçağını dev sapanla fırlat, süzül, altın topla, yükselt. Kâğıt uçaktan uzay uçağına 10 evrim basamağı ve 5 bölüm. Tarayıcıda çalışır, kurulum ya da derleme gerekmez.

## GitHub Pages'e koymak

1. Bu klasördeki **bütün dosyaları** reponun köküne koy (`index.html` en üstte dursun).
2. Repoda **Settings → Pages → Source: Deploy from a branch → Branch: main, / (root) → Save**.
3. Bir iki dakika sonra oyun `https://KULLANICI.github.io/REPO/` adresinde açılır.

Bilgisayarda denemek için klasörde `python3 -m http.server` çalıştırıp `http://localhost:8000` adresini aç. `index.html` dosyasına çift tıklamak yetmez, tarayıcı modülleri dosyadan yüklemez.

## Kontroller

| | Dokunmatik | Klavye |
|---|---|---|
| Fırlat | Uçağı aşağı çek, ibre yeşildeyken bırak | Space'i basılı tut, bırak |
| Yönlendir | Ekranda herhangi bir yere basıp kaydır | Ok tuşları ya da WASD |
| Turbo | TURBO düğmesi | Space |

Dalınca hızlanır, tırmanınca yavaşlarsın. Mavi halka hız, ışıklı sütun (termik) yükseklik, kırmızı bidon yakıt verir. Kemerlerin içinden geçmek ek para kazandırır.

## Dosyalar

| Dosya | Ne işe yarar |
|---|---|
| `js/flight.js` | **Denge burada:** uçuş fiziği, fiyatlar, kazanç, evrim basamakları, bölüm uzunlukları |
| `js/maps.js` | Beş bölümün arazisi, renkleri, ışığı, ağaç ve bina yerleşimi |
| `js/planes.js` | On uçak modeli ve kedi pilot |
| `js/pad.js` | Platform ve sapan |
| `js/props.js` | Ağaç, ev, kaya, bina, balon modelleri |
| `js/world.js` | Arazi akışı, su, çarpışma, bitiş pisti |
| `js/sky.js` | Gökyüzü ve bulutlar |
| `js/fx.js` | Parçacıklar, altınlar, halkalar, parlama efekti |
| `js/audio.js` | Sesler (dosya yok, kodla üretilir) |
| `js/main.js` | Oyun döngüsü, kamera, arayüz, kayıt |

Kayıt tarayıcıda tutulur (`localStorage`). Ayarlar'dan sıfırlanabilir.

## Lisans notu

[three.js](https://threejs.org) MIT lisanslıdır. Baloo 2 ve Nunito yazı tipleri SIL Open Font License ile dağıtılır. Oyunun modelleri, dokuları ve sesleri bu projeye özeldir.

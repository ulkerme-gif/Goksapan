# GökSapan: Uçak Atölyesi

![GökSapan](img/kapak.jpg)

Kendi uçağını parça parça kur, dev sapanla fırlat, uçur. Ağırlık merkezi, kaldırma, rüzgâr direnci ve itiş senin tasarımından hesaplanır; bir yere çarpınca çarpan parça kopar. Kazandığın parayla atölyeni büyüt, tepeye tesis kur. Tarayıcıda çalışır, kurulum ya da derleme gerekmez.

**Bölümler:** Yeşil Vadi, Turkuaz Adalar, İstanbul, Kızıl Kanyon, Kahire, Buzul Geçidi, Paris, Tokyo, New York, Dubai, Neon Şehir

## GitHub Pages'e koymak

1. Bu klasördeki **bütün dosyaları** reponun köküne koy (`index.html` en üstte dursun). Eski `js/planes.js` ve `js/planes2.js` artık kullanılmıyor, silebilirsin.
2. Repoda **Settings → Pages → Source: Deploy from a branch → Branch: main, / (root) → Save**.
3. Bir iki dakika sonra oyun `https://KULLANICI.github.io/REPO/` adresinde açılır.

Bilgisayarda denemek için klasörde `python3 -m http.server` çalıştırıp `http://localhost:8000` adresini aç. `index.html` dosyasına çift tıklamak yetmez, tarayıcı modülleri dosyadan yüklemez.

## Nasıl oynanır

1. **Atölye:** Parçayı seç, mavi noktalardan birine dokun. Parça depoda yoksa parasıyla alınır, silersen depoya döner.
2. **Denge:** Sarı top ağırlık merkezi, mavi ok kaldırma merkezidir. Mavi ok sarı topun biraz arkasında olmalı; sağdaki çubuk yeşildeyse uçak düzgün uçar.
3. **Fırlat:** Uçağı aşağı çek, ibre yeşildeyken bırak.
4. **Büyüt:** Atölye seviyesi yeni parça ve daha büyük alan açar, tesisler sen uçarken de oyun kapalıyken de (en çok 4 saat, yarı hızda) para kazandırır.

| İpucu | Neden |
|---|---|
| Kanadı geniş, gövdeyi ince tut | Süzülme açıklıkla artar, önden görünen yüzeyle azalır |
| Öne **burun**, arkaya **burun** (Döndür) | Rüzgâr direnci düşer |
| Dikey kuyruk tak | Uçak savrulmaz |
| Kanatçık ve arka kanat tak | Dönüş çevikleşir |
| Pervanenin önünü, jetin arkasını boş bırak | Kapalıysa çalışmaz |
| Roketleri sağlı sollu tak | Birlikte ateşlenir, bitince birlikte düşer |
| Tekerlek ya da şamandıra tak | İnince kayarsın, yakıtın varsa yeniden kalkarsın |

## Kontroller

| | Dokunmatik | Klavye ve fare |
|---|---|---|
| Atölyede bak | Boş yeri kaydır, iki parmakla yaklaş | Sürükle, tekerlek |
| Atölyede çevir, sil, geri al | Soldaki düğmeler | R, X, Ctrl+Z |
| Fırlat | Uçağı aşağı çek, bırak | Space'i basılı tut, bırak |
| Yönlendir | Ekranda herhangi bir yere basıp kaydır | Ok tuşları ya da WASD |
| Roket ateşle | TURBO düğmesi | Space |

## Grafik

| Teknik | Nerede | Ne yapar |
|---|---|---|
| Erosion noise | `js/erosion.js` | Yamaçları eğim yönünde dallanan oluklarla oyar. Büyükleri araziye, küçükleri piksel başına işlenir. |
| PBR malzemeler | `js/pbr.js` | Çim, kaya, kum, kar, toprak ve kaplama için normal, pürüzlülük ve yükseklik dokuları. Açılışta ekran kartında üretilir. |
| Dalga gölgelendiricisi | `js/water.js` | Gerstner dalgaları, kırılan tepelerde köpük, tepeden sızan ışık, güneş parıltısı. |
| Atmosferik saçılım | `js/atmo.js` | Rayleigh, Mie ve ozonla gökyüzü; uzaktaki dağlara aynı havanın pusu. |
| Hacimsel bulutlar | `js/clouds.js` | İçinden ışın yürütülen canlı bulutlar. Dağ ve kuleler bulutu keser, bulutların gölgesi yere düşer. |
| Hareket bulanıklığı ve renk düzeltme | `js/post.js` | Hıza göre bulanıklık (uçak net kalır) ve her bölüme özel renk tablosu. |

**Ayarlar → Grafik:** Düşük kalitede bulutlar tabela olur, hareket bulanıklığı kapanır. "Oto" telefonda ve tablette Orta, bilgisayarda Yüksek seçer; kare hızı düşerse önce çözünürlüğü, yetmezse efektleri azaltır. Bulanıklığı istemezsen aynı pencereden kapatabilirsin.

Renkleri değiştirmek için `post.js` içindeki `LOOK`, havayı değiştirmek için `atmo.js` içindeki `AIR`, dalgaları değiştirmek için `water.js` içindeki `WAVES` tablosunu düzenle.

## Kayıt

Üstteki disket düğmesi ya da **Ayarlar → İlerleme** kayıt penceresini açar.

- **Otomatik:** Her uçuştan, parçadan ve satın almadan sonra tarayıcıya (`localStorage`) yazılır.
- **Kayıt yerleri:** Üç ayrı yere kaydedip istediğini geri yükleyebilirsin. Uçak tasarımları için atölyede **Planlar** içinde ayrıca üç yer var.
- **Dosya:** İlerlemeyi `.json` dosyası olarak indirir, başka cihazda geri yükler.
- **Sıfırlama:** Yalnız rekorlar, uçak ve para, ya da her şey. Son yükleme ve sıfırlama geri alınabilir.

Hazır uçaklı eski sürümün kaydı otomatik tanınır: paran, bölümlerin ve rekorların kalır, uçağının basamağına denk bir atölye ve o seviyenin hazır uçağı verilir. Eski kaydın kendisi silinmez.

## Deneme modu

Üst seviyeleri hemen görmek için adresin sonuna `?lab=8&m=2` ekle (`lab` 1–8 atölye, `m` 0–10 bölüm). Para boldur, ilerleme kaydedilmez, gerçek kaydına dokunulmaz.

## Dosyalar

| Dosya | Ne işe yarar |
|---|---|
| `js/parts.js` | **Parçalar burada:** ağırlık, sağlamlık, itki, fiyat, atölye seviyeleri (`LABS`) |
| `js/ship.js` | Yerleştirme kuralları ve uçuş değerlerinin hesabı (`analyze`) |
| `js/flight.js` | Uçuş fiziği, bölüm uzunluğu ve kazancı (`STAGES`), sapan ve gelir fiyatı (`UPG`) |
| `js/tycoon.js` | Tesisler (`FAC`) ve görevler (`GOALS`) |
| `js/plans.js` | Hazır planlar ve başlangıç uçağı |
| `js/editor.js` | Atölye ekranı |
| `js/partgeo.js` | Parça modelleri ve malzemesi |
| `js/craft.js` | Kurulan uçak, pervane ve alevler, kopan parçalar |
| `js/base.js` | Tesis binaları |
| `js/maps.js`, `js/cities.js` | Bölümler: arazi, renk, ışık, yerleşim |
| `js/city.js`, `js/props.js`, `js/life.js` | Binalar, simge yapılar, ağaçlar, kuşlar, tren |
| `js/planekit.js`, `js/pad.js` | Modelleme araçları, kedi pilot, platform ve sapan |
| `js/world.js`, `js/water.js` | Arazi akışı, çarpışma, bitiş pisti, su |
| `js/erosion.js`, `js/pbr.js`, `js/sky.js`, `js/atmo.js`, `js/clouds.js`, `js/post.js` | Grafik |
| `js/fx.js` | Parçacıklar, altınlar, halkalar |
| `js/save.js`, `js/audio.js`, `js/main.js` | Kayıt, sesler, oyun döngüsü |

Oyun kolay ya da zor gelirse en kısa yol `flight.js` içindeki `pay` (metre başına para) ve `parts.js` içindeki `cost` değerleridir.

## Lisans notu

[three.js](https://threejs.org) MIT lisanslıdır. Baloo 2 ve Nunito yazı tipleri SIL Open Font License ile dağıtılır. Oyunun modelleri, dokuları ve sesleri bu projeye özeldir.

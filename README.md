# 🔖 Bookmark Organiser — Yer İmi Düzenleyici

Tarayıcıda çalışan, yüklenen yer imi (bookmark) dosyalarını **otomatik olarak
sınıflandıran, klasörleyen** ve tekrar dışa aktaran bir araç. Kurulum
gerektirmez, backend yoktur — **tüm işlemler tarayıcınızda yapılır, hiçbir veri
sunucuya gönderilmez.**

## Özellikler

- 📥 **Dosya yükleme** — Sürükle-bırak veya dosya seç
  - Netscape Bookmark HTML formatı (Chrome, Firefox, Edge, Safari, Brave, Opera export'u)
  - JSON (`{ bookmarks: [...] }` veya düz `[{title, url}]` dizisi)
- 🧠 **Otomatik sınıflandırma** — Kural tabanlı motor; domain, URL yolu ve link
  başlığındaki anahtar kelimeleri kullanır (15+ hazır kategori: Yazılım, Video,
  Sosyal Medya, Haber, Alışveriş, Eğitim, Tasarım, Finans, Üretkenlik, Yapay
  Zeka, Müzik, Oyun, Seyahat, Sağlık…)
- 🗂️ **Çoklu üyelik** — Bir yer imi **birden fazla klasöre** ait olabilir.
  Örneğin bir YouTube eğitim videosu hem *Video* hem *Eğitim* klasöründe olur.
- ✏️ **Manuel düzenleme** — Yer imini başka klasöre ekleme, klasörden çıkarma, silme
- 🔍 **Arama & filtreleme** — Başlık/URL'de anlık arama, klasöre göre filtreleme
- 🧹 **Yinelenen temizleme** — Aynı URL'e sahip tekrarları otomatik kaldırır
- ⬇️ **Dışa aktarma**
  - **HTML** — Tarayıcınıza tekrar import edilebilir standart format (her kategori bir klasör)
  - **JSON** — Çoklu üyeliği koruyan tam veri

## Kullanım

`index.html` dosyasını bir tarayıcıda açmanız yeterli. Sunucu/derleme gerekmez.

```bash
# İsteğe bağlı: basit bir yerel sunucu
python3 -m http.server 8000
# sonra http://localhost:8000 adresini açın
```

“Örnek veriyle dene” butonuyla hiçbir dosya yüklemeden deneyebilirsiniz.

## Neden içerik CORS'a takılıyor?

Tarayıcıda, üçüncü taraf bir sitenin HTML içeriğini `fetch` ile çekmek
tarayıcının güvenlik politikası (CORS) tarafından engellenir. Bu nedenle
sınıflandırma; **domain + URL yolu + başlık** üzerinden çalışan güçlü bir
sezgisel motorla yapılır. Sonuçları elle her zaman düzeltebilirsiniz.

## Proje yapısı

```
index.html            # Arayüz
css/styles.css        # Stiller
js/parser.js          # Dosya okuma (HTML / JSON)
js/categorizer.js     # Sınıflandırma kuralları ve motoru
js/exporter.js        # HTML / JSON dışa aktarma
js/app.js             # Durum yönetimi ve arayüz mantığı
sample-bookmarks.html # Deneme için örnek Netscape dosyası
```

## Yeni kategori eklemek

`js/categorizer.js` içindeki `CATEGORY_RULES` dizisine yeni bir kural ekleyin:

```js
{
  id: 'benim-kategorim',
  name: 'Benim Kategorim',
  icon: '⭐',
  domains: ['ornek.com'],
  keywords: ['anahtar', 'kelime'],
  pathHints: ['/yol/'],
}
```

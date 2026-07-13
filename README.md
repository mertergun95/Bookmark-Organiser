# 🔖 Bookmark Organiser — Yer İmi Düzenleyici

Tarayıcıda çalışan, yüklenen yer imi (bookmark) dosyalarını **otomatik olarak
sınıflandıran, klasörleyen** ve tekrar dışa aktaran bir araç. Kurulum
gerektirmez, backend yoktur — **tüm işlemler tarayıcınızda yapılır, hiçbir veri
sunucuya gönderilmez.**

## Özellikler

- 📥 **Dosya yükleme** — Sürükle-bırak veya dosya seç
  - Netscape Bookmark HTML formatı (Chrome, Firefox, Edge, Safari, Brave, Opera export'u)
  - JSON (`{ bookmarks: [...] }` veya düz `[{title, url}]` dizisi)
- 🧠 **İki sınıflandırma yöntemi** (araç çubuğundan seçilir, varsayılan *Otomatik*):
  - **Klasörleri koru + öğren** — Dosyanızda zaten klasörlenmiş yer imleri varsa
    bunlar **olduğu gibi korunur** (emek verdiğiniz yapı bozulmaz). Sistem bu
    klasörlerden bir model öğrenir (domain→klasör, başlık kelimesi→klasör) ve
    **dosyalanmamış (kök) yer imlerini** öğrendiği klasörlere otomatik yerleştirir.
    Otomatik yerleşenler `⚡ tahmini` rozetiyle işaretlenir.
  - **Konu bazlı (genel kurallar)** — Klasörsüz/düz bir dışa aktarma için; domain,
    URL yolu ve başlık anahtar kelimeleriyle konu kategorilerine ayırır (Yazılım,
    Video, Sosyal Medya, Haber, Alışveriş, Eğitim, Yapay Zeka, Oyun, Finans,
    Seyahat, Yetişkin/18+…).
- 🗂️ **Çoklu üyelik** — Bir yer imi **birden fazla klasöre** ait olabilir. Aynı URL
  dosyanızda birden fazla klasörde geçiyorsa, birleştirilirken bu üyeliklerin
  hepsi korunur.
- ✏️ **Manuel düzenleme** — Klasöre ekleme (yeni klasör de oluşturabilir), klasörden
  çıkarma, silme
- 🔍 **Arama & filtreleme** — Başlık/URL'de anlık arama; kenar çubuğunda klasör arama
- ⚡ **Büyük koleksiyon desteği** — On binlerce yer imi için sayfalama, klasör arama
  ve favicon kapatma seçeneği (test: 33.000 link / 1.479 klasör sorunsuz)
- 🧹 **Yinelenen birleştirme** — Aynı URL tekrarlarını birleştirir (klasörlerini koruyarak)
- ⬇️ **Dışa aktarma**
  - **HTML** — Tarayıcınıza tekrar import edilebilir standart format (her klasör ayrı)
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
js/parser.js          # Dosya okuma (yığın tabanlı Netscape HTML / JSON) + yinelenen birleştirme
js/categorizer.js     # İki motor: öğrenen (klasörlerden) + kural tabanlı
js/exporter.js        # HTML / JSON dışa aktarma
js/app.js             # Durum yönetimi, sayfalama ve arayüz mantığı
sample-bookmarks.html # Deneme için örnek Netscape dosyası
```

## Nasıl çalışır (öğrenen mod)

1. **Ayrıştırma** — Netscape HTML yığın tabanlı taranır; her yer iminin klasör
   yolu korunur. Aynı URL birden fazla klasördeyse üyelikler birleştirilir.
2. **Ayrım** — Yer imleri "klasörlenmiş" ve "dosyasız" olarak ayrılır. Tarayıcının
   varsayılan kutuları ("Diğer Yer İmleri", "Sıralanmamış Yer İmleri" vb.) gerçek
   klasör sayılmaz (Türkçe İ/ı normalizasyonu ile).
3. **Eğitim** — Klasörlenmiş yer imlerinden `domain → klasör` ve `başlık kelimesi →
   klasör` frekans modeli çıkarılır. Klasör adının kendisi (ör. bir kişi/marka adı)
   güçlü bir sinyal olarak modele eklenir.
4. **Tahmin** — Dosyasız her yer imi için klasörler skorlanır:
   domain yalnızca tek bir klasöre yeterince **özgüyse** (agregatör siteler elenir),
   başlık/URL'deki öğrenilmiş kelimeler, ve klasör adının başlıkta **birebir geçmesi**
   güçlü bonus alır. Eşiği geçen en iyi 1–2 klasöre atanır (çoklu üyelik), hiçbiri
   geçmezse *Sınıflandırılmamış*'ta kalır.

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

# Bookmark Organiser — Yerel Arka Uç (İçerik-Temelli Etiketleme)

Bu klasör, yer imi linklerinin **içeriğini okuyup** anlamlı etiketler (oyuncu,
stüdyo/site, kategori) çıkaran ve bu etiketlerden klasör önerileri üreten yerel
bir arka uç + onay panelidir. Tarayıcıda yapılamayan iki şeyi yapar: sayfaları
CORS engeline takılmadan çeker ve içeriği render eder.

> **Gizlilik:** Her şey senin makinende çalışır; linkler/çıkarılan veri hiçbir
> sunucuya gönderilmez. Önbellek diskte (`cache/`) tutulur.

## Kurulum

```bash
cd server
npm install
npx playwright install chromium   # Playwright tarayıcısını indirir
```

## Kullanım

```bash
node server.js          # http://localhost:8787 açılır
```

Tarayıcıda `http://localhost:8787` adresini aç ve adımları izle:

1. **Dosya** — Tarayıcı yer imi `.html` dosyanı sürükle-bırak.
2. **Analiz** — "Analizi başlat". Linklerin sayfaları açılıp içerik çıkarılır.
   - `Limit`, `Domain`, `Klasör` ile **küçük küme / artımlı** çalış (önerilir).
   - Önbelleklidir: durdurup sürdürebilirsin, aynı link iki kez çekilmez.
   - **data18 gibi yaş-kapılı/engelli siteler için** `Chrome profil yolu` ver:
     kendi tarayıcı oturumunla (yaş onayı/çerez) açılır. Chrome o sırada **kapalı**
     olmalı. Profil yolu örnekleri:
     - macOS: `~/Library/Application Support/Google/Chrome`
     - Windows: `%LOCALAPPDATA%\Google\Chrome\User Data`
     - Linux: `~/.config/google-chrome`
3. **Plan ve onay** — "Planı oluştur":
   - **Güven kovaları**: yüksek güvenli eklemeleri tek tıkla toplu onayla; orta/düşük
     olanları tek tek gözden geçir.
   - **Klasör adı önerileri** (ör. "Riley Ried" → "Riley Reid") ve **birleştirmeler**.
   - **Yanlış dosyalanmış olabilir**: içeriği bulunduğu klasörle çelişenler.
   - Her şey **öneridir**; onaylamadığın hiçbir şey uygulanmaz.
4. **Uygula ve dışa aktar** — Onaylananlar uygulanır; HTML (tarayıcıya import
   edilebilir) ve JSON (çoklu üyelikli) indirilir.

## CLI (panelsiz)

```bash
node analyze.js --limit 50                 # ilk 50 linki analiz et
node analyze.js --domain publicagent.com   # sadece bir siteyi
node analyze.js --folder "Public Agent"    # sadece bir klasörü
node analyze.js --profile "~/Library/Application Support/Google/Chrome"
```

## Mimari

```
server.js            HTTP sunucusu + onay kokpitini sunar
analyze.js           CLI
lib/
  bookmarks.js       Netscape HTML okuma (yığın tabanlı) + yinelenen birleştirme
  fetcher.js         Playwright ile çekim (önbellek, eşzamanlılık, profil, yaş-kapısı)
  extract/
    index.js         hostname'e göre çıkarıcı seçimi
    data18.js        data18 (oyuncu/stüdyo/kategori)
    publicagent.js   publicagent
    generic.js       og / JSON-LD / meta / DOM tabanlı genel çıkarıcı
  tagger.js          ham veri → güven skorlu etiketler
  proposer.js        plan: ekleme + yeniden-adlandırma + birleştirme + yanlış-dosya
  apply.js           onaylanan kararları uygula
  exporter.js        HTML / JSON dışa aktarma
  store.js           disk önbellek (resumable)
web/                 onay kokpiti (statik)
```

## Yeni site çıkarıcısı eklemek

`lib/extract/<site>.js` yaz (çıktı sözleşmesi: `{performers, performerSource,
studio, site, categories, title, description}`), sonra `lib/extract/index.js`
içindeki `SITE_EXTRACTORS` haritasına ekle.

## Keşif & "değerli site" arama adaptörleri

Keşif (bir linke benzer YENİ içerik bulma) şu sırayla kaynak kullanır:
1. **Değerli site adaptörleri** (yapısal arama/tag/filtre) — `lib/discover/sites/`
   (ör. **scenedex.org**: oyuncu/tag ile kendi aramasını kullanıp temiz sahne
   URL'leri döndürür). En isabetli kaynak; önce bunlar denenir.
2. **DuckDuckGo** (genel, güvenilir), sonra **Yandex** (geniş; captcha'da atlar).

Adaylar allowlist (`lib/discover/allowlist.js`) ile süzülür, koleksiyonda
olanlar elenir, kalanlar **derin doğrulamadan** geçer (sayfa açılıp içerikten
etiket çıkarılır, tohumla benzerlik hesaplanır).

Yeni değerli site eklemek: `lib/discover/sites/<site>.js` yaz
(`search({performers,studios,categories}, {fetcher}) -> [{url,title,source}]`),
`lib/discover/sites/index.js`'e ekle; sayfa yapısı zenginse bir de
`lib/extract/<site>.js` çıkarıcısı yaz.

## Sınırlar / notlar

- İçerik okuyan bir sistem link başına ~2–4 sn sürer; on binlerce link saatler
  alır. Önbellek sayesinde parça parça yapılabilir.
- Bazı siteler veri-merkezi IP'lerini engeller; gerçek Chrome profili bunu aşar.
- Bilinmeyen siteler için yapay zeka yedeği henüz eklenmedi (sonraki adım).

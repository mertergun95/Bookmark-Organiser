/**
 * parser.js
 * Yüklenen bookmark dosyalarını normalize edilmiş bookmark nesnelerine çevirir.
 *
 * Desteklenen formatlar:
 *   1. Netscape Bookmark File Format (.html) — Chrome, Firefox, Edge, Safari,
 *      Brave, Opera vb. tarayıcıların "yer imlerini dışa aktar" çıktısı.
 *   2. JSON — bu uygulamanın kendi dışa aktardığı format ya da
 *      { title, url } dizisi içeren basit JSON.
 *
 * Normalize edilmiş bookmark:
 *   { id, title, url, addDate, icon, originalFolder }
 */

let _idCounter = 0;
function nextId() {
  _idCounter += 1;
  return 'bm_' + Date.now().toString(36) + '_' + _idCounter;
}

/**
 * Netscape formatındaki HTML'i parse eder.
 * DOMParser kullanır; iç içe <DL><DT> yapısını gezerek orijinal klasör
 * yolunu da (originalFolder) korur.
 */
function parseNetscapeHTML(htmlString) {
  const bookmarks = [];
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');

  // Her <A> etiketi bir bookmark'tır. Orijinal klasörü bulmak için
  // en yakın önceki <H3> zincirini takip ederiz.
  const anchors = doc.querySelectorAll('a');

  anchors.forEach((a) => {
    const url = a.getAttribute('href');
    if (!url || url.startsWith('place:') || url.startsWith('javascript:')) return;

    const title = (a.textContent || '').trim() || url;
    const addDate = a.getAttribute('add_date') || '';
    const icon = a.getAttribute('icon') || '';

    bookmarks.push({
      id: nextId(),
      title,
      url,
      addDate,
      icon,
      originalFolder: findOriginalFolder(a),
    });
  });

  return bookmarks;
}

/**
 * Bir <A> düğümünün Netscape yapısındaki üst klasör yolunu bulur.
 * Yapı: <DL><DT><H3>Klasör</H3><DL>...<DT><A>...</A>
 */
function findOriginalFolder(anchor) {
  const path = [];
  let node = anchor.closest('dl');
  while (node) {
    // <DL>'den bir önceki <DT> içindeki <H3> klasör adıdır
    const prevDt = node.previousElementSibling;
    if (prevDt) {
      const h3 = prevDt.querySelector ? prevDt.querySelector('h3') : null;
      if (h3 && h3.textContent) {
        path.unshift(h3.textContent.trim());
      }
    }
    // bir üst <DL>'ye çık
    node = node.parentElement ? node.parentElement.closest('dl') : null;
  }
  return path.join(' / ');
}

/**
 * JSON içeriğini parse eder.
 * Kabul edilen şekiller:
 *   - Bu uygulamanın export'u: { bookmarks: [...] }
 *   - Düz dizi: [{ title, url }, ...]
 */
function parseJSON(jsonString) {
  const data = JSON.parse(jsonString);
  let list = [];

  if (Array.isArray(data)) {
    list = data;
  } else if (data && Array.isArray(data.bookmarks)) {
    list = data.bookmarks;
  } else {
    throw new Error('Tanınmayan JSON yapısı. Beklenen: dizi veya { bookmarks: [...] }');
  }

  return list
    .filter((item) => item && (item.url || item.href))
    .map((item) => ({
      id: item.id || nextId(),
      title: (item.title || item.name || item.url || item.href || '').toString(),
      url: item.url || item.href,
      addDate: item.addDate || '',
      icon: item.icon || '',
      originalFolder: item.originalFolder || '',
      categories: Array.isArray(item.categories) ? item.categories : undefined,
    }));
}

/**
 * Dosya adı/uzantısı ve içeriğe göre uygun parser'ı seçer.
 * @param {string} content dosya içeriği
 * @param {string} filename dosya adı
 * @returns {Array} normalize edilmiş bookmark listesi
 */
function parseFile(content, filename = '') {
  const lower = filename.toLowerCase();
  const trimmed = content.trim();

  if (lower.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return parseJSON(content);
  }
  // varsayılan: Netscape HTML
  return parseNetscapeHTML(content);
}

/**
 * Aynı URL'e sahip yinelenen bookmark'ları temizler (ilkini korur).
 * @returns {{unique: Array, duplicatesRemoved: number}}
 */
function deduplicate(bookmarks) {
  const seen = new Set();
  const unique = [];
  let duplicatesRemoved = 0;

  for (const bm of bookmarks) {
    const key = (bm.url || '').replace(/\/$/, '').toLowerCase();
    if (seen.has(key)) {
      duplicatesRemoved += 1;
      continue;
    }
    seen.add(key);
    unique.push(bm);
  }

  return { unique, duplicatesRemoved };
}

window.Parser = {
  parseFile,
  parseNetscapeHTML,
  parseJSON,
  deduplicate,
};

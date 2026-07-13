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

// HTML varlıklarını çözmek için tek seferlik yardımcı (tarayıcıda güvenilir).
const _entityDecoder = typeof document !== 'undefined' ? document.createElement('textarea') : null;
function decodeEntities(s) {
  if (_entityDecoder) { _entityDecoder.innerHTML = s; return _entityDecoder.value; }
  // Node/yedek: yaygın varlıklar
  return (s || '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x2F;/gi, '/');
}
function stripTags(s) { return (s || '').replace(/<[^>]*>/g, ''); }

/**
 * Netscape formatındaki HTML'i parse eder.
 *
 * DOMParser, Netscape'in standart dışı (kapatılmamış <DT>/<DL>) yapısını
 * güvenilmez biçimde yeniden düzenlediğinden, belgeyi doküman sırasına göre
 * tarayan bir YIĞIN (stack) tabanlı ayrıştırıcı kullanırız. Bu sayede her
 * <A> etiketinin içinde bulunduğu klasör yolu (originalFolder) doğru korunur.
 */
function parseNetscapeHTML(htmlString) {
  const bookmarks = [];
  const stack = [];          // klasör yığını (kök <DL> için null)
  let pendingH3 = null;      // son görülen <H3> adı, bir sonraki <DL>'ye ait

  // <DL açılış | </DL> kapanış | <H3>...</H3> | <A ...href...>...</A>
  const re = /<dl\b|<\/dl\s*>|<h3\b[^>]*>([\s\S]*?)<\/h3>|<a\b([^>]*?)href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(htmlString)) !== null) {
    const token = m[0].slice(0, 4).toLowerCase();

    if (token === '<dl' && m[0][3] !== '/') {
      stack.push(pendingH3);
      pendingH3 = null;
    } else if (m[0].toLowerCase().startsWith('</dl')) {
      stack.pop();
    } else if (m[1] !== undefined) {
      // <H3> klasör adı
      pendingH3 = decodeEntities(stripTags(m[1]).trim());
    } else if (m[3] !== undefined) {
      // <A> yer imi
      const url = m[3];
      if (!url || url.startsWith('place:') || url.startsWith('javascript:')) continue;
      const attrs = m[2] + ' ' + m[4];
      const title = decodeEntities(stripTags(m[5]).trim()) || url;
      const addDate = (attrs.match(/add_date="(\d+)"/i) || [])[1] || '';
      const icon = (attrs.match(/icon="([^"]*)"/i) || [])[1] || '';
      const folderPath = stack.filter(Boolean).join(' / ');
      bookmarks.push({ id: nextId(), title, url, addDate, icon, originalFolder: folderPath });
    }
  }

  return bookmarks;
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
 * Aynı URL'e sahip yinelenen bookmark'ları BİRLEŞTİRİR.
 * Bir URL birden fazla klasörde geçiyorsa (kullanıcı bilerek koymuş olabilir),
 * bu klasörlerin hepsini `originalFolders` dizisinde toplar — böylece
 * kullanıcının kendi dosyasından gelen çoklu üyelik korunur.
 *
 * @returns {{unique: Array, duplicatesRemoved: number}}
 */
function deduplicate(bookmarks) {
  const map = new Map();
  let duplicatesRemoved = 0;

  for (const bm of bookmarks) {
    const key = (bm.url || '').replace(/\/$/, '').toLowerCase();
    if (map.has(key)) {
      duplicatesRemoved += 1;
      const existing = map.get(key);
      if (bm.originalFolder && !existing.originalFolders.includes(bm.originalFolder)) {
        existing.originalFolders.push(bm.originalFolder);
      }
      // daha açıklayıcı bir başlık varsa koru
      if ((bm.title || '').length > (existing.title || '').length) existing.title = bm.title;
      continue;
    }
    bm.originalFolders = bm.originalFolder ? [bm.originalFolder] : [];
    map.set(key, bm);
  }

  return { unique: Array.from(map.values()), duplicatesRemoved };
}

window.Parser = {
  parseFile,
  parseNetscapeHTML,
  parseJSON,
  deduplicate,
};

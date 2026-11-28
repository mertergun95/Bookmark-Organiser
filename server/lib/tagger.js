/**
 * tagger.js — Çıkarılan ham veriyi normalize edilmiş ETİKETLERE çevirir.
 * Her etiket: { type: 'performer'|'studio'|'category', value: 'River Lynn' }
 * Bir link'ten birden çok etiket çıkabilir → birden çok klasöre girebilir.
 */

// Oyuncu/isim olmayan, kategori gürültüsü yapan yaygın kelimeler
const CATEGORY_STOP = new Set([
  'porn', 'sex', 'xxx', 'video', 'videos', 'scene', 'free', 'hd', 'full', 'watch', 'tube',
  'milf', 'teen', 'amateur', 'hardcore', 'anal', 'blowjob', // çok genel kategoriler (gürültü)
  'home', 'all', 'new', 'popular', 'trending', 'more', 'onlyfans', 'leaked', 'leak',
  'big dick', 'big tits', 'deepthroat', 'bbc', 'bbe', 'creampie', 'pics', 'photos',
]);

// Oyuncu/stüdyo SANILAN ama aslında navigasyon/bölüm/site olan kelimeler
const NAME_STOP = new Set([
  'actors', 'actor', 'pornstars', 'pornstar', 'models', 'model', 'performers', 'performer',
  'stars', 'star', 'girls', 'girl', 'home', 'videos', 'video', 'categories', 'category',
  'tags', 'tag', 'live', 'cams', 'cam', 'more', 'menu', 'login', 'join', 'premium',
  'onlyfans', 'profile', 'profiles', 'channels', 'channel', 'studios', 'sites', 'network',
  'fpo', 'xxx', 'porn',
]);

function titleCase(s) {
  return s.replace(/\s+/g, ' ').trim()
    .replace(/\b([a-zçğıöşü])([a-zçğıöşü']*)/giu, (_, a, b) => a.toUpperCase() + b.toLowerCase());
}

function cleanName(s) {
  return (s || '').replace(/[|•·\-–—]+$/g, '').replace(/^\s*[-–—]\s*/, '').replace(/\s+/g, ' ').trim();
}

function isLikelyPerson(name) {
  const n = cleanName(name);
  if (n.length < 3 || n.length > 40) return false;
  const words = n.split(' ');
  if (words.length < 1 || words.length > 4) return false;
  if (/\d/.test(n)) return false;                 // sayı içeren isim değil
  if (/[\/@#:]/.test(n)) return false;
  return true;
}

/**
 * @param {object} extracted generic/site çıkarıcı çıktısı
 * @returns {Array<{type,value,confidence,source}>}
 */
function toTags(extracted) {
  const tags = [];
  const seen = new Set();
  const push = (type, value, confidence, source) => {
    const v = titleCase(cleanName(value));
    if (!v) return;
    const key = type + '::' + v.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    tags.push({ type, value: v, confidence, source });
  };

  // Oyuncu güveni kaynağa göre: başlık/JSON-LD = yüksek, DOM = orta
  const src = extracted.performerSource || 'dom';
  const perfConf = src === 'title' || src === 'jsonld' ? 0.9 : (src === 'description' ? 0.75 : 0.6);
  const siteKey = (extracted.site || '').toLowerCase();
  const isStop = (v) => {
    const low = v.toLowerCase();
    if (NAME_STOP.has(low)) return true;
    // tek kelimeyse ve o kelime NAME_STOP'ta
    const words = low.split(/\s+/);
    return words.length === 1 && NAME_STOP.has(words[0]);
  };
  for (const p of extracted.performers || []) {
    if (!isLikelyPerson(p) || isStop(p)) continue;
    push('performer', p, perfConf, src);
  }
  if (extracted.studio && !isStop(extracted.studio)) push('studio', extracted.studio, 0.9, 'site');

  for (const c of extracted.categories || []) {
    const cc = cleanName(c).toLowerCase();
    if (!cc || CATEGORY_STOP.has(cc) || NAME_STOP.has(cc) || cc.length < 3 || cc.length > 30 || /\d/.test(cc)) continue;
    if (siteKey && (cc === siteKey || siteKey.includes(cc) || cc.includes(siteKey))) continue; // site adı değil
    push('category', c, 0.4, 'meta');
  }
  return tags;
}

/** Etiketleri klasör adlarına indirger (şimdilik 1:1; öneri motoru ince ayar yapar). */
function tagsToFolders(tags, { includeTypes = ['performer', 'studio'] } = {}) {
  return [...new Set(tags.filter((t) => includeTypes.includes(t.type)).map((t) => t.value))];
}

module.exports = { toTags, tagsToFolders, titleCase, cleanName, isLikelyPerson };

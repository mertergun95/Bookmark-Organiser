/**
 * bookmarks.js — Netscape HTML yer imi dosyasını node tarafında okur.
 * Ön yüzdeki yığın-tabanlı ayrıştırıcıyla aynı mantık; klasör yolları ve
 * Türkçe İ/ı normalizasyonu korunur.
 */
const fs = require('fs');

function normalizeName(s) {
  return (s || '').toLowerCase().replace(/ı/g, 'i').normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/ü/g, 'u')
    .trim();
}
const BAR_NAMES = new Set([
  'diger yer imleri', 'other bookmarks', 'siralanmamis yer imleri', 'unsorted bookmarks',
  'yer imleri cubugu', 'bookmarks bar', 'bookmarks toolbar', 'favorites bar', 'bookmarks menu',
  'yer imleri menusu', 'speed dials', 'mobile bookmarks', 'imported', 'ice aktarilan',
  'unsynchronized pinboard',
]);

function leafFolder(pathStr) {
  if (!pathStr) return '';
  const parts = pathStr.split('/').map((s) => s.trim()).filter((s) => s && !BAR_NAMES.has(normalizeName(s)));
  return parts.length ? parts[parts.length - 1] : '';
}

function decode(s) {
  return (s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x2F;/gi, '/');
}

function parseFile(file) {
  const html = fs.readFileSync(file, 'utf8');
  const stack = [];
  let lastH3 = null;
  const raw = [];
  const re = /<dl\b|<\/dl\s*>|<h3\b[^>]*>([\s\S]*?)<\/h3>|<a\b([^>]*?)href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (/^<dl/i.test(m[0]) && m[0][3] !== '/') { stack.push(lastH3); lastH3 = null; }
    else if (/^<\/dl/i.test(m[0])) { stack.pop(); }
    else if (m[1] !== undefined) { lastH3 = decode(m[1].replace(/<[^>]*>/g, '').trim()); }
    else if (m[3] !== undefined) {
      const url = m[3];
      if (!url || url.startsWith('place:') || url.startsWith('javascript:')) continue;
      raw.push({
        url,
        title: decode(m[5].replace(/<[^>]*>/g, '').trim()) || url,
        originalFolder: stack.filter(Boolean).join(' / '),
      });
    }
  }
  // Aynı URL'i birden çok klasörde geçiyorsa birleştir (çoklu üyelik korunur)
  const map = new Map();
  let duplicatesMerged = 0;
  for (const bm of raw) {
    const key = bm.url.replace(/\/$/, '').toLowerCase();
    if (map.has(key)) {
      duplicatesMerged++;
      const e = map.get(key);
      if (bm.originalFolder && !e.originalFolders.includes(bm.originalFolder)) e.originalFolders.push(bm.originalFolder);
      continue;
    }
    bm.originalFolders = bm.originalFolder ? [bm.originalFolder] : [];
    map.set(key, bm);
  }
  const bookmarks = [...map.values()].map((bm, i) => ({
    id: 'bm_' + i,
    url: bm.url,
    title: bm.title,
    folders: [...new Set(bm.originalFolders.map(leafFolder).filter(Boolean))],
  }));
  return { bookmarks, duplicatesMerged };
}

function domainOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); }
  catch (e) { return ''; }
}

module.exports = { parseFile, leafFolder, normalizeName, domainOf };

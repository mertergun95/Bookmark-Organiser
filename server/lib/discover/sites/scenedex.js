/**
 * sites/scenedex.js — scenedex.org arama adaptörü (keşif kaynağı).
 * Oyuncu/tag ile scenedex'in kendi aramasını kullanıp /en/scene/ sonuç
 * bağlantılarını toplar. scenedex sahne sayfaları sonra derin doğrulamada
 * scenedex çıkarıcısıyla temizce etiketlenir.
 */
const { parse } = require('node-html-parser');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const BASE = 'https://scenedex.org';

async function searchOne(term) {
  try {
    const r = await fetch(`${BASE}/en/search?q=${encodeURIComponent(term)}`, { headers: { 'User-Agent': UA, 'Accept': 'text/html' } });
    if (!r.ok) return [];
    const root = parse(await r.text());
    const out = [];
    for (const a of root.querySelectorAll('a[href*="/scene/"]')) {
      let href = a.getAttribute('href') || '';
      if (!/\/en\/scene\//.test(href)) continue;
      if (href.startsWith('/')) href = BASE + href;
      out.push({ url: href.split('#')[0], title: (a.text || '').replace(/\s+/g, ' ').trim().slice(0, 80), source: 'scenedex' });
    }
    // Tekille
    const seen = new Set();
    return out.filter((x) => (seen.has(x.url) ? false : seen.add(x.url)));
  } catch (e) { return []; }
}

/**
 * @param {object} terms { performers:[], studios:[], categories:[] }
 * @returns {Promise<Array<{url,title,source}>>}
 */
async function search(terms = {}) {
  const queries = []
    .concat((terms.performers || []).slice(0, 2))
    .concat((terms.categories || []).slice(0, 1));
  const results = [];
  for (const q of queries) results.push(...await searchOne(q));
  const seen = new Set();
  return results.filter((x) => (seen.has(x.url) ? false : seen.add(x.url))).slice(0, 40);
}

module.exports = { search, name: 'Scenedex', base: BASE };

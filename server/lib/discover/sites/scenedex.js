/**
 * sites/scenedex.js — scenedex.org arama adaptörü (keşif kaynağı).
 * Oyuncu/tag ile scenedex'in kendi aramasını kullanıp /en/scene/ sonuç
 * bağlantılarını toplar. scenedex sahne sayfaları sonra derin doğrulamada
 * scenedex çıkarıcısıyla temizce etiketlenir.
 */
const { parse } = require('node-html-parser');
const { getHtml } = require('./util');
const BASE = 'https://scenedex.org';

async function searchOne(term, deps) {
  const html = await getHtml(`${BASE}/en/search?q=${encodeURIComponent(term)}`, deps);
  if (!html) return [];
  const root = parse(html);
  const out = [];
  for (const a of root.querySelectorAll('a[href*="/scene/"]')) {
    let href = a.getAttribute('href') || '';
    if (!/\/en\/scene\//.test(href)) continue;
    if (href.startsWith('/')) href = BASE + href;
    out.push({ url: href.split('#')[0], title: (a.text || '').replace(/\s+/g, ' ').trim().slice(0, 80), source: 'scenedex' });
  }
  const seen = new Set();
  return out.filter((x) => (seen.has(x.url) ? false : seen.add(x.url)));
}

/**
 * @param {object} terms { performers:[], studios:[], categories:[] }
 * @returns {Promise<Array<{url,title,source}>>}
 */
async function search(terms = {}, deps = {}) {
  const base = (terms.primary && terms.primary.length) ? terms.primary : (terms.performers || []);
  const queries = [...new Set([].concat(base.slice(0, 2)).concat((terms.categories || []).slice(0, 1)))];
  const results = [];
  for (const q of queries) results.push(...await searchOne(q, deps));
  const seen = new Set();
  return results.filter((x) => (seen.has(x.url) ? false : seen.add(x.url))).slice(0, 40);
}

module.exports = { search, name: 'Scenedex', base: BASE };

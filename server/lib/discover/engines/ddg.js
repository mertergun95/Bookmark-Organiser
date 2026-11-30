/**
 * ddg.js — DuckDuckGo (html sürümü) metin araması.
 * Veri-merkezi IP'lerinden bile güvenilir çalışır. Sonuç bağlantıları bir
 * yönlendirme (uddg=) içerir; gerçek URL çözülür.
 */
const { parse } = require('node-html-parser');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function resolveUddg(href) {
  try {
    if (href.startsWith('//')) href = 'https:' + href;
    const u = new URL(href);
    const uddg = u.searchParams.get('uddg');
    return uddg ? decodeURIComponent(uddg) : href;
  } catch (e) { return href; }
}

/** @returns {Promise<Array<{url,title,source}>>} */
async function search(query, opts = {}) {
  const url = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html' } });
    if (!r.ok) return [];
    const root = parse(await r.text());
    const out = [];
    for (const a of root.querySelectorAll('a.result__a')) {
      const real = resolveUddg(a.getAttribute('href') || '');
      const title = a.text.trim();
      if (real && /^https?:/.test(real)) out.push({ url: real, title, source: 'ddg' });
    }
    return out;
  } catch (e) { return []; }
}

module.exports = { search, name: 'DuckDuckGo' };

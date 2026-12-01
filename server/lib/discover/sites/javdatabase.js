/**
 * sites/javdatabase.js — javdatabase.com arama adaptörü (JAV keşif kaynağı).
 * Oyuncu adıyla ?s= araması yapıp /movies/<kod>/ sonuçlarını toplar.
 */
const { parse } = require('node-html-parser');
const { getHtml } = require('./util');
const BASE = 'https://www.javdatabase.com';

async function searchOne(term, deps) {
  const html = await getHtml(`${BASE}/?s=${encodeURIComponent(term)}`, deps);
  if (!html) return [];
  const root = parse(html);
  const out = [];
  for (const a of root.querySelectorAll('a[href*="/movies/"]')) {
    let href = a.getAttribute('href') || '';
    if (!/\/movies\/[a-z0-9-]+\/?$/i.test(href) || /\/movies\/?$/.test(href)) continue;
    if (href.startsWith('/')) href = BASE + href;
    out.push({ url: href.split('#')[0], title: (a.text || '').replace(/\s+/g, ' ').trim().slice(0, 80), source: 'javdatabase' });
  }
  const seen = new Set();
  return out.filter((x) => (seen.has(x.url) ? false : seen.add(x.url)));
}

async function search(terms = {}, deps = {}) {
  const base = (terms.primary && terms.primary.length) ? terms.primary : (terms.performers || []);
  const queries = base.slice(0, 2);
  const results = [];
  for (const q of queries) results.push(...await searchOne(q, deps));
  const seen = new Set();
  return results.filter((x) => (seen.has(x.url) ? false : seen.add(x.url))).slice(0, 40);
}

module.exports = { search, name: 'JAVDatabase', base: BASE };

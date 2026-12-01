/**
 * scenedex.js — scenedex.org sahne sayfası çıkarıcısı.
 * Yapısal bir sahne veritabanı: JSON-LD VideoObject + /performer/ /studio/ /tag
 * bağlantıları. Çok temiz oyuncu/stüdyo/tag verir (yüksek güven).
 */
const { parse } = require('node-html-parser');
const generic = require('./generic');

const NOISE = new Set(['see all', 'see more', 'tags & genres', 'tags', 'genres', 'all', 'more']);

function links(root, sel) {
  return [...new Set(root.querySelectorAll(sel).map((a) => a.text.trim())
    .filter((t) => t && !NOISE.has(t.toLowerCase()) && t.length <= 40))];
}

function extract(html, url) {
  const root = parse(html, { blockTextElements: { script: true } });
  const base = generic.extract(html, url); // JSON-LD oyuncuları buradan gelir

  const perfLinks = links(root, 'a[href*="/performer/"]');
  const performers = [...new Set([...(base.performers || []), ...perfLinks])];
  const studioLinks = links(root, 'a[href*="/studio"], a[href*="/network"], a[href*="/site/"]');
  const tags = links(root, 'a[href*="/tag"]').slice(0, 20);

  return {
    performers,
    performerSource: 'jsonld',          // yapısal → yüksek güven
    studio: studioLinks[0] || base.studio || null,
    site: 'Scenedex',
    categories: [...new Set([...tags, ...(base.categories || [])])].slice(0, 20),
    title: base.title,
    description: base.description,
    image: base.image || null,
  };
}

module.exports = { extract };

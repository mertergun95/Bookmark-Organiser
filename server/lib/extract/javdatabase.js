/**
 * javdatabase.js — javdatabase.com film sayfası çıkarıcısı (JAV).
 * Cast, <title>'daki "KOD - Oyuncu1, Oyuncu2, ..." kalıbından okunur (temiz);
 * stüdyo /studios/, türler /genres/ bağlantılarından gelir.
 */
const { parse } = require('node-html-parser');
const generic = require('./generic');

// /idols/ bağlantısında oyuncu DIŞI filtre kelimeleri (yaş/vücut tipi vb.)
const IDOL_NOISE = new Set(['teen', 'twenties', 'thirties', 'milf', 'mature', 'big tits', 'big ass',
  'loli', 'all idols', 'most favorited', 'small tits', 'curvy', 'slender', 'bbw']);

function castFromTitle(title) {
  if (!title) return [];
  // "OFJE-681 - Aika Yumeno, Ako Kimura, ... - JAV Database"
  let t = title.replace(/\s*-\s*JAV Database\s*$/i, '').trim();
  const m = t.match(/^[A-Z0-9]+-?\d+\s*[-–]\s*(.+)$/);
  const list = (m ? m[1] : '').split(',').map((s) => s.trim()).filter(Boolean);
  return list;
}

function extract(html, url) {
  const root = parse(html, { blockTextElements: { script: true } });
  const base = generic.extract(html, url);
  const title = (root.querySelector('title') ? root.querySelector('title').text.trim() : '') || base.title;

  const titleCast = castFromTitle(title);
  const idolLinks = [...new Set(root.querySelectorAll('a[href*="/idols/"]').map((a) => a.text.trim())
    .filter((t) => t && !IDOL_NOISE.has(t.toLowerCase())))];
  const performers = [...new Set([...titleCast, ...idolLinks])];

  const studios = [...new Set(root.querySelectorAll('a[href*="/studios/"]').map((a) => a.text.trim()).filter(Boolean))];
  const genres = [...new Set(root.querySelectorAll('a[href*="/genres/"]').map((a) => a.text.trim())
    .filter((t) => t && !/genres/i.test(t)))].slice(0, 20);

  return {
    performers,
    performerSource: titleCast.length ? 'title' : 'dom',
    studio: studios[0] || null,
    site: 'JAVDatabase',
    categories: genres,
    title,
    description: base.description,
    image: base.image || null,
  };
}

module.exports = { extract, castFromTitle };

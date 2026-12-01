/**
 * data18.com — yetişkin film META-VERİ tabanı (IMDb benzeri).
 * Sahne sayfalarında oyuncu, stüdyo/site, kategori bağlantıları yapısaldır.
 *
 * NOT: data18 veri-merkezi IP'lerini (ör. bulut geliştirme ortamı) 403 ile
 * engeller; bu çıkarıcı kullanıcının gerçek Chrome profiliyle çalışan fetcher
 * üzerinden beklenir. Hem DOM bağlantılarını hem de başlık kalıbını kullanır:
 *   "<Sahne Adı>, w/ <Oyuncu1>, <Oyuncu2> (2024) Porn Scene | DATA18"
 */
const { parse } = require('node-html-parser');
const generic = require('./generic');

function parseWith(title) {
  if (!title) return [];
  // "..., w/ Name1, Name2 (2024) ..." veya "Name in Title ... | DATA18"
  const wm = title.match(/\bw\/\s+(.+?)(?:\s*\((?:19|20)\d\d\)|\s*\|\s*DATA18|$)/i);
  if (wm) return wm[1].split(/,|&/).map((s) => s.trim()).filter((s) => s.length >= 2 && s.length <= 40);
  const inm = title.match(/^(.+?)\s+in\s+.+\|\s*DATA18/i);
  if (inm) return [inm[1].trim()];
  return [];
}

function extract(html, url) {
  const root = parse(html, { blockTextElements: { script: true } });
  const base = generic.extract(html, url);

  // Oyuncular: /name/ bağlantıları (data18 yapısı), yoksa başlıktan "w/ ..."
  const nameLinks = generic.harvestLinks(root, /\/name\//i, 12);
  const titlePerformers = parseWith(base.title);
  const performers = [...new Set([...nameLinks, ...titlePerformers])];
  const performerSource = nameLinks.length ? 'dom' : (titlePerformers.length ? 'title' : null);

  // Stüdyo/Site: /company/ veya /site/ bağlantısı
  const studioLinks = generic.harvestLinks(root, /\/(company|studio|site)\//i, 3);
  const studio = studioLinks[0] || base.studio || null;

  // Kategoriler: /category/ veya /tag/
  const cats = generic.harvestLinks(root, /\/(category|categories|tag|tags)\//i, 15);

  return {
    performers,
    performerSource,
    studio,
    site: 'DATA18',
    categories: [...new Set([...cats, ...base.categories])].slice(0, 15),
    title: base.title,
    description: base.description,
    image: base.image || null,
  };
}

module.exports = { extract, parseWith };

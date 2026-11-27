/**
 * publicagent.js — publicagent.com (ve FakeHub ağı benzeri yapı).
 * Başlık kalıbı: "Watch Free: <sahne> Featuring <oyuncular> - only from Public Agent"
 * Oyuncular için "Featuring ... - only from" kısmı güvenilirdir; sayfadaki
 * genel model listesi "ilgili" oyuncuları da içerdiğinden onu kullanmayız.
 */
const generic = require('./generic');

function parseFeaturing(text) {
  if (!text) return [];
  // "Featuring A, B - only from" veya "starring A, B for free" kalıpları
  const m = text.match(/(?:featuring|starring)\s+(.+?)(?:\s*[-|–]\s*only from|\s+for free|\s*[-|–]\s*|$)/i);
  if (!m) return [];
  return m[1].split(/,|&|\band\b/i).map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 40 && !/\d/.test(s));
}

function extract(html, url) {
  const base = generic.extract(html, url);
  // Önce başlık, sonra açıklamadaki "Featuring/starring"; son çare DOM model linkleri
  let performers = parseFeaturing(base.title);
  let performerSource = performers.length ? 'title' : null;
  if (!performers.length) { performers = parseFeaturing(base.description); if (performers.length) performerSource = 'description'; }
  // Son çare: DOM'daki cast bağlantıları (gerçek oyuncular başta gelir; sayfadaki
  // sabit "ilgili oyuncular" kutusunu dışarıda bırakmak için ilk 3 ile sınırla).
  if (!performers.length) { performers = (base.performers || []).slice(0, 3); performerSource = performers.length ? 'dom' : null; }
  return {
    ...base,
    performers: [...new Set(performers)],
    performerSource,
    studio: 'Public Agent',
    site: 'Public Agent',
  };
}

module.exports = { extract, parseFeaturing };

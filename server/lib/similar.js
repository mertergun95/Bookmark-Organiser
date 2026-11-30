/**
 * similar.js — Ağırlıklı etiket-benzerliği motoru.
 *
 * Benzerlik = iki yer iminin etiketlerinin ağırlıklı örtüşmesi.
 * Ağırlıklar: oyuncu > stüdyo > tema (kullanıcının seçimi: "karışık ağırlıklı").
 *
 * Ters indeks (etiket → yer imleri) sayesinde 30 bin yer iminde bile tek bir
 * hedefin benzerleri hızlıca bulunur (yalnız en az bir etiketi paylaşanlara bakılır).
 */
const DEFAULT_WEIGHTS = { performer: 3, studio: 2, category: 1 };

function normKey(s) {
  return (s || '').toLowerCase().replace(/ı/g, 'i').normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
const tagKey = (t) => t.type + '::' + normKey(t.value);

/** Ters indeks: tagKey -> [itemIndex...] */
function buildIndex(items) {
  const index = new Map();
  items.forEach((it, i) => {
    for (const t of it.tags || []) {
      const k = tagKey(t);
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(i);
    }
  });
  return index;
}

function itemWeight(item, weights) {
  let w = 0;
  for (const t of item.tags || []) w += weights[t.type] || 0;
  return w;
}

/**
 * Hedef yer imine benzerleri skorla.
 * @returns {Array<{index,score,normScore,shared:[{type,value}]}>}
 */
function findSimilar(targetIndex, items, index, { weights = DEFAULT_WEIGHTS, limit = 20 } = {}) {
  const target = items[targetIndex];
  const targetTags = (target.tags || []);
  if (!targetTags.length) return [];

  const scores = new Map();  // candIndex -> score
  const shared = new Map();  // candIndex -> [tag...]
  for (const t of targetTags) {
    const w = weights[t.type] || 0;
    if (!w) continue;
    const bucket = index.get(tagKey(t)) || [];
    for (const ci of bucket) {
      if (ci === targetIndex) continue;
      scores.set(ci, (scores.get(ci) || 0) + w);
      if (!shared.has(ci)) shared.set(ci, []);
      shared.get(ci).push(t);
    }
  }

  const targetW = itemWeight(target, weights) || 1;
  return [...scores.entries()]
    .map(([ci, score]) => ({
      index: ci, score,
      normScore: Math.min(1, score / targetW),
      shared: shared.get(ci),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * İki etiket kümesinin ağırlıklı benzerliği (keşif doğrulaması için).
 * @returns {{score, normScore, shared:[{type,value}]}}
 */
function scorePair(tagsA, tagsB, weights = DEFAULT_WEIGHTS) {
  const bKeys = new Map();
  for (const t of tagsB || []) bKeys.set(tagKey(t), t);
  let score = 0; const shared = [];
  for (const t of tagsA || []) {
    if (bKeys.has(tagKey(t))) { score += weights[t.type] || 0; shared.push(t); }
  }
  let aW = 0; for (const t of tagsA || []) aW += weights[t.type] || 0;
  return { score, normScore: aW ? Math.min(1, score / aW) : 0, shared };
}

module.exports = { buildIndex, findSimilar, scorePair, DEFAULT_WEIGHTS, normKey, tagKey };

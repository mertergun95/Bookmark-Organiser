/**
 * discover/index.js — İnternetten "benzer yeni içerik" keşfi.
 *
 * Akış:
 *   1. Tohum yer iminin etiketlerinden sorgu kur (oyuncu öncelikli).
 *   2. Kaynaklardan aday URL topla: DuckDuckGo + Yandex(+site-hedefli sorgu).
 *   3. Yetişkin domain allowlist'ine göre süz; koleksiyonda OLANLARI ve tohumu ele.
 *   4. Derin doğrulama: en iyi N adayı gerçekten aç, içeriği çıkar, tohumla
 *      ağırlıklı benzerlik skoru hesapla; eşiği geçenleri tut.
 *   5. Skora göre sırala, "neden benzer" (ortak etiketler) ile döndür.
 */
const ddg = require('./engines/ddg');
const yandex = require('./engines/yandex');
const sites = require('./sites');
const allow = require('./allowlist');
const extractor = require('../extract');
const tagger = require('../tagger');
const similar = require('../similar');

const normUrl = (u) => (u || '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/, '').toLowerCase();

async function gather(terms, { fetcher, useYandex }) {
  const { performers = [], studios = [], categories = [], primary = [] } = terms;
  const cands = [];
  // 1) ÖNCELİK: değerli site adaptörleri (scenedex, javdatabase — yapısal arama/tag)
  cands.push(...await sites.searchAll({ performers, studios, categories, primary }, { fetcher }));
  // 2) Genel arama motorları (genişlik) — birincil terimlerle
  const studio = studios[0] || '';
  for (const q of primary.slice(0, 2)) {
    for (const query of [`${q} porn`, `${q} ${studio}`.trim(), `${q} site:data18.com`]) {
      cands.push(...await ddg.search(query));
    }
    if (useYandex && fetcher) {
      const y = await yandex.search(`${q} porn`, { fetcher });
      cands.push(...y.results);
    }
  }
  return cands;
}

/**
 * @param {object} seed { url, title, tags }
 * @param {object} opts { existingUrls:Set, fetcher, verifyLimit, useYandex, threshold, onProgress }
 */
async function discover(seed, opts = {}) {
  const { existingUrls = new Set(), fetcher, verifyLimit = 12, useYandex = true, useReverseImage = false, onProgress } = opts;
  const performers = (seed.tags || []).filter((t) => t.type === 'performer').map((t) => t.value);
  const studios = (seed.tags || []).filter((t) => t.type === 'studio').map((t) => t.value);
  const categories = (seed.tags || []).filter((t) => t.type === 'category').map((t) => t.value);
  if (!performers.length && !studios.length && !categories.length) {
    return { error: 'Arama yapacak oyuncu/stüdyo/tema etiketi yok (önce analiz edilmeli).' };
  }
  // Birincil terimler: oyuncu > tema > stüdyo. Oyuncu varsa eşik yüksek (kesin).
  const primary = performers.length ? performers : (categories.length ? categories : studios);
  const threshold = opts.threshold ?? (performers.length ? 2 : 1);
  const queryTerms = primary.slice(0, 2);

  // 2) Topla
  let raw = await gather({ performers, studios, categories, primary }, { fetcher, useYandex });
  // 2b) Yandex tersine görsel (sahnenin küçük resmiyle görsel-benzerler)
  let reverseBlocked = false;
  if (useReverseImage && seed.image && fetcher) {
    const ri = await yandex.reverseImage(seed.image, { fetcher });
    reverseBlocked = ri.blocked;
    raw = raw.concat(ri.results);
  }

  // 3) Süz + tekille + eldekileri ve tohumu ele
  const seedKey = normUrl(seed.url);
  const seen = new Set();
  const candidates = [];
  for (const c of raw) {
    if (!allow.isAllowed(c.url)) continue;
    const k = normUrl(c.url);
    if (k === seedKey || seen.has(k) || existingUrls.has(k)) continue;
    seen.add(k);
    candidates.push(c);
  }

  // 4) Derin doğrula
  const verified = [];
  const toVerify = candidates.slice(0, verifyLimit);
  for (let i = 0; i < toVerify.length; i++) {
    const c = toVerify[i];
    if (onProgress) onProgress(i + 1, toVerify.length);
    if (!fetcher) break;
    const res = await fetcher.fetchOne(c.url);
    if (res.status !== 'ok' || !res.html) continue;
    let ex, tags = [];
    try { ex = extractor.extract(res.html, c.url); tags = tagger.toTags(ex.data); } catch (e) { continue; }
    const sim = similar.scorePair(seed.tags, tags);
    if (sim.score >= threshold) {
      verified.push({ url: c.url, title: (ex.data && ex.data.title) || c.title, source: c.source,
        tags, score: sim.score, normScore: sim.normScore, shared: sim.shared });
    }
  }
  verified.sort((a, b) => b.score - a.score);

  return {
    query: queryTerms,
    gathered: candidates.length,
    verifiedCount: verified.length,
    results: verified,
    reverseImage: useReverseImage ? (seed.image ? (reverseBlocked ? 'blocked' : 'ok') : 'no-image') : 'off',
  };
}

module.exports = { discover, normUrl };

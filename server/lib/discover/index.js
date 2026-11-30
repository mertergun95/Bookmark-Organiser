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
const allow = require('./allowlist');
const extractor = require('../extract');
const tagger = require('../tagger');
const similar = require('../similar');

const normUrl = (u) => (u || '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/, '').toLowerCase();

async function gather(performers, studios, { fetcher, useYandex }) {
  const cands = [];
  const studio = studios[0] || '';
  for (const p of performers.slice(0, 2)) {
    for (const q of [`${p} porn`, `${p} ${studio}`.trim(), `${p} site:data18.com`]) {
      cands.push(...await ddg.search(q));
    }
    if (useYandex && fetcher) {
      const y = await yandex.search(`${p} porn`, { fetcher });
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
  const { existingUrls = new Set(), fetcher, verifyLimit = 12, useYandex = true, threshold = 2, onProgress } = opts;
  const performers = (seed.tags || []).filter((t) => t.type === 'performer').map((t) => t.value);
  const studios = (seed.tags || []).filter((t) => t.type === 'studio').map((t) => t.value);
  if (!performers.length && !studios.length) {
    return { error: 'Bu linkte arama yapacak oyuncu/stüdyo etiketi yok (önce analiz edilmeli).' };
  }
  const queryTerms = performers.slice(0, 2).concat(studios.slice(0, 1));

  // 2) Topla
  const raw = await gather(performers.length ? performers : studios, studios, { fetcher, useYandex });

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
    let tags = [];
    try { tags = tagger.toTags(extractor.extract(res.html, c.url).data); } catch (e) { continue; }
    const sim = similar.scorePair(seed.tags, tags);
    if (sim.score >= threshold) {
      verified.push({ url: c.url, title: c.title, source: c.source, tags, score: sim.score, normScore: sim.normScore, shared: sim.shared });
    }
  }
  verified.sort((a, b) => b.score - a.score);

  return {
    query: queryTerms,
    gathered: candidates.length,
    verifiedCount: verified.length,
    results: verified,
  };
}

module.exports = { discover, normUrl };

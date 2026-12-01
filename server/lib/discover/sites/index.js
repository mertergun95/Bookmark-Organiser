/**
 * sites/index.js — Keşif için "değerli site" arama adaptörleri kayıt defteri.
 * Her adaptör: search(terms, {fetcher}) -> [{url,title,source}]
 * Yeni bir değerli site eklemek: adaptör dosyası yazıp buraya ekle.
 */
const scenedex = require('./scenedex');
const javdatabase = require('./javdatabase');

const SITE_ADAPTERS = [scenedex, javdatabase];

/** Tüm site adaptörlerini çalıştırıp adayları birleştirir (yapısal kaynaklar). */
async function searchAll(terms, deps = {}) {
  const all = [];
  for (const site of SITE_ADAPTERS) {
    try { all.push(...await site.search(terms, deps)); }
    catch (e) { /* bir site çökse diğerleri devam */ }
  }
  return all;
}

module.exports = { SITE_ADAPTERS, searchAll };

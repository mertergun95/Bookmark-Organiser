/**
 * pipeline.js — Uçtan uca: yer imi oku → küme seç → fetch → extract → tag.
 * Önbelleğe yazar (resumable). İlerlemeyi callback ile bildirir.
 */
const config = require('../config');
const { Store } = require('./store');
const { Fetcher, pool } = require('./fetcher');
const extractor = require('./extract');
const tagger = require('./tagger');
const { parseFile, domainOf } = require('./bookmarks');

function selectSample(bookmarks, { limit, domain, folder, onlyUnfiled } = {}) {
  let items = bookmarks;
  if (domain) items = items.filter((b) => domainOf(b.url) === domain || domainOf(b.url).endsWith('.' + domain));
  if (folder) items = items.filter((b) => b.folders.includes(folder));
  if (onlyUnfiled) items = items.filter((b) => b.folders.length === 0);
  if (limit) items = items.slice(0, limit);
  return items;
}

/**
 * @param {Array} sample bookmark listesi
 * @param {object} opts { store, fetcher, force, onProgress }
 */
async function analyze(sample, { store, fetcher, force = false, onProgress } = {}) {
  return pool(sample, config.CONCURRENCY, async (bm) => {
    // Önbellek
    if (!force && store.has(bm.url)) {
      const cached = store.get(bm.url);
      return { ...bm, analysis: cached };
    }
    const res = await fetcher.fetchOne(bm.url);
    let extracted = null, tags = [], extractorName = null;
    if (res.status === 'ok' && res.html) {
      const ex = extractor.extract(res.html, bm.url);
      extracted = ex.data; extractorName = ex.extractor;
      tags = tagger.toTags(ex.data);
    }
    const record = {
      url: bm.url,
      status: res.status,
      httpStatus: res.httpStatus,
      extractor: extractorName,
      extracted,
      tags,
      fetchedAt: new Date().toISOString(),
      error: res.error || null,
    };
    store.set(bm.url, record);
    return { ...bm, analysis: record };
  }, onProgress);
}

async function run({ file = config.DEFAULT_FILE, limit, domain, folder, onlyUnfiled, userDataDir, force, onProgress } = {}) {
  const { bookmarks, duplicatesMerged } = parseFile(file);
  const sample = selectSample(bookmarks, { limit, domain, folder, onlyUnfiled });
  const store = new Store(config.CACHE_DIR);
  const fetcher = new Fetcher({ userDataDir });
  await fetcher.launch();
  try {
    const results = await analyze(sample, { store, fetcher, force, onProgress });
    return { total: bookmarks.length, duplicatesMerged, sampleSize: sample.length, results, store };
  } finally {
    await fetcher.close();
  }
}

module.exports = { run, analyze, selectSample };

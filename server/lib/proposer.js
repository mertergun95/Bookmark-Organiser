/**
 * proposer.js — Analiz sonuçlarından ONAYA HAZIR bir "plan" üretir.
 *
 * Üretilenler:
 *   - adds:     her yer imi için içerikten gelen klasör üyelikleri (güven skorlu)
 *   - renames:  içerik-temelli klasör adı düzeltmeleri ("Riley Ried" → "Riley Reid")
 *   - merges:   aynı şeyi gösteren klasörlerin birleştirilmesi
 *   - misfiled: bulunduğu klasörle içeriği çelişen yer imleri (incelemeye)
 *
 * Hiçbir şey otomatik uygulanmaz; bu plan onay panelinde gösterilir.
 */

function normKey(s) {
  return (s || '').toLowerCase().replace(/ı/g, 'i').normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function levenshtein(a, b) {
  a = a || ''; b = b || '';
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 3) return 99; // erken çık
  const dp = Array.from({ length: m + 1 }, (_, i) => i);
  for (let j = 1; j <= n; j++) {
    let prev = dp[0]; dp[0] = j;
    for (let i = 1; i <= m; i++) {
      const tmp = dp[i];
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[m];
}

// İki klasör adı "aynı şeyi" mi gösteriyor? (yazım farkı/eş)
function fuzzyClose(a, b) {
  const ka = normKey(a), kb = normKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  if (ka.length >= 5 && kb.length >= 5 && levenshtein(ka, kb) <= 2) return true;
  return false;
}

const BUCKET = (c) => (c >= 0.85 ? 'high' : c >= 0.6 ? 'medium' : 'low');

/**
 * @param {Array} items [{id,url,title,currentFolders,status,extractor,tags}]
 * @param {object} opts { axes:['performer','studio','category'], categoryMax:2 }
 */
function buildPlan(items, opts = {}) {
  const axes = opts.axes || ['performer', 'studio', 'category'];
  const categoryMax = opts.categoryMax ?? 2;

  // Kanonik oyuncu/stüdyo adları (sitelerden gelen "doğru" yazımlar)
  const canonical = new Map(); // normKey -> {value, type, weight}
  for (const it of items) {
    for (const t of it.tags || []) {
      if ((t.type === 'performer' || t.type === 'studio') && t.confidence >= 0.75) {
        const k = normKey(t.value);
        const cur = canonical.get(k);
        if (!cur || t.confidence > cur.confidence) canonical.set(k, { value: t.value, type: t.type, confidence: t.confidence });
      }
    }
  }

  // Her yer imi için önerilen klasör üyelikleri (adds)
  const planItems = [];
  for (const it of items) {
    const current = it.currentFolders || [];
    const currentKeys = new Set(current.map(normKey));
    let tags = (it.tags || []).filter((t) => axes.includes(t.type));
    // kategori sayısını sınırla, en güvenliden
    const cats = tags.filter((t) => t.type === 'category').sort((a, b) => b.confidence - a.confidence).slice(0, categoryMax);
    tags = tags.filter((t) => t.type !== 'category').concat(cats);

    const adds = [];
    for (const t of tags) {
      if (currentKeys.has(normKey(t.value))) continue; // zaten o klasörde
      adds.push({ folder: t.value, type: t.type, confidence: t.confidence, source: t.source, bucket: BUCKET(t.confidence) });
    }

    // Yanlış dosyalama: içerik yüksek-güven oyuncu üretti ama mevcut klasör
    // bir oyuncu adına benziyor ve çıkanlarla eşleşmiyor.
    const flags = [];
    const contentPerformers = tags.filter((t) => t.type === 'performer' && t.confidence >= 0.85).map((t) => t.value);
    if (contentPerformers.length) {
      for (const cf of current) {
        const inContent = tags.some((t) => fuzzyClose(t.value, cf));
        const looksLikePerson = /^[A-Za-zÇĞİÖŞÜçğıöşü]+(?:\s+[A-Za-zÇĞİÖŞÜçğıöşü]+){1,2}$/.test(cf) && !/\d/.test(cf);
        const canonHit = canonical.has(normKey(cf));
        if (!inContent && looksLikePerson && canonHit === false) {
          flags.push({ type: 'misfile', folder: cf, suggestion: contentPerformers });
        }
      }
    }

    planItems.push({
      id: it.id, url: it.url, title: it.title,
      current, adds, flags,
      analyzed: it.status === 'ok',
      extractor: it.extractor || null,
    });
  }

  // Klasör üyeliği: mevcut + önerilen (sayılarla)
  const folderMembers = new Map(); // folder -> Set(itemIndex)
  const addMember = (f, i) => { if (!folderMembers.has(f)) folderMembers.set(f, new Set()); folderMembers.get(f).add(i); };
  items.forEach((it, i) => (it.currentFolders || []).forEach((f) => addMember(f, i)));

  // Klasör adı / birleştirme önerileri (içerik-temelli)
  const renames = [];
  const merges = [];
  const existingFolders = [...folderMembers.keys()];

  // 1) RENAME: mevcut klasör adı, üyelerinin içerik oyuncusuna benziyor ama birebir değil
  for (const folder of existingFolders) {
    const members = [...folderMembers.get(folder)];
    const tally = new Map();
    for (const i of members) {
      for (const t of items[i].tags || []) {
        if ((t.type === 'performer' || t.type === 'studio') && t.confidence >= 0.85) {
          tally.set(t.value, (tally.get(t.value) || 0) + 1);
        }
      }
    }
    if (!tally.size) continue;
    const [domValue, domCount] = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
    const ratio = domCount / members.length;
    if (normKey(domValue) !== normKey(folder) && fuzzyClose(domValue, folder) && ratio >= 0.5) {
      renames.push({ from: folder, to: domValue, confidence: Math.min(0.95, 0.5 + ratio / 2), affected: members.length, reason: `üyelerin %${Math.round(ratio * 100)}'inde içerik "${domValue}" diyor` });
    }
  }

  // 2) MERGE: normalize edilince aynı olan mevcut klasörler
  const byKey = new Map();
  for (const f of existingFolders) {
    const k = normKey(f);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(f);
  }
  for (const [, group] of byKey) {
    if (group.length > 1) {
      // Hedef: düzgün yazımı (büyük harf içeren) tercih et, sonra üye sayısı
      const score = (f) => (/[A-ZÇĞİÖŞÜ]/.test(f) ? 1e6 : 0) + folderMembers.get(f).size;
      const to = group.slice().sort((a, b) => score(b) - score(a))[0];
      merges.push({ from: group.filter((g) => g !== to), to, affected: group.reduce((s, g) => s + folderMembers.get(g).size, 0) });
    }
  }

  // İstatistikler
  const addsHigh = planItems.reduce((s, p) => s + p.adds.filter((a) => a.bucket === 'high').length, 0);
  const addsMed = planItems.reduce((s, p) => s + p.adds.filter((a) => a.bucket === 'medium').length, 0);
  const addsLow = planItems.reduce((s, p) => s + p.adds.filter((a) => a.bucket === 'low').length, 0);
  const misfiles = planItems.reduce((s, p) => s + p.flags.filter((f) => f.type === 'misfile').length, 0);

  return {
    items: planItems,
    folders: existingFolders.map((f) => ({ name: f, count: folderMembers.get(f).size })),
    renames, merges,
    stats: {
      total: items.length,
      analyzed: planItems.filter((p) => p.analyzed).length,
      addsHigh, addsMed, addsLow,
      renames: renames.length, merges: merges.length, misfiles,
    },
  };
}

module.exports = { buildPlan, normKey, fuzzyClose, levenshtein };

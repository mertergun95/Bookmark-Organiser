/**
 * apply.js — Onaylanan kararları plana uygulayıp son klasör yapısını üretir.
 *
 * decisions = {
 *   buckets: { high:true, medium:false, low:false },   // hangi güven kovaları toplu onaylı
 *   rejectedAdds: ["itemId::Folder", ...],              // kova onaylı olsa da elle kapatılanlar
 *   acceptedAdds: ["itemId::Folder", ...],              // kova kapalı olsa da elle açılanlar
 *   renames:  ["from::to", ...],                        // onaylı yeniden adlandırmalar
 *   merges:   ["to", ...],                              // onaylı birleştirmeler (to = hedef)
 *   misfiles: { "itemId::Folder": "remove" | "keep" },  // yanlış dosyalama kararları
 * }
 */
const { normKey } = require('./proposer');

function applyDecisions(plan, decisions = {}) {
  const buckets = decisions.buckets || { high: true, medium: false, low: false };
  const rejectedAdds = new Set(decisions.rejectedAdds || []);
  const acceptedAdds = new Set(decisions.acceptedAdds || []);
  const acceptedRenames = new Set(decisions.renames || []);
  const acceptedMerges = new Set(decisions.merges || []);
  const misfiles = decisions.misfiles || {};

  // Klasör adı dönüşüm haritası (rename + merge). normKey üzerinden uygula.
  const rename = new Map(); // normKey(from) -> to
  for (const r of plan.renames) {
    if (acceptedRenames.has(r.from + '::' + r.to)) rename.set(normKey(r.from), r.to);
  }
  for (const m of plan.merges) {
    if (acceptedMerges.has(m.to)) for (const from of m.from) rename.set(normKey(from), m.to);
  }
  const canon = (f) => rename.get(normKey(f)) || f;

  const result = [];
  let addsApplied = 0, removesApplied = 0;
  for (const it of plan.items) {
    const folders = new Set();
    // Mevcut klasörler (misfile 'remove' hariç), rename/merge uygulanmış
    for (const f of it.current) {
      const key = it.id + '::' + f;
      if (misfiles[key] === 'remove') { removesApplied++; continue; }
      folders.add(canon(f));
    }
    // Onaylı eklemeler
    for (const a of it.adds) {
      const key = it.id + '::' + a.folder;
      const bucketOn = buckets[a.bucket];
      const on = (bucketOn && !rejectedAdds.has(key)) || acceptedAdds.has(key);
      if (on) { folders.add(canon(a.folder)); addsApplied++; }
    }
    result.push({ id: it.id, url: it.url, title: it.title, folders: [...folders] });
  }

  // Son klasör listesi + sayılar
  const folderCounts = new Map();
  for (const b of result) for (const f of b.folders) folderCounts.set(f, (folderCounts.get(f) || 0) + 1);

  return {
    bookmarks: result,
    folders: [...folderCounts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    summary: { addsApplied, removesApplied, folders: folderCounts.size,
      multiFolder: result.filter((b) => b.folders.length > 1).length,
      unfiled: result.filter((b) => b.folders.length === 0).length },
  };
}

module.exports = { applyDecisions };

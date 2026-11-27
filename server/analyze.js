#!/usr/bin/env node
/**
 * analyze.js — CLI. Küçük bir küme üzerinde çalışır, sonuçları önbelleğe yazar
 * ve bir özet + proposal.json üretir.
 *
 * Kullanım örnekleri:
 *   node analyze.js --limit 30
 *   node analyze.js --domain publicagent.com --limit 20
 *   node analyze.js --folder "Public Agent"
 *   node analyze.js --limit 500 --profile "/Users/ben/Library/Application Support/Google/Chrome"
 *
 * --profile ile kullanıcının gerçek Chrome profili kullanılır (yaş kapısı/çerez
 * devralınır; data18 gibi siteler için gerekir). Chrome bu sırada KAPALI olmalı.
 */
const fs = require('fs');
const path = require('path');
const pipeline = require('./lib/pipeline');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return def;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

(async () => {
  const opts = {
    file: arg('file'),
    limit: arg('limit') ? parseInt(arg('limit'), 10) : undefined,
    domain: arg('domain'),
    folder: arg('folder'),
    onlyUnfiled: !!arg('unfiled', false),
    userDataDir: arg('profile'),
    force: !!arg('force', false),
    out: arg('out') || path.join(__dirname, 'proposal.json'),
  };
  if (opts.file === undefined) delete opts.file;

  process.stdout.write('Analiz başlıyor…\n');
  const t0 = Date.now();
  const { total, duplicatesMerged, sampleSize, results } = await pipeline.run({
    ...opts,
    onProgress: (done, n) => process.stdout.write(`\r  ${done}/${n} işlendi…   `),
  });
  process.stdout.write('\n');

  const ok = results.filter((r) => r.analysis.status === 'ok');
  const blocked = results.filter((r) => r.analysis.status === 'blocked');
  const errored = results.filter((r) => r.analysis.status === 'error');
  const withTags = ok.filter((r) => r.analysis.tags.length > 0);

  console.log(`\n=== ÖZET (${((Date.now() - t0) / 1000).toFixed(1)}s) ===`);
  console.log(`Dosyadaki toplam yer imi : ${total} (${duplicatesMerged} yinelenen birleşti)`);
  console.log(`Bu örnekte işlenen       : ${sampleSize}`);
  console.log(`  başarılı (ok)          : ${ok.length}`);
  console.log(`  etiket çıkan           : ${withTags.length}`);
  console.log(`  engellendi (blocked)   : ${blocked.length}`);
  console.log(`  hata                   : ${errored.length}`);

  console.log('\n=== ÖRNEK ÇIKARIMLAR (ilk 20 etiketli) ===');
  for (const r of withTags.slice(0, 20)) {
    const perf = r.analysis.tags.filter((t) => t.type === 'performer').map((t) => t.value);
    const stud = r.analysis.tags.filter((t) => t.type === 'studio').map((t) => t.value);
    const cat = r.analysis.tags.filter((t) => t.type === 'category').map((t) => t.value);
    console.log('• ' + (r.title || r.url).slice(0, 48).padEnd(48) +
      ' [' + (r.analysis.extractor || '-') + ']');
    console.log('    mevcut klasör: ' + (r.folders.join(', ') || '(dosyasız)'));
    console.log('    → oyuncu: ' + (perf.join(', ') || '—') +
      '  | stüdyo: ' + (stud.join(', ') || '—') +
      (cat.length ? '  | kategori: ' + cat.slice(0, 4).join(', ') : ''));
  }

  // proposal.json: ham analiz (öneri motoru increment 2'de bunu kullanacak)
  const proposal = results.map((r) => ({
    url: r.url, title: r.title, currentFolders: r.folders,
    status: r.analysis.status, extractor: r.analysis.extractor, tags: r.analysis.tags,
  }));
  fs.writeFileSync(opts.out, JSON.stringify(proposal, null, 2));
  console.log('\nproposal.json yazıldı: ' + opts.out);
})().catch((e) => { console.error('HATA:', e.message); process.exit(1); });

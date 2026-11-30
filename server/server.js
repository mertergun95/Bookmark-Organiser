/**
 * server.js — Yerel HTTP sunucusu + onay kokpiti.
 * Çalıştır:  node server.js   → http://localhost:8787
 *
 * Uç noktalar:
 *   POST /api/load            gövdede yer imi HTML'i → aktif dosya olarak kaydet
 *   POST /api/analyze/start   {limit,domain,folder,unfiled,profile,force} → arka planda çekim başlat
 *   GET  /api/analyze/status  ilerleme
 *   GET  /api/plan            mevcut analiz + yer imlerinden onay planı üret
 *   POST /api/apply           {decisions} → uygula, dışa aktar dosyalarını yaz, özet döndür
 *   GET  /download/html|json  son dışa aktarımı indir
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const { parseFile, domainOf } = require('./lib/bookmarks');
const { Store } = require('./lib/store');
const pipeline = require('./lib/pipeline');
const { buildPlan } = require('./lib/proposer');
const similar = require('./lib/similar');
const { applyDecisions } = require('./lib/apply');
const exporter = require('./lib/exporter');

const PORT = parseInt(process.env.PORT || '8787', 10);
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const OUT_DIR = path.join(__dirname, 'out');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const store = new Store(config.CACHE_DIR);
let activeFile = fs.existsSync(config.DEFAULT_FILE) ? config.DEFAULT_FILE : null;
let analyzeJob = { running: false, done: 0, total: 0, stats: null, error: null };
let similarCache = null;

function send(res, code, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(data);
}
function readBody(req) {
  return new Promise((resolve) => {
    let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => resolve(d));
  });
}

function loadBookmarks() {
  if (!activeFile) return { bookmarks: [], duplicatesMerged: 0 };
  return parseFile(activeFile);
}

// Analiz kayıtlarını yer imleriyle birleştirip proposer girdisi üretir
function itemsForPlan() {
  const { bookmarks } = loadBookmarks();
  return bookmarks.map((bm) => {
    const rec = store.get(bm.url);
    return {
      id: bm.id, url: bm.url, title: bm.title, currentFolders: bm.folders,
      status: rec ? rec.status : 'unanalyzed',
      extractor: rec ? rec.extractor : null,
      tags: rec ? rec.tags : [],
    };
  });
}

const STATIC = {
  '/': ['web/index.html', 'text/html; charset=utf-8'],
  '/index.html': ['web/index.html', 'text/html; charset=utf-8'],
  '/cockpit.js': ['web/cockpit.js', 'text/javascript; charset=utf-8'],
  '/cockpit.css': ['web/cockpit.css', 'text/css; charset=utf-8'],
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  try {
    if (req.method === 'GET' && p === '/favicon.ico') { res.writeHead(204); return res.end(); }
    // Statik
    if (req.method === 'GET' && STATIC[p]) {
      const [file, type] = STATIC[p];
      return send(res, 200, fs.readFileSync(path.join(__dirname, file)), { 'Content-Type': type });
    }

    // Yer imi dosyasını yükle (gövde: ham HTML)
    if (req.method === 'POST' && p === '/api/load') {
      const body = await readBody(req);
      const dest = path.join(UPLOAD_DIR, 'current.html');
      fs.writeFileSync(dest, body);
      activeFile = dest;
      const { bookmarks, duplicatesMerged } = loadBookmarks();
      const analyzed = bookmarks.filter((b) => store.has(b.url)).length;
      return send(res, 200, { ok: true, total: bookmarks.length, duplicatesMerged, analyzed });
    }

    // Durum / özet
    if (req.method === 'GET' && p === '/api/status') {
      const { bookmarks, duplicatesMerged } = loadBookmarks();
      const analyzed = bookmarks.filter((b) => store.has(b.url)).length;
      const domains = {};
      for (const b of bookmarks) { const d = domainOf(b.url); domains[d] = (domains[d] || 0) + 1; }
      const topDomains = Object.entries(domains).sort((a, b) => b[1] - a[1]).slice(0, 15);
      return send(res, 200, { hasFile: !!activeFile, total: bookmarks.length, duplicatesMerged, analyzed, topDomains, cache: store.stats() });
    }

    // Analiz başlat (arka plan)
    if (req.method === 'POST' && p === '/api/analyze/start') {
      if (analyzeJob.running) return send(res, 409, { error: 'Zaten çalışıyor' });
      const opts = JSON.parse((await readBody(req)) || '{}');
      analyzeJob = { running: true, done: 0, total: 0, stats: null, error: null };
      (async () => {
        try {
          const r = await pipeline.run({
            file: activeFile, limit: opts.limit, domain: opts.domain, folder: opts.folder,
            onlyUnfiled: opts.unfiled, userDataDir: opts.profile, force: opts.force,
            onProgress: (done, total) => { analyzeJob.done = done; analyzeJob.total = total; },
          });
          analyzeJob.stats = { sampleSize: r.sampleSize, cache: store.stats() };
        } catch (e) { analyzeJob.error = e.message; }
        finally { analyzeJob.running = false; }
      })();
      return send(res, 202, { started: true });
    }

    if (req.method === 'GET' && p === '/api/analyze/status') {
      return send(res, 200, analyzeJob);
    }

    // Benzer yer imleri (yerel, ağırlıklı etiket örtüşmesi)
    if (req.method === 'GET' && p === '/api/similar') {
      const id = url.searchParams.get('id');
      const items = itemsForPlan();
      // İndeksi analiz sayısına göre önbelleğe al
      const sig = items.filter((it) => it.tags && it.tags.length).length + ':' + items.length;
      if (!similarCache || similarCache.sig !== sig) {
        similarCache = { sig, items, index: similar.buildIndex(items) };
      }
      const targetIndex = similarCache.items.findIndex((it) => it.id === id);
      if (targetIndex < 0) return send(res, 404, { error: 'yer imi bulunamadı' });
      const target = similarCache.items[targetIndex];
      const ranked = similar.findSimilar(targetIndex, similarCache.items, similarCache.index, { limit: 25 });
      return send(res, 200, {
        target: { id: target.id, title: target.title, url: target.url, tags: target.tags },
        results: ranked.map((r) => {
          const it = similarCache.items[r.index];
          return { id: it.id, title: it.title, url: it.url, folders: it.currentFolders,
            score: r.score, normScore: r.normScore, shared: r.shared };
        }),
      });
    }

    // Plan üret
    if (req.method === 'GET' && p === '/api/plan') {
      const axes = (url.searchParams.get('axes') || 'performer,studio,category').split(',');
      const plan = buildPlan(itemsForPlan(), { axes });
      return send(res, 200, plan);
    }

    // Uygula + dışa aktar
    if (req.method === 'POST' && p === '/api/apply') {
      const { decisions, axes } = JSON.parse((await readBody(req)) || '{}');
      const plan = buildPlan(itemsForPlan(), { axes: axes || ['performer', 'studio', 'category'] });
      const applied = applyDecisions(plan, decisions || {});
      fs.writeFileSync(path.join(OUT_DIR, 'organized.html'), exporter.toNetscapeHTML(applied.bookmarks));
      fs.writeFileSync(path.join(OUT_DIR, 'organized.json'), exporter.toJSON(applied.bookmarks));
      return send(res, 200, { summary: applied.summary, folders: applied.folders.slice(0, 50) });
    }

    if (req.method === 'GET' && p === '/download/html') {
      return send(res, 200, fs.readFileSync(path.join(OUT_DIR, 'organized.html')),
        { 'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': 'attachment; filename="duzenlenmis-yer-imleri.html"' });
    }
    if (req.method === 'GET' && p === '/download/json') {
      return send(res, 200, fs.readFileSync(path.join(OUT_DIR, 'organized.json')),
        { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="duzenlenmis-yer-imleri.json"' });
    }

    send(res, 404, { error: 'bulunamadı: ' + p });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`\n  Bookmark Organiser kokpiti çalışıyor:  http://localhost:${PORT}\n`);
  console.log(`  Aktif dosya: ${activeFile || '(yok — panelden yükleyin)'}\n`);
});

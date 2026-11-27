/**
 * store.js — Diske yazan önbellek/durum katmanı.
 * Her URL için analiz sonucu (durum, çıkarılan veri, etiketler) tek bir JSON
 * dosyasında saklanır. Böylece işlem DURAKLATILIP SÜRDÜRÜLEBİLİR (resumable):
 * önceden çözülmüş bir link tekrar çekilmez. 30 bin link için şart.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
  }
  _key(url) {
    return crypto.createHash('sha1').update(url).digest('hex');
  }
  _file(url) {
    return path.join(this.dir, this._key(url) + '.json');
  }
  has(url) {
    return fs.existsSync(this._file(url));
  }
  get(url) {
    try { return JSON.parse(fs.readFileSync(this._file(url), 'utf8')); }
    catch (e) { return null; }
  }
  set(url, record) {
    fs.writeFileSync(this._file(url), JSON.stringify(record));
  }
  /** Önbellekteki tüm kayıtları döndürür (toplu işlemler/öneri üretimi için). */
  all() {
    const out = [];
    for (const f of fs.readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      try { out.push(JSON.parse(fs.readFileSync(path.join(this.dir, f), 'utf8'))); }
      catch (e) { /* bozuk kaydı atla */ }
    }
    return out;
  }
  stats() {
    const all = this.all();
    return {
      cached: all.length,
      ok: all.filter((r) => r.status === 'ok').length,
      blocked: all.filter((r) => r.status === 'blocked').length,
      error: all.filter((r) => r.status === 'error').length,
    };
  }
}

module.exports = { Store };

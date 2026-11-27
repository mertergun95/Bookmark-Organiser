/**
 * fetcher.js — Playwright (headless Chromium) ile sayfa çeker.
 *
 * Neden headless tarayıcı? Çünkü:
 *   - Birçok site JS ile render edilir (ham fetch boş gelir).
 *   - Bazı siteler yaş kapısı/anti-bot uygular; gerçek tarayıcı daha çok geçer.
 *
 * Önemli: Kullanıcının GERÇEK Chrome profilini kullanma seçeneği (userDataDir).
 * Böylece data18 gibi IP/yaş-kapısı ile engelleyen siteler, kullanıcının zaten
 * yaşı onaylamış/giriş yapmış oturum çerezleriyle açılır.
 *
 * Eşzamanlılık havuzu, yeniden deneme, nezaket gecikmesi ve disk önbelleği içerir.
 */
const config = require('../config');

class Fetcher {
  constructor(opts = {}) {
    this.opts = opts;
    this.pw = config.loadPlaywright();
    this.browser = null;
    this.context = null;
    this._lastHitByHost = new Map();
  }

  async launch() {
    const exec = config.chromiumExecutable();
    const launchOpts = { headless: this.opts.headless !== false, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] };
    if (exec) launchOpts.executablePath = exec;

    if (this.opts.userDataDir) {
      // Kullanıcının gerçek profili: kalıcı bağlam (çerezler/oturumlar devralınır)
      this.context = await this.pw.chromium.launchPersistentContext(this.opts.userDataDir, {
        ...launchOpts, userAgent: config.USER_AGENT, viewport: { width: 1280, height: 900 },
      });
      this.browser = this.context.browser();
    } else {
      this.browser = await this.pw.chromium.launch(launchOpts);
      this.context = await this.browser.newContext({
        userAgent: config.USER_AGENT, viewport: { width: 1280, height: 900 },
      });
    }
    // Ağırlıklı medya/yazı tiplerini engelleyerek hızlandır (sadece HTML/DOM lazım)
    await this.context.route('**/*', (route) => {
      const t = route.request().resourceType();
      if (t === 'image' || t === 'media' || t === 'font') return route.abort();
      return route.continue();
    });
  }

  async _politeWait(host) {
    const last = this._lastHitByHost.get(host) || 0;
    const wait = config.POLITE_DELAY_MS - (Date.now() - last);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this._lastHitByHost.set(host, Date.now());
  }

  /**
   * Tek bir URL'i çeker. Sonuç: { status: 'ok'|'blocked'|'error', httpStatus, finalUrl, html, error }
   * status 'blocked' = 401/403/429 veya yaş-kapısı tespit edildi.
   */
  async fetchOne(url, { prepare } = {}) {
    let host = '';
    try { host = new URL(url).hostname; } catch (e) {}
    await this._politeWait(host);

    const page = await this.context.newPage();
    try {
      if (prepare) await prepare(page, url); // siteye özel hazırlık (yaş çerezi vb.)
      // networkidle ile gez: SPA'ların başlık/oyuncu bilgisini yüklemesini bekler.
      // Hiç sakinleşmeyen sitelerde zaman aşımını yutup eldeki DOM ile devam et.
      let resp = null;
      try {
        resp = await page.goto(url, { waitUntil: 'networkidle', timeout: config.NAV_TIMEOUT });
      } catch (navErr) {
        resp = page.mainFrame() ? await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 8000 }).catch(() => null) : null;
      }
      const httpStatus = resp ? resp.status() : 0;
      await page.waitForTimeout(config.SETTLE_MS).catch(() => {});
      const html = await page.content();
      const finalUrl = page.url();

      let status = 'ok';
      if ([401, 403, 429].includes(httpStatus)) status = 'blocked';
      if (/ADULTS ONLY|age.?verification|verify your age|cloudflare/i.test(html) && html.length < 8000) status = 'blocked';

      return { status, httpStatus, finalUrl, html };
    } catch (e) {
      return { status: 'error', httpStatus: 0, finalUrl: url, html: '', error: e.message };
    } finally {
      await page.close().catch(() => {});
    }
  }

  async close() {
    if (this.context) await this.context.close().catch(() => {});
    if (this.browser) await this.browser.close().catch(() => {});
  }
}

/** Basit eşzamanlılık havuzu: items üzerinde worker(item) çalıştırır. */
async function pool(items, concurrency, worker, onProgress) {
  let i = 0, done = 0;
  const results = new Array(items.length);
  async function run() {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await worker(items[idx], idx);
      done++;
      if (onProgress) onProgress(done, items.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results;
}

module.exports = { Fetcher, pool };

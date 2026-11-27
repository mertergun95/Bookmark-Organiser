/**
 * config.js — Ortam ve çalışma ayarları.
 * Playwright'ı hem normal kurulumda (kullanıcı makinesi) hem de bu geliştirme
 * ortamındaki sistem kurulumunda bulacak şekilde çözer.
 */
const fs = require('fs');
const path = require('path');

function loadPlaywright() {
  const candidates = ['playwright', '/opt/node22/lib/node_modules/playwright'];
  for (const c of candidates) {
    try { return require(c); } catch (e) { /* dene */ }
  }
  throw new Error(
    'Playwright bulunamadı. Kurmak için: `npm i playwright && npx playwright install chromium`'
  );
}

// Sistemde özel bir Chromium yolu varsa kullan (bu geliştirme ortamı), yoksa
// Playwright kendi indirdiği tarayıcıyı kullansın (kullanıcı makinesi).
function chromiumExecutable() {
  if (process.env.PW_CHROMIUM && fs.existsSync(process.env.PW_CHROMIUM)) return process.env.PW_CHROMIUM;
  const sys = '/opt/pw-browsers/chromium';
  if (fs.existsSync(sys)) return sys;
  return undefined; // Playwright varsayılanı
}

module.exports = {
  loadPlaywright,
  chromiumExecutable,
  CACHE_DIR: process.env.CACHE_DIR || path.join(__dirname, 'cache'),
  // Varsayılan yer imi dosyası (geçersiz kılmak için --file)
  DEFAULT_FILE: process.env.BOOKMARKS_FILE ||
    path.join(process.env.HOME || '', '.claude/uploads/bd4aa9ab-34ed-5385-9ad1-899462c6e8ea/982d53b9-yer_is_aretleri_13.07.2026.html'),
  CONCURRENCY: parseInt(process.env.CONCURRENCY || '4', 10),
  NAV_TIMEOUT: parseInt(process.env.NAV_TIMEOUT || '30000', 10),
  POLITE_DELAY_MS: parseInt(process.env.POLITE_DELAY_MS || '400', 10),
  SETTLE_MS: parseInt(process.env.SETTLE_MS || '1200', 10),
  USER_AGENT: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

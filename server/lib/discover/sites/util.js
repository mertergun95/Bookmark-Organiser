/**
 * sites/util.js — Site adaptörleri için HTML getirici.
 * Önce düz fetch dener (hızlı). Engel (403/Cloudflare/captcha) görür veya içerik
 * boşsa ve bir Playwright fetcher verilmişse ona düşer — böylece Cloudflare ile
 * korunan siteler (iafd, freeones, data18...) kullanıcının gerçek profiliyle açılır.
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

async function getHtml(url, { fetcher } = {}) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html' }, redirect: 'follow' });
    const html = await r.text();
    const challenge = /just a moment|cf-browser-verification|captcha|enable javascript/i.test(html) && html.length < 8000;
    const blocked = [401, 403, 429].includes(r.status) || challenge;
    if (!blocked && html.length > 500) return html;
  } catch (e) { /* fetcher'a düş */ }
  if (fetcher) {
    try { const res = await fetcher.fetchOne(url); if (res.status === 'ok' && res.html) return res.html; }
    catch (e) { /* boş dön */ }
  }
  return '';
}

module.exports = { getHtml, UA };

/**
 * yandex.js — Yandex metin araması. Yetişkin kapsaması geniştir, AMA veri-merkezi
 * IP'lerinde sık sık captcha çıkarır. Bu yüzden Playwright fetcher ile (kullanıcının
 * gerçek profili/IP'si varsa daha iyi) çağrılır; captcha görülürse boş döner.
 */
const { parse } = require('node-html-parser');

function parseResults(html) {
  const root = parse(html);
  const out = [];
  // Yandex sonuç başlıkları farklı sınıflar kullanabilir; genel bir yaklaşım:
  for (const a of root.querySelectorAll('a')) {
    const href = a.getAttribute('href') || '';
    if (!/^https?:\/\//.test(href)) continue;
    if (/yandex\.|yastatic|captcha/i.test(href)) continue;
    const title = a.text.trim();
    if (title && title.length > 8 && href.includes('.')) out.push({ url: href, title, source: 'yandex' });
  }
  // Tekille
  const seen = new Set();
  return out.filter((r) => (seen.has(r.url) ? false : seen.add(r.url)));
}

/**
 * @param {object} deps { fetcher } — Playwright Fetcher (varsa gerçek profil)
 * @returns {Promise<{results, blocked}>}
 */
async function search(query, { fetcher } = {}) {
  const url = 'https://yandex.com/search/?text=' + encodeURIComponent(query);
  if (!fetcher) return { results: [], blocked: true };
  const res = await fetcher.fetchOne(url);
  if (res.status !== 'ok' || /captcha|smartcaptcha|are you a robot|robot olup/i.test(res.html)) {
    return { results: [], blocked: true };
  }
  return { results: parseResults(res.html).slice(0, 20), blocked: false };
}

/**
 * Tersine görsel arama: bir sahne küçük resminden görsel-benzer sayfalar.
 * rpt=imageview&url=<resim> → "bu görselin bulunduğu siteler". JS ağırlıklı ve
 * captcha'ya meyilli; fetcher (gerçek profil) ile çağrılır.
 * @returns {Promise<{results, blocked}>}
 */
async function reverseImage(imageUrl, { fetcher } = {}) {
  if (!fetcher || !imageUrl) return { results: [], blocked: !fetcher };
  const url = 'https://yandex.com/images/search?rpt=imageview&cbir_page=sites&url=' + encodeURIComponent(imageUrl);
  const res = await fetcher.fetchOne(url);
  if (res.status !== 'ok' || /captcha|smartcaptcha|are you a robot|robot olup/i.test(res.html)) {
    return { results: [], blocked: true };
  }
  const root = parse(res.html);
  const out = [];
  for (const a of root.querySelectorAll('a')) {
    const href = a.getAttribute('href') || '';
    if (!/^https?:\/\//.test(href)) continue;
    if (/yandex\.|yastatic|captcha/i.test(href)) continue;
    out.push({ url: href, title: (a.text || '').trim().slice(0, 80), source: 'yandex-img' });
  }
  const seen = new Set();
  return { results: out.filter((r) => (seen.has(r.url) ? false : seen.add(r.url))).slice(0, 30), blocked: false };
}

module.exports = { search, reverseImage, name: 'Yandex' };

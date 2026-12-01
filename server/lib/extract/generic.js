/**
 * generic.js — Bilinmeyen siteler için genel içerik çıkarıcı.
 * og: etiketleri, JSON-LD (VideoObject/Movie), meta keywords ve sayfadaki
 * "oyuncu/etiket" bağlantılarını sezgisel olarak toplar.
 *
 * Çıktı sözleşmesi (tüm çıkarıcılar aynı şekli döndürür):
 *   { performers: string[], studio: string|null, site: string|null,
 *     categories: string[], title: string|null, description: string|null }
 */
const { parse } = require('node-html-parser');

function attr(root, selector, name) {
  const el = root.querySelector(selector);
  return el ? (el.getAttribute(name) || '').trim() : null;
}

function metaContent(root, keys) {
  for (const k of keys) {
    const el = root.querySelector(`meta[property="${k}"]`) || root.querySelector(`meta[name="${k}"]`);
    if (el && el.getAttribute('content')) return el.getAttribute('content').trim();
  }
  return null;
}

// Bağlantı yolundan "bu bir oyuncu/isim bağlantısı mı" sezgisi
const PERFORMER_HREF = /\/(models?|modelprofile|pornstars?|performers?|actors?|girls?|stars?|name)[\w-]*\//i;
const CATEGORY_HREF = /\/(tag|tags|categor|categories|genre|genres|niche)\//i;

function harvestLinks(root, re, limit = 12) {
  const out = [];
  for (const a of root.querySelectorAll('a')) {
    const href = a.getAttribute('href') || '';
    if (!re.test(href)) continue;
    const t = a.text.trim();
    if (t && t.length >= 2 && t.length <= 40) out.push(t);
  }
  return [...new Set(out)].slice(0, limit);
}

function fromJsonLd(root) {
  const res = { performers: [], studio: null, categories: [], title: null, description: null };
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    let data;
    try { data = JSON.parse(s.text); } catch (e) { continue; }
    const items = Array.isArray(data) ? data : (data['@graph'] || [data]);
    for (const it of items) {
      if (!it || typeof it !== 'object') continue;
      const type = String(it['@type'] || '').toLowerCase();
      if (/video|movie|creativework|episode/.test(type)) {
        if (it.name && !res.title) res.title = String(it.name).trim();
        if (it.description && !res.description) res.description = String(it.description).trim();
        const actors = [].concat(it.actor || it.actors || []).map((a) => (a && a.name) ? a.name : a).filter((x) => typeof x === 'string');
        res.performers.push(...actors);
        const pc = it.productionCompany || it.publisher || it.creator;
        if (pc && (pc.name || typeof pc === 'string')) res.studio = res.studio || (pc.name || pc);
        const genre = [].concat(it.genre || []).filter((x) => typeof x === 'string');
        const kw = typeof it.keywords === 'string' ? it.keywords.split(',') : [].concat(it.keywords || []);
        res.categories.push(...genre, ...kw.map((k) => String(k).trim()));
      }
    }
  }
  res.performers = [...new Set(res.performers.map((p) => p.trim()).filter(Boolean))];
  res.categories = [...new Set(res.categories.map((c) => c.trim()).filter(Boolean))];
  return res;
}

function extract(html, url) {
  const root = parse(html, { blockTextElements: { script: true, style: false } });

  const ld = fromJsonLd(root);
  const title = ld.title || metaContent(root, ['og:title', 'twitter:title']) ||
    (root.querySelector('title') ? root.querySelector('title').text.trim() : null);
  const description = ld.description || metaContent(root, ['og:description', 'twitter:description', 'description']);
  const site = metaContent(root, ['og:site_name']) || (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return null; } })();

  const kwMeta = metaContent(root, ['keywords']);
  const kwList = kwMeta ? kwMeta.split(',').map((s) => s.trim()).filter(Boolean) : [];

  const performers = [...new Set([...ld.performers, ...harvestLinks(root, PERFORMER_HREF)])];
  const performerSource = ld.performers.length ? 'jsonld' : (performers.length ? 'dom' : null);
  const categories = [...new Set([...ld.categories, ...harvestLinks(root, CATEGORY_HREF), ...kwList])].slice(0, 15);

  return {
    performers,
    performerSource,
    studio: ld.studio || null,
    site,
    categories,
    title: title || null,
    description: description || null,
    image: metaContent(root, ['og:image', 'twitter:image']) || null,
  };
}

module.exports = { extract, harvestLinks, metaContent, fromJsonLd, PERFORMER_HREF, CATEGORY_HREF };

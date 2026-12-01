/**
 * extract/index.js — Hostname'e göre uygun çıkarıcıyı seçer.
 * Yeni site eklemek: bir çıkarıcı dosyası yazıp aşağıdaki haritaya ekle.
 */
const generic = require('./generic');

const SITE_EXTRACTORS = {
  'data18.com': require('./data18'),
  'publicagent.com': require('./publicagent'),
  'scenedex.org': require('./scenedex'),
  'javdatabase.com': require('./javdatabase'),
  // İleride: pornhub, xvideos, xhamster, blacked, tushy, vixen, teamskeet...
};

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); }
  catch (e) { return ''; }
}

function extractorFor(url) {
  const host = hostOf(url);
  for (const key of Object.keys(SITE_EXTRACTORS)) {
    if (host === key || host.endsWith('.' + key)) return { name: key, mod: SITE_EXTRACTORS[key] };
  }
  return { name: 'generic', mod: generic };
}

/** @returns {{extractor, data}} */
function extract(html, url) {
  const { name, mod } = extractorFor(url);
  let data;
  try { data = mod.extract(html, url); }
  catch (e) { data = generic.extract(html, url); }
  return { extractor: name, data };
}

module.exports = { extract, extractorFor, SITE_EXTRACTORS };

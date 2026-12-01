/**
 * allowlist.js — Keşif sonuçlarını süzmek için bilinen yetişkin içerik domainleri.
 * Arama motoru sonuçlarından yalnızca bunlar tutulur (forum/sosyal/çöp elenir).
 * Liste serbestçe genişletilebilir.
 */
const ADULT_DOMAINS = new Set([
  'data18.com', 'pornhub.com', 'pornhub.org', 'xvideos.com', 'xnxx.com', 'xhamster.com',
  'xhamster.desi', 'redtube.com', 'youporn.com', 'spankbang.com', 'eporner.com',
  'porntrex.com', 'tnaflix.com', 'erome.com', 'faphouse.com', 'brazzers.com',
  'naughtyamerica.com', 'blacked.com', 'blackedraw.com', 'tushy.com', 'vixen.com',
  'private.com', 'teamskeet.com', 'mylf.com', 'puretaboo.com', 'fakehub.com',
  'publicagent.com', 'letsdoeit.com', 'porn-xp.com', 'porneec.com', 'fpo.xxx',
  'noodlemagazine.com', 'thotflix.com', 'influencersgonewild.com', 'internetchicks.com',
  'erothots1.com', 'watchporn.to', 'hdporn92.com', 'swingerpornfun.com', 'trendyporn.com',
  'pimpbunny.com', 'vip4k.com', 'hqporner.com', 'porntn.com', 'fuqer.com', 'pornzog.com',
  'cuckhunter.com', 'bbcsurprise.com', 'dogfartnetwork.com', 'adulttime.com', 'bangbros.com',
  'scenedex.org', 'digitalplayground.com', 'realitykings.com', 'babes.com', 'twistys.com',
  'javdatabase.com', 'iafd.com', 'freeones.com', 'indexxx.com', 'stashdb.org', 'thenude.com',
  'javlibrary.com', 'r18.dev', 'missav.com', 'javguru.com',
]);

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); }
  catch (e) { return ''; }
}
function isAllowed(url) {
  const h = hostOf(url);
  if (!h) return false;
  for (const d of ADULT_DOMAINS) if (h === d || h.endsWith('.' + d)) return true;
  return false;
}

module.exports = { ADULT_DOMAINS, isAllowed, hostOf };

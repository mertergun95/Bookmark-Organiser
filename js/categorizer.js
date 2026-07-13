/**
 * categorizer.js
 * İki sınıflandırma motoru:
 *
 *   A) ÖĞRENEN MOTOR (öncelikli) — Dosyada zaten klasörlenmiş yer imleri varsa:
 *      - Kullanıcının mevcut klasörlerini KORUR (emek verilmiş yapı bozulmaz).
 *      - Bu klasörlerden bir model öğrenir (domain -> klasör, başlık kelimesi -> klasör).
 *      - Dosyalanmamış (kök) yer imlerini bu modele göre uygun klasörlere yerleştirir.
 *
 *   B) KURAL MOTORU (yedek) — Düz/klasörsüz bir dışa aktarma için:
 *      - Domain, URL yolu ve başlık anahtar kelimeleriyle konu bazlı sınıflandırır.
 *
 * Her iki motorda da bir yer imi birden fazla klasöre ait olabilir (çoklu üyelik).
 */

/* ============================================================
 *  Ortak yardımcılar
 * ============================================================ */

/**
 * İsim normalizasyonu — Türkçe İ/ı/ş/ğ/ç/ö/ü ve aksan sorunlarına dayanıklı.
 * JS'te "İ".toLowerCase() birleşik noktalı bir karakter (i̇) üretir; bu da
 * "Diğer Yer İmleri" gibi isimlerin eşleşmemesine yol açar. NFKD ile ayrıştırıp
 * birleşik işaretleri ve Türkçe'ye özgü harfleri ASCII karşılığına indiriyoruz.
 */
function normalizeName(s) {
  return (s || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // birleşik aksan/nokta işaretlerini kaldır
    .replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ç/g, 'c')
    .replace(/ö/g, 'o').replace(/ü/g, 'u')
    .trim();
}

// Tarayıcıların otomatik oluşturduğu üst kapsayıcılar — gerçek klasör değildir.
// (normalize edilmiş ASCII biçimleriyle saklanır)
const BAR_NAMES = new Set([
  'diger yer imleri', 'other bookmarks',
  'siralanmamis yer imleri', 'unsorted bookmarks',
  'yer imleri cubugu', 'bookmarks bar', 'bookmarks toolbar',
  'favorites bar', 'bookmarks menu', 'yer imleri menusu', 'speed dials',
  'mobile bookmarks', 'imported', 'ice aktarilan', 'unsynchronized pinboard',
]);

const UNCATEGORIZED = { id: '__uncategorized__', name: 'Sınıflandırılmamış', icon: '📥' };

function extractDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch (e) {
    return '';
  }
}

function extractPath(url) {
  try {
    const u = new URL(url);
    return (u.pathname + ' ' + u.search).toLowerCase();
  } catch (e) {
    return '';
  }
}

/**
 * Bir klasör yolundan (bar isimleri ayıklanmış) yaprak/gerçek klasör adını verir.
 * "Diğer Yer İmleri / Oyuncular / Alexis Fawx" -> "Alexis Fawx"
 * Sadece bar ismi içeriyorsa -> '' (dosyalanmamış).
 */
function leafFolder(pathString) {
  if (!pathString) return '';
  const parts = pathString
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && !BAR_NAMES.has(normalizeName(s)));
  return parts.length ? parts[parts.length - 1] : '';
}

/** Bir yer iminin ait olduğu tüm gerçek klasörleri (çoklu) döndürür. */
function bookmarkFolders(bm) {
  const paths = bm.originalFolders && bm.originalFolders.length
    ? bm.originalFolders
    : (bm.originalFolder ? [bm.originalFolder] : []);
  const set = new Set();
  for (const p of paths) {
    const leaf = leafFolder(p);
    if (leaf) set.add(leaf);
  }
  return Array.from(set);
}

// Tokenizasyon: harf/rakam dışını böler, çok kısa/çok genel kelimeleri atar.
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'her', 'his', 'you', 'your', 'porn', 'scene',
  'scenes', 'video', 'videos', 'watch', 'free', 'featuring', 'feat', 'only',
  'from', 'data18', 'com', 'www', 'net', 'org', 'xxx', 'hd', 'full', 'new',
  'best', 'top', 'rated', 'part', 'vol', 'http', 'https', 'html', 'php',
  'index', 'page', 've', 'ile', 'bir', 'the', 'girl', 'girls', 'wife',
]);

function tokenize(text) {
  const out = [];
  const raw = (text || '').toLowerCase().split(/[^\p{L}\p{N}]+/u);
  for (const t of raw) {
    if (t.length < 3) continue;
    if (STOPWORDS.has(t)) continue;
    if (/^\d+$/.test(t)) continue; // saf sayı (scene id vs.)
    out.push(t);
  }
  return out;
}

/* ============================================================
 *  A) ÖĞRENEN MOTOR
 * ============================================================ */

/**
 * Klasörlenmiş yer imlerinden bir çıkarım modeli eğitir.
 */
function trainModel(filedBookmarks) {
  const domainToFolders = new Map(); // domain -> Map(folder->count)
  const domainTotals = new Map();    // domain -> toplam
  const tokenToFolders = new Map();  // token -> Map(folder->count)
  const tokenTotals = new Map();     // token -> toplam
  const folderCounts = new Map();    // folder -> yer imi sayısı

  const bump = (map, key, folder) => {
    let inner = map.get(key);
    if (!inner) { inner = new Map(); map.set(key, inner); }
    inner.set(folder, (inner.get(folder) || 0) + 1);
  };

  for (const bm of filedBookmarks) {
    const folders = bookmarkFolders(bm);
    if (!folders.length) continue;
    const domain = extractDomain(bm.url);
    const tokens = new Set(tokenize((bm.title || '') + ' ' + extractPath(bm.url)));

    for (const folder of folders) {
      folderCounts.set(folder, (folderCounts.get(folder) || 0) + 1);

      if (domain) {
        bump(domainToFolders, domain, folder);
        domainTotals.set(domain, (domainTotals.get(domain) || 0) + 1);
      }
      for (const tok of tokens) {
        bump(tokenToFolders, tok, folder);
        tokenTotals.set(tok, (tokenTotals.get(tok) || 0) + 1);
      }
    }

    // Klasör adının kendisi güçlü bir kelime sinyalidir (ör. oyuncu adı).
    for (const folder of folders) {
      for (const tok of tokenize(folder)) {
        bump(tokenToFolders, tok, folder);
        tokenTotals.set(tok, (tokenTotals.get(tok) || 0) + 3); // adı ekstra ağırlıklı
      }
    }
  }

  return {
    domainToFolders, domainTotals, tokenToFolders, tokenTotals,
    folderCounts, filedCount: filedBookmarks.length,
  };
}

/**
 * Dosyalanmamış bir yer imi için en olası klasörleri (skorlarıyla) tahmin eder.
 */
function predictFolders(bm, model, opts = {}) {
  const minScore = opts.minScore ?? 2.0;
  const maxCategories = opts.maxCategories ?? 2;

  const domain = extractDomain(bm.url);
  const hay = ((bm.title || '') + ' ' + extractPath(bm.url)).toLowerCase();
  const scores = new Map();
  const add = (folder, s) => scores.set(folder, (scores.get(folder) || 0) + s);

  // 1) Domain sinyali — YALNIZCA domain tek bir klasöre yeterince özgüyse.
  //    Aggregatör siteler (porneec, fpo…) yüzlerce klasöre dağıldığından
  //    saflıkları düşük olur ve gürültü yapmaları engellenir.
  const dmap = model.domainToFolders.get(domain);
  if (dmap) {
    const tot = model.domainTotals.get(domain) || 1;
    for (const [folder, c] of dmap) {
      const purity = c / tot;
      if (purity >= 0.2) add(folder, 5 * purity); // maks ~5, site-özel klasörler
    }
  }

  // 2) Başlık/URL kelimeleri — öğrenilen kelime→klasör ilişkisi (asıl sinyal).
  for (const tok of new Set(tokenize(hay))) {
    const tmap = model.tokenToFolders.get(tok);
    if (!tmap) continue;
    const tot = model.tokenTotals.get(tok) || 1;
    if (tot > model.filedCount * 0.15) continue; // çok yaygın kelimeyi atla
    for (const [folder, c] of tmap) add(folder, 2.5 * (c / tot));
  }

  // 3) Klasör adının tamamı başlıkta geçiyorsa çok güçlü bonus.
  //    (ör. "River Lynn", "Public Agent" — oyuncu/seri adı doğrudan başlıkta)
  const hayNorm = normalizeName(hay);
  for (const folder of scores.keys()) {
    const fn = normalizeName(folder);
    if (fn.length >= 4 && (fn.includes(' ') || fn.length >= 6) && hayNorm.includes(fn)) {
      add(folder, 10);
    }
  }

  const ranked = Array.from(scores.entries())
    .map(([folder, score]) => ({ folder, score }))
    .filter((x) => x.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxCategories);

  // En iyi aday çok baskınsa (net kazanan), zayıf ikinciyi ele — çöp eş-atamayı önle.
  if (ranked.length === 2 && ranked[1].score < ranked[0].score * 0.5) ranked.pop();

  return ranked;
}

/* ============================================================
 *  B) KURAL MOTORU (yedek) — konu bazlı
 * ============================================================ */

const CATEGORY_RULES = [
  {
    id: 'adult', name: 'Yetişkin (18+)', icon: '🔞',
    domains: [
      'data18.com', 'pornhub.com', 'pornhub.org', 'xvideos.com', 'xhamster.com',
      'xhamster.desi', 'xnxx.com', 'redtube.com', 'youporn.com', 'spankbang.com',
      'eporner.com', 'porntrex.com', 'tnaflix.com', 'erome.com', 'faphouse.com',
      'brazzers.com', 'naughtyamerica.com', 'blacked.com', 'blackedraw.com',
      'tushy.com', 'vixen.com', 'private.com', 'teamskeet.com', 'mylf.com',
      'puretaboo.com', 'fakehub.com', 'publicagent.com', 'letsdoeit.com',
      'porn-xp.com', 'porneec.com', 'fpo.xxx', 'noodlemagazine.com', 'thotflix.com',
      'influencersgonewild.com', 'internetchicks.com', 'erothots1.com', 'onlyfans.com',
    ],
    keywords: ['porn', 'xxx', 'nude', 'nsfw', 'ifşa', 'ifsa', 'onlyfans', 'escort'],
    pathHints: ['/scenes/', '/scene/', '/porn/'],
  },
  {
    id: 'development', name: 'Yazılım & Geliştirme', icon: '💻',
    domains: ['github.com', 'gitlab.com', 'stackoverflow.com', 'npmjs.com', 'pypi.org',
      'developer.mozilla.org', 'codepen.io', 'dev.to', 'vercel.com', 'python.org',
      'nodejs.org', 'readthedocs.io', 'raw.githubusercontent.com'],
    keywords: ['github', 'api', 'sdk', 'javascript', 'python', 'typescript', 'react',
      'programming', 'developer', 'framework', 'yazılım', 'kodlama'],
    pathHints: ['/repos/', '/pull/', '/issues/', '/blob/', '/docs/'],
  },
  {
    id: 'video', name: 'Video & Eğlence', icon: '🎬',
    domains: ['youtube.com', 'youtu.be', 'vimeo.com', 'netflix.com', 'twitch.tv',
      'dailymotion.com', 'blutv.com', 'exxen.com'],
    keywords: ['youtube', 'video', 'film', 'movie', 'dizi', 'trailer', 'izle', 'stream'],
    pathHints: ['/watch', '/embed/', '/video/'],
  },
  {
    id: 'social', name: 'Sosyal Medya', icon: '💬',
    domains: ['facebook.com', 'twitter.com', 'x.com', 'instagram.com', 'linkedin.com',
      'reddit.com', 'tiktok.com', 'pinterest.com', 'discord.com', 't.me', 'quora.com',
      'eksisozluk.com'],
    keywords: ['facebook', 'instagram', 'reddit', 'tiktok', 'sosyal', 'social', 'discord'],
    pathHints: ['/r/', '/u/', '/profile/'],
  },
  {
    id: 'news', name: 'Haber & Güncel', icon: '📰',
    domains: ['bbc.com', 'cnn.com', 'nytimes.com', 'reuters.com', 'medium.com',
      'hurriyet.com.tr', 'sozcu.com.tr', 'ntv.com.tr', 'cnnturk.com', 'trthaber.com',
      'techcrunch.com', 'theverge.com', 'wired.com'],
    keywords: ['haber', 'news', 'gündem', 'makale', 'blog', 'gazete'],
    pathHints: ['/news/', '/haber/', '/article/'],
  },
  {
    id: 'shopping', name: 'Alışveriş', icon: '🛒',
    domains: ['amazon.com', 'amazon.com.tr', 'trendyol.com', 'hepsiburada.com', 'n11.com',
      'sahibinden.com', 'aliexpress.com', 'ebay.com', 'teknosa.com', 'vatanbilgisayar.com',
      'ciceksepeti.com'],
    keywords: ['shop', 'store', 'satın al', 'alışveriş', 'sepet', 'ürün', 'fiyat', 'indirim'],
    pathHints: ['/product/', '/dp/', '/urun/', '/p-'],
  },
  {
    id: 'education', name: 'Eğitim & Öğrenme', icon: '🎓',
    domains: ['coursera.org', 'udemy.com', 'khanacademy.org', 'wikipedia.org', 'w3schools.com',
      'freecodecamp.org', 'geeksforgeeks.org', 'edx.org', 'arxiv.org'],
    keywords: ['course', 'kurs', 'tutorial', 'öğren', 'learn', 'eğitim', 'ders', 'wikipedia'],
    pathHints: ['/course/', '/wiki/', '/learn/'],
  },
  {
    id: 'ai', name: 'Yapay Zeka', icon: '🤖',
    domains: ['openai.com', 'chatgpt.com', 'claude.ai', 'anthropic.com', 'gemini.google.com',
      'huggingface.co', 'midjourney.com', 'perplexity.ai', 'kaggle.com'],
    keywords: ['yapay zeka', 'chatgpt', 'claude', 'gemini', 'llm', 'machine learning', 'prompt'],
    pathHints: ['/models/', '/chat/'],
  },
  {
    id: 'music', name: 'Müzik & Podcast', icon: '🎵',
    domains: ['spotify.com', 'soundcloud.com', 'music.apple.com', 'music.youtube.com', 'genius.com'],
    keywords: ['music', 'müzik', 'şarkı', 'album', 'playlist', 'podcast', 'spotify'],
    pathHints: ['/track/', '/album/', '/playlist/'],
  },
  {
    id: 'gaming', name: 'Oyun', icon: '🎮',
    domains: ['steampowered.com', 'store.steampowered.com', 'epicgames.com', 'ign.com',
      'roblox.com', 'playstation.com', 'xbox.com', 'nintendo.com'],
    keywords: ['game', 'oyun', 'gaming', 'steam', 'playstation', 'xbox'],
    pathHints: ['/app/', '/games/'],
  },
  {
    id: 'productivity', name: 'Üretkenlik & Araçlar', icon: '🛠️',
    domains: ['notion.so', 'trello.com', 'asana.com', 'slack.com', 'drive.google.com',
      'docs.google.com', 'dropbox.com', 'calendar.google.com'],
    keywords: ['notion', 'trello', 'task', 'görev', 'todo', 'calendar', 'takvim', 'drive'],
    pathHints: ['/board/', '/doc/', '/document/'],
  },
  {
    id: 'finance', name: 'Finans & Bankacılık', icon: '💰',
    domains: ['paypal.com', 'binance.com', 'coinbase.com', 'tradingview.com', 'investing.com',
      'isbank.com.tr', 'garantibbva.com.tr', 'akbank.com', 'wise.com'],
    keywords: ['bank', 'banka', 'finans', 'crypto', 'kripto', 'bitcoin', 'borsa', 'yatırım'],
    pathHints: ['/wallet/', '/trade/', '/markets/'],
  },
  {
    id: 'travel', name: 'Seyahat', icon: '✈️',
    domains: ['booking.com', 'airbnb.com', 'tripadvisor.com', 'skyscanner.net',
      'turkishairlines.com', 'pegasus.com', 'enuygun.com', 'maps.google.com'],
    keywords: ['travel', 'seyahat', 'hotel', 'otel', 'uçak', 'bilet', 'tatil', 'booking', 'harita'],
    pathHints: ['/hotel/', '/flights/', '/maps/'],
  },
];

function categorizeBookmark(bookmark) {
  const domain = extractDomain(bookmark.url);
  const path = extractPath(bookmark.url);
  const haystack = ((bookmark.title || '') + ' ' + domain + ' ' + path).toLowerCase();
  const matches = [];

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    for (const d of rule.domains) {
      if (domain === d || domain.endsWith('.' + d)) { score += 10; break; }
    }
    for (const p of rule.pathHints || []) {
      if (path.includes(p)) { score += 4; break; }
    }
    for (const kw of rule.keywords) {
      if (haystack.includes(kw)) score += 2;
    }
    if (score > 0) matches.push({ id: rule.id, name: rule.name, icon: rule.icon, score });
  }
  matches.sort((a, b) => b.score - a.score);
  return matches;
}

/* ============================================================
 *  Orkestrasyon: organize()
 * ============================================================ */

/**
 * Yer imlerini düzenler. Otomatik olarak uygun motoru seçer:
 *   - mode 'learn': mevcut klasörleri koru + dosyasızları öğrenerek yerleştir
 *   - mode 'rules': tümünü konu bazlı yeniden sınıflandır
 *   - mode 'auto' (varsayılan): yeterli klasör yapısı varsa 'learn', yoksa 'rules'
 *
 * @returns {{bookmarks, categories: Map, mode, stats}}
 */
function organize(bookmarks, options = {}) {
  const minScore = options.minScore ?? 1.2;
  const maxCategories = options.maxCategories ?? 2;
  const usedCategories = new Map();
  const useCat = (id, name, icon) => {
    if (!usedCategories.has(id)) usedCategories.set(id, { id, name, icon });
  };

  // Dosyalanmış / dosyalanmamış ayrımı
  const filed = [];
  const unfiled = [];
  for (const bm of bookmarks) {
    if (bookmarkFolders(bm).length) filed.push(bm);
    else unfiled.push(bm);
  }
  const distinctFolders = new Set();
  filed.forEach((b) => bookmarkFolders(b).forEach((f) => distinctFolders.add(f)));

  let mode = options.mode || 'auto';
  if (mode === 'auto') {
    mode = filed.length >= 10 && distinctFolders.size >= 3 ? 'learn' : 'rules';
  }

  if (mode === 'rules') {
    for (const bm of bookmarks) {
      const matches = categorizeBookmark(bm)
        .filter((m) => m.score >= 2)
        .slice(0, Math.max(1, maxCategories + 1));
      if (matches.length === 0) {
        bm.categories = [UNCATEGORIZED.id];
        useCat(UNCATEGORIZED.id, UNCATEGORIZED.name, UNCATEGORIZED.icon);
      } else {
        bm.categories = matches.map((m) => m.id);
        matches.forEach((m) => useCat(m.id, m.name, m.icon));
      }
    }
    return { bookmarks, categories: usedCategories, mode, stats: { predicted: 0, preserved: 0 } };
  }

  // ---- LEARN modu ----
  // 1) Dosyalanmışları koru (çoklu üyelikle)
  for (const bm of filed) {
    const folders = bookmarkFolders(bm);
    bm.categories = folders;
    folders.forEach((f) => useCat(f, f, '📁'));
  }

  // 2) Modeli eğit ve dosyasızları tahmin et
  const model = trainModel(filed);
  let predicted = 0;
  for (const bm of unfiled) {
    const ranked = predictFolders(bm, model, { minScore, maxCategories });
    if (ranked.length === 0) {
      bm.categories = [UNCATEGORIZED.id];
      bm.predicted = false;
      useCat(UNCATEGORIZED.id, UNCATEGORIZED.name, UNCATEGORIZED.icon);
    } else {
      bm.categories = ranked.map((r) => r.folder);
      bm.predicted = true; // otomatik yerleştirildi işareti
      ranked.forEach((r) => useCat(r.folder, r.folder, '📁'));
      predicted += 1;
    }
  }

  return {
    bookmarks,
    categories: usedCategories,
    mode,
    stats: { predicted, preserved: filed.length, unfiledTotal: unfiled.length },
  };
}

window.Categorizer = {
  CATEGORY_RULES,
  UNCATEGORIZED,
  BAR_NAMES,
  extractDomain,
  leafFolder,
  bookmarkFolders,
  categorizeBookmark,
  trainModel,
  predictFolders,
  organize,
};

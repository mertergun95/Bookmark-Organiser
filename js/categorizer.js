/**
 * categorizer.js
 * Kural tabanlı otomatik sınıflandırma motoru.
 *
 * Tarayıcıda linklerin gerçek içeriğini çekmek CORS nedeniyle mümkün olmadığından,
 * sınıflandırma üç sinyal üzerinden yapılır:
 *   1. domain (ör. github.com)
 *   2. URL yolu / query (ör. /watch?v=)
 *   3. bookmark başlığı (title) içindeki anahtar kelimeler
 *
 * Her kategori bir kurallar kümesidir. Bir bookmark birden fazla kategoriye
 * uyabilir -> çoklu üyelik (bir yer imi birden fazla klasöre ait olabilir).
 */

const CATEGORY_RULES = [
  {
    id: 'development',
    name: 'Yazılım & Geliştirme',
    icon: '💻',
    domains: [
      'github.com', 'gitlab.com', 'bitbucket.org', 'stackoverflow.com',
      'stackexchange.com', 'npmjs.com', 'pypi.org', 'developer.mozilla.org',
      'codepen.io', 'jsfiddle.net', 'codesandbox.io', 'replit.com',
      'dev.to', 'hashnode.com', 'sourceforge.net', 'jetbrains.com',
      'docker.com', 'kubernetes.io', 'rust-lang.org', 'golang.org',
      'go.dev', 'python.org', 'nodejs.org', 'php.net', 'ruby-lang.org',
      'vercel.com', 'netlify.com', 'digitalocean.com', 'heroku.com',
      'raw.githubusercontent.com', 'readthedocs.io', 'localhost',
    ],
    keywords: [
      'github', 'api', 'sdk', 'documentation', 'docs', 'javascript', 'python',
      'java ', 'typescript', 'react', 'vue', 'angular', 'node', 'programming',
      'developer', 'framework', 'library', 'compiler', 'debug', 'algorithm',
      'devops', 'kubernetes', 'docker', 'backend', 'frontend', 'database',
      'sql', 'regex', 'git ', 'terminal', 'cli', 'yazılım', 'kodlama', 'geliştirici',
    ],
    pathHints: ['/repos/', '/pull/', '/issues/', '/blob/', '/api/', '/docs/'],
  },
  {
    id: 'video',
    name: 'Video & Eğlence',
    icon: '🎬',
    domains: [
      'youtube.com', 'youtu.be', 'vimeo.com', 'netflix.com', 'twitch.tv',
      'dailymotion.com', 'hulu.com', 'disneyplus.com', 'primevideo.com',
      'blutv.com', 'exxen.com', 'gain.tv', 'tabii.com',
    ],
    keywords: [
      'youtube', 'video', 'watch', 'film', 'movie', 'dizi', 'series',
      'trailer', 'episode', 'stream', 'izle', 'twitch', 'netflix',
    ],
    pathHints: ['/watch', '/embed/', '/video/', '/v/'],
  },
  {
    id: 'social',
    name: 'Sosyal Medya',
    icon: '💬',
    domains: [
      'facebook.com', 'twitter.com', 'x.com', 'instagram.com', 'linkedin.com',
      'reddit.com', 'tiktok.com', 'pinterest.com', 'tumblr.com', 'snapchat.com',
      'threads.net', 'mastodon.social', 'discord.com', 'telegram.org', 't.me',
      'whatsapp.com', 'quora.com', 'ekşisozluk.com', 'eksisozluk.com',
    ],
    keywords: [
      'facebook', 'twitter', 'instagram', 'linkedin', 'reddit', 'tiktok',
      'sosyal', 'social', 'profile', 'takip', 'follow', 'discord',
    ],
    pathHints: ['/profile/', '/u/', '/user/', '/r/'],
  },
  {
    id: 'news',
    name: 'Haber & Güncel',
    icon: '📰',
    domains: [
      'nytimes.com', 'bbc.com', 'bbc.co.uk', 'cnn.com', 'theguardian.com',
      'reuters.com', 'bloomberg.com', 'aljazeera.com', 'hurriyet.com.tr',
      'milliyet.com.tr', 'sozcu.com.tr', 'cumhuriyet.com.tr', 'ntv.com.tr',
      'haberturk.com', 'cnnturk.com', 'trthaber.com', 'aa.com.tr',
      'medium.com', 'substack.com', 'wired.com', 'techcrunch.com',
      'theverge.com', 'arstechnica.com', 'engadget.com',
    ],
    keywords: [
      'haber', 'news', 'gündem', 'gundem', 'article', 'makale', 'blog',
      'gazete', 'press', 'report', 'güncel', 'politika', 'ekonomi haber',
    ],
    pathHints: ['/news/', '/article/', '/haber/', '/story/', '/2023/', '/2024/', '/2025/', '/2026/'],
  },
  {
    id: 'shopping',
    name: 'Alışveriş',
    icon: '🛒',
    domains: [
      'amazon.com', 'amazon.com.tr', 'ebay.com', 'aliexpress.com',
      'trendyol.com', 'hepsiburada.com', 'n11.com', 'gittigidiyor.com',
      'sahibinden.com', 'ciceksepeti.com', 'morhipo.com', 'boyner.com.tr',
      'etsy.com', 'walmart.com', 'target.com', 'ikea.com', 'teknosa.com',
      'mediamarkt.com.tr', 'vatanbilgisayar.com',
    ],
    keywords: [
      'shop', 'store', 'buy', 'satın al', 'alışveriş', 'sepet', 'cart',
      'ürün', 'product', 'fiyat', 'price', 'indirim', 'discount', 'mağaza',
    ],
    pathHints: ['/product/', '/dp/', '/urun/', '/p-', '/cart', '/checkout'],
  },
  {
    id: 'education',
    name: 'Eğitim & Öğrenme',
    icon: '🎓',
    domains: [
      'coursera.org', 'udemy.com', 'edx.org', 'khanacademy.org',
      'udacity.com', 'pluralsight.com', 'skillshare.com', 'duolingo.com',
      'wikipedia.org', 'wikimedia.org', 'scholar.google.com', 'ted.com',
      'freecodecamp.org', 'w3schools.com', 'geeksforgeeks.org',
      'mit.edu', 'stanford.edu', 'harvard.edu', 'academia.edu',
      'researchgate.net', 'arxiv.org', 'jstor.org',
    ],
    keywords: [
      'course', 'kurs', 'tutorial', 'öğren', 'learn', 'eğitim', 'education',
      'lesson', 'ders', 'university', 'üniversite', 'academy', 'akademi',
      'wikipedia', 'research', 'araştırma', 'paper', 'study', 'sınav', 'ödev',
    ],
    pathHints: ['/course/', '/learn/', '/wiki/', '/tutorial/', '/lesson/'],
  },
  {
    id: 'design',
    name: 'Tasarım & Kreatif',
    icon: '🎨',
    domains: [
      'dribbble.com', 'behance.net', 'figma.com', 'canva.com',
      'unsplash.com', 'pexels.com', 'pixabay.com', 'freepik.com',
      'flaticon.com', 'fonts.google.com', 'coolors.co', 'awwwards.com',
      'adobe.com', 'sketch.com', 'invisionapp.com',
    ],
    keywords: [
      'design', 'tasarım', 'ui', 'ux', 'font', 'icon', 'ikon', 'illustration',
      'mockup', 'palette', 'renk', 'creative', 'kreatif', 'logo', 'brand',
      'photoshop', 'illustrator', 'figma', 'inspiration', 'ilham',
    ],
    pathHints: ['/shots/', '/gallery/', '/design/'],
  },
  {
    id: 'finance',
    name: 'Finans & Bankacılık',
    icon: '💰',
    domains: [
      'paypal.com', 'coinbase.com', 'binance.com', 'binance.tr',
      'kraken.com', 'tradingview.com', 'investing.com', 'bloomberg.com',
      'isbank.com.tr', 'garanti.com.tr', 'garantibbva.com.tr', 'akbank.com',
      'ziraatbank.com.tr', 'yapikredi.com.tr', 'denizbank.com',
      'wise.com', 'revolut.com', 'stripe.com',
    ],
    keywords: [
      'bank', 'banka', 'finans', 'finance', 'crypto', 'kripto', 'bitcoin',
      'borsa', 'stock', 'invest', 'yatırım', 'hesap', 'account', 'ödeme',
      'payment', 'wallet', 'cüzdan', 'faiz', 'kredi', 'döviz',
    ],
    pathHints: ['/wallet/', '/account/', '/trade/', '/markets/'],
  },
  {
    id: 'productivity',
    name: 'Üretkenlik & Araçlar',
    icon: '🛠️',
    domains: [
      'notion.so', 'trello.com', 'asana.com', 'monday.com', 'clickup.com',
      'todoist.com', 'evernote.com', 'slack.com', 'zoom.us', 'meet.google.com',
      'calendar.google.com', 'drive.google.com', 'docs.google.com',
      'sheets.google.com', 'dropbox.com', 'onedrive.live.com',
      'airtable.com', 'miro.com', 'obsidian.md',
    ],
    keywords: [
      'notion', 'trello', 'task', 'görev', 'todo', 'yapılacak', 'note', 'not',
      'calendar', 'takvim', 'meeting', 'toplantı', 'productivity', 'üretkenlik',
      'organize', 'workspace', 'proje yönetimi', 'drive', 'cloud', 'depolama',
    ],
    pathHints: ['/board/', '/doc/', '/spreadsheets/', '/document/'],
  },
  {
    id: 'ai',
    name: 'Yapay Zeka & Araçlar',
    icon: '🤖',
    domains: [
      'openai.com', 'chatgpt.com', 'claude.ai', 'anthropic.com',
      'gemini.google.com', 'bard.google.com', 'huggingface.co',
      'midjourney.com', 'stability.ai', 'perplexity.ai', 'runwayml.com',
      'replicate.com', 'kaggle.com', 'tensorflow.org', 'pytorch.org',
    ],
    keywords: [
      'ai', 'yapay zeka', 'chatgpt', 'gpt', 'claude', 'gemini', 'llm',
      'machine learning', 'makine öğrenmesi', 'deep learning', 'neural',
      'model', 'prompt', 'huggingface', 'dataset', 'veri seti',
    ],
    pathHints: ['/models/', '/chat/', '/datasets/'],
  },
  {
    id: 'music',
    name: 'Müzik & Podcast',
    icon: '🎵',
    domains: [
      'spotify.com', 'soundcloud.com', 'music.apple.com', 'music.youtube.com',
      'deezer.com', 'bandcamp.com', 'last.fm', 'genius.com', 'shazam.com',
      'fizy.com', 'podbean.com',
    ],
    keywords: [
      'music', 'müzik', 'song', 'şarkı', 'album', 'playlist', 'çalma listesi',
      'podcast', 'spotify', 'soundcloud', 'audio', 'ses', 'radio', 'radyo',
    ],
    pathHints: ['/track/', '/album/', '/playlist/', '/artist/'],
  },
  {
    id: 'gaming',
    name: 'Oyun',
    icon: '🎮',
    domains: [
      'steampowered.com', 'store.steampowered.com', 'epicgames.com',
      'gog.com', 'itch.io', 'ign.com', 'gamespot.com', 'polygon.com',
      'roblox.com', 'minecraft.net', 'ea.com', 'ubisoft.com',
      'playstation.com', 'xbox.com', 'nintendo.com',
    ],
    keywords: [
      'game', 'oyun', 'gaming', 'steam', 'playstation', 'xbox', 'nintendo',
      'gamer', 'multiplayer', 'rpg', 'fps', 'konsol', 'console',
    ],
    pathHints: ['/app/', '/games/', '/game/'],
  },
  {
    id: 'travel',
    name: 'Seyahat & Ulaşım',
    icon: '✈️',
    domains: [
      'booking.com', 'airbnb.com', 'tripadvisor.com', 'expedia.com',
      'hotels.com', 'skyscanner.net', 'kayak.com', 'turkishairlines.com',
      'pegasus.com', 'enuygun.com', 'obilet.com', 'maps.google.com',
      'goo.gl', 'agoda.com',
    ],
    keywords: [
      'travel', 'seyahat', 'hotel', 'otel', 'flight', 'uçak', 'bilet',
      'ticket', 'tatil', 'holiday', 'vacation', 'tur', 'rezervasyon',
      'booking', 'harita', 'map', 'gezi',
    ],
    pathHints: ['/hotel/', '/flights/', '/rooms/', '/maps/'],
  },
  {
    id: 'health',
    name: 'Sağlık & Yaşam',
    icon: '🩺',
    domains: [
      'webmd.com', 'mayoclinic.org', 'healthline.com', 'who.int',
      'nih.gov', 'medlineplus.gov', 'saglik.gov.tr', 'eczaneler.gen.tr',
      'myfitnesspal.com', 'fitbit.com',
    ],
    keywords: [
      'health', 'sağlık', 'doctor', 'doktor', 'hastane', 'hospital',
      'medicine', 'ilaç', 'fitness', 'diyet', 'diet', 'egzersiz', 'workout',
      'beslenme', 'nutrition', 'wellness', 'psikoloji',
    ],
    pathHints: ['/health/', '/conditions/'],
  },
];

const UNCATEGORIZED = { id: 'uncategorized', name: 'Sınıflandırılmamış', icon: '📁' };

/**
 * Bir URL'den domain'i (www. olmadan) çıkarır.
 */
function extractDomain(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '').toLowerCase();
  } catch (e) {
    return '';
  }
}

function extractPath(url) {
  try {
    const u = new URL(url);
    return (u.pathname + u.search).toLowerCase();
  } catch (e) {
    return '';
  }
}

/**
 * Tek bir bookmark için uyan tüm kategorileri (skorlarıyla) döndürür.
 * Bir bookmark birden fazla kategoriye ait olabilir.
 *
 * @returns {Array<{id, name, icon, score}>} skora göre azalan sıralı
 */
function categorizeBookmark(bookmark) {
  const domain = extractDomain(bookmark.url);
  const path = extractPath(bookmark.url);
  const title = (bookmark.title || '').toLowerCase();
  const haystack = (title + ' ' + domain + ' ' + path).toLowerCase();

  const matches = [];

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    const reasons = [];

    // Domain eşleşmesi en güçlü sinyal
    for (const d of rule.domains) {
      if (domain === d || domain.endsWith('.' + d) || domain === d.replace(/^www\./, '')) {
        score += 10;
        reasons.push('domain: ' + d);
        break;
      }
    }

    // Yol ipuçları
    for (const p of rule.pathHints || []) {
      if (path.includes(p)) {
        score += 4;
        reasons.push('yol: ' + p);
        break;
      }
    }

    // Anahtar kelimeler (başlık + domain + yol)
    for (const kw of rule.keywords) {
      if (haystack.includes(kw)) {
        score += 2;
        reasons.push('kelime: ' + kw.trim());
      }
    }

    if (score > 0) {
      matches.push({ id: rule.id, name: rule.name, icon: rule.icon, score, reasons });
    }
  }

  // Skora göre sırala
  matches.sort((a, b) => b.score - a.score);
  return matches;
}

/**
 * Bir bookmark listesini sınıflandırır ve her bookmark'a categories dizisi ekler.
 *
 * @param {Array} bookmarks
 * @param {Object} options
 *   - minScore: bir kategoriye dahil olmak için gereken minimum skor (varsayılan 2)
 *   - maxCategories: bir bookmark en fazla kaç kategoriye atansın (varsayılan 3, çoklu üyelik)
 * @returns {{bookmarks, categories}} categories: kullanılan kategorilerin id->meta haritası
 */
function categorizeAll(bookmarks, options = {}) {
  const minScore = options.minScore ?? 2;
  const maxCategories = options.maxCategories ?? 3;

  const usedCategories = new Map();

  for (const bm of bookmarks) {
    const matches = categorizeBookmark(bm).filter((m) => m.score >= minScore);
    const selected = matches.slice(0, maxCategories);

    if (selected.length === 0) {
      bm.categories = [UNCATEGORIZED.id];
      usedCategories.set(UNCATEGORIZED.id, UNCATEGORIZED);
    } else {
      bm.categories = selected.map((m) => m.id);
      bm.categoryReasons = {};
      for (const m of selected) {
        usedCategories.set(m.id, { id: m.id, name: m.name, icon: m.icon });
        bm.categoryReasons[m.id] = m.reasons;
      }
    }
  }

  return { bookmarks, categories: usedCategories };
}

// Global erişim (modül yükleyici kullanmıyoruz, saf tarayıcı)
window.Categorizer = {
  CATEGORY_RULES,
  UNCATEGORIZED,
  extractDomain,
  categorizeBookmark,
  categorizeAll,
};

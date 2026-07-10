/**
 * app.js
 * Uygulama durumu ve arayüz mantığı.
 */

const state = {
  bookmarks: [],            // tüm normalize edilmiş bookmark'lar
  categories: new Map(),    // id -> {id, name, icon}
  activeCategory: 'all',    // seçili klasör/filtre
  search: '',
  duplicatesRemoved: 0,
};

// ---------- Yardımcılar ----------

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function allCategoryMeta() {
  // Kullanımdaki kategorileri, bilinen kural sırasına göre döndür
  const known = window.Categorizer.CATEGORY_RULES;
  const order = new Map(known.map((r, i) => [r.id, i]));
  const arr = Array.from(state.categories.values());
  arr.sort((a, b) => {
    if (a.id === window.Categorizer.UNCATEGORIZED.id) return 1;
    if (b.id === window.Categorizer.UNCATEGORIZED.id) return -1;
    return (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999);
  });
  return arr;
}

function countInCategory(catId) {
  if (catId === 'all') return state.bookmarks.length;
  return state.bookmarks.filter((b) => (b.categories || []).includes(catId)).length;
}

function faviconUrl(url) {
  const domain = window.Categorizer.extractDomain(url);
  if (!domain) return '';
  // Google'ın favicon servisi (tek dış istek, isteğe bağlı görsel)
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
}

// ---------- Dosya yükleme ----------

async function handleFiles(fileList) {
  const files = Array.from(fileList);
  if (files.length === 0) return;

  let collected = [];
  for (const file of files) {
    try {
      const content = await file.text();
      const parsed = window.Parser.parseFile(content, file.name);
      collected = collected.concat(parsed);
    } catch (err) {
      showToast(`"${file.name}" okunamadı: ${err.message}`, 'error');
    }
  }

  if (collected.length === 0) {
    showToast('Dosyalarda geçerli bir yer imi bulunamadı.', 'error');
    return;
  }

  // Yinelenenleri temizle
  const dedup = window.Parser.deduplicate(collected);
  state.duplicatesRemoved = dedup.duplicatesRemoved;

  processBookmarks(dedup.unique);
}

function processBookmarks(bookmarks) {
  const minScore = parseInt($('#minScore').value, 10) || 2;
  const maxCategories = parseInt($('#maxCategories').value, 10) || 3;

  const result = window.Categorizer.categorizeAll(bookmarks, { minScore, maxCategories });
  state.bookmarks = result.bookmarks;
  state.categories = result.categories;
  state.activeCategory = 'all';
  state.search = '';

  $('#uploadSection').classList.add('has-data');
  $('#workspace').classList.remove('hidden');
  render();
  showToast(`${bookmarks.length} yer imi ${state.categories.size} klasöre ayrıldı.`, 'success');
}

// Kategorizasyon ayarları değişince yeniden sınıflandır
function reclassify() {
  if (state.bookmarks.length === 0) return;
  // Mevcut manuel düzenlemeleri koru: sadece otomatik yeniden çalıştır isteniyorsa
  processBookmarks(state.bookmarks);
}

// ---------- Render ----------

function render() {
  renderStats();
  renderSidebar();
  renderBookmarks();
}

function renderStats() {
  const total = state.bookmarks.length;
  const folders = allCategoryMeta().length;
  const uncat = countInCategory(window.Categorizer.UNCATEGORIZED.id);
  // çoklu üyelik: en az 2 kategoriye ait bookmark sayısı
  const multi = state.bookmarks.filter((b) => (b.categories || []).length > 1).length;

  $('#stats').innerHTML = `
    <div class="stat"><span class="stat-num">${total}</span><span class="stat-label">Yer imi</span></div>
    <div class="stat"><span class="stat-num">${folders}</span><span class="stat-label">Klasör</span></div>
    <div class="stat"><span class="stat-num">${multi}</span><span class="stat-label">Çoklu klasör</span></div>
    <div class="stat"><span class="stat-num">${state.duplicatesRemoved}</span><span class="stat-label">Yinelenen temizlendi</span></div>
    <div class="stat"><span class="stat-num">${uncat}</span><span class="stat-label">Sınıflandırılmamış</span></div>
  `;
}

function renderSidebar() {
  const list = $('#categoryList');
  const cats = allCategoryMeta();

  let html = '';
  html += `<li class="cat-item ${state.activeCategory === 'all' ? 'active' : ''}" data-cat="all">
    <span class="cat-icon">📚</span>
    <span class="cat-name">Tümü</span>
    <span class="cat-count">${countInCategory('all')}</span>
  </li>`;

  for (const cat of cats) {
    const active = state.activeCategory === cat.id ? 'active' : '';
    html += `<li class="cat-item ${active}" data-cat="${cat.id}">
      <span class="cat-icon">${cat.icon || '📁'}</span>
      <span class="cat-name">${escapeHTMLText(cat.name)}</span>
      <span class="cat-count">${countInCategory(cat.id)}</span>
    </li>`;
  }
  list.innerHTML = html;

  $$('.cat-item').forEach((el) => {
    el.addEventListener('click', () => {
      state.activeCategory = el.dataset.cat;
      render();
    });
  });
}

function renderBookmarks() {
  const container = $('#bookmarkGrid');
  const search = state.search.trim().toLowerCase();

  let items = state.bookmarks;
  if (state.activeCategory !== 'all') {
    items = items.filter((b) => (b.categories || []).includes(state.activeCategory));
  }
  if (search) {
    items = items.filter(
      (b) =>
        (b.title || '').toLowerCase().includes(search) ||
        (b.url || '').toLowerCase().includes(search)
    );
  }

  $('#resultCount').textContent = `${items.length} yer imi`;

  if (items.length === 0) {
    container.innerHTML = '<div class="empty">Bu görünümde yer imi yok.</div>';
    return;
  }

  const catMeta = new Map(allCategoryMeta().map((c) => [c.id, c]));

  container.innerHTML = items
    .map((bm) => {
      const domain = window.Categorizer.extractDomain(bm.url);
      const chips = (bm.categories || [])
        .map((cid) => {
          const meta = catMeta.get(cid) || state.categories.get(cid);
          if (!meta) return '';
          return `<span class="chip" data-cat="${cid}" data-bm="${bm.id}" title="Bu klasörden çıkar">
            ${meta.icon || ''} ${escapeHTMLText(meta.name)} <span class="chip-x">×</span>
          </span>`;
        })
        .join('');

      return `<div class="bookmark-card" data-bm="${bm.id}">
        <div class="bm-head">
          <img class="bm-favicon" src="${faviconUrl(bm.url)}" alt="" loading="lazy"
               onerror="this.style.display='none'">
          <a class="bm-title" href="${escapeHTMLAttr(bm.url)}" target="_blank" rel="noopener noreferrer">
            ${escapeHTMLText(bm.title)}
          </a>
        </div>
        <div class="bm-url">${escapeHTMLText(domain)}</div>
        <div class="bm-chips">${chips}</div>
        <div class="bm-actions">
          <select class="add-cat" data-bm="${bm.id}">
            <option value="">+ Klasöre ekle…</option>
            ${window.Categorizer.CATEGORY_RULES.map(
              (r) => `<option value="${r.id}">${r.icon} ${escapeHTMLText(r.name)}</option>`
            ).join('')}
          </select>
          <button class="btn-del" data-bm="${bm.id}" title="Yer imini sil">🗑️</button>
        </div>
      </div>`;
    })
    .join('');

  bindBookmarkEvents();
}

function bindBookmarkEvents() {
  // chip'e tıkla -> kategoriden çıkar
  $$('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      removeCategory(chip.dataset.bm, chip.dataset.cat);
    });
  });

  // klasöre ekle
  $$('.add-cat').forEach((sel) => {
    sel.addEventListener('change', () => {
      if (sel.value) {
        addCategory(sel.dataset.bm, sel.value);
        sel.value = '';
      }
    });
  });

  // sil
  $$('.btn-del').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteBookmark(btn.dataset.bm);
    });
  });
}

// ---------- Manuel düzenleme ----------

function findBookmark(id) {
  return state.bookmarks.find((b) => b.id === id);
}

function ensureCategoryUsed(catId) {
  if (state.categories.has(catId)) return;
  const rule = window.Categorizer.CATEGORY_RULES.find((r) => r.id === catId);
  if (rule) {
    state.categories.set(catId, { id: rule.id, name: rule.name, icon: rule.icon });
  }
}

function addCategory(bmId, catId) {
  const bm = findBookmark(bmId);
  if (!bm) return;
  bm.categories = bm.categories || [];
  // "sınıflandırılmamış"tan çıkar, gerçek kategori eklenince
  bm.categories = bm.categories.filter((c) => c !== window.Categorizer.UNCATEGORIZED.id);
  if (!bm.categories.includes(catId)) {
    bm.categories.push(catId);
    ensureCategoryUsed(catId);
  }
  cleanupCategories();
  render();
}

function removeCategory(bmId, catId) {
  const bm = findBookmark(bmId);
  if (!bm) return;
  bm.categories = (bm.categories || []).filter((c) => c !== catId);
  // hiç kategorisi kalmadıysa sınıflandırılmamışa koy
  if (bm.categories.length === 0) {
    bm.categories = [window.Categorizer.UNCATEGORIZED.id];
    state.categories.set(window.Categorizer.UNCATEGORIZED.id, window.Categorizer.UNCATEGORIZED);
  }
  cleanupCategories();
  render();
}

function deleteBookmark(bmId) {
  state.bookmarks = state.bookmarks.filter((b) => b.id !== bmId);
  cleanupCategories();
  render();
}

// Boş kalan kategorileri kenar çubuğundan kaldır
function cleanupCategories() {
  for (const id of Array.from(state.categories.keys())) {
    if (countInCategory(id) === 0) {
      state.categories.delete(id);
      if (state.activeCategory === id) state.activeCategory = 'all';
    }
  }
}

// ---------- Dışa aktarma ----------

function exportHTML() {
  if (state.bookmarks.length === 0) return;
  const html = window.Exporter.toNetscapeHTML(state.bookmarks, state.categories);
  window.Exporter.downloadFile(html, 'organized-bookmarks.html', 'text/html;charset=utf-8');
  showToast('HTML olarak dışa aktarıldı. Tarayıcınıza import edebilirsiniz.', 'success');
}

function exportJSON() {
  if (state.bookmarks.length === 0) return;
  const json = window.Exporter.toJSON(state.bookmarks, state.categories);
  window.Exporter.downloadFile(json, 'organized-bookmarks.json', 'application/json');
  showToast('JSON olarak dışa aktarıldı (çoklu üyelik korunur).', 'success');
}

// ---------- Toast bildirimi ----------

let toastTimer = null;
function showToast(msg, type = 'info') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.className = 'toast';
  }, 3500);
}

// ---------- HTML kaçış ----------

function escapeHTMLText(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : String(str);
  return div.innerHTML;
}
function escapeHTMLAttr(str) {
  return escapeHTMLText(str).replace(/"/g, '&quot;');
}

// ---------- Olay bağlama (init) ----------

function init() {
  const dropZone = $('#dropZone');
  const fileInput = $('#fileInput');

  $('#browseBtn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

  ['dragenter', 'dragover'].forEach((evt) =>
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    })
  );
  ['dragleave', 'drop'].forEach((evt) =>
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
    })
  );
  dropZone.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
  });

  $('#searchInput').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderBookmarks();
  });

  $('#exportHtmlBtn').addEventListener('click', exportHTML);
  $('#exportJsonBtn').addEventListener('click', exportJSON);
  $('#reclassifyBtn').addEventListener('click', reclassify);
  $('#newFileBtn').addEventListener('click', () => {
    if (confirm('Yeni dosya yüklemek mevcut düzenlemeyi silecek. Devam edilsin mi?')) {
      state.bookmarks = [];
      state.categories = new Map();
      $('#workspace').classList.add('hidden');
      $('#uploadSection').classList.remove('has-data');
      fileInput.value = '';
    }
  });

  // Demo verisi
  $('#demoBtn').addEventListener('click', loadDemo);
}

function loadDemo() {
  const demo = [
    { title: 'React – A JavaScript library for building UIs', url: 'https://react.dev/learn' },
    { title: 'freeCodeCamp Python Course on YouTube', url: 'https://www.youtube.com/watch?v=rfscVS0vtbw' },
    { title: 'GitHub - facebook/react', url: 'https://github.com/facebook/react' },
    { title: 'Trendyol - Kablosuz Kulaklık', url: 'https://www.trendyol.com/kulaklik-p-12345' },
    { title: 'ChatGPT', url: 'https://chatgpt.com/' },
    { title: 'Spotify - Discover Weekly', url: 'https://open.spotify.com/playlist/37i9dQ' },
    { title: 'BBC News - Technology', url: 'https://www.bbc.com/news/technology' },
    { title: 'Figma tasarım dosyası', url: 'https://www.figma.com/file/abc/design' },
    { title: 'Steam - Elden Ring', url: 'https://store.steampowered.com/app/1245620/' },
    { title: 'Coursera Machine Learning', url: 'https://www.coursera.org/learn/machine-learning' },
    { title: 'Booking.com Istanbul Hotels', url: 'https://www.booking.com/city/tr/istanbul.html' },
    { title: 'Hugging Face Models', url: 'https://huggingface.co/models' },
    { title: 'Notion - Proje planı', url: 'https://www.notion.so/Project-Plan-abc' },
    { title: 'Stack Overflow - How to center a div', url: 'https://stackoverflow.com/questions/114543' },
    { title: 'Binance - BTC/USDT', url: 'https://www.binance.com/en/trade/BTC_USDT' },
  ];
  const parsed = window.Parser.parseJSON(JSON.stringify(demo));
  const dedup = window.Parser.deduplicate(parsed);
  state.duplicatesRemoved = dedup.duplicatesRemoved;
  processBookmarks(dedup.unique);
}

document.addEventListener('DOMContentLoaded', init);

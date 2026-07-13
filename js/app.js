/**
 * app.js
 * Uygulama durumu ve arayüz mantığı.
 * Büyük koleksiyonlar (on binlerce yer imi) için sayfalama ve olay delegasyonu kullanır.
 */

const state = {
  bookmarks: [],
  categories: new Map(),   // id -> {id, name, icon}
  activeCategory: 'all',
  search: '',
  folderFilter: '',        // kenar çubuğu klasör araması
  mode: 'auto',            // auto | learn | rules
  page: 0,
  pageSize: 120,
  showFavicons: true,
  duplicatesRemoved: 0,
  stats: {},
};

const $ = (s) => document.querySelector(s);

// ---------- Yardımcılar ----------

function categoriesSorted() {
  const arr = Array.from(state.categories.values());
  const uncatId = window.Categorizer.UNCATEGORIZED.id;
  arr.sort((a, b) => {
    if (a.id === uncatId) return 1;
    if (b.id === uncatId) return -1;
    return countInCategory(b.id) - countInCategory(a.id);
  });
  return arr;
}

// Kategori başına sayım (önbellekli — her render'da yeniden hesaplamayı önler)
let _countCache = null;
function rebuildCounts() {
  _countCache = new Map();
  for (const bm of state.bookmarks) {
    for (const c of bm.categories || []) {
      _countCache.set(c, (_countCache.get(c) || 0) + 1);
    }
  }
}
function countInCategory(catId) {
  if (catId === 'all') return state.bookmarks.length;
  if (!_countCache) rebuildCounts();
  return _countCache.get(catId) || 0;
}

function faviconUrl(url) {
  const d = window.Categorizer.extractDomain(url);
  return d ? `https://www.google.com/s2/favicons?domain=${d}&sz=32` : '';
}

function escapeText(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : String(str);
  return div.innerHTML;
}
function escapeAttr(str) {
  return escapeText(str).replace(/"/g, '&quot;');
}

// ---------- Dosya yükleme ----------

async function handleFiles(fileList) {
  const files = Array.from(fileList);
  if (files.length === 0) return;

  showLoading('Dosyalar okunuyor…');
  await nextFrame();

  let collected = [];
  for (const file of files) {
    try {
      const content = await file.text();
      const parsed = window.Parser.parseFile(content, file.name);
      collected = collected.concat(parsed);
    } catch (err) {
      hideLoading();
      showToast(`"${file.name}" okunamadı: ${err.message}`, 'error');
    }
  }
  if (collected.length === 0) {
    hideLoading();
    showToast('Dosyalarda geçerli bir yer imi bulunamadı.', 'error');
    return;
  }

  showLoading('Yinelenenler birleştiriliyor…');
  await nextFrame();
  const dedup = window.Parser.deduplicate(collected);
  state.duplicatesRemoved = dedup.duplicatesRemoved;

  await runOrganize(dedup.unique);
}

async function runOrganize(bookmarks) {
  showLoading('Sınıflandırılıyor… (büyük koleksiyonlarda birkaç saniye sürebilir)');
  await nextFrame();

  const minScore = parseFloat($('#minScore').value) || 2;
  const maxCategories = parseInt($('#maxCategories').value, 10) || 2;
  const result = window.Categorizer.organize(bookmarks, {
    mode: state.mode, minScore, maxCategories,
  });

  state.bookmarks = result.bookmarks;
  state.categories = result.categories;
  state.stats = result.stats || {};
  state.actualMode = result.mode;
  state.activeCategory = 'all';
  state.search = '';
  state.folderFilter = '';
  state.page = 0;
  _countCache = null;

  buildFolderDatalist();
  hideLoading();
  $('#uploadSection').classList.add('has-data');
  $('#workspace').classList.remove('hidden');
  render();

  if (result.mode === 'learn') {
    showToast(
      `${result.stats.preserved.toLocaleString('tr')} yer imi mevcut klasörlerinde korundu, ` +
      `${result.stats.predicted.toLocaleString('tr')} dosyasız yer imi otomatik yerleştirildi.`,
      'success'
    );
  } else {
    showToast(`${bookmarks.length.toLocaleString('tr')} yer imi ${state.categories.size} klasöre ayrıldı.`, 'success');
  }
}

async function reclassify() {
  if (state.bookmarks.length === 0) return;
  state.mode = $('#modeSelect').value;
  // Eski otomatik atamaları temizle (elle korunanlar organize içinde yeniden kurulur)
  await runOrganize(state.bookmarks);
}

// ---------- Render ----------

function render() {
  rebuildCounts();
  renderStats();
  renderSidebar();
  renderBookmarks();
}

function renderStats() {
  const total = state.bookmarks.length;
  const folders = state.categories.size;
  const multi = state.bookmarks.filter((b) => (b.categories || []).length > 1).length;
  const s = state.stats || {};
  const modeLabel = state.actualMode === 'learn' ? '🧠 Öğrenen' : '📑 Kural';

  let html = `
    <div class="stat"><span class="stat-num">${total.toLocaleString('tr')}</span><span class="stat-label">Yer imi</span></div>
    <div class="stat"><span class="stat-num">${folders.toLocaleString('tr')}</span><span class="stat-label">Klasör</span></div>
    <div class="stat"><span class="stat-num">${multi.toLocaleString('tr')}</span><span class="stat-label">Çoklu klasör</span></div>`;
  if (state.actualMode === 'learn') {
    html += `
    <div class="stat"><span class="stat-num">${(s.predicted || 0).toLocaleString('tr')}</span><span class="stat-label">Otomatik yerleşti</span></div>`;
  }
  html += `
    <div class="stat"><span class="stat-num">${state.duplicatesRemoved.toLocaleString('tr')}</span><span class="stat-label">Yinelenen birleşti</span></div>
    <div class="stat"><span class="stat-badge">${modeLabel}</span></div>`;
  $('#stats').innerHTML = html;
}

function renderSidebar() {
  const list = $('#categoryList');
  const filter = state.folderFilter.trim().toLowerCase();
  let cats = categoriesSorted();
  if (filter) cats = cats.filter((c) => c.name.toLowerCase().includes(filter));

  const CAP = 500; // aşırı uzun listede DOM'u sınırla
  const capped = cats.slice(0, CAP);

  let html = `<li class="cat-item ${state.activeCategory === 'all' ? 'active' : ''}" data-cat="all">
    <span class="cat-icon">📚</span><span class="cat-name">Tümü</span>
    <span class="cat-count">${countInCategory('all').toLocaleString('tr')}</span></li>`;

  for (const cat of capped) {
    const active = state.activeCategory === cat.id ? 'active' : '';
    html += `<li class="cat-item ${active}" data-cat="${escapeAttr(cat.id)}">
      <span class="cat-icon">${cat.icon || '📁'}</span>
      <span class="cat-name" title="${escapeAttr(cat.name)}">${escapeText(cat.name)}</span>
      <span class="cat-count">${countInCategory(cat.id).toLocaleString('tr')}</span></li>`;
  }
  if (cats.length > CAP) {
    html += `<li class="cat-more">…${(cats.length - CAP).toLocaleString('tr')} klasör daha (aramayla daraltın)</li>`;
  }
  list.innerHTML = html;
}

function currentItems() {
  const search = state.search.trim().toLowerCase();
  let items = state.bookmarks;
  if (state.activeCategory !== 'all') {
    items = items.filter((b) => (b.categories || []).includes(state.activeCategory));
  }
  if (search) {
    items = items.filter(
      (b) => (b.title || '').toLowerCase().includes(search) ||
             (b.url || '').toLowerCase().includes(search)
    );
  }
  return items;
}

function renderBookmarks() {
  const container = $('#bookmarkGrid');
  const items = currentItems();
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / state.pageSize));
  if (state.page >= pages) state.page = 0;
  const start = state.page * state.pageSize;
  const slice = items.slice(start, start + state.pageSize);

  $('#resultCount').textContent = total === 0 ? '0 yer imi'
    : `${total.toLocaleString('tr')} yer imi · ${(start + 1).toLocaleString('tr')}–${Math.min(start + state.pageSize, total).toLocaleString('tr')} arası`;

  if (total === 0) {
    container.innerHTML = '<div class="empty">Bu görünümde yer imi yok.</div>';
    renderPager(0, 1);
    return;
  }

  const uncatId = window.Categorizer.UNCATEGORIZED.id;
  container.innerHTML = slice.map((bm) => {
    const domain = window.Categorizer.extractDomain(bm.url);
    const chips = (bm.categories || []).map((cid) => {
      const meta = state.categories.get(cid);
      const name = meta ? meta.name : cid;
      const icon = meta ? (meta.icon || '') : '';
      return `<span class="chip" data-cat="${escapeAttr(cid)}" title="Bu klasörden çıkar">${icon} ${escapeText(name)} <span class="chip-x">×</span></span>`;
    }).join('');

    const predicted = bm.predicted && !(bm.categories || []).includes(uncatId)
      ? '<span class="badge-pred" title="Otomatik yerleştirildi (tahmini)">⚡ tahmini</span>' : '';
    const fav = state.showFavicons
      ? `<img class="bm-favicon" src="${faviconUrl(bm.url)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`
      : '<span class="bm-favicon bm-favicon-dot"></span>';

    return `<div class="bookmark-card" data-bm="${escapeAttr(bm.id)}">
      <div class="bm-head">${fav}
        <a class="bm-title" href="${escapeAttr(bm.url)}" target="_blank" rel="noopener noreferrer">${escapeText(bm.title)}</a>
      </div>
      <div class="bm-url">${escapeText(domain)}${predicted}</div>
      <div class="bm-chips">${chips}</div>
      <div class="bm-actions">
        <input class="add-cat" list="folderOptions" placeholder="+ Klasöre ekle…" data-bm="${escapeAttr(bm.id)}">
        <button class="btn-del" data-bm="${escapeAttr(bm.id)}" title="Yer imini sil">🗑️</button>
      </div>
    </div>`;
  }).join('');

  renderPager(state.page, pages);
}

function renderPager(page, pages) {
  const pager = $('#pager');
  if (pages <= 1) { pager.innerHTML = ''; return; }
  pager.innerHTML = `
    <button class="btn btn-ghost" data-pg="first" ${page === 0 ? 'disabled' : ''}>« İlk</button>
    <button class="btn btn-ghost" data-pg="prev" ${page === 0 ? 'disabled' : ''}>‹ Önceki</button>
    <span class="pager-info">Sayfa ${(page + 1).toLocaleString('tr')} / ${pages.toLocaleString('tr')}</span>
    <button class="btn btn-ghost" data-pg="next" ${page >= pages - 1 ? 'disabled' : ''}>Sonraki ›</button>
    <button class="btn btn-ghost" data-pg="last" ${page >= pages - 1 ? 'disabled' : ''}>Son »</button>`;
}

function buildFolderDatalist() {
  const dl = $('#folderOptions');
  dl.innerHTML = categoriesSorted()
    .map((c) => `<option value="${escapeAttr(c.name)}">`).join('');
}

// ---------- Manuel düzenleme ----------

function findBookmark(id) { return state.bookmarks.find((b) => b.id === id); }

function addCategoryByName(bmId, name) {
  const bm = findBookmark(bmId);
  if (!bm || !name.trim()) return;
  const folder = name.trim();
  bm.categories = (bm.categories || []).filter((c) => c !== window.Categorizer.UNCATEGORIZED.id);
  if (!bm.categories.includes(folder)) bm.categories.push(folder);
  bm.predicted = false; // elle onaylandı
  if (!state.categories.has(folder)) {
    // rule kategorisi mi yoksa yeni klasör mü?
    const rule = window.Categorizer.CATEGORY_RULES.find((r) => r.id === folder || r.name === folder);
    state.categories.set(folder, rule ? { id: folder, name: rule.name, icon: rule.icon } : { id: folder, name: folder, icon: '📁' });
    buildFolderDatalist();
  }
  _countCache = null;
  render();
}

function removeCategory(bmId, catId) {
  const bm = findBookmark(bmId);
  if (!bm) return;
  bm.categories = (bm.categories || []).filter((c) => c !== catId);
  if (bm.categories.length === 0) {
    bm.categories = [window.Categorizer.UNCATEGORIZED.id];
    state.categories.set(window.Categorizer.UNCATEGORIZED.id, window.Categorizer.UNCATEGORIZED);
  }
  cleanupCategories();
  _countCache = null;
  render();
}

function deleteBookmark(bmId) {
  state.bookmarks = state.bookmarks.filter((b) => b.id !== bmId);
  cleanupCategories();
  _countCache = null;
  render();
}

function cleanupCategories() {
  rebuildCounts();
  for (const id of Array.from(state.categories.keys())) {
    if ((_countCache.get(id) || 0) === 0) {
      state.categories.delete(id);
      if (state.activeCategory === id) state.activeCategory = 'all';
    }
  }
}

// ---------- Dışa aktarma ----------

function exportHTML() {
  if (state.bookmarks.length === 0) return;
  const html = window.Exporter.toNetscapeHTML(state.bookmarks, state.categories);
  window.Exporter.downloadFile(html, 'duzenlenmis-yer-imleri.html', 'text/html;charset=utf-8');
  showToast('HTML olarak indirildi. Tarayıcınıza içe aktarabilirsiniz.', 'success');
}
function exportJSON() {
  if (state.bookmarks.length === 0) return;
  const json = window.Exporter.toJSON(state.bookmarks, state.categories);
  window.Exporter.downloadFile(json, 'duzenlenmis-yer-imleri.json', 'application/json');
  showToast('JSON olarak indirildi (çoklu üyelik korunur).', 'success');
}

// ---------- Yükleniyor & Toast ----------

function nextFrame() { return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); }
function showLoading(msg) { const el = $('#loading'); $('#loadingMsg').textContent = msg; el.classList.add('show'); }
function hideLoading() { $('#loading').classList.remove('show'); }

let toastTimer = null;
function showToast(msg, type = 'info') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 4500);
}

// ---------- Init & olay delegasyonu ----------

function init() {
  const dropZone = $('#dropZone');
  const fileInput = $('#fileInput');

  $('#browseBtn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

  ['dragenter', 'dragover'].forEach((evt) => dropZone.addEventListener(evt, (e) => {
    e.preventDefault(); dropZone.classList.add('dragover');
  }));
  ['dragleave', 'drop'].forEach((evt) => dropZone.addEventListener(evt, (e) => {
    e.preventDefault(); dropZone.classList.remove('dragover');
  }));
  dropZone.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
  });

  $('#searchInput').addEventListener('input', (e) => { state.search = e.target.value; state.page = 0; renderBookmarks(); });
  $('#folderSearch').addEventListener('input', (e) => { state.folderFilter = e.target.value; renderSidebar(); });

  $('#exportHtmlBtn').addEventListener('click', exportHTML);
  $('#exportJsonBtn').addEventListener('click', exportJSON);
  $('#reclassifyBtn').addEventListener('click', reclassify);
  $('#faviconToggle').addEventListener('change', (e) => { state.showFavicons = e.target.checked; renderBookmarks(); });
  $('#newFileBtn').addEventListener('click', () => {
    if (confirm('Yeni dosya yüklemek mevcut düzenlemeyi silecek. Devam edilsin mi?')) {
      state.bookmarks = []; state.categories = new Map(); _countCache = null;
      $('#workspace').classList.add('hidden');
      $('#uploadSection').classList.remove('has-data');
      fileInput.value = '';
    }
  });
  $('#demoBtn').addEventListener('click', loadDemo);

  // Kenar çubuğu tıklama (delegasyon)
  $('#categoryList').addEventListener('click', (e) => {
    const li = e.target.closest('.cat-item');
    if (!li) return;
    state.activeCategory = li.dataset.cat;
    state.page = 0;
    render();
  });

  // Kart alanı tıklama (delegasyon): chip çıkar / sil
  $('#bookmarkGrid').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) { const card = chip.closest('.bookmark-card'); removeCategory(card.dataset.bm, chip.dataset.cat); return; }
    const del = e.target.closest('.btn-del');
    if (del) { deleteBookmark(del.dataset.bm); return; }
  });
  // Klasöre ekle (delegasyon, change)
  $('#bookmarkGrid').addEventListener('change', (e) => {
    if (e.target.classList.contains('add-cat')) {
      addCategoryByName(e.target.dataset.bm, e.target.value);
      e.target.value = '';
    }
  });

  // Sayfalama (delegasyon)
  $('#pager').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-pg]');
    if (!btn) return;
    const items = currentItems();
    const pages = Math.max(1, Math.ceil(items.length / state.pageSize));
    const map = { first: 0, prev: state.page - 1, next: state.page + 1, last: pages - 1 };
    state.page = Math.min(pages - 1, Math.max(0, map[btn.dataset.pg]));
    renderBookmarks();
    $('#bookmarkGrid').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function loadDemo() {
  const demo = [
    { title: 'React – A JavaScript library', url: 'https://react.dev/learn', originalFolder: '' },
    { title: 'freeCodeCamp Python Course - YouTube', url: 'https://www.youtube.com/watch?v=rfscVS0vtbw' },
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
    { title: 'Stack Overflow - center a div', url: 'https://stackoverflow.com/questions/114543' },
    { title: 'Binance - BTC/USDT', url: 'https://www.binance.com/en/trade/BTC_USDT' },
  ];
  const parsed = window.Parser.parseJSON(JSON.stringify(demo));
  const dedup = window.Parser.deduplicate(parsed);
  state.duplicatesRemoved = dedup.duplicatesRemoved;
  state.mode = 'rules'; // demo düz veri → kural motoru
  $('#modeSelect').value = 'rules';
  runOrganize(dedup.unique);
}

document.addEventListener('DOMContentLoaded', init);

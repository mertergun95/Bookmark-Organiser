/* cockpit.js — onay kokpiti istemci mantığı */
const $ = (s) => document.querySelector(s);
const api = (p, opts) => fetch(p, opts).then((r) => r.json());

let plan = null;
let addsPage = 0;
const ADDS_PER_PAGE = 40;
const decisions = {
  buckets: { high: true, medium: false, low: false },
  rejectedAdds: new Set(), acceptedAdds: new Set(),
  renames: new Set(), merges: new Set(), misfiles: {},
};

function toast(msg, type = '') { const t = $('#toast'); t.textContent = msg; t.className = 'toast show ' + type; setTimeout(() => (t.className = 'toast'), 4000); }
function esc(s) { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
const tr = (n) => (n || 0).toLocaleString('tr');

async function refreshStatus() {
  const s = await api('/api/status');
  if (!s.hasFile) { $('#statusLine').textContent = 'Dosya bekleniyor'; return; }
  $('#statusLine').innerHTML = `${tr(s.total)} yer imi · ${tr(s.analyzed)} analiz edildi · önbellek: ${tr(s.cache.ok)} ok / ${tr(s.cache.blocked)} engel`;
  $('#loadInfo').innerHTML = `Yüklü: <b>${tr(s.total)}</b> yer imi (${tr(s.duplicatesMerged)} yinelenen birleşti). En çok: ` +
    s.topDomains.slice(0, 6).map((d) => `${esc(d[0])} (${tr(d[1])})`).join(', ');
}

/* ---- Dosya yükleme ---- */
$('#browseBtn').onclick = () => $('#fileInput').click();
$('#fileInput').onchange = (e) => { if (e.target.files[0]) uploadFile(e.target.files[0]); };
['dragenter', 'dragover'].forEach((ev) => $('#dropZone').addEventListener(ev, (e) => { e.preventDefault(); $('#dropZone').classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => $('#dropZone').addEventListener(ev, (e) => { e.preventDefault(); $('#dropZone').classList.remove('over'); }));
$('#dropZone').addEventListener('drop', (e) => { if (e.dataTransfer.files[0]) uploadFile(e.dataTransfer.files[0]); });
async function uploadFile(file) {
  const text = await file.text();
  const r = await api('/api/load', { method: 'POST', body: text });
  if (r.ok) { toast(`${tr(r.total)} yer imi yüklendi`, 'ok'); refreshStatus(); }
  else toast('Yükleme hatası', 'err');
}

/* ---- Analiz ---- */
$('#analyzeBtn').onclick = async () => {
  const body = JSON.stringify({
    limit: parseInt($('#limit').value, 10) || undefined,
    domain: $('#domain').value.trim() || undefined,
    folder: $('#folder').value.trim() || undefined,
    unfiled: $('#unfiled').checked,
    profile: $('#profile').value.trim() || undefined,
  });
  const r = await api('/api/analyze/start', { method: 'POST', body });
  if (r.error) return toast(r.error, 'err');
  $('#analyzeProgress').classList.remove('hidden');
  pollAnalyze();
};
async function pollAnalyze() {
  const s = await api('/api/analyze/status');
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  $('#progressBar').style.width = pct + '%';
  $('#progressText').textContent = `${tr(s.done)}/${tr(s.total)}`;
  if (s.running) return setTimeout(pollAnalyze, 700);
  if (s.error) toast('Analiz hatası: ' + s.error, 'err');
  else { toast('Analiz bitti', 'ok'); refreshStatus(); }
}

/* ---- Plan ---- */
function selectedAxes() { return [...document.querySelectorAll('.axis:checked')].map((c) => c.value); }
$('#planBtn').onclick = buildPlan;
async function buildPlan() {
  const axes = selectedAxes().join(',') || 'performer';
  toast('Plan oluşturuluyor…');
  plan = await api('/api/plan?axes=' + encodeURIComponent(axes));
  decisions.rejectedAdds.clear(); decisions.acceptedAdds.clear();
  addsPage = 0;
  $('#planArea').classList.remove('hidden');
  renderPlan();
}

function renderPlan() {
  const s = plan.stats;
  $('#tiles').innerHTML = [
    ['Yer imi', s.total], ['Analiz edildi', s.analyzed],
    ['Yüksek ekleme', s.addsHigh], ['Orta', s.addsMed], ['Düşük', s.addsLow],
    ['Ad önerisi', s.renames], ['Birleştirme', s.merges], ['Yanlış dosya?', s.misfiles],
  ].map(([l, n]) => `<div class="tile"><div class="num">${tr(n)}</div><div class="lbl">${l}</div></div>`).join('');
  $('#n-high').textContent = tr(s.addsHigh); $('#n-medium').textContent = tr(s.addsMed); $('#n-low').textContent = tr(s.addsLow);
  $('#n-renames').textContent = tr(plan.renames.length);
  $('#n-merges').textContent = tr(plan.merges.length);
  $('#n-misfiles').textContent = tr(s.misfiles);
  renderRenames(); renderMerges(); renderMisfiles(); renderAdds();
}

/* bucket toggles */
['high', 'medium', 'low'].forEach((b) => { $('#bk-' + b).onchange = (e) => { decisions.buckets[b] = e.target.checked; renderAdds(); }; });

function renderRenames() {
  $('#renames').innerHTML = plan.renames.length ? plan.renames.map((r) => {
    const id = r.from + '::' + r.to; const on = decisions.renames.has(id);
    return `<div class="item"><div class="main"><div class="t">${esc(r.from)}<span class="arrow">→</span>${esc(r.to)}</div>
      <div class="meta">${esc(r.reason)} · ${tr(r.affected)} link · güven ${(r.confidence * 100 | 0)}%</div></div>
      <button class="btn-mini ${on ? 'on' : ''}" data-rename="${esc(id)}">${on ? 'onaylı' : 'onayla'}</button></div>`;
  }).join('') : '<p class="muted">Öneri yok.</p>';
  $('#renames').querySelectorAll('[data-rename]').forEach((b) => b.onclick = () => {
    const id = b.dataset.rename; decisions.renames.has(id) ? decisions.renames.delete(id) : decisions.renames.add(id); renderRenames();
  });
}
function renderMerges() {
  $('#merges').innerHTML = plan.merges.length ? plan.merges.map((m) => {
    const on = decisions.merges.has(m.to);
    return `<div class="item"><div class="main"><div class="t">${m.from.map(esc).join(', ')}<span class="arrow">→</span>${esc(m.to)}</div>
      <div class="meta">${tr(m.affected)} link</div></div>
      <button class="btn-mini ${on ? 'on' : ''}" data-merge="${esc(m.to)}">${on ? 'onaylı' : 'onayla'}</button></div>`;
  }).join('') : '<p class="muted">Öneri yok.</p>';
  $('#merges').querySelectorAll('[data-merge]').forEach((b) => b.onclick = () => {
    const id = b.dataset.merge; decisions.merges.has(id) ? decisions.merges.delete(id) : decisions.merges.add(id); renderMerges();
  });
}
function renderMisfiles() {
  const mf = [];
  for (const it of plan.items) for (const f of it.flags) if (f.type === 'misfile') mf.push({ it, f });
  $('#misfiles').innerHTML = mf.length ? mf.slice(0, 200).map(({ it, f }) => {
    const key = it.id + '::' + f.folder; const act = decisions.misfiles[key] || 'keep';
    return `<div class="item"><div class="main"><div class="t">${esc(it.title || it.url)}</div>
      <div class="meta">klasör <b>${esc(f.folder)}</b> · içerik diyor: ${f.suggestion.map(esc).join(', ')}</div></div>
      <div class="row"><button class="btn-mini danger ${act === 'remove' ? 'on' : ''}" data-mf="${esc(key)}" data-act="remove">klasörden çıkar</button>
      <button class="btn-mini ${act === 'keep' ? 'on' : ''}" data-mf="${esc(key)}" data-act="keep">kalsın</button></div></div>`;
  }).join('') : '<p class="muted">İşaretlenen yok.</p>';
  $('#misfiles').querySelectorAll('[data-mf]').forEach((b) => b.onclick = () => {
    decisions.misfiles[b.dataset.mf] = b.dataset.act; renderMisfiles();
  });
}

function addEffectiveOn(itemId, a) {
  const key = itemId + '::' + a.folder;
  if (decisions.acceptedAdds.has(key)) return true;
  if (decisions.rejectedAdds.has(key)) return false;
  return !!decisions.buckets[a.bucket];
}
function renderAdds() {
  const withAdds = plan.items.filter((it) => it.adds.length);
  const pages = Math.max(1, Math.ceil(withAdds.length / ADDS_PER_PAGE));
  if (addsPage >= pages) addsPage = 0;
  const slice = withAdds.slice(addsPage * ADDS_PER_PAGE, addsPage * ADDS_PER_PAGE + ADDS_PER_PAGE);
  $('#addsRange').textContent = `(${tr(withAdds.length)} yer iminde, ${addsPage + 1}/${pages})`;
  $('#addsList').innerHTML = slice.map((it) => {
    const chips = it.adds.map((a) => {
      const on = addEffectiveOn(it.id, a);
      return `<span class="chip ${a.type === 'performer' ? 'perf' : a.type} ${on ? '' : 'off'}" data-add="${esc(it.id + '::' + a.folder)}" data-bucket="${a.bucket}">
        ${esc(a.folder)} <span class="bucket-${a.bucket}">●</span></span>`;
    }).join('');
    const cur = it.current.length ? ' · şu an: ' + it.current.map(esc).join(', ') : ' · dosyasız';
    return `<div class="item"><div class="main"><div class="t">${esc(it.title || it.url)}</div>
      <div class="meta">${esc(it.extractor || '-')}${cur}</div><div>${chips}</div></div></div>`;
  }).join('') || '<p class="muted">Eklenecek üyelik yok.</p>';
  $('#addsList').querySelectorAll('[data-add]').forEach((c) => c.onclick = () => {
    const key = c.dataset.add, bucket = c.dataset.bucket, bucketOn = decisions.buckets[bucket];
    // Toggle: kovaya göre tersine al
    const currentlyOn = c.classList.contains('off') ? false : true;
    const want = !currentlyOn;
    decisions.acceptedAdds.delete(key); decisions.rejectedAdds.delete(key);
    if (want && !bucketOn) decisions.acceptedAdds.add(key);
    if (!want && bucketOn) decisions.rejectedAdds.add(key);
    renderAdds();
  });
  $('#addsPager').innerHTML = pages > 1 ?
    `<button class="btn" data-pg="prev" ${addsPage === 0 ? 'disabled' : ''}>‹ Önceki</button>
     <span class="muted">Sayfa ${addsPage + 1}/${pages}</span>
     <button class="btn" data-pg="next" ${addsPage >= pages - 1 ? 'disabled' : ''}>Sonraki ›</button>` : '';
  $('#addsPager').querySelectorAll('[data-pg]').forEach((b) => b.onclick = () => {
    addsPage += b.dataset.pg === 'next' ? 1 : -1; renderAdds();
  });
}

/* ---- Uygula ---- */
$('#applyBtn').onclick = async () => {
  const payload = {
    axes: selectedAxes(),
    decisions: {
      buckets: decisions.buckets,
      rejectedAdds: [...decisions.rejectedAdds], acceptedAdds: [...decisions.acceptedAdds],
      renames: [...decisions.renames], merges: [...decisions.merges], misfiles: decisions.misfiles,
    },
  };
  toast('Uygulanıyor…');
  const r = await api('/api/apply', { method: 'POST', body: JSON.stringify(payload) });
  if (r.error) return toast(r.error, 'err');
  const s = r.summary;
  $('#applyResult').innerHTML = `✓ ${tr(s.addsApplied)} ekleme, ${tr(s.removesApplied)} çıkarma uygulandı · ` +
    `${tr(s.folders)} klasör · ${tr(s.multiFolder)} çoklu · ${tr(s.unfiled)} dosyasız ` +
    `<a href="/download/html" download>⬇ HTML</a> <a href="/download/json" download>⬇ JSON</a>`;
  toast('Uygulandı ve dışa aktarıldı', 'ok');
};

refreshStatus();

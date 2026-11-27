/**
 * exporter.js (node) — Son klasör yapısını dışa aktarır.
 *   - toNetscapeHTML: tarayıcıya geri import edilebilir (çoklu üyelik = kopya).
 *   - toJSON: çoklu üyeliği koruyan tam veri.
 */
function esc(s) {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** @param {Array} bookmarks [{url,title,folders:[...]}] */
function toNetscapeHTML(bookmarks) {
  const now = Math.floor(Date.now() / 1000);
  const byFolder = new Map();
  const loose = [];
  for (const bm of bookmarks) {
    const fs = (bm.folders || []).filter(Boolean);
    if (!fs.length) { loose.push(bm); continue; }
    for (const f of fs) {
      if (!byFolder.has(f)) byFolder.set(f, []);
      byFolder.get(f).push(bm);
    }
  }
  let out = '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n';
  const folders = [...byFolder.keys()].sort((a, b) => a.localeCompare(b, 'tr'));
  for (const f of folders) {
    out += `    <DT><H3 ADD_DATE="${now}">${esc(f)}</H3>\n    <DL><p>\n`;
    for (const bm of byFolder.get(f)) {
      out += `        <DT><A HREF="${esc(bm.url)}" ADD_DATE="${now}">${esc(bm.title || bm.url)}</A>\n`;
    }
    out += '    </DL><p>\n';
  }
  for (const bm of loose) {
    out += `    <DT><A HREF="${esc(bm.url)}" ADD_DATE="${now}">${esc(bm.title || bm.url)}</A>\n`;
  }
  out += '</DL><p>\n';
  return out;
}

function toJSON(bookmarks) {
  return JSON.stringify({
    generatedAt: new Date().toISOString(),
    generator: 'Bookmark Organiser (local backend)',
    bookmarks: bookmarks.map((b) => ({ url: b.url, title: b.title, folders: b.folders || [] })),
  }, null, 2);
}

module.exports = { toNetscapeHTML, toJSON };

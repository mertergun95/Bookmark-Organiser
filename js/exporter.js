/**
 * exporter.js
 * Sınıflandırılmış bookmark'ları dışa aktarır.
 *
 *   - toNetscapeHTML: Tarayıcıya tekrar import edilebilen standart HTML.
 *     Her kategori bir <H3> klasörü olur. Bir bookmark birden fazla
 *     kategoriye aitse, her klasörde birer kopyası bulunur (tarayıcı
 *     yer imleri gerçek çoklu-üyeliği desteklemediğinden bu beklenen davranıştır).
 *   - toJSON: Çoklu üyeliği (categories dizisi) koruyan tam veri.
 */

function escapeHTML(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * @param {Array} bookmarks kategoriler atanmış bookmark listesi
 * @param {Map} categories id -> {id, name, icon}
 */
function toNetscapeHTML(bookmarks, categories) {
  const now = Math.floor(Date.now() / 1000);

  // kategori id -> bookmark listesi
  const byCategory = new Map();
  for (const [id, meta] of categories) {
    byCategory.set(id, { meta, items: [] });
  }
  for (const bm of bookmarks) {
    for (const catId of bm.categories || []) {
      if (!byCategory.has(catId)) continue;
      byCategory.get(catId).items.push(bm);
    }
  }

  let out = '';
  out += '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n';
  out += '<!-- This is an automatically generated file.\n';
  out += '     It will be read and overwritten.\n';
  out += '     DO NOT EDIT! -->\n';
  out += '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n';
  out += '<TITLE>Bookmarks</TITLE>\n';
  out += '<H1>Bookmarks</H1>\n';
  out += '<DL><p>\n';

  for (const [, group] of byCategory) {
    if (group.items.length === 0) continue;
    const folderName = escapeHTML((group.meta.icon ? group.meta.icon + ' ' : '') + group.meta.name);
    out += `    <DT><H3 ADD_DATE="${now}" LAST_MODIFIED="${now}">${folderName}</H3>\n`;
    out += '    <DL><p>\n';
    for (const bm of group.items) {
      const addDate = bm.addDate || now;
      const iconAttr = bm.icon ? ` ICON="${escapeHTML(bm.icon)}"` : '';
      out += `        <DT><A HREF="${escapeHTML(bm.url)}" ADD_DATE="${addDate}"${iconAttr}>${escapeHTML(bm.title)}</A>\n`;
    }
    out += '    </DL><p>\n';
  }

  out += '</DL><p>\n';
  return out;
}

/**
 * Tam veriyi JSON olarak dışa aktarır (çoklu üyelik korunur).
 */
function toJSON(bookmarks, categories) {
  const categoriesArr = [];
  for (const [, meta] of categories) {
    categoriesArr.push(meta);
  }
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      generator: 'Bookmark Organiser',
      categories: categoriesArr,
      bookmarks: bookmarks.map((bm) => ({
        id: bm.id,
        title: bm.title,
        url: bm.url,
        addDate: bm.addDate,
        icon: bm.icon,
        originalFolder: bm.originalFolder,
        categories: bm.categories || [],
      })),
    },
    null,
    2
  );
}

/**
 * Bir metin içeriğini indirilebilir dosya olarak tetikler.
 */
function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

window.Exporter = {
  toNetscapeHTML,
  toJSON,
  downloadFile,
};

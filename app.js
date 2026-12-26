/* Markdown Table Studio — client-side only, no dependencies. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var els = {};
  var state = { rows: [], history: [], future: [], syncing: false, sourceTimer: null, editBase: null };
  var sample = '| Name | Role | Notes |\n| --- | :---: | --- |\n| Ada | Engineer | Uses \\| safely |\n| Linus | Maintainer | Multi-line<br>text |';

  function escHtml(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function decodeCell(v) { return String(v == null ? '' : v).replace(/<br\s*\/?>/gi, '\n').replace(/\\\|/g, '|'); }
  function splitRow(line) {
    var s = String(line || '').trim(), out = [], cur = '', i, c;
    if (s.charAt(0) === '|') s = s.slice(1);
    if (s.charAt(s.length - 1) === '|' && s.charAt(s.length - 2) !== '\\') s = s.slice(0, -1);
    for (i = 0; i < s.length; i++) {
      c = s.charAt(i);
      if (c === '|' && (i === 0 || s.charAt(i - 1) !== '\\')) { out.push(decodeCell(cur.trim())); cur = ''; }
      else { cur += c; }
    }
    out.push(decodeCell(cur.trim()));
    return out;
  }
  function isDivider(row) { return row.length && row.every(function (x) { return /^:?-{1,}:?$/.test(x.replace(/\s/g, '')); }); }
  function parseMarkdown(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').filter(function (l) { return l.trim() !== ''; });
    if (!lines.length) return [];
    var parsed = lines.map(splitRow), dividerAt = parsed.length > 1 && isDivider(parsed[1]) ? 1 : -1;
    if (dividerAt >= 0) parsed.splice(dividerAt, 1);
    var width = parsed.reduce(function (n, r) { return Math.max(n, r.length); }, 0);
    return parsed.map(function (r) { while (r.length < width) r.push(''); return r; });
  }
  function escapeCell(value, escape) {
    var v = String(value == null ? '' : value).replace(/\r\n?/g, '\n');
    /* A literal pipe is always escaped, while other Markdown syntax is optional. */
    v = v.replace(/\\\|/g, '|').replace(/\|/g, '\\|');
    if (escape) v = v.replace(/\\(?!\|)/g, '\\\\').replace(/([*_`~])/g, '\\$1');
    return v;
  }
  function divider(align, width) {
    var n = Math.max(3, width || 3), d = Array(n + 1).join('-');
    if (align === 'left') return ':' + d.slice(1);
    if (align === 'right') return d.slice(0, -1) + ':';
    if (align === 'center') return ':' + d.slice(1, -1) + ':';
    return d;
  }
  function options() {
    return { escape: !!(els.escapeOpt && els.escapeOpt.checked), header: !!(els.headerOpt && els.headerOpt.checked), pretty: !!(els.prettyOpt && els.prettyOpt.checked), simple: !!(els.simpleOpt && els.simpleOpt.checked), line: !!(els.lineOpt && els.lineOpt.checked), boldRow: !!(els.boldRowOpt && els.boldRowOpt.checked), boldCol: !!(els.boldColOpt && els.boldColOpt.checked), align: (els.alignOpt && els.alignOpt.value) || 'left', multiline: (els.multilineOpt && els.multilineOpt.value) || 'preserve' };
  }
  function markdown() {
    var o = options(), sourceRows = state.rows.map(function (r) { return r.slice(); });
    if (o.line) sourceRows = sourceRows.map(function (r, ri) { return [o.header && ri === 0 ? '#' : String(o.header ? ri : ri + 1)].concat(r); });
    var firstDataCol = o.line ? 1 : 0;
    var rows = sourceRows.map(function (r, ri) { return r.map(function (v, ci) {
      var x = v == null ? '' : String(v);
      if (o.multiline === 'remove') x = x.replace(/[\n\r]+/g, '');
      else if (o.multiline === 'space') x = x.replace(/[\n\r]+/g, ' ');
      x = escapeCell(x, o.escape);
      if ((o.boldRow && ri === 0) || (o.boldCol && ci === firstDataCol)) x = '**' + x + '**';
      return x;
    }); });
    if (!rows.length) return '';
    var width = rows.reduce(function (n, r) { return Math.max(n, r.length); }, 0);
    rows.forEach(function (r) { while (r.length < width) r.push(''); });
    var widths = Array(width).fill(3);
    if (o.pretty) rows.forEach(function (r) { r.forEach(function (v, i) { widths[i] = Math.max(widths[i], String(v).replace(/\n/g, '<br>').length); }); });
    function formatRow(r) { var cells = r.map(function (v, i) { var x = String(v).replace(/\n/g, '<br>'); return o.pretty ? x + Array(Math.max(0, widths[i] - x.length) + 1).join(' ') : x; }); return (o.simple ? '' : '| ') + cells.join(' | ') + (o.simple ? '' : ' |'); }
    function formatDivider() { var d = widths.map(function (w) { return divider(o.align, o.pretty ? w : 3); }); return (o.simple ? '' : '| ') + d.join(' | ') + (o.simple ? '' : ' |'); }
    var body = rows.map(formatRow);
    if (o.header) body.splice(1, 0, formatDivider());
    else body.unshift(formatRow(Array(width).fill('')), formatDivider());
    if (o.header && !o.simple && o.pretty) body[0] = formatRow(rows[0]);
    return body.join('\n');
  }
  function snapshot() { return state.rows.map(function (r) { return r.slice(); }); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function syncSource() {
    if (!els.source || document.activeElement === els.source) return;
    var rows = state.rows;
    if (!rows.length) { els.source.value = ''; return; }
    var format = function (row) { return '| ' + row.map(function (v) { return escapeCell(v, false).replace(/\n/g, '<br>'); }).join(' | ') + ' |'; };
    var lines = rows.map(format);
    lines.splice(1, 0, format(Array(rows[0].length).fill('---')));
    els.source.value = lines.join('\n');
  }
  function commit(next, base) { var before = base || snapshot(); if (same(next, state.rows) && (!base || same(base, state.rows))) return false; state.history.push(before); if (state.history.length > 100) state.history.shift(); state.future = []; state.rows = next.map(function (r) { return r.slice(); }); refresh(); return true; }
  function refresh() {
    state.syncing = true; renderGrid(); updateSortOptions(); if (els.output) els.output.value = markdown(); syncSource(); if (els.dimensions) els.dimensions.textContent = state.rows.length + ' × ' + (state.rows[0] ? state.rows[0].length : 0); if (els.status && state.rows.length) els.status.textContent = '正在瀏覽器本機編輯；請複製或下載以儲存。'; else if (els.status) els.status.textContent = '準備就緒，請貼上 Markdown 或載入範例。'; state.syncing = false;
  }
  function renderGrid() {
    if (!els.grid) return; els.grid.innerHTML = ''; var table = document.createElement('table'), tbody = document.createElement('tbody');
    var visibleRows = state.rows.length ? state.rows : [['']];
    visibleRows.forEach(function (row, ri) { var tr = document.createElement('tr'); row.forEach(function (value, ci) { var td = document.createElement(ri === 0 && options().header ? 'th' : 'td'); td.contentEditable = 'true'; td.spellcheck = false; td.dataset.row = ri; td.dataset.col = ci; td.setAttribute('aria-label', '第 ' + (ri + 1) + ' 列第 ' + (ci + 1) + ' 欄'); td.innerHTML = escHtml(value).replace(/\n/g, '<br>');
      td.addEventListener('focus', function () { if (!state.editBase) state.editBase = snapshot(); });
      td.addEventListener('input', function () { if (!state.rows[ri]) state.rows[ri] = ['']; state.rows[ri][ci] = tableText(td); if (els.output) els.output.value = markdown(); });
      td.addEventListener('paste', function (ev) {
        var clip = ev.clipboardData && ev.clipboardData.getData('text/plain');
        if (!clip || !/[\t\n\r]/.test(clip)) return;
        var matrix = parseClipboardTable(clip), base = state.editBase || snapshot(), next = snapshot();
        ev.preventDefault();
        var maxColumns = Math.max.apply(null, next.map(function (r) { return r.length; }).concat([0]));
        var pasteColumns = Math.max.apply(null, matrix.map(function (r) { return r.length; }));
        var width = Math.max(maxColumns, ci + pasteColumns), height = Math.max(next.length, ri + matrix.length);
        while (next.length < height) next.push([]);
        next.forEach(function (r) { while (r.length < width) r.push(''); });
        matrix.forEach(function (r, rOffset) { r.forEach(function (v, cOffset) { next[ri + rOffset][ci + cOffset] = v; }); });
        state.editBase = null;
        commit(next, base);
        var firstCell = els.grid.querySelector('[data-row="' + ri + '"][data-col="' + ci + '"]');
        if (firstCell) firstCell.focus();
        if (els.status) els.status.textContent = '已貼上 ' + matrix.length + ' 列 × ' + pasteColumns + ' 欄試算表資料。';
      });
      td.addEventListener('blur', function () { var base = state.editBase; state.editBase = null; if (base) commit(snapshot(), base); }); tr.appendChild(td); }); tbody.appendChild(tr); }); table.appendChild(tbody); els.grid.appendChild(table);
  }
  function parseClipboardTable(text) {
    var input = String(text).replace(/\r\n?/g, '\n'), rows = [], row = [], cell = '', quoted = false;
    for (var i = 0; i < input.length; i++) {
      var ch = input.charAt(i);
      if (ch === '"' && (quoted || cell === '')) {
        if (quoted && input.charAt(i + 1) === '"') { cell += '"'; i++; }
        else quoted = !quoted;
      } else if (ch === '\t' && !quoted) { row.push(cell); cell = ''; }
      else if (ch === '\n' && !quoted) { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length || !rows.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function tableText(cell) { var clone = cell.cloneNode(true); Array.prototype.forEach.call(clone.querySelectorAll('br'), function (br) { br.replaceWith('\n'); }); return (clone.textContent || '').replace(/\u00a0/g, ''); }
  function flushSource() { if (state.sourceTimer) { clearTimeout(state.sourceTimer); state.sourceTimer = null; parseSource(); } }
  function parseSource() { if (state.syncing || !els.source) return; var next = parseMarkdown(els.source.value); if (!same(next, state.rows)) commit(next); }
  function undo() { flushSource(); if (!state.history.length) return; state.future.push(snapshot()); state.rows = state.history.pop(); refresh(); }
  function redo() { flushSource(); if (!state.future.length) return; state.history.push(snapshot()); state.rows = state.future.pop(); refresh(); }
  function bind(id, fn) { if (els[id]) els[id].addEventListener('click', function () { flushSource(); fn(); }); }
  function updateSortOptions() { if (!els.sortColumn) return; var n = state.rows[0] ? state.rows[0].length : 0, old = els.sortColumn.value; els.sortColumn.innerHTML = ''; for (var i = 0; i < n; i++) { var opt = document.createElement('option'); opt.value = i; opt.textContent = '第 ' + (i + 1) + ' 欄'; els.sortColumn.appendChild(opt); } if (n) els.sortColumn.value = Math.min(parseInt(old, 10) || 0, n - 1); }
  function readFile(file) { if (!file) return; var reader = new FileReader(); reader.onload = function () { if (els.source) els.source.value = reader.result; parseSource(); }; reader.readAsText(file); }
  function extractFromUrl() {
    var raw = els.extractUrl && els.extractUrl.value.trim(); if (!raw) { if (els.status) els.status.textContent = '請輸入 http(s) 網址。'; return; } var url; try { url = new URL(raw); } catch (e) { if (els.status) els.status.textContent = '網址無效，請輸入完整的 http(s) 網址。'; return; } if (url.protocol !== 'http:' && url.protocol !== 'https:') { if (els.status) els.status.textContent = '只支援 http(s) 網址。'; return; } if (els.status) els.status.textContent = '正在以一般瀏覽器請求擷取頁面……';
    fetch(url.href, { method: 'GET', credentials: 'omit' }).then(function (response) { if (!response.ok) throw new Error('HTTP ' + response.status); return response.text(); }).then(function (html) { var doc = new DOMParser().parseFromString(html, 'text/html'), table = doc.querySelector('table'); if (!table) throw new Error('找不到 HTML 表格。'); var trs = Array.prototype.slice.call(table.querySelectorAll('tr')), extracted = trs.map(function (tr) { return Array.prototype.slice.call(tr.querySelectorAll(':scope > th, :scope > td')).map(tableText); }).filter(function (r) { return r.length; }); if (!extracted.length) throw new Error('第一個 HTML 表格是空的。'); var width = extracted.reduce(function (n, r) { return Math.max(n, r.length); }, 0); extracted.forEach(function (r) { while (r.length < width) r.push(''); }); commit(extracted); if (els.status) els.status.textContent = '已擷取第一個表格；資料在擷取後仍保留於本機。'; }).catch(function (err) { var msg = err && err.name === 'TypeError' ? '無法擷取此頁面，可能是 CORS 或網路限制。' : (err.message || '擷取失敗。'); if (els.status) els.status.textContent = msg + ' 未使用代理伺服器或安全性繞過。'; });
  }
  function init() {
    ['source','fileInput','dropzone','exampleBtn','uploadBtn','grid','dimensions','undoBtn','redoBtn','transposeBtn','clearBtn','deleteEmptyBtn','dedupeBtn','upperBtn','lowerBtn','capitalizeBtn','findInput','replaceInput','replaceBtn','addRowBtn','addColBtn','deleteRowBtn','deleteColBtn','sortColumn','sortDirection','sortBtn','escapeOpt','headerOpt','prettyOpt','simpleOpt','lineOpt','boldRowOpt','boldColOpt','alignOpt','multilineOpt','output','copyBtn','downloadBtn','status','extractBtn','extractPanel','extractUrl','extractRunBtn'].forEach(function (id) { els[id] = $(id); }); if (!els.source) return;
    els.source.addEventListener('input', function () { clearTimeout(state.sourceTimer); state.sourceTimer = setTimeout(parseSource, 120); });
    els.source.addEventListener('paste', function (ev) {
      var text = ev.clipboardData && ev.clipboardData.getData('text/plain');
      if (!text || text.indexOf('\t') === -1) return;
      ev.preventDefault();
      var matrix = parseClipboardTable(text), width = Math.max.apply(null, matrix.map(function (r) { return r.length; }));
      matrix.forEach(function (r) { while (r.length < width) r.push(''); });
      commit(matrix);
      els.source.value = markdown();
      if (els.status) els.status.textContent = '已匯入 ' + matrix.length + ' 列 × ' + width + ' 欄試算表資料。';
    });
    ['escapeOpt','headerOpt','prettyOpt','simpleOpt','lineOpt','boldRowOpt','boldColOpt','alignOpt','multilineOpt'].forEach(function (id) { if (els[id]) els[id].addEventListener('change', refresh); });
    bind('exampleBtn', function () { els.source.value = sample; parseSource(); }); bind('uploadBtn', function () { if (els.fileInput) els.fileInput.click(); });
    if (els.fileInput) els.fileInput.addEventListener('change', function () { readFile(els.fileInput.files[0]); });
    if (els.dropzone) { ['dragenter','dragover'].forEach(function (e) { els.dropzone.addEventListener(e, function (ev) { ev.preventDefault(); els.dropzone.classList.add('dragover'); }); }); ['dragleave','drop'].forEach(function (e) { els.dropzone.addEventListener(e, function (ev) { ev.preventDefault(); els.dropzone.classList.remove('dragover'); }); }); els.dropzone.addEventListener('drop', function (ev) { var f = ev.dataTransfer.files[0]; if (f && /\.(md|markdown)$/i.test(f.name)) readFile(f); else if (els.status) els.status.textContent = '請拖放 .md 或 .markdown 檔案。'; }); els.dropzone.addEventListener('click', function () { if (els.fileInput) els.fileInput.click(); }); els.dropzone.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); if (els.fileInput) els.fileInput.click(); } }); }
    bind('undoBtn', undo); bind('redoBtn', redo); bind('transposeBtn', function () { if (state.rows.length) commit(state.rows[0].map(function (_, c) { return state.rows.map(function (r) { return r[c] || ''; }); })); }); bind('clearBtn', function () { commit([]); }); bind('deleteEmptyBtn', function () { commit(state.rows.filter(function (r) { return r.some(function (v) { return String(v).trim() !== ''; }); })); }); bind('dedupeBtn', function () { var seen = {}; commit(state.rows.filter(function (r) { var k = JSON.stringify(r); if (seen[k]) return false; seen[k] = true; return true; })); }); bind('upperBtn', function () { commit(state.rows.map(function (r) { return r.map(function (v) { return String(v).toUpperCase(); }); })); }); bind('lowerBtn', function () { commit(state.rows.map(function (r) { return r.map(function (v) { return String(v).toLowerCase(); }); })); }); bind('capitalizeBtn', function () { commit(state.rows.map(function (r) { return r.map(function (v) { return String(v).replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }); })); });
    bind('replaceBtn', function () { var find = els.findInput && els.findInput.value; if (!find) return; try { var re = new RegExp(find, 'g'); commit(state.rows.map(function (r) { return r.map(function (v) { return String(v).replace(re, els.replaceInput ? els.replaceInput.value : ''); }); })); } catch (e) { if (els.status) els.status.textContent = '規則運算式無效：' + e.message; } }); bind('addRowBtn', function () { commit(state.rows.concat([Array(state.rows[0] ? state.rows[0].length : 1).fill('')])); }); bind('addColBtn', function () { commit(state.rows.length ? state.rows.map(function (r) { return r.concat(['']); }) : [['']]); }); bind('deleteRowBtn', function () { if (state.rows.length) commit(state.rows.slice(0, -1)); }); bind('deleteColBtn', function () { if (state.rows[0] && state.rows[0].length) commit(state.rows.map(function (r) { return r.slice(0, -1); })); });
    bind('sortBtn', function () { var col = Math.max(0, parseInt(els.sortColumn && els.sortColumn.value, 10) || 0), dir = els.sortDirection && els.sortDirection.value === 'desc' ? -1 : 1, start = options().header ? 1 : 0, head = state.rows.slice(0, start), body = state.rows.slice(start).sort(function (a, b) { return String(a[col] || '').localeCompare(String(b[col] || ''), undefined, { numeric: true }) * dir; }); commit(head.concat(body)); }); bind('copyBtn', function () { if (navigator.clipboard) navigator.clipboard.writeText(markdown()).then(function () { if (els.status) els.status.textContent = 'Markdown 已複製到剪貼簿。'; }); }); bind('downloadBtn', function () { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([markdown()], { type: 'text/markdown' })); a.download = 'table.md'; a.click(); URL.revokeObjectURL(a.href); }); bind('extractBtn', function () { if (els.extractPanel) els.extractPanel.hidden = !els.extractPanel.hidden; }); bind('extractRunBtn', extractFromUrl); refresh();
  }
  document.addEventListener('DOMContentLoaded', init);
}());

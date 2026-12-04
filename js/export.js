/* Ekspor ke Excel dengan mengisi template ASLI (edit langsung XML sheet),
 * sehingga logo, border, merge cell, dan pengaturan cetak tetap sama persis. */
(function (root) {
  'use strict';
  var S = root.PMS_SCHEMA;
  var SHEET_PATH = 'xl/worksheets/sheet1.xml';
  var MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus',
                'September', 'Oktober', 'November', 'Desember'];

  function colToNum(col) {
    var n = 0;
    for (var i = 0; i < col.length; i++) n = n * 26 + (col.charCodeAt(i) - 64);
    return n;
  }
  function splitRef(ref) {
    var m = /^([A-Z]+)(\d+)$/.exec(ref);
    return { col: m[1], row: parseInt(m[2], 10) };
  }

  function formatDateID(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    return parseInt(m[3], 10) + ' ' + MONTHS[parseInt(m[2], 10) - 1] + ' ' + m[1];
  }

  // Angka -> number di Excel; selain itu teks
  function toCellValue(v) {
    var s = (v === null || v === undefined) ? '' : String(v).trim();
    if (s === '') return null;
    var n = S.parseNum(s);
    return n !== null ? n : s;
  }

  function SheetEditor(doc) {
    this.doc = doc;
    this.ns = doc.documentElement.namespaceURI;
    this.sheetData = doc.getElementsByTagNameNS(this.ns, 'sheetData')[0];
  }

  SheetEditor.prototype.row = function (r) {
    var rows = this.sheetData.getElementsByTagNameNS(this.ns, 'row');
    var before = null;
    for (var i = 0; i < rows.length; i++) {
      var rn = parseInt(rows[i].getAttribute('r'), 10);
      if (rn === r) return rows[i];
      if (rn > r) { before = rows[i]; break; }
    }
    var el = this.doc.createElementNS(this.ns, 'row');
    el.setAttribute('r', String(r));
    this.sheetData.insertBefore(el, before);
    return el;
  };

  SheetEditor.prototype.cell = function (ref) {
    var p = splitRef(ref);
    var row = this.row(p.row);
    var cells = row.getElementsByTagNameNS(this.ns, 'c');
    var before = null;
    for (var i = 0; i < cells.length; i++) {
      var r = cells[i].getAttribute('r');
      if (r === ref) return cells[i];
      if (colToNum(splitRef(r).col) > colToNum(p.col)) { before = cells[i]; break; }
    }
    var el = this.doc.createElementNS(this.ns, 'c');
    el.setAttribute('r', ref);
    row.insertBefore(el, before);
    return el;
  };

  SheetEditor.prototype.clear = function (c) {
    while (c.firstChild) c.removeChild(c.firstChild);
    c.removeAttribute('t');
  };

  // Tulis nilai; gaya (atribut s) sel template dipertahankan.
  SheetEditor.prototype.set = function (ref, value) {
    var c = this.cell(ref);
    this.clear(c);
    if (value === null || value === undefined || value === '') return;
    if (typeof value === 'number') {
      var v = this.doc.createElementNS(this.ns, 'v');
      v.textContent = String(value);
      c.appendChild(v);
    } else {
      c.setAttribute('t', 'inlineStr');
      var is = this.doc.createElementNS(this.ns, 'is');
      var t = this.doc.createElementNS(this.ns, 't');
      t.setAttribute('xml:space', 'preserve');
      t.textContent = String(value);
      is.appendChild(t);
      c.appendChild(is);
    }
  };

  // Hapus nilai contoh (angka bawaan template) di area hasil uji H17:R36
  SheetEditor.prototype.clearSampleValues = function () {
    var rows = this.sheetData.getElementsByTagNameNS(this.ns, 'row');
    for (var i = 0; i < rows.length; i++) {
      var rn = parseInt(rows[i].getAttribute('r'), 10);
      if (rn < 17 || rn > 36) continue;
      var cells = rows[i].getElementsByTagNameNS(this.ns, 'c');
      for (var j = 0; j < cells.length; j++) {
        var col = colToNum(splitRef(cells[j].getAttribute('r')).col);
        if (col >= colToNum('H') && col <= colToNum('R')) this.clear(cells[j]);
      }
    }
  };

  function buildSheetXml(xml, rec) {
    var doc = new root.DOMParser().parseFromString(xml, 'application/xml');
    var ed = new SheetEditor(doc);
    var C = S.COLS;

    ed.clearSampleValues();

    // Header (baris 9-12): semua ditulis sebagai teks persis seperti diketik
    S.HEADER.forEach(function (h) {
      var val = h.key === 'tanggal' ? formatDateID(rec.header.tanggal) : String(rec.header[h.key] || '').trim();
      ed.set(h.cell, val || null);
    });
    var sers = [rec.header.serR, rec.header.serS, rec.header.serT].map(function (s) { return String(s || '').trim(); });
    ed.set(S.SERIAL_CELL, sers.some(Boolean) ? sers.join(' / ') : null);

    // Hasil uji
    S.allItems().forEach(function (it) {
      var d = rec.items[it.key];
      for (var i = 0; i < 3; i++) {
        ed.set(C.prev[i] + it.row, toCellValue(d.prev[i]));
        ed.set(C.awal[i] + it.row, toCellValue(d.awal[i]));
        ed.set(C.akhir[i] + it.row, toCellValue(d.akhir[i]));
      }
      ed.set(C.tindakan + it.row, toCellValue(d.tindakan));
      ed.set(C.kes + it.row, d.kes || null);
    });

    // Catatan & tanda tangan
    var note = String(rec.catatan || '').trim().replace(/\s*\n\s*/g, '; ');
    ed.set(S.NOTE_CELL, 'CATATAN  :' + (note ? ' ' + note : ''));
    Object.keys(S.SIGN_CELLS).forEach(function (k) {
      var nm = String(rec.ttd[k] || '').trim().toUpperCase();
      ed.set(S.SIGN_CELLS[k], nm ? '(' + nm + ')' : null);
    });

    return new root.XMLSerializer().serializeToString(doc);
  }

  function safeName(s) {
    return String(s || '').trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '_');
  }

  function fileName(rec) {
    var parts = ['FR04-TRS16_PMS', safeName(rec.header.lokasi), safeName(rec.header.bay), rec.header.tanggal || ''];
    return parts.filter(Boolean).join('_') + '.xlsx';
  }

  // Mengembalikan Promise<Blob> (browser) / Promise<Uint8Array> jika type='uint8array'
  function exportRecord(rec, type) {
    var zipP = root.JSZip.loadAsync(root.PMS_TEMPLATE_B64, { base64: true });
    return zipP.then(function (zip) {
      return zip.file(SHEET_PATH).async('string').then(function (xml) {
        zip.file(SHEET_PATH, buildSheetXml(xml, rec));
        return zip.generateAsync({
          type: type || 'blob',
          compression: 'DEFLATE',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
      });
    });
  }

  root.PMS_EXPORT = { exportRecord: exportRecord, fileName: fileName, formatDateID: formatDateID };
})(typeof window !== 'undefined' ? window : globalThis);

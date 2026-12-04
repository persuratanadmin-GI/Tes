/* Skema formulir FR.04-TRS.16 (Pengujian / Pengukuran PMS)
 * Semua pemetaan ke sel Excel ada di sini, supaya mudah diubah jika template direvisi. */
(function (root) {
  'use strict';

  // Kolom di template: R/S/T untuk tiap kelompok
  var COLS = {
    prev: ['H', 'I', 'J'],   // D  - HASIL SEBELUMNYA
    awal: ['K', 'L', 'M'],   // E  - KONDISI AWAL
    tindakan: 'N',           // F  - TINDAKAN
    akhir: ['O', 'P', 'Q'],  // G  - KONDISI AKHIR
    kes: 'R'                 // H  - KESIMPULAN
  };

  // Sel kolom header (baris 9-12)
  var HEADER = [
    { key: 'ultg',        label: 'ULTG',            cell: 'F9',  ph: 'mis. ULTG Sidrap' },
    { key: 'lokasi',      label: 'Lokasi GI',       cell: 'F10', ph: 'mis. GI Sidrap' },
    { key: 'bay',         label: 'Bay',             cell: 'F11', ph: 'mis. Bay Penghantar Sidrap 1' },
    { key: 'tanggal',     label: 'Tanggal',         cell: 'F12', type: 'date' },
    { key: 'merk',        label: 'Merk',            cell: 'K9' },
    { key: 'type',        label: 'Type',            cell: 'K10' },
    { key: 'tegNom',      label: 'Teg. Nom',        cell: 'K11', ph: 'mis. 150 kV' },
    { key: 'thnBuat',     label: 'Thn Buat',        cell: 'Q9',  ph: 'mis. 2015', inputmode: 'numeric' },
    { key: 'thnOperasi',  label: 'Thn Operasi',     cell: 'Q10', ph: 'mis. 2016', inputmode: 'numeric' }
    // No. Seri (R/S/T) ditangani terpisah -> sel Q11 (serR, serS, serT)
  ];

  var SERIAL_CELL = 'Q11';
  var NOTE_CELL = 'A37';
  var SIGN_CELLS = { manager: 'H43', pengawas: 'L43', pelaksana: 'P43' };

  // Item pengujian. 'row' = baris Excel tempat nilai R/S/T ditulis.
  // rule: aturan evaluasi otomatis kesimpulan (opsional)
  var GROUPS = [
    {
      no: 'A', title: 'TAHANAN PENTANAHAN', required: true,
      acuan: 'R < 1 Ω (kondisi pentanahan terlepas dari struktur)',
      items: [
        { key: 'a1', label: 'Tahanan Pentanahan grounding PMS', unit: 'Ω', row: 18, rule: 'lt1' },
        { key: 'a2', label: 'Tahanan Pentanahan PMS tanah', unit: 'Ω', row: 19, rule: 'lt1' }
      ]
    },
    {
      no: 'B', title: 'TAHANAN KONTAK', required: true,
      acuan: 'R ≤ 120 % nilai pabrikan atau nilai pengujian FAT / nilai saat pengujian komisioning',
      items: [
        { key: 'b1', label: 'Tahanan Kontak Pisau-Pisau (PMS posisi masuk)', unit: 'Ω', row: 21, note: '*PMS Rel kondisional' },
        { key: 'b2', label: 'Tahanan Kontak klem - klem (PMS posisi masuk)', unit: 'Ω', row: 23, note: '*PMS Rel kondisional' }
      ]
    },
    {
      no: 'C', title: 'TAHANAN ISOLASI', required: true,
      acuan: '1 MΩ / 1 kV',
      items: [
        { key: 'c1', label: 'Terminal utama - body (base plate)', unit: '', row: 26 }
      ]
    },
    {
      no: 'D', title: 'TEGANGAN AC/DC', required: true,
      acuan: '85 % < Vn < 110 % (IEC std 56-2 klausal 17)',
      items: [
        { key: 'd1', sub: 'a', label: 'Kondisi tegangan AC di MCB lemari kontrol PMS', unit: 'V', row: 29, rule: 'vac' },
        { key: 'd2', sub: 'b', label: 'Kondisi tegangan DC di terminal lemari kontrol PMS', unit: 'V', row: 31, rule: 'vdc' }
      ]
    },
    {
      no: 'E', title: 'PENGUKURAN MOTOR PENGGERAK PMS', required: true,
      acuan: '',
      items: [
        { key: 'e1', sub: 'a', label: 'Arus running motor penggerak', unit: 'A', row: 34 },
        { key: 'e2', sub: 'b', label: 'Pengukuran waktu buka PMS', unit: 'ms', row: 35 },
        { key: 'e3', sub: 'c', label: 'Pengukuran waktu tutup PMS', unit: 'ms', row: 36 }
      ]
    }
  ];

  var KES_OPTIONS = ['Baik', 'Tidak Baik'];

  function allItems() {
    var out = [];
    GROUPS.forEach(function (g) { g.items.forEach(function (it) { out.push(it); }); });
    return out;
  }

  function parseNum(v) {
    if (v === null || v === undefined) return null;
    var s = String(v).trim().replace(',', '.');
    if (s === '' || !/^-?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  function uid() {
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function emptyItem() {
    return { prev: ['', '', ''], awal: ['', '', ''], tindakan: '', akhir: ['', '', ''], kes: '', kesManual: false };
  }

  function defaultDefaults() {
    // Nama penandatangan awal diambil dari template yang dikirim; bisa diubah dan disimpan sebagai default.
    return {
      ultg: '', lokasi: '',
      ttd: { manager: 'SAMSU ALAM', pengawas: 'STEVANUS ARNO', pelaksana: 'DEDY SOEKARNO' }
    };
  }

  function emptyRecord(defaults) {
    defaults = defaults || defaultDefaults();
    var header = {};
    HEADER.forEach(function (h) { header[h.key] = ''; });
    header.serR = ''; header.serS = ''; header.serT = '';
    header.ultg = defaults.ultg || '';
    header.lokasi = defaults.lokasi || '';
    header.tanggal = new Date().toISOString().slice(0, 10);
    var items = {};
    allItems().forEach(function (it) { items[it.key] = emptyItem(); });
    return {
      id: uid(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      header: header,
      params: { vnAC: '220', vnDC: '110' },
      items: items,
      catatan: '',
      ttd: JSON.parse(JSON.stringify((defaults.ttd || defaultDefaults().ttd)))
    };
  }

  // Lengkapi struktur record dari sumber luar (cloud / impor / versi lama) agar tidak error
  function normalize(rec) {
    var base = emptyRecord();
    rec.header = Object.assign({}, base.header, rec.header || {});
    rec.params = Object.assign({}, base.params, rec.params || {});
    rec.ttd = Object.assign({}, base.ttd, rec.ttd || {});
    rec.catatan = rec.catatan || '';
    rec.items = rec.items || {};
    allItems().forEach(function (it) {
      var d = Object.assign(emptyItem(), rec.items[it.key] || {});
      ['prev', 'awal', 'akhir'].forEach(function (f) {
        var a = Array.isArray(d[f]) ? d[f].slice(0, 3) : [];
        while (a.length < 3) a.push('');
        d[f] = a;
      });
      rec.items[it.key] = d;
    });
    return rec;
  }

  // Evaluasi otomatis kesimpulan dari kondisi akhir. Mengembalikan 'Baik' | 'Tidak Baik' | ''.
  function evaluate(item, record) {
    if (!item.rule) return '';
    var vals = record.items[item.key].akhir.map(parseNum);
    var res = vals.map(function (n) {
      if (n === null) return null;
      if (item.rule === 'lt1') return n < 1;
      var vn = parseNum(item.rule === 'vac' ? record.params.vnAC : record.params.vnDC);
      if (vn === null) return null;
      return n > 0.85 * vn && n < 1.10 * vn;
    });
    if (res.some(function (r) { return r === false; })) return 'Tidak Baik';
    if (res.every(function (r) { return r === true; })) return 'Baik';
    return '';
  }

  // Progres kelengkapan: seluruh kolom header + kondisi akhir R/S/T semua item
  function progress(record) {
    var total = 0, done = 0;
    HEADER.forEach(function (h) { total++; if (String(record.header[h.key] || '').trim()) done++; });
    ['serR', 'serS', 'serT'].forEach(function (k) { total++; if (String(record.header[k] || '').trim()) done++; });
    allItems().forEach(function (it) {
      record.items[it.key].akhir.forEach(function (v) { total++; if (String(v || '').trim()) done++; });
    });
    return { done: done, total: total, pct: total ? Math.round(done * 100 / total) : 0 };
  }

  // Daftar kekurangan, untuk peringatan sebelum ekspor
  function missing(record) {
    var out = [];
    HEADER.forEach(function (h) { if (!String(record.header[h.key] || '').trim()) out.push(h.label); });
    [['serR', 'No. Seri R'], ['serS', 'No. Seri S'], ['serT', 'No. Seri T']].forEach(function (p) {
      if (!String(record.header[p[0]] || '').trim()) out.push(p[1]);
    });
    allItems().forEach(function (it) {
      var n = record.items[it.key].akhir.filter(function (v) { return !String(v || '').trim(); }).length;
      if (n) out.push('Kondisi Akhir: ' + it.label + ' (' + n + ' fase kosong)');
    });
    return out;
  }

  root.PMS_SCHEMA = {
    COLS: COLS, HEADER: HEADER, GROUPS: GROUPS, KES_OPTIONS: KES_OPTIONS,
    SERIAL_CELL: SERIAL_CELL, NOTE_CELL: NOTE_CELL, SIGN_CELLS: SIGN_CELLS,
    allItems: allItems, parseNum: parseNum, uid: uid, emptyItem: emptyItem,
    emptyRecord: emptyRecord, normalize: normalize, defaultDefaults: defaultDefaults,
    evaluate: evaluate, progress: progress, missing: missing
  };
})(typeof window !== 'undefined' ? window : globalThis);

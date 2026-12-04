(function () {
  'use strict';
  var S = window.PMS_SCHEMA, X = window.PMS_EXPORT;
  var KEY = 'pms.records.v1', DKEY = 'pms.defaults.v1', QKEY = 'pms.quick.v1';

  var records = load(KEY, []).filter(function (r) { return r && r.id; }).map(S.normalize);
  var defaults = load(DKEY, S.defaultDefaults());
  var current = null;
  var saveTimer = null;

  var $ = function (id) { return document.getElementById(id); };
  var C = window.PMS_CLOUD;
  function cloudOn() { return !!(C && C.active()); }

  function load(k, fb) {
    try { var v = JSON.parse(localStorage.getItem(k)); return v === null ? fb : v; } catch (e) { return fb; }
  }
  function store(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function getPath(obj, path) {
    return path.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, obj);
  }
  function setPath(obj, path, val) {
    var ks = path.split('.'), o = obj;
    for (var i = 0; i < ks.length - 1; i++) o = o[ks[i]];
    o[ks[ks.length - 1]] = val;
  }

  /* ---------- Penyimpanan ---------- */
  function persist() {
    var ok = store(KEY, records);
    var t = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    $('save-status').textContent = ok ? 'Tersimpan di perangkat · ' + t
                                      : 'GAGAL menyimpan (penyimpanan browser penuh/diblokir)';
    if (ok && current && cloudOn()) {
      C.push(current).then(function () {
        $('save-status').textContent = 'Tersimpan & tersinkron · ' + t; setBadge('on');
      }).catch(function (e) {
        console.error(e); $('save-status').textContent = 'Tersimpan di perangkat, cloud gagal: ' + (e.message || e); setBadge('err', e);
      });
    }
  }
  function scheduleSave() {
    if (current) current.updatedAt = new Date().toISOString();
    $('save-status').textContent = 'Menyimpan…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 300);
  }

  /* ---------- Tampilan daftar ---------- */
  function showList() {
    current = null;
    $('view-edit').hidden = true; $('savebar').hidden = true;
    $('view-list').hidden = false;
    renderList();
    window.scrollTo(0, 0);
  }

  function renderList() {
    var box = $('list');
    var sorted = records.slice().sort(function (a, b) { return (b.updatedAt || '').localeCompare(a.updatedAt || ''); });
    $('list-empty').hidden = sorted.length > 0;
    box.innerHTML = sorted.map(function (r) {
      var p = S.progress(r), h = r.header;
      var title = [h.lokasi, h.bay].filter(Boolean).join(' · ') || 'Formulir tanpa judul';
      var meta = [X.formatDateID(h.tanggal), [h.merk, h.type].filter(Boolean).join(' '), h.ultg].filter(Boolean).join(' · ');
      return '<div class="rec" data-id="' + esc(r.id) + '">' +
        '<div class="rec-top"><div><h3>' + esc(title) + '</h3><div class="meta">' + esc(meta) + '</div></div>' +
        '<span class="pct' + (p.pct === 100 ? ' full' : '') + '">' + p.pct + '%</span></div>' +
        '<div class="rec-actions">' +
        '<button class="btn small primary" data-act="open">Buka</button>' +
        '<button class="btn small" data-act="xlsx">Unduh Excel</button>' +
        '<button class="btn small" data-act="next" title="Formulir baru dengan Hasil Sebelumnya terisi dari Kondisi Akhir formulir ini">Uji Lanjutan</button>' +
        '<button class="btn small danger" data-act="del">Hapus</button>' +
        '</div></div>';
    }).join('');
  }

  $('list').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-act]'); if (!btn) return;
    var id = btn.closest('.rec').getAttribute('data-id');
    var rec = records.filter(function (r) { return r.id === id; })[0]; if (!rec) return;
    var act = btn.getAttribute('data-act');
    if (act === 'open') openRecord(rec);
    else if (act === 'xlsx') doExport(rec);
    else if (act === 'next') {
      var n = S.emptyRecord(defaults);
      n.header = JSON.parse(JSON.stringify(rec.header));
      n.header.tanggal = new Date().toISOString().slice(0, 10);
      n.params = JSON.parse(JSON.stringify(rec.params));
      n.ttd = JSON.parse(JSON.stringify(rec.ttd));
      S.allItems().forEach(function (it) { n.items[it.key].prev = rec.items[it.key].akhir.slice(); });
      records.push(n); persist(); openRecord(n);
      toast('Hasil Sebelumnya diisi dari Kondisi Akhir formulir lama');
    }
    else if (act === 'del') {
      if (confirm('Hapus formulir ini? Tindakan tidak bisa dibatalkan.')) {
        records = records.filter(function (r) { return r.id !== id; });
        persist(); renderList();
        if (cloudOn()) C.remove(id).catch(function (e) { setBadge('err', e); toast('Hapus di cloud gagal: ' + (e.message || e)); });
      }
    }
  });

  $('btn-new').addEventListener('click', function () {
    var r = S.emptyRecord(defaults);
    records.push(r); persist(); openRecord(r);
  });

  /* ---------- Editor ---------- */
  function inputHtml(path, extra) {
    return '<input data-p="' + path + '" value="' + esc(getPath(current, path)) + '" ' + (extra || '') + '>';
  }

  function renderEditor() {
    // Header peralatan
    $('header-fields').innerHTML = S.HEADER.map(function (h) {
      var type = h.type === 'date' ? 'date' : 'text';
      var extra = 'type="' + type + '"' + (h.ph ? ' placeholder="' + esc(h.ph) + '"' : '') +
                  (h.inputmode ? ' inputmode="' + h.inputmode + '"' : '') + ' data-req="1"';
      return '<label class="field"><span class="lbl">' + esc(h.label) + ' *</span>' +
             inputHtml('header.' + h.key, extra) + '</label>';
    }).join('');
    ['serR', 'serS', 'serT'].forEach(function (k) {
      var el = document.querySelector('[data-p="header.' + k + '"]');
      el.value = current.header[k] || ''; el.setAttribute('data-req', '1');
    });
    ['catatan', 'ttd.manager', 'ttd.pengawas', 'ttd.pelaksana'].forEach(function (p) {
      document.querySelector('[data-p="' + p + '"]').value = getPath(current, p) || '';
    });

    // Item uji
    $('groups').innerHTML = '<h2 style="margin:4px 2px 10px;font-size:16px">2. Hasil Uji</h2>' +
      S.GROUPS.map(function (g) {
        var items = g.items.map(function (it) {
          var d = current.items[it.key];
          var params = '';
          if (it.rule === 'vac') params = '<div class="params">Tegangan nominal (Vn): ' + inputHtml('params.vnAC', 'inputmode="decimal"') + ' V</div>';
          if (it.rule === 'vdc') params = '<div class="params">Tegangan nominal (Vn): ' + inputHtml('params.vnDC', 'inputmode="decimal"') + ' V</div>';
          var rowset = function (cls, name, field, req) {
            return '<div class="rowset ' + cls + '"><div class="name">' + name + '</div>' +
              [0, 1, 2].map(function (i) {
                return '<input inputmode="decimal" data-p="items.' + it.key + '.' + field + '.' + i + '"' +
                  (req ? ' data-req="1"' : '') + ' value="' + esc(d[field][i]) + '" placeholder="' + 'RST'[i] + '">';
              }).join('') + '</div>';
          };
          return '<div class="item" data-item="' + it.key + '">' +
            '<div class="item-name">' + (it.sub ? it.sub + '. ' : '') + esc(it.label) +
              (it.unit ? ' <small>(' + esc(it.unit) + ')</small>' : '') +
              (it.note ? ' <small>' + esc(it.note) + '</small>' : '') + '</div>' +
            params +
            '<div class="rows">' +
              '<div class="rowset head"><div></div><div>R</div><div>S</div><div>T</div></div>' +
              rowset('prev', 'Hasil Sebelumnya', 'prev') +
              rowset('awal', 'Kondisi Awal', 'awal') +
              rowset('akhir', 'Kondisi Akhir', 'akhir', true) +
            '</div>' +
            '<div class="extra">' +
              '<label class="field tindakan"><span class="lbl">Tindakan</span>' + inputHtml('items.' + it.key + '.tindakan', 'maxlength="60" placeholder="mis. pembersihan, pengencangan"') + '</label>' +
              '<label class="field"><span class="lbl">Kesimpulan</span>' +
                '<select data-kes="' + it.key + '"><option value="">—</option><option>Baik</option><option>Tidak Baik</option></select>' +
                '<div class="autohint">' + (it.rule ? 'Otomatis dari acuan, bisa diubah' : 'Isi manual') + '</div></label>' +
            '</div></div>';
        }).join('');
        return '<div class="card"><div class="group-title"><span class="no">' + g.no + '</span><h3>' + esc(g.title) + '*</h3></div>' +
          (g.acuan ? '<div class="acuan">Acuan: <b>' + esc(g.acuan) + '</b></div>' : '<div class="acuan"></div>') + items + '</div>';
      }).join('');

    S.allItems().forEach(function (it) { paintKes(it.key); });
    paintRequired(); paintProgress();
  }

  function paintKes(key) {
    var sel = document.querySelector('select[data-kes="' + key + '"]'); if (!sel) return;
    sel.value = current.items[key].kes || '';
    sel.className = sel.value === 'Baik' ? 'kes-ok' : sel.value === 'Tidak Baik' ? 'kes-bad' : '';
  }
  function paintRequired() {
    document.querySelectorAll('[data-req="1"]').forEach(function (el) {
      el.classList.toggle('empty-req', !el.value.trim());
    });
  }
  function paintProgress() {
    var p = S.progress(current);
    $('progress-bar').style.width = p.pct + '%';
    $('progress-text').textContent = p.done + '/' + p.total + ' wajib (' + p.pct + '%)';
  }
  function recomputeAuto(rule) {
    S.allItems().forEach(function (it) {
      if (!it.rule || (rule && it.rule !== rule)) return;
      var d = current.items[it.key];
      if (!d.kesManual) { d.kes = S.evaluate(it, current); paintKes(it.key); }
    });
  }

  function onInput(e) {
    var el = e.target;
    var p = el.getAttribute && el.getAttribute('data-p');
    if (!p || !current) return;
    setPath(current, p, el.value);
    if (el.hasAttribute('data-req')) el.classList.toggle('empty-req', !el.value.trim());
    var m = /^items\.(\w+)\.akhir\./.exec(p);
    if (m) {
      var it = S.allItems().filter(function (x) { return x.key === m[1]; })[0];
      if (it.rule && !current.items[it.key].kesManual) { current.items[it.key].kes = S.evaluate(it, current); paintKes(it.key); }
    }
    if (p === 'params.vnAC') recomputeAuto('vac');
    if (p === 'params.vnDC') recomputeAuto('vdc');
    paintProgress(); scheduleSave();
  }
  function onChange(e) {
    var key = e.target.getAttribute && e.target.getAttribute('data-kes');
    if (!key) return;
    var d = current.items[key];
    d.kes = e.target.value;
    d.kesManual = e.target.value !== '';
    if (!d.kesManual) {       // dikosongkan -> kembali otomatis
      var it = S.allItems().filter(function (x) { return x.key === key; })[0];
      d.kes = S.evaluate(it, current);
    }
    paintKes(key); scheduleSave();
  }
  $('view-edit').addEventListener('input', onInput);
  $('view-edit').addEventListener('change', onChange);

  function openRecord(rec) {
    current = rec;
    $('view-list').hidden = true;
    $('view-edit').hidden = false; $('savebar').hidden = false;
    renderEditor();
    $('save-status').textContent = 'Tersimpan otomatis';
    window.scrollTo(0, 0);
  }

  $('btn-back').addEventListener('click', function () { clearTimeout(saveTimer); persist(); showList(); });

  $('btn-save-default').addEventListener('click', function () {
    defaults = {
      ultg: current.header.ultg, lokasi: current.header.lokasi,
      ttd: JSON.parse(JSON.stringify(current.ttd))
    };
    store(DKEY, defaults);
    toast('Default tersimpan: dipakai untuk formulir baru');
  });

  var quick = load(QKEY, false);
  $('quick-mode').checked = !!quick; document.body.classList.toggle('quick', !!quick);
  $('quick-mode').addEventListener('change', function (e) {
    document.body.classList.toggle('quick', e.target.checked); store(QKEY, e.target.checked);
  });

  /* ---------- Ekspor Excel ---------- */
  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function doExport(rec) {
    var miss = S.missing(rec);
    if (miss.length) {
      var list = miss.slice(0, 8).join('\n• ');
      if (!confirm('Formulir ini menandai SEMUA WAJIB DIISI, tetapi masih ada ' + miss.length + ' isian kosong:\n• ' + list +
                   (miss.length > 8 ? '\n• …' : '') + '\n\nTetap unduh Excel?')) return;
    }
    X.exportRecord(rec, 'blob').then(function (blob) {
      download(blob, X.fileName(rec)); toast('Excel diunduh');
    }).catch(function (err) { console.error(err); alert('Gagal membuat Excel: ' + err.message); });
  }
  $('btn-export').addEventListener('click', function () { clearTimeout(saveTimer); persist(); doExport(current); });

  /* ---------- Cadangan JSON ---------- */
  $('btn-backup').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify({ app: 'pms-fr04-trs16', version: 1, records: records, defaults: defaults }, null, 2)],
                        { type: 'application/json' });
    download(blob, 'cadangan-pms-' + new Date().toISOString().slice(0, 10) + '.json');
  });
  $('btn-import').addEventListener('click', function () { $('file-import').click(); });
  $('file-import').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var data = JSON.parse(rd.result);
        if (!data || !Array.isArray(data.records)) throw new Error('Format file tidak dikenali');
        var n = 0;
        data.records.forEach(function (r) {
          if (!r || !r.id) return;
          r = S.normalize(r);
          var i = records.findIndex(function (x) { return x.id === r.id; });
          if (i >= 0) records[i] = r; else records.push(r);
          n++;
        });
        persist(); renderList(); toast(n + ' formulir diimpor');
        if (cloudOn()) C.pushMany(records).catch(function (e) { setBadge('err', e); toast('Sinkron cloud gagal: ' + (e.message || e)); });
      } catch (err) { alert('Gagal impor: ' + err.message); }
      e.target.value = '';
    };
    rd.readAsText(f);
  });

  /* ---------- Cloud (Supabase) ---------- */
  function showCloudError(e) {
    var box = $('cloud-err'); if (!box) return;
    if (!e) { box.hidden = true; box.textContent = ''; return; }
    var x = (C && C.explain) ? C.explain(e) : { message: (e && e.message) || String(e), code: '', hint: '' };
    box.innerHTML = '<b>Cloud error: ' + esc(x.message) + (x.code ? ' <code>' + esc(x.code) + '</code>' : '') + '</b>' + esc(x.hint);
    box.hidden = false;
    $('cloud-badge').title = x.message;
  }
  function setBadge(state, err) {
    if (state === 'on' || state === '') showCloudError(null);
    if (state === 'err') showCloudError(err);
    var b = $('cloud-badge');
    b.className = 'badge-local' + (state === 'on' ? ' on' : state === 'err' ? ' err' : '');
    b.textContent = state === 'on' ? 'Cloud aktif' : state === 'err' ? 'Cloud error' : 'Data lokal';
  }
  function renderAuth() {
    var enabled = C && C.enabled(), logged = cloudOn(), pub = !!(C && C.publicMode());
    $('auth').hidden = !enabled || logged;
    $('cloudbar').hidden = !logged;
    $('btn-logout').hidden = pub;
    if (logged) { $('cloud-user').textContent = pub ? 'Mode publik (tanpa login) · data dibagi ke semua pengguna' : 'Masuk sebagai ' + C.user().email; setBadge('on'); }
    else setBadge('');
  }
  function authMsg(msg, err) { var m = $('auth-msg'); m.textContent = msg; m.classList.toggle('err', !!err); }

  // Gabungkan data lokal & cloud: yang terbaru (updatedAt) menang
  function syncAll(silent) {
    if (!cloudOn()) return Promise.resolve();
    return C.pullAll().then(function (rows) {
      var byId = {}; records.forEach(function (r) { byId[r.id] = r; });
      var cloudIds = {};
      rows.forEach(function (row) {
        cloudIds[row.id] = true;
        var local = byId[row.id], remote = row.data;
        if (!remote || !remote.id) return;
        remote = S.normalize(remote);
        if (!local) { records.push(remote); }
        else if (Date.parse(row.updated_at) > Date.parse(local.updatedAt || 0)) {
          records[records.indexOf(local)] = remote;
        }
      });
      var toPush = records.filter(function (r) {
        var row = rows.filter(function (x) { return x.id === r.id; })[0];
        return !row || Date.parse(r.updatedAt || 0) > Date.parse(row.updated_at);
      });
      store(KEY, records); renderList();
      return C.pushMany(toPush).then(function () {
        setBadge('on'); if (!silent) toast('Sinkron selesai (' + rows.length + ' dari cloud, ' + toPush.length + ' dikirim)');
      });
    }).catch(function (e) {
      console.error(e); setBadge('err', e); toast('Sinkron gagal: ' + (e.message || e));
    });
  }

  function doAuth(kind) {
    var email = $('auth-email').value.trim(), pass = $('auth-pass').value;
    if (!email || pass.length < 6) { authMsg('Isi email dan password (min. 6 karakter).', true); return; }
    authMsg('Memproses…');
    var p = kind === 'login' ? C.signIn(email, pass) : C.signUp(email, pass);
    p.then(function (r) {
      if (kind === 'signup' && r && r.needsConfirm) { authMsg('Pendaftaran berhasil. Cek email untuk konfirmasi, lalu klik Masuk.'); return; }
      $('auth-pass').value = ''; authMsg(''); renderAuth(); return syncAll();
    }).catch(function (e) { authMsg('Gagal: ' + (e.message || e), true); });
  }
  $('btn-login').addEventListener('click', function () { doAuth('login'); });
  $('btn-signup').addEventListener('click', function () { doAuth('signup'); });
  $('btn-sync').addEventListener('click', function () { syncAll(false); });
  $('btn-logout').addEventListener('click', function () { C.signOut().then(renderAuth); });

  showList();
  if (C && C.enabled()) {
    C.init().then(function () { renderAuth(); return syncAll(true); })
     .catch(function (e) { console.error(e); setBadge('err', e); });
  }
})();

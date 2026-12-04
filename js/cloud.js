/* Lapisan Supabase: login (email + password) dan sinkronisasi formulir.
 * localStorage tetap menjadi cache utama, jadi aplikasi tetap bisa dipakai saat offline. */
(function (root) {
  'use strict';
  var cfg = root.PMS_CONFIG || {};
  var client = null, user = null;

  function enabled() { return !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && root.supabase); }

  // Cloud dianggap aktif jika mode publik menyala, atau user sudah login
  function active() { return enabled() && !!client && (!!cfg.PUBLIC_MODE || !!user); }

  function init() {
    if (!enabled()) return Promise.resolve(null);
    client = root.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    if (cfg.PUBLIC_MODE) return Promise.resolve(null);   // tanpa login
    return client.auth.getSession().then(function (r) {
      user = r.data.session ? r.data.session.user : null;
      return user;
    });
  }

  function signIn(email, password) {
    return client.auth.signInWithPassword({ email: email, password: password }).then(function (r) {
      if (r.error) throw r.error;
      user = r.data.user; return user;
    });
  }
  function signUp(email, password) {
    return client.auth.signUp({ email: email, password: password }).then(function (r) {
      if (r.error) throw r.error;
      user = r.data.session ? r.data.user : null;   // null jika perlu konfirmasi email
      return { user: user, needsConfirm: !r.data.session };
    });
  }
  function signOut() {
    return client.auth.signOut().then(function () { user = null; });
  }

  function toRow(rec) {
    var h = rec.header || {};
    return {
      id: rec.id,
      lokasi: h.lokasi || null,
      bay: h.bay || null,
      tanggal: /^\d{4}-\d{2}-\d{2}$/.test(h.tanggal || '') ? h.tanggal : null,
      data: rec,
      updated_at: rec.updatedAt || new Date().toISOString()
    };
  }

  function push(rec) {
    return client.from('pms_records').upsert(toRow(rec), { onConflict: 'id' }).then(function (r) {
      if (r.error) throw r.error;
    });
  }
  function pushMany(recs) {
    if (!recs.length) return Promise.resolve();
    return client.from('pms_records').upsert(recs.map(toRow), { onConflict: 'id' }).then(function (r) {
      if (r.error) throw r.error;
    });
  }
  function remove(id) {
    return client.from('pms_records').delete().eq('id', id).then(function (r) {
      if (r.error) throw r.error;
    });
  }
  function pullAll() {
    return client.from('pms_records').select('id,updated_at,data').order('updated_at', { ascending: false })
      .then(function (r) {
        if (r.error) throw r.error;
        return r.data || [];
      });
  }

  // Terjemahkan error Supabase menjadi pesan + saran perbaikan (Bahasa Indonesia)
  function explain(e) {
    var raw = (e && (e.message || e.error_description)) || String(e || 'Error tidak diketahui');
    var code = (e && e.code) || '';
    var low = raw.toLowerCase();
    var hint;
    if (code === 'PGRST205' || low.indexOf('could not find the table') >= 0 || low.indexOf('schema cache') >= 0 || code === '42P01') {
      hint = 'Tabel pms_records belum ada. Jalankan supabase/schema-public.sql di Supabase > SQL Editor, lalu muat ulang web.';
    } else if (code === '42501' || low.indexOf('row-level security') >= 0 || low.indexOf('permission denied') >= 0) {
      hint = 'Akses ditolak oleh RLS. Jalankan supabase/schema-public.sql (mode publik) agar policy pms_public_all dibuat.';
    } else if (code === '23502' || low.indexOf('violates not-null') >= 0) {
      hint = 'Kolom owner masih wajib diisi. Jalankan supabase/schema-public.sql, bagian yang melonggarkan kolom owner.';
    } else if (low.indexOf('invalid api key') >= 0 || low.indexOf('jwt') >= 0 || code === 'PGRST301' || low.indexOf('apikey') >= 0) {
      hint = 'API key tidak diterima. Cocokkan SUPABASE_URL dan SUPABASE_ANON_KEY di js/config.js dengan Project Settings > API. Jika memakai key sb_publishable, coba anon key lama (eyJ...).';
    } else if (low.indexOf('failed to fetch') >= 0 || low.indexOf('networkerror') >= 0 || low.indexOf('load failed') >= 0) {
      hint = 'Tidak bisa menjangkau Supabase. Periksa koneksi internet, kebenaran SUPABASE_URL, dan apakah project sedang Paused (Restore project di dashboard).';
    } else {
      hint = 'Buka Console browser (F12) untuk detail, lalu cocokkan dengan pengaturan project Supabase.';
    }
    return { message: raw, code: code, hint: hint };
  }

  root.PMS_CLOUD = {
    explain: explain,
    enabled: enabled, active: active, publicMode: function () { return !!cfg.PUBLIC_MODE; }, init: init, signIn: signIn, signUp: signUp, signOut: signOut,
    push: push, pushMany: pushMany, remove: remove, pullAll: pullAll,
    user: function () { return user; }
  };
})(typeof window !== 'undefined' ? window : globalThis);

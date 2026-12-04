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

  root.PMS_CLOUD = {
    enabled: enabled, active: active, publicMode: function () { return !!cfg.PUBLIC_MODE; }, init: init, signIn: signIn, signUp: signUp, signOut: signOut,
    push: push, pushMany: pushMany, remove: remove, pullAll: pullAll,
    user: function () { return user; }
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* Konfigurasi Supabase.
 * SUPABASE_URL      -> Project URL
 * SUPABASE_ANON_KEY -> publishable key (sb_publishable_...) atau anon key lama
 * JANGAN pernah memasukkan secret key / service_role key ke file ini.
 *
 * PUBLIC_MODE: true  = tanpa login, siapa pun yang membuka web bisa melihat/mengubah data bersama.
 *              false = wajib login (email + password), pakai supabase/schema.sql. */
window.PMS_CONFIG = {
  SUPABASE_URL: 'https://pxvdhkclizikpdugtkyd.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_ufSXTNVsJC_p9sQRKXdS9A_m94_Hh2B',
  PUBLIC_MODE: true
};

# Input Hasil Uji PMS (FR.04-TRS.16)

Aplikasi web sederhana untuk mengisi **Lembar Hasil Pemeliharaan Pengujian/Pengukuran PMS**
(Disconnecting Switch), lalu mengunduhnya sebagai **file Excel dengan format template asli**
(logo, border, dan pengaturan cetak tetap sama).

- Tanpa server dan tanpa build: HTML + JavaScript biasa.
- Data tersimpan di browser perangkat (localStorage); ada fitur cadangan/impor JSON.
- Opsional: sinkronisasi antar perangkat/tim lewat **Supabase** (lihat bagian di bawah).
- Bisa dibuka langsung dari `index.html` (offline) atau di-host di GitHub Pages.

## Cara deploy ke GitHub Pages
1. Buat repository baru di GitHub, lalu unggah seluruh isi ZIP ini ke branch `main`
   (`index.html` harus berada di root repository; folder `.github` ikut diunggah).
2. Buka **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Setiap push ke `main` akan men-deploy otomatis (lihat tab **Actions**).
   Alamat: `https://<username>.github.io/<nama-repo>/`

Alternatif tanpa Actions: Settings → Pages → Source: *Deploy from a branch* → `main` / `/ (root)`.

## Struktur
| File | Fungsi |
|---|---|
| `index.html`, `css/style.css` | Tampilan |
| `js/schema.js` | Daftar item uji, pemetaan ke sel Excel, aturan kesimpulan otomatis |
| `js/export.js` | Mengisi template Excel (edit XML sheet) |
| `js/app.js` | Daftar formulir, editor, autosave, cadangan |
| `js/template-data.js` | Template Excel asli (base64) |
| `js/config.js` | URL & anon key Supabase (isi sendiri) |
| `js/cloud.js` | Login dan sinkronisasi ke Supabase |
| `supabase/schema-public.sql` | Tabel + akses publik tanpa login (sementara) |
| `supabase/schema.sql` | Tabel + Row Level Security dengan login |
| `vendor/supabase.js` | supabase-js 2.45.4 (MIT) |
| `vendor/jszip.min.js` | JSZip 3.10.1 (MIT) |

## Pemetaan sel Excel
Header: ULTG `F9`, Lokasi GI `F10`, Bay `F11`, Tanggal `F12`, Merk `K9`, Type `K10`, Teg.Nom `K11`,
Thn Buat `Q9`, Thn Operasi `Q10`, No. Seri `Q11`.
Hasil uji (per baris item): Hasil Sebelumnya `H–J`, Kondisi Awal `K–M`, Tindakan `N`,
Kondisi Akhir `O–Q`, Kesimpulan `R`. Catatan `A37`, nama penandatangan `H43`, `L43`, `P43`.
Semua ada di `js/schema.js`.

## Mengganti template
Ganti isi `js/template-data.js` dengan base64 template baru
(`base64 -w0 template.xlsx`), lalu sesuaikan pemetaan sel di `js/schema.js` bila tata letaknya berubah.

## Mode publik (tanpa login) — default saat ini
1. Buat project Supabase, lalu jalankan `supabase/schema-public.sql` di **SQL Editor**.
2. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` di `js/config.js` (`PUBLIC_MODE: true`).
3. Commit & push. Semua orang yang membuka web otomatis tersambung ke cloud, tanpa login.
Peringatan: siapa pun bisa melihat, mengubah, dan menghapus semua data. Untuk beralih ke login nanti:
set `PUBLIC_MODE: false` lalu jalankan `supabase/schema.sql` dan ikuti langkah di bawah.

## Menghubungkan ke Supabase (mode login)
1. Buat project di <https://supabase.com>.
2. **SQL Editor → New query**, tempel isi `supabase/schema.sql`, lalu **Run**.
3. **Project Settings → API**: salin *Project URL* dan *anon public key* ke `js/config.js`.
   Jangan memakai `service_role` key di file ini.
4. **Authentication → Providers → Email** harus aktif. Jika tidak ingin konfirmasi email saat uji coba,
   matikan *Confirm email*. Anda juga bisa membuat user lewat **Authentication → Users → Add user**
   (lebih aman jika pendaftaran bebas tidak diinginkan; matikan *Allow new users to sign up* di pengaturan Auth).
5. **Authentication → URL Configuration**: isi *Site URL* dengan alamat GitHub Pages Anda.
6. Commit dan push `js/config.js`. Buka aplikasi, lalu masuk dengan email dan password.

Cara kerja sinkronisasi: data tetap disimpan lokal terlebih dahulu (aplikasi tetap jalan saat offline),
lalu dikirim ke tabel `pms_records` setiap ada perubahan. Saat login atau menekan **Sinkronkan**, data lokal
dan cloud digabung berdasarkan waktu ubah terbaru (updatedAt). Model akses bawaan: semua user yang sudah login
berbagi data (tim); hapus hanya oleh pembuat formulir. Ubah di `supabase/schema.sql` bila perlu.

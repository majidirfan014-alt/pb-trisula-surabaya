# Rencana Migrasi Data ke Supabase — PB Trisula Surabaya

Status: **DISETUJUI - menunggu Anda menjalankan berkas SQL** di Supabase.
Skema, RLS, Storage, dan pemetaan Auth sudah ditulis lengkap di
`supabase/migrations/`. Belum ada perubahan yang diterapkan ke proyek
Supabase; menjalankan SQL harus dilakukan Anda lewat panel Supabase.

Keputusan yang sudah dikonfirmasi:
1. Autentikasi: **Supabase Auth + "atur kata sandi baru sekali"**.
2. Kata sandi Superadmin: **disetel lewat panel Supabase**.
3. Akun `superadmin` & `galohganteng`: **wajib reset** (sandi lamanya pernah
   tertulis di kode sehingga dianggap bocor).
4. Data lama (184 baris `dokumen`): **dipindahkan apa adanya**.
5. Bagian belum aman: **ikuti rekomendasi** (verifikasi hash lewat RPC
   `security definer`, `anon` tidak pernah bisa membaca hash).
6. Substitusi variabel lingkungan Vercel: **ya** (sudah dibuat -
   `tools/generate-env.js` + `vercel.json`).

Tanggal: 2026-12-08

---

## 1. Mengapa data tidak muncul di laptop lain

Aplikasi menyimpan hampir semua data di **browser** (`localStorage` + `IndexedDB`),
yang terikat pada perangkat + alamat situs. Supabase baru dipakai untuk sebagian kecil
data lewat satu tabel generik `dokumen` (koleksi, id, data jsonb) + bucket `foto`.

Koleksi yang sudah tersinkron otomatis ke Supabase saat ini hanya 6:
`users`, `athletes`, `matches`, `logbook_entries`, `jadwal_sesi`, `lokasi_latihan`
(ditambah `landing`, `ringkasan`, `foto_landing` untuk landing page).

Sisanya (kehadiran, tes fisik, monitoring, keuangan, parameter, kategori, menu,
penghitung ID, dan **seluruh modul Ekstrakurikuler**) hanya ada di browser perangkat
yang mengisinya. Itu sebabnya data yang diisi di laptop A tidak muncul di laptop B.

---

## 2. Tabel yang akan dibuat (Postgres / Supabase)

Semua tabel memakai `id text primary key` (ID tetap: `TRS001`, `EKS-001`, `loc_*`,
`ses_*`), kolom audit `diinputOleh jsonb`, `dibuatPada timestamptz`,
`diperbaruiPada timestamptz`, dan kunci asing yang benar.

### Modul PB Trisula

| Tabel | Isi | Kunci asing / catatan |
|---|---|---|
| `profil` | akun & peran (superadmin, asisten, atlet) | `userId` = `auth.users.id`; kolom `peran`, `idAtlet` |
| `atlet` | biodata atlet | `id` = `TRS###` |
| `dokumen_atlet` | KK, akte, ijazah, sertifikat, lisensi | `atletId`, `profilId` -> path Storage privat |
| `kehadiran` | absensi atlet per tanggal | `atletId`, `tanggal` unique per atlet |
| `absensi_asisten` | absensi asisten pelatih | `profilId` |
| `logbook` | logbook latihan | `atletId` |
| `parameter_logbook` | **master** parameter (`lp1..lp11`) | tanpa duplikasi |
| `nilai_parameter` | nilai per parameter per logbook | `logbookId`, `parameterId` |
| `tes_fisik` | hasil tes fisik | `atletId`, `jenisId` |
| `jenis_tes` | **master** jenis tes fisik | tanpa duplikasi |
| `monitoring` | monitoring atlet | `atletId` |
| `pertandingan` | hasil pertandingan | `atletId`, `atletId2`, `kategoriId` |
| `kategori_pertandingan` | **master** kategori usia + custom | tanpa duplikasi |
| `tagihan` | tagihan/SPP per atlet | `atletId`, `jenisTagihanId` |
| `jenis_tagihan` | **master** jenis tagihan | tanpa duplikasi |
| `pembayaran` | pembayaran + kuitansi | `tagihanId`, `atletId` |
| `rekening` | **master** rekening bank | tanpa duplikasi |
| `audit_keuangan` | log audit keuangan | — |
| `jadwal_sesi` | sesi latihan & kuota | `lokasiId` |
| `lokasi_latihan` | **master** lokasi | tanpa duplikasi |
| `jadwal_atlet` | penempatan atlet pada sesi | `atletId`, `sesiId` |
| `riwayat_jadwal` | riwayat perubahan jadwal (sumber notifikasi) | `atletId` |
| `notifikasi` | notifikasi per pengguna | `profilId` |
| `menu_config` | **master** susunan menu admin | tanpa duplikasi |
| `pengaturan_landing` | **master** pengaturan landing page (1 baris) | foto/logo -> Storage publik |
| `riwayat_aktivitas` | audit trail aplikasi | — |

### Modul Ekstrakurikuler

| Tabel | Isi | Kunci asing / catatan |
|---|---|---|
| `eks_sekolah` | sekolah + akun login | `id` = `sekolah_*` |
| `eks_guru` | guru | `sekolahId` |
| `eks_pelatih` | pelatih ekskul | many-to-many ke sekolah |
| `eks_siswa` | siswa | `id` = `EKS-###`, `sekolahId` |
| `eks_parameter` | **master** parameter penilaian | tanpa duplikasi |
| `eks_kategori` | **master** kategori pertandingan | tanpa duplikasi |
| `eks_penilaian` | penilaian per siswa per tanggal | `siswaId` + `tanggal` unique |
| `eks_nilai` | nilai per parameter (1-10) | `penilaianId`, `parameterId` |
| `eks_absensi` | absensi ekskul | `siswaId` + `tanggal` unique |
| `eks_jurnal` | jurnal harian | `sekolahId` + `tanggal` unique |
| `eks_pertandingan` | pertandingan ekskul | — |
| `eks_pengaturan` | **master** grade A-E + hak akses role (1 baris) | tanpa duplikasi |
| `eks_aktivitas` | log aktivitas pengelolaan user | — |

### Penghitung ID di sisi database

Dibuat sebagai **sequence + fungsi dengan `pg_advisory_xact_lock`** supaya tidak
bentrok saat dua orang mendaftar bersamaan:

- `next_atlet_id()` -> `TRS001`, `TRS002`, ...
- `next_siswa_id()` -> `EKS-001`, `EKS-002`, ...
- `next_nomor_tagihan()` -> `TAG-YYYYMM-0001`
- `next_nomor_kuitansi()` -> `KWT-YYYYMM-0001`

Semua nomor diambil dari sequence di server, bukan dari `localStorage`
(`pbts_seq` / `ekskul_seq` akan dihapus).

---

## 3. Supabase Storage

| Bucket | Akses | Isi |
|---|---|---|
| `landing-publik` | **public read** | kolase, galeri, logo landing page |
| `dokumen-privat` | **private**, dibuka lewat signed URL (berlaku beberapa menit) | KK, akte, ijazah, sertifikat, lisensi, foto profil, bukti bayar, foto jurnal |

- Unggah di sisi browser memakai kompresi (yang sudah ada di `js/docs.js`) dan
  selalu menghentikan spinner (ditangani lewat `finally`).
- Bucket `foto` lama ditandai usang; isinya dipindahkan ke dua bucket di atas.

---

## 4. Kebijakan akses (Row Level Security)

RLS **diaktifkan di semua tabel**. Ringkasan peran:

| Peran | Boleh baca | Boled tulis |
|---|---|---|
| Superadmin | semua | semua |
| Asisten | semua atlet | absensi, logbook, input pertandingan, profil sendiri |
| Atlet | hanya data miliknya (kehadiran, nilai, tagihan, jadwal, profil) | profil sendiri (terbatas) + pilih jadwal |
| Pelatih Ekskul | semua data ekskul | semua data ekskul |
| Sekolah / Guru / Siswa (ekskul) | data sekolahnya sendiri | **tidak bisa menulis** (hanya-lihat) |
| Pengunjung publik (`anon`) | konfigurasi & foto landing, hitungan jumlah atlet & asisten | **hanya INSERT** pendaftaran (status `menunggu`) |

### Bagian yang TIDAK aman setelah migrasi (perlu keputusan Anda)

1. Tabel `profil` menyimpan hash kata sandi selama masa transisi Supabase Auth.
   Pilihan: (a) pindah penuh ke Supabase Auth (hash dihapus), atau (b) tetap pakai
   hash di tabel tetapi **tidak bisa dibaca `anon`** dan diverifikasi lewat
   RPC `security definer`.
2. Pendaftaran publik (`register.html`, `ekskul-daftar.html`) menulis langsung ke
   tabel lewat `anon`. Aman hanya bila RLS membatasi INSERT ke baris berstatus
   `menunggu` dan kolom sensitif tidak bisa diisi sembarang.

---

## 5. Dampak pada login / autentikasi

**Pilihan yang diusulkan: Supabase Auth + pemetaan nama pengguna ke email internal.**

- Nama pengguna `budi` -> `budi@pbtrisula.local` (hanya untuk Supabase Auth;
  tidak pernah ditampilkan atau dikirim ke email sungguhan).
- Peran disimpan di tabel `profil` (bukan di JWT), dibaca setelah login.
- Pembuatan akun oleh Superadmin dan reset kata sandi dilakukan lewat **Edge
  Function**; `service_role key` hanya ada di sisi server, tidak pernah di klien.

**Dampak pada akun yang sudah ada:**

- Hash SHA-256 lama **tidak bisa dimigrasi** ke Supabase Auth (bukan format bcrypt
  yang dipakai Supabase).
- Karena itu setiap akun yang sudah ada perlu **mengatur kata sandi baru sekali**.
  Akan disediakan alur "Atur kata sandi baru" + tombol reset oleh Superadmin.
- Akun Superadmin dibuat lewat panel Supabase / skrip yang menanyakan input kata
  sandi secara interaktif. **Tidak ada kata sandi yang ditulis di kode/repository.**
- Kata sandi lama yang pernah tertulis di kode sudah dihapus dari repository dan
  **tidak dipakai lagi**. Akun terkait wajib disetel ulang.

**Alternatif (bila Anda tidak ingin Supabase Auth):** verifikasi kredensial tetap di
tabel, tetapi lewat RPC `security definer` di server sehingga `anon` tidak pernah
bisa membaca hash. Lebih sederhana, tetapi tidak mendapat fitur reset/2FA Supabase.

---

## 6. Kode aplikasi

- Satu **lapisan akses data** (`js/data-api.js`) berisi fungsi baca/tulis per entitas.
  Seluruh `Store.*`, `EkskulStore.*`, `FileStore` untuk data bisnis dialihkan ke situ.
- `localStorage` hanya untuk preferensi UI kecil (tab terakhir) dan sesi login.
- Konfigurasi klien hanya `SUPABASE_URL` + `SUPABASE_ANON_KEY` (publik).
  **`service_role` tidak pernah masuk klien.**
- Data selalu segar: ambil ulang saat halaman dibuka, Supabase Realtime (atau
  polling 30 detik + penyegaran saat tab aktif), tanpa cache data bisnis di
  service worker.
- Kondisi offline/gagal: pesan jelas + tombol "Coba lagi", tidak menampilkan data
  kosong yang menyesatkan.

---

## 7. Tahap 2 — menyelamatkan data yang sudah terlanjur diisi di browser

- Tombol **"Impor Data Lokal ke Supabase"** (Superadmin): memindai `localStorage`
  + `IndexedDB`, menampilkan ringkasan jumlah per jenis, minta konfirmasi, lalu
  impor dengan kemajuan.
- **Idempoten & aman**: upsert berdasarkan ID asli, lewati data yang sudah ada dan
  lebih baru, cegah duplikasi, bentrok ID (dua laptop sama-sama membuat `TRS004`)
  diberi ID baru berurutan + menyimpan pemetaan ID lama -> baru, dan menulis
  laporan impor (berhasil / dilewati / bentrok).
- Setelah impor: data lokal ditandai "sudah diimpor" (tidak dihapus otomatis),
  tersedia tombol **"Bersihkan data lokal"** dengan konfirmasi.
- Alat yang sama menerima **berkas JSON hasil "Ekspor Cadangan (JSON)"** untuk
  laptop yang tidak bisa membuka situs hasil deploy.

---

## 8. Urutan implementasi setelah konfirmasi

1. Terapkan file migrasi SQL ke proyek Supabase (via SQL editor / CLI) — **hanya
   setelah Anda konfirmasi**.
2. Aktifkan RLS + kebijakan per role.
3. Buat bucket Storage + kebijakan.
4. Buat akun Superadmin lewat skrip interaktif.
5. Ubah kode aplikasi ke lapisan akses data baru + Supabase Auth.
6. Sediakan alur "Atur kata sandi baru" + reset oleh Superadmin.
7. Bangun alat impor Tahap 2.
8. Uji lintas perangkat + uji keamanan, lalu commit & push.

---

## 9. Keputusan yang saya butuhkan dari Anda

1. **Autentikasi**: Supabase Auth + "atur kata sandi baru sekali" (disarankan),
   atau verifikasi hash lewat RPC `security definer`?
2. **Kata sandi Superadmin**: set lewat panel Supabase atau lewat skrip interaktif?
3. **Akun `galohganteng` (Pelatih Ekskul)**: kata sandi lamanya sudah pernah tertulis
   di kode/repository sehingga dianggap bocor. Saya sarankan reset. Setuju?
4. **Data contoh/dummy di Supabase** (184 baris `dokumen`, termasuk 36 tes fisik &
   18 monitoring yang tidak tersinkron): dipindahkan apa adanya, atau dibersihkan
   dulu sebelum migrasi?
5. **Vercel**: apakah proyek ini sudah tertaut ke repository? Saya butuh
   `SUPABASE_URL` dan `SUPABASE_ANON_KEY` dipasang sebagai variabel lingkungan
   (saat ini keduanya masih ditulis langsung di `js/cloud.js`).

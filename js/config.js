var CONFIG = {
  APP_NAME: 'PB TRISULA SURABAYA',
  SHORT_NAME: 'PB Trisula',
  TAGLINE: 'Pantau kehadiran, fisik, logbook, dan prestasi atlet dalam satu tempat.',
  PREFIX: 'pbts_',
  SESSION_HOURS: 168,
  // Nomor build aplikasi - ditampilkan kecil di bilah atas supaya versi yang
  // dipakai tiap perangkat mudah dibandingkan saat menelusuri masalah sinkron.
  VERSI_APLIKASI: '2026.12.09-1',
  // Membuat akun Pelatih Kepala awal saat penyimpanan masih kosong.
  // Tidak ada lagi data contoh (akun/atlet/demo) yang dibuat otomatis.
  SEED_AWAL: true,
  DOKUMEN_MAX_MB: 2,
  /* Batas unggahan berkas (seragam untuk semua form pendaftaran):
     - gambar: file asli maks 10 MB, lalu dikompres otomatis di browser
       hingga hasilnya di bawah 2 MB (lebar sisi terpanjang maks 1600 px)
     - PDF: maks 5 MB, disimpan apa adanya tanpa kompresi */
  UPLOAD_GAMBAR_MAKS_MB: 10,
  UPLOAD_GAMBAR_HASIL_MB: 2,
  UPLOAD_PDF_MAKS_MB: 5,
  UPLOAD_MAX_PX: 1600,
  UPLOAD_TIMEOUT_DTK: 15,
  DOKUMEN_TEMPLATE: 'assets/template-surat-kebenaran-usia.pdf',
  GALERI_FOLDER: 'assets/galeri',
  LANDING_KATEGORI: ['Pelatih', 'Atlet', 'Latihan', 'Pertandingan'],
  LANDING_DEFAULT: {
    merek: {
      nama: 'PB TRISULA SURABAYA',
      sub: 'Monitoring Atlet',
      logo: 'assets/logo-pb-trisula.png'
    },
    kontak: {
      phone: '0812-3456-7890',
      phoneLink: '+6281234567890',
      // Daftar nomor telepon/WhatsApp (maksimal 5 baris). Field phone/
      // phoneLink tetap diisi dari nomor pertama untuk kompatibilitas lama.
      nomor: [{ label: '', tampil: '0812-3456-7890', tautan: '+6281234567890' }],
      email: 'pbtrisulasurabaya@gmail.com',
      alamatSingkat: 'Surabaya'
    },
    sosmed: [
      { nama: 'Instagram', ikon: 'instagram', url: 'https://instagram.com/pbtrisulasurabaya' },
      { nama: 'Facebook', ikon: 'facebook', url: 'https://facebook.com/pbtrisulasurabaya' },
      { nama: 'YouTube', ikon: 'youtube', url: 'https://youtube.com/@pbtrisulasurabaya' },
      { nama: 'WhatsApp', ikon: 'whatsapp', url: 'https://wa.me/6281234567890' }
    ],
    hero: {
      badge: 'Klub Bulutangkis · Surabaya',
      judul1: 'PB TRISULA',
      judul2: 'SURABAYA',
      subjudul: 'Badminton School',
      deskripsi: 'Pantau kehadiran, kondisi fisik, logbook latihan, dan hasil pertandingan setiap atlet dalam satu tempat, sederhana, cepat, dan bisa dibuka dari HP.',
      tombolUtama: 'Daftar Sekarang',
      tombolKedua: 'Masuk',
      tombolNavbar: 'Daftar'
    },
    kolase: [
      { file: '', caption: 'Keluarga Besar PB Trisula Surabaya', alt: 'Foto bersama pelatih dan atlet PB Trisula Surabaya' },
      { file: '', caption: 'Tim Pelatih', alt: 'Pelatih PB Trisula Surabaya' },
      { file: '', caption: 'Latihan Rutin', alt: 'Atlet PB Trisula Surabaya berlatih' },
      { file: '', caption: 'Kebersamaan Tim', alt: 'Kebersamaan atlet PB Trisula Surabaya' }
    ],
    marquee: [
      'Monitoring Atlet', 'Kehadiran', 'Tes Fisik', 'Logbook Latihan',
      'Hasil Pertandingan', 'Perkembangan Atlet', 'Badminton School'
    ],
    galeri: [],
    tentang: {
      judul: 'Tentang PB Trisula Surabaya',
      teks1: 'PB Trisula Surabaya adalah klub bulutangkis yang membina atlet usia sekolah hingga junior. Kami percaya pembinaan yang baik lahir dari data yang rapi: siapa yang hadir, bagaimana kondisi fisiknya, apa yang dilatih hari ini, dan bagaimana hasil pertandingannya.',
      teks2: 'Website ini dibuat agar pelatih kepala, asisten pelatih, dan atlet memiliki satu sumber data yang sama — tanpa catatan manual yang tercecer.',
      judulKartu: 'Cara kerjanya',
      langkah1: '1. Daftar|Calon atlet mengisi formulir, ID atlet (TRS001, dst.) langsung diberikan.',
      langkah2: '2. Latihan|Asisten pelatih mengabsen dan mengisi logbook latihan harian.',
      langkah3: '3. Pantau|Pelatih kepala memantau kondisi atlet, atlet melihat perkembangannya sendiri.',
      jam: 'Selasa & Jumat, 16.00 - 18.00 WIB',
      lokasi: 'GOR Surabaya, Jl. Kertajaya Indah No. 12, Surabaya',
      tombol: 'Daftar sebagai Atlet'
    },
    footer: {
      teks: 'Monitoring atlet: kehadiran, tes fisik, logbook latihan, dan hasil pertandingan dalam satu aplikasi sederhana.',
      hakCipta: '© 2026 PB Trisula Surabaya. Data disimpan di perangkat Anda untuk versi lokal ini.'
    }
  },
  STATUS_KEHADIRAN: ['Hadir', 'Izin', 'Sakit', 'Tidak Hadir'],
  GENDER: ['Laki-laki', 'Perempuan'],
  AGAMA: ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu', 'Lainnya'],
  KATEGORI_PEMBAYARAN: ['SPP', 'Pertandingan', 'Persahabatan'],
  KATEGORI_PERTANDINGAN: ['Tournament', 'Friendly Match'],
  STATUS_PEMBAYARAN: [
    { value: 'lunas', label: 'Lunas' },
    { value: 'belum', label: 'Belum Lunas' }
  ],
  // Status keanggotaan atlet. 'aktif' = muncul di pilihan atlet untuk input
  // baru; 'cuti' = izin sementara (akun masih bisa masuk); 'nonaktif' dan
  // 'berhenti' = akun diblokir login. Data lama tanpa field dianggap 'aktif'.
  STATUS_ATLET: [
    { value: 'aktif', label: 'Aktif' },
    { value: 'nonaktif', label: 'Non-Aktif' },
    { value: 'cuti', label: 'Cuti' },
    { value: 'berhenti', label: 'Berhenti' }
  ],
  // Jenis latihan atlet (pengganti NISN pada form pendaftaran/admin).
  JENIS_LATIHAN: [
    { value: 'club', label: 'Club' },
    { value: 'private', label: 'Private' }
  ],
  // Daftar ikon yang bisa dipilih untuk menu admin
  ICON_MENU: ['home', 'users', 'calendar', 'activity', 'clipboard', 'trophy', 'chart',
    'target', 'settings', 'user', 'star', 'eye', 'info', 'alert', 'save', 'refresh',
    'search', 'menu', 'check', 'x', 'logout', 'edit', 'trash', 'plus', 'close', 'arrowLeft', 'bell'],
  // Susunan menu default role Pelatih Kepala / Admin.
  // Disalin ke koleksi "menu_config" saat pertama kali dipakai, lalu bisa
  // diubah dari menu Setting (nama, ikon, urutan, tampil/sembunyi, hapus).
  // urutan pecahan menyisipkan menu baru di antara menu lama tanpa merombak
  // nomor yang sudah tersimpan.
  MENU_ADMIN_DEFAULT: [
    { id: 'beranda', label: 'Beranda', short: 'Beranda', icon: 'home', bottom: true, urutan: 1, aktif: true },
    { id: 'aktivitas-notifikasi', label: 'Aktivitas & Notifikasi', short: 'Aktivitas', icon: 'bell', bottom: false, urutan: 1.5, aktif: true },
    { id: 'daftar-atlet', label: 'Daftar Atlet', short: 'Atlet', icon: 'users', bottom: false, urutan: 2, aktif: true },
    { id: 'kelola-jadwal', label: 'Kelola Jadwal & Kuota', short: 'Kelola Jadwal', icon: 'calendar', bottom: false, urutan: 2.5, aktif: true },
    { id: 'kehadiran', label: 'Kehadiran', short: 'Kehadiran', icon: 'calendar', bottom: true, urutan: 3, aktif: true },
    { id: 'riwayat-jadwal', label: 'Riwayat Perubahan Jadwal', short: 'Riwayat Jadwal', icon: 'clipboard', bottom: false, urutan: 3.5, aktif: true },
    { id: 'tes-fisik', label: 'Tes Fisik', short: 'Tes Fisik', icon: 'activity', bottom: false, urutan: 4, aktif: true },
    { id: 'logbook', label: 'Logbook', short: 'Logbook', icon: 'clipboard', bottom: true, urutan: 5, aktif: true },
    { id: 'monitoring', label: 'Monitoring', short: 'Monitoring', icon: 'chart', bottom: true, urutan: 6, aktif: true },
    { id: 'pertandingan', label: 'Pertandingan', short: 'Pertandingan', icon: 'trophy', bottom: true, urutan: 7, aktif: true },
    { id: 'pengguna', label: 'Pengguna', short: 'Pengguna', icon: 'settings', bottom: false, urutan: 8, aktif: true },
    { id: 'keuangan', label: 'Keuangan & Iuran', short: 'Keuangan', icon: 'save', bottom: false, urutan: 9, aktif: true },
    { id: 'landing-page', label: 'Landing Page', short: 'Landing', icon: 'eye', bottom: false, urutan: 10, aktif: true },
    { id: 'setting', label: 'Setting', short: 'Setting', icon: 'settings', bottom: false, urutan: 11, aktif: true, kunci: true }
  ],
  ROLE_LABEL: {
    pelatih_kepala: 'Pelatih Kepala',
    asisten: 'Asisten Pelatih',
    atlet: 'Atlet'
  },
  BMI_CATEGORIES: [
    { max: 18.5, label: 'Kurus', tone: 'warn' },
    { max: 25, label: 'Normal', tone: 'ok' },
    { max: 30, label: 'Berlebih', tone: 'warn' },
    { max: 999, label: 'Obesitas', tone: 'danger' }
  ],
  TEST_TYPES: [
    { id: 'tt1', nama: 'Sprint 20m', satuan: 'detik', lebih_baik: 'rendah' },
    { id: 'tt2', nama: 'Shuttle Run', satuan: 'detik', lebih_baik: 'rendah' },
    { id: 'tt3', nama: 'Vertical Jump', satuan: 'cm', lebih_baik: 'tinggi' },
    { id: 'tt4', nama: 'Sit-up 1 Menit', satuan: 'kali', lebih_baik: 'tinggi' },
    { id: 'tt5', nama: 'Push-up', satuan: 'kali', lebih_baik: 'tinggi' },
    { id: 'tt6', nama: 'Bleep Test / VO2max', satuan: 'ml/kg/min', lebih_baik: 'tinggi' }
  ],
  LOG_PARAMETERS: [
    { id: 'lp1', nama: 'Kecepatan', kategori: 'fisik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp2', nama: 'Kekuatan', kategori: 'fisik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp3', nama: 'Daya Tahan', kategori: 'fisik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp4', nama: 'Fleksibilitas', kategori: 'fisik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp5', nama: 'Footwork', kategori: 'teknik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp6', nama: 'Forehand', kategori: 'teknik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp7', nama: 'Backhand', kategori: 'teknik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp8', nama: 'Serve', kategori: 'teknik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp9', nama: 'Dropshot', kategori: 'teknik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp10', nama: 'Smash', kategori: 'teknik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true },
    { id: 'lp11', nama: 'Netting', kategori: 'teknik', satuan: 'skala 1-10', skala_min: 1, skala_max: 10, aktif: true }
  ]
};

/* ======================================================================
   Nama lama modul akun login. Implementasinya kini ada di js/akun-auth.js
   (dipakai bersama oleh modul Club dan Ekstrakurikuler).

   Berkas ini hanya menjaga kompatibilitas: memuat js/akun-auth.js lebih dulu
   lalu mengekspos nama lama EkskulAkun. Jangan menambah logika baru di sini.
   ====================================================================== */
var EkskulAkun = (typeof AkunAuth !== 'undefined') ? AkunAuth : null;

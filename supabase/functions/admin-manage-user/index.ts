// =====================================================================
// admin-manage-user  (Supabase Edge Function)
//
// Mengelola akun Supabase Auth untuk modul Ekstrakurikuler di sisi SERVER.
// Kunci service_role HANYA dibaca dari environment Supabase (Settings ->
// Edge Functions -> Secrets), TIDAK PERNAH ada di kode klien/repository.
//
// Pemakaian (dari aplikasi, dengan JWT pengguna yang sedang login):
//   POST /functions/v1/admin-manage-user
//   { aksi: 'buat'|'ubah-sandi'|'ban'|'unban'|'ubah-username'|'hapus',
//     username, passwordBaru, namaBaru, role, sekolahId, idSiswa, aktif }
//
// Hak akses:
//   - superadmin (PB Trisula): semua aksi, semua akun ekskul
//   - pelatih (Pelatih Ekskul): hanya guru & siswa pada sekolah tautannya
//   - selain itu: ditolak
// =====================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function balas(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

// Harus sama persis dengan js/supabase-auth.js -> emailDari()
function emailDari(username: string): string {
  return String(username || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "") + "@pbtrisula.local";
}

function bersihkanUsername(v: unknown): string {
  return String(v ?? "").trim().toLowerCase().replace(/\s+/g, "");
}

const AKSI = new Set(["buat", "ubah-sandi", "ban", "unban", "ubah-username", "hapus"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return balas(405, { galat: "Metode tidak diizinkan." });

  // service_role dibaca dari environment Supabase SAJA, tidak pernah dari
  // kode klien/repository.
  //
  // SUPABASE_SERVICE_ROLE_KEY disediakan OTOMATIS oleh Supabase untuk
  // setiap Edge Function (bersama SUPABASE_URL dan SUPABASE_ANON_KEY),
  // sehingga tidak perlu membuat secret secara manual. Nama dengan awalan
  // "SUPABASE_" memang ditolak untuk secret buatan sendiri.
  //
  // SERVICE_ROLE_KEY adalah nama alternatif yang diizinkan, dipakai bila
  // suatu saat variabel bawaan tidak tersedia.
  const SERVICE_ROLE =
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SERVICE_ROLE_KEY") || "";
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  if (!SERVICE_ROLE || !SUPABASE_URL) {
    return balas(500, {
      galat: "Konfigurasi server belum lengkap. Pastikan variabel bawaan Supabase " +
        "(SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY) tersedia, atau buat secret " +
        "bernama SERVICE_ROLE_KEY (tanpa awalan SUPABASE_).",
    });
  }

  // ---- 1. Verifikasi JWT pemanggil -------------------------------
  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return balas(401, { galat: "Anda harus login terlebih dahulu." });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: pemanggil, error: galatPemanggil } = await admin.auth.getUser(jwt);
  if (galatPemanggil || !pemanggil?.user) {
    return balas(401, { galat: "Sesi login tidak valid." });
  }
  const uid = pemanggil.user.id;

  // ---- 2. Tentukan hak akses pemanggil ---------------------------
  // Peran PB Trisula dari tabel profil.
  const { data: profil } = await admin
    .from("profil")
    .select("id, peran")
    .eq("userid", uid)
    .maybeSingle();

  // Peran ekskul dari tabel dokumen (koleksi eks_*).
  const { data: rowsPelatih } = await admin
    .from("dokumen")
    .select("id, data")
    .eq("koleksi", "eks_pelatih")
    .limit(200);
  const pelatihSaya = (rowsPelatih ?? []).find(
    (r: { data?: { userId?: string } }) => r.data && r.data.userId === uid
  );

  const superadmin = profil?.peran === "superadmin";
  const pelatih = !!pelatihSaya;

  if (!superadmin && !pelatih) {
    return balas(403, { galat: "Anda tidak memiliki izin untuk mengelola akun." });
  }

  // ---- 3. Baca body ------------------------------------------------
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return balas(400, { galat: "Permintaan tidak valid." });
  }

  const aksi = String(body.aksi ?? "");
  const username = bersihkanUsername(body.username);
  if (!AKSI.has(aksi)) return balas(400, { galat: "Aksi tidak dikenal." });
  if (!username) return balas(400, { galat: "Nama pengguna wajib diisi." });

  const email = emailDari(username);
  const role = String(body.role ?? "siswa");
  const sekolahId = body.sekolahId ? String(body.sekolahId) : "";

  // Batasan Pelatih: hanya guru & siswa pada sekolah tautannya.
  if (!superadmin) {
    if (!["guru", "siswa"].includes(role)) {
      return balas(403, { galat: "Pelatih hanya dapat mengelola akun guru dan siswa." });
    }
    const daftarSekolah: string[] = Array.isArray((pelatihSaya as { data?: { sekolah_ids?: string[] } })?.data?.sekolah_ids)
      ? ((pelatihSaya as { data: { sekolah_ids: string[] } }).data.sekolah_ids as string[])
      : [];
    if (!sekolahId || !daftarSekolah.includes(sekolahId)) {
      return balas(403, { galat: "Akun ini di luar sekolah tautan Anda." });
    }
  }

  // ---- 4. Cari akun Auth yang sudah ada --------------------------
  const { data: daftar } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  const akunLama = (daftar?.users ?? []).find(
    (u: { email?: string }) => String(u.email ?? "").toLowerCase() === email
  );

  // ---- 5. Jalankan aksi -------------------------------------------
  try {
    if (aksi === "buat") {
      const passwordBaru = String(body.passwordBaru ?? "");
      if (passwordBaru.length < 6) {
        return balas(400, { galat: "Kata sandi minimal 6 karakter." });
      }
      if (akunLama) {
        return balas(409, {
          galat: "Nama pengguna ini sudah punya akun login. Gunakan 'Reset Kata Sandi' bila perlu.",
          sudahAda: true,
        });
      }
      const { data: dibuat, error } = await admin.auth.admin.createUser({
        email,
        password: passwordBaru,
        email_confirm: true,
        user_metadata: { username, role, sekolahId, idSiswa: body.idSiswa ?? "" },
      });
      if (error) return balas(400, { galat: "Gagal membuat akun login: " + error.message });
      return balas(200, { ok: true, aksi, userId: dibuat.user?.id, email });
    }

    if (!akunLama) {
      return balas(404, {
        galat: "Akun login belum ada untuk nama pengguna ini.",
        belumAda: true,
      });
    }
    const targetId = akunLama.id;

    if (aksi === "ubah-sandi") {
      const passwordBaru = String(body.passwordBaru ?? "");
      if (passwordBaru.length < 6) return balas(400, { galat: "Kata sandi minimal 6 karakter." });
      const { error } = await admin.auth.admin.updateUserById(targetId, {
        password: passwordBaru,
        email_confirm: true,
      });
      if (error) return balas(400, { galat: "Gagal mengganti kata sandi: " + error.message });
      return balas(200, { ok: true, aksi, userId: targetId });
    }

    if (aksi === "ban" || aksi === "unban") {
      const { error } = await admin.auth.admin.updateUserById(targetId, {
        ban_duration: aksi === "ban" ? "87600h" : "none",
      });
      if (error) return balas(400, { galat: "Gagal mengubah status akun: " + error.message });
      return balas(200, { ok: true, aksi, userId: targetId });
    }

    if (aksi === "ubah-username") {
      const baru = bersihkanUsername(body.usernameBaru);
      if (!baru) return balas(400, { galat: "Nama pengguna baru wajib diisi." });
      const emailBaru = emailDari(baru);
      const { error } = await admin.auth.admin.updateUserById(targetId, {
        email: emailBaru,
        email_confirm: true,
        user_metadata: { username: baru, role, sekolahId },
      });
      if (error) return balas(400, { galat: "Gagal mengubah nama pengguna: " + error.message });
      return balas(200, { ok: true, aksi, userId: targetId, email: emailBaru });
    }

    if (aksi === "hapus") {
      const { error } = await admin.auth.admin.deleteUser(targetId);
      if (error) return balas(400, { galat: "Gagal menghapus akun login: " + error.message });
      return balas(200, { ok: true, aksi, userId: targetId });
    }

    return balas(400, { galat: "Aksi tidak dikenal." });
  } catch (e) {
    return balas(500, { galat: "Terjadi kesalahan di server: " + (e as Error).message });
  }
});

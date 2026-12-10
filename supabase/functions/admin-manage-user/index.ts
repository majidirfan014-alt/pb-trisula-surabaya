// =====================================================================
// admin-manage-user  (Supabase Edge Function)
//
// Satu-satunya jalur sisi SERVER untuk membuat/mengubah akun Supabase
// Auth PB Trisula (modul Club DAN Ekstrakurikuler). Kunci service_role
// HANYA dibaca dari environment Supabase (Settings -> Edge Functions ->
// Secrets), TIDAK PERNAH ada di kode klien/repository. Kata sandi tidak
// pernah dicatat (log) dalam bentuk polos.
//
// Pemakaian (dari aplikasi):
//   POST /functions/v1/admin-manage-user
//   { aksi, username, passwordBaru, namaBaru, role, sekolahId, idSiswa,
//     recordId, koleksi, passwordSementara, aktif }
//
// Aksi PUBLIK (tanpa JWT, dibatasi laju per IP - untuk halaman login dan
// pendaftaran yang belum punya sesi):
//   - 'resolve-login' : mengubah 1 pengidentifikasi (ID TRS001 / EKS-001 /
//                       nama pengguna) menjadi nama penggunanya. Tidak
//                       membuka data pribadi lain.
//   - 'daftar'        : membuat akun Supabase Auth untuk pendaftaran mandiri
//                       (atlet/asisten/sekolah/guru/siswa) dengan kata sandi
//                       pendaftar, lalu menautkan pemiliknya.
//
// Aksi PENGELOLA (JWT + peran):
//   - 'buat' | 'ubah-sandi' | 'ban' | 'unban' | 'ubah-username' | 'hapus'
//   - 'aktifkan'      : membuat akun bila belum ada (kata sandi sementara)
//                       atau sekadar menandai akun yang sudah ada sebagai
//                       aktif (disetujui) tanpa mengganti kata sandinya.
//
// Hak akses:
//   - superadmin (profil.peran = 'superadmin'): semua aksi, semua peran.
//   - pelatih (ekskul, eks_pelatih): hanya guru & siswa pada sekolah
//     tautannya, sesuai saklar hak aksesnya (kelola_guru / kelola_siswa).
//   - selain itu: ditolak.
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

// Harus sama persis dengan js/akun-auth.js -> emailDari() dan
// js/supabase-auth.js -> emailDari().
function emailDari(username: string): string {
  return String(username || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "") + "@pbtrisula.local";
}

// Harus sama dengan js/akun-auth.js -> normalisasiUsername().
function bersihkanUsername(v: unknown): string {
  return String(v ?? "").trim().toLowerCase().replace(/\s+/g, "");
}

// ---- pembatasan laju sederhana per IP (per proses) ------------------
type Hitungan = { n: number; reset: number };
const laju = new Map<string, Hitungan>();

function batasLaju(kunci: string, batas: number, jendelaMs: number): boolean {
  const kini = Date.now();
  const h = laju.get(kunci);
  if (!h || h.reset < kini) {
    laju.set(kunci, { n: 1, reset: kini + jendelaMs });
    return true;
  }
  if (h.n >= batas) return false;
  h.n++;
  return true;
}

function ipDari(req: Request): string {
  const xf = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "";
  return (xf.split(",")[0] || "tanpa-ip").trim().slice(0, 64);
}

const AKSI_PUBLIK = new Set(["resolve-login", "daftar"]);
const AKSI_PENGELOLA = new Set([
  "buat", "ubah-sandi", "ban", "unban", "ubah-username", "hapus", "aktifkan",
]);
const PERAN_PUBLIK = new Set(["atlet", "asisten", "sekolah", "guru", "siswa"]);
const PERAN_EKS = new Set(["sekolah", "guru", "pelatih", "siswa"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return balas(405, { galat: "Metode tidak diizinkan." });

  // service_role dibaca dari environment Supabase SAJA, tidak pernah dari
  // kode klien/repository. SUPABASE_SERVICE_ROLE_KEY disediakan OTOMATIS
  // oleh Supabase; SERVICE_ROLE_KEY adalah nama alternatif bila diperlukan.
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

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // ---- baca body ---------------------------------------------------
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return balas(400, { galat: "Permintaan tidak valid." });
  }

  const aksi = String(body.aksi ?? "");
  const username = bersihkanUsername(body.username);
  const ip = ipDari(req);

  // =================================================================
  // Aksi publik (tanpa JWT) - dibatasi laju per IP
  // =================================================================
  if (AKSI_PUBLIK.has(aksi)) {
    if (aksi === "resolve-login") {
      if (!batasLaju("resolve:" + ip, 30, 60_000)) {
        return balas(429, { galat: "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi." });
      }
      const identitas = String(body.identitas ?? body.username ?? "").trim();
      if (!identitas) return balas(400, { galat: "Pengidentifikasi wajib diisi." });
      const kunci = bersihkanUsername(identitas);
      const asli = identitas.toLowerCase();

      // Cari di tabel aplikasi: siswa ekskul (EKS-001), atlet (TRS001), dan
      // nama pengguna. Tidak mengembalikan apa pun selain nama pengguna.
      const kandidat = new Set<string>();
      const { data: rowsSiswa } = await admin
        .from("dokumen")
        .select("data")
        .eq("koleksi", "eks_siswa")
        .limit(500);
      for (const r of rowsSiswa ?? []) {
        const d = r.data || {};
        const idS = String(d.id_siswa || "").toLowerCase();
        const u = bersihkanUsername(d.username);
        if (idS && (idS === asli || idS === kunci)) kandidat.add(u);
        if (u && u === kunci) kandidat.add(u);
      }
      const { data: rowsUsers } = await admin
        .from("dokumen")
        .select("data")
        .eq("koleksi", "users")
        .limit(1000);
      for (const r of rowsUsers ?? []) {
        const d = r.data || {};
        const idA = String(d.id_atlet || "").toLowerCase();
        const u = bersihkanUsername(d.username);
        if (idA && (idA === asli || idA === kunci)) kandidat.add(u);
        if (u && u === kunci) kandidat.add(u);
      }
      const { data: rowsProfil } = await admin
        .from("profil")
        .select("username, idatlet")
        .limit(1000);
      for (const p of rowsProfil ?? []) {
        const u = bersihkanUsername(p.username);
        const idA = String(p.idatlet || "").toLowerCase();
        if (idA && (idA === asli || idA === kunci)) kandidat.add(u);
        if (u && u === kunci) kandidat.add(u);
      }
      kandidat.delete("");
      if (!kandidat.size) {
        // Sama saja dengan "kata sandi salah" bagi pengguna - tidak
        // membocorkan apakah akunnya ada.
        return balas(404, { galat: "Nama pengguna atau kata sandi salah." });
      }
      return balas(200, { ok: true, username: Array.from(kandidat)[0] });
    }

    // ---- 'daftar': pendaftaran mandiri ------------------------------
    if (!batasLaju("daftar:" + ip, 10, 3_600_000)) {
      return balas(429, { galat: "Terlalu banyak pendaftaran. Coba lagi nanti." });
    }
    const role = String(body.role ?? "");
    if (!PERAN_PUBLIK.has(role)) {
      return balas(403, { galat: "Peran ini tidak dapat mendaftar sendiri." });
    }
    if (!username || username.length < 4) {
      return balas(400, { galat: "Nama pengguna minimal 4 karakter." });
    }
    const passwordBaru = String(body.passwordBaru ?? "");
    if (passwordBaru.length < 6) {
      return balas(400, { galat: "Kata sandi minimal 6 karakter." });
    }
    const nama = String(body.nama ?? "").trim();
    if (!nama) return balas(400, { galat: "Nama wajib diisi." });

    const email = emailDari(username);
    const sudah = await admin.auth.admin.getUserByEmail(email).catch(() => null);
    if (sudah?.data?.user) {
      return balas(409, {
        galat: "Nama pengguna ini sudah punya akun login.",
        sudahAda: true,
      });
    }

    const { data: dibuat, error: galatBuat } = await admin.auth.admin.createUser({
      email,
      password: passwordBaru,
      email_confirm: true,
      user_metadata: {
        username,
        role,
        sumber: "daftar",
        // Pendaftaran Club (atlet/asisten) menunggu persetujuan pengelola
        // sebelum boleh dipakai login; siswa ekskul langsung aktif.
        akun_login: body.menunggu === true ? "menunggu" : "aktif",
        sekolahId: body.sekolahId ? String(body.sekolahId) : "",
        idSiswa: body.idSiswa ? String(body.idSiswa) : "",
      },
    });
    if (galatBuat || !dibuat?.user) {
      return balas(400, { galat: "Gagal membuat akun login: " + (galatBuat?.message || "tidak diketahui") });
    }
    const uid = dibuat.user.id;

    const tautan = await tautkanPemilik(admin, {
      role,
      uid,
      recordId: body.recordId ? String(body.recordId) : "",
      koleksi: body.koleksi ? String(body.koleksi) : "",
      username,
      nama,
      idAtlet: body.idAtlet ? String(body.idAtlet) : "",
      idSiswa: body.idSiswa ? String(body.idSiswa) : "",
      sekolahId: body.sekolahId ? String(body.sekolahId) : "",
      status: body.status ? String(body.status) : "aktif",
    });
    if (!tautan.ok) {
      // Batal: jangan tinggalkan akun yang tidak terhubung ke data.
      await admin.auth.admin.deleteUser(uid).catch(() => {});
      return balas(500, { galat: tautan.galat });
    }
    return balas(200, { ok: true, aksi, userId: uid, email });
  }

  // =================================================================
  // Aksi pengelola (JWT + peran)
  // =================================================================
  if (!AKSI_PENGELOLA.has(aksi)) return balas(400, { galat: "Aksi tidak dikenal." });

  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return balas(401, { galat: "Anda harus login terlebih dahulu." });

  const { data: pemanggil, error: galatPemanggil } = await admin.auth.getUser(jwt);
  if (galatPemanggil || !pemanggil?.user) {
    return balas(401, { galat: "Sesi login tidak valid." });
  }
  const uid = pemanggil.user.id;

  // ---- hak akses pemanggil -----------------------------------------
  const { data: profil } = await admin
    .from("profil")
    .select("id, peran")
    .eq("userid", uid)
    .maybeSingle();

  const { data: rowsPelatih } = await admin
    .from("dokumen")
    .select("id, data")
    .eq("koleksi", "eks_pelatih")
    .limit(500);
  const pelatihSaya = (rowsPelatih ?? []).find(
    (r: { data?: { userId?: string } }) => r.data && r.data.userId === uid
  );

  const superadmin = profil?.peran === "superadmin";
  const pelatih = !!pelatihSaya;

  if (!superadmin && !pelatih) {
    return balas(403, { galat: "Anda tidak memiliki izin untuk mengelola akun." });
  }

  if (!username && aksi !== "hapus") {
    return balas(400, { galat: "Nama pengguna wajib diisi." });
  }
  if (!username) return balas(400, { galat: "Nama pengguna wajib diisi." });

  const email = emailDari(username);
  const role = String(body.role ?? "siswa");
  const sekolahId = body.sekolahId ? String(body.sekolahId) : "";

  // Batasan Pelatih Ekskul: hanya guru & siswa pada sekolah tautannya,
  // sesuai saklar hak aksesnya (kelola_guru / kelola_siswa).
  if (!superadmin) {
    if (!["guru", "siswa"].includes(role)) {
      return balas(403, { galat: "Pelatih hanya dapat mengelola akun guru dan siswa." });
    }
    const dataPelatih = (pelatihSaya as { data?: Record<string, unknown> })?.data ?? {};
    const daftarSekolah: string[] = Array.isArray(dataPelatih.sekolah_ids)
      ? (dataPelatih.sekolah_ids as string[])
      : [];
    if (!sekolahId || !daftarSekolah.includes(sekolahId)) {
      return balas(403, { galat: "Akun ini di luar sekolah tautan Anda." });
    }
    const hak = (dataPelatih.hak_akses ?? {}) as Record<string, unknown>;
    const kunciHak = role === "guru" ? "kelola_guru" : "kelola_siswa";
    if (hak[kunciHak] === false) {
      return balas(403, { galat: "Hak akses Anda tidak mencakup pengelolaan akun " + role + "." });
    }
  }

  // ---- cari akun Auth yang sudah ada --------------------------------
  const { data: akunLama, error: galatCari } = await admin.auth.admin
    .getUserByEmail(email)
    .catch(() => ({ data: null, error: { message: "tidak ditemukan" } }));
  const akun = (akunLama as { user?: { id: string } } | null)?.user ?? null;
  if (galatCari && !akun) {
    // getUserByEmail melempar/error bila tidak ada - anggap belum ada.
  }

  // ---- jalankan aksi ------------------------------------------------
  try {
    if (aksi === "buat") {
      const passwordBaru = String(body.passwordBaru ?? "");
      if (passwordBaru.length < 6) {
        return balas(400, { galat: "Kata sandi minimal 6 karakter." });
      }
      if (akun) {
        return balas(409, {
          galat: "Nama pengguna ini sudah punya akun login. Gunakan 'Reset Kata Sandi' bila perlu.",
          sudahAda: true,
        });
      }
      const { data: dibuat, error } = await admin.auth.admin.createUser({
        email,
        password: passwordBaru,
        email_confirm: true,
        user_metadata: {
          username,
          role,
          sekolahId,
          idSiswa: body.idSiswa ?? "",
          wajib_ganti_sandi: body.passwordSementara === true,
        },
      });
      if (error) return balas(400, { galat: "Gagal membuat akun login: " + error.message });
      return balas(200, { ok: true, aksi, userId: dibuat.user?.id, email });
    }

    if (aksi === "aktifkan") {
      // Membuat akun bila belum ada (kata sandi sementara), atau menandai
      // akun yang sudah ada sebagai aktif/disetujui TANPA mengganti kata
      // sandinya. Dipakai tombol "Buat atau Perbaiki Akun Login" dan
      // persetujuan pendaftaran mandiri.
      const passwordBaru = String(body.passwordBaru ?? "");
      if (!akun) {
        if (passwordBaru.length < 6) {
          return balas(400, { galat: "Kata sandi minimal 6 karakter." });
        }
        const { data: dibuat, error } = await admin.auth.admin.createUser({
          email,
          password: passwordBaru,
          email_confirm: true,
          user_metadata: {
            username,
            role,
            sekolahId,
            idSiswa: body.idSiswa ?? "",
            wajib_ganti_sandi: body.passwordSementara === true,
            akun_login: "aktif",
          },
        });
        if (error) return balas(400, { galat: "Gagal membuat akun login: " + error.message });
        const uidBaru = dibuat.user?.id ?? "";
        const tautan = await tautkanPemilik(admin, {
          role,
          uid: uidBaru,
          recordId: body.recordId ? String(body.recordId) : "",
          koleksi: body.koleksi ? String(body.koleksi) : "",
          username,
          nama: String(body.nama ?? ""),
          idAtlet: body.idAtlet ? String(body.idAtlet) : "",
          idSiswa: body.idSiswa ? String(body.idSiswa) : "",
          sekolahId,
          status: body.status ? String(body.status) : "aktif",
        });
        if (!tautan.ok) {
          await admin.auth.admin.deleteUser(uidBaru).catch(() => {});
          return balas(500, { galat: tautan.galat });
        }
        return balas(200, { ok: true, aksi, userId: uidBaru, email, dibuat: true });
      }
      // Sudah ada: pastikan terkonfirmasi, tandai aktif, tautkan bila perlu.
      const meta = (akun as { user_metadata?: Record<string, unknown> }).user_metadata ?? {};
      const { error } = await admin.auth.admin.updateUserById(akun.id, {
        email_confirm: true,
        user_metadata: {
          ...meta,
          username,
          role: meta.role ?? role,
          akun_login: "aktif",
          wajib_ganti_sandi: body.passwordSementara === true
            ? true
            : meta.wajib_ganti_sandi === true,
        },
      });
      if (error) return balas(400, { galat: "Gagal mengaktifkan akun: " + error.message });
      const tautan = await tautkanPemilik(admin, {
        role,
        uid: akun.id,
        recordId: body.recordId ? String(body.recordId) : "",
        koleksi: body.koleksi ? String(body.koleksi) : "",
        username,
        nama: String(body.nama ?? ""),
        idAtlet: body.idAtlet ? String(body.idAtlet) : "",
        idSiswa: body.idSiswa ? String(body.idSiswa) : "",
        sekolahId,
        status: body.status ? String(body.status) : "aktif",
      });
      if (!tautan.ok) return balas(500, { galat: tautan.galat });
      return balas(200, { ok: true, aksi, userId: akun.id, email, dibuat: false });
    }

    if (!akun) {
      return balas(404, {
        galat: "Akun login belum ada untuk nama pengguna ini.",
        belumAda: true,
      });
    }
    const targetId = akun.id;

    if (aksi === "ubah-sandi") {
      const passwordBaru = String(body.passwordBaru ?? "");
      if (passwordBaru.length < 6) return balas(400, { galat: "Kata sandi minimal 6 karakter." });
      const meta = (akun as { user_metadata?: Record<string, unknown> }).user_metadata ?? {};
      const { error } = await admin.auth.admin.updateUserById(targetId, {
        password: passwordBaru,
        email_confirm: true,
        user_metadata: {
          ...meta,
          akun_login: "aktif",
          wajib_ganti_sandi: body.passwordSementara === true,
        },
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
      if (!baru || baru.length < 4) {
        return balas(400, { galat: "Nama pengguna baru minimal 4 karakter." });
      }
      const emailBaru = emailDari(baru);
      const { data: bentrok } = await admin.auth.admin.getUserByEmail(emailBaru).catch(() => ({ data: null }));
      if ((bentrok as { user?: { id: string } } | null)?.user &&
          (bentrok as { user: { id: string } }).user.id !== targetId) {
        return balas(409, { galat: "Nama pengguna baru sudah dipakai akun lain." });
      }
      const meta = (akun as { user_metadata?: Record<string, unknown> }).user_metadata ?? {};
      const { error } = await admin.auth.admin.updateUserById(targetId, {
        email: emailBaru,
        email_confirm: true,
        user_metadata: { ...meta, username: baru, role, sekolahId },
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

// =====================================================================
// Penautan pemilik akun - syarat RLS peran_saya()/eks_peran_saya()
// mengenali peran pengguna. Club -> tabel profil; Ekskul -> tabel dokumen.
// =====================================================================
async function tautkanPemilik(
  admin: ReturnType<typeof createClient>,
  p: {
    role: string;
    uid: string;
    recordId: string;
    koleksi: string;
    username: string;
    nama: string;
    idAtlet: string;
    idSiswa: string;
    sekolahId: string;
    status: string;
  }
): Promise<{ ok: boolean; galat: string }> {
  if (!p.uid) return { ok: false, galat: "ID akun login tidak ditemukan." };

  if (PERAN_EKS.has(p.role)) {
    const koleksi = p.koleksi ||
      ({ sekolah: "eks_sekolah", guru: "eks_guru", pelatih: "eks_pelatih", siswa: "eks_siswa" } as Record<string, string>)[p.role];
    const id = p.recordId || ("akun-" + p.uid.slice(0, 8));
    const { data: lama } = await admin
      .from("dokumen")
      .select("data")
      .eq("koleksi", koleksi)
      .eq("id", id)
      .maybeSingle();
    const data: Record<string, unknown> = { ...(lama?.data ?? {}) };
    if (data.userId && String(data.userId) !== p.uid) {
      return { ok: false, galat: "Data ini sudah terhubung ke akun login lain." };
    }
    data.userId = p.uid;
    data.username = p.username;
    data.nama = p.nama || data.nama || p.username;
    data.status = data.status || p.status;
    if (p.idSiswa) data.id_siswa = data.id_siswa || p.idSiswa;
    if (p.sekolahId) data.sekolah_id = data.sekolah_id || p.sekolahId;
    data.diperbarui_pada = new Date().toISOString();
    const { error } = await admin
      .from("dokumen")
      .upsert(
        { koleksi, id, data, diperbarui_pada: new Date().toISOString() },
        { onConflict: "koleksi,id" }
      );
    if (error) return { ok: false, galat: "Gagal menautkan data pengguna: " + error.message };
    return { ok: true, galat: "" };
  }

  // Club: pelatih_kepala/superadmin -> 'superadmin', asisten -> 'asisten',
  // sisanya 'atlet' (dibatasi CHECK constraint tabel profil).
  let peran = "atlet";
  if (p.role === "pelatih_kepala" || p.role === "superadmin") peran = "superadmin";
  else if (p.role === "asisten") peran = "asisten";
  const id = p.recordId || ("akun-" + p.uid.slice(0, 8));
  const { data: lama } = await admin
    .from("profil")
    .select("id, userid")
    .eq("id", id)
    .maybeSingle();
  if (lama?.userid && String(lama.userid) !== p.uid) {
    return { ok: false, galat: "Data ini sudah terhubung ke akun login lain." };
  }
  const { error } = await admin.from("profil").upsert(
    {
      id,
      userid: p.uid,
      username: p.username,
      nama: p.nama || p.username,
      peran,
      idatlet: p.idAtlet || null,
      status: p.status || "aktif",
      sandibelumdiatur: false,
      diinputoleh: { oleh: "admin-manage-user", dari: "aplikasi" },
    },
    { onConflict: "id" }
  );
  if (error) return { ok: false, galat: "Gagal menautkan profil: " + error.message };
  return { ok: true, galat: "" };
}

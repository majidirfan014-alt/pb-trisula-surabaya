#!/usr/bin/env node
/*
 * Mock server Supabase (PostgREST + Storage) sederhana di memori — untuk uji
 * integrasi modul js/cloud.js tanpa menyentuh project sungguhan.
 *
 * Jalankan: node tools/uji-lokal/mock-supabase.js [port]  (default 54321)
 */
'use strict';

const http = require('http');

function buatMock() {
  // Map koleksi -> Map id -> data
  const tabel = new Map();
  // Map path -> { tipe, buffer }
  const storage = new Map();
  // Opsi berbagi (mis. tundaGet untuk simulasi pull lambat).
  const opsi = { tundaGet: 0 };

  function baris(koleksi) {
    if (!tabel.has(koleksi)) tabel.set(koleksi, new Map());
    return tabel.get(koleksi);
  }

  function parseQuery(url) {
    const q = {};
    const idx = url.indexOf('?');
    if (idx === -1) return q;
    url.slice(idx + 1).split('&').forEach(function (p) {
      const kv = p.split('=');
      q[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' '));
    });
    return q;
  }

  function cocok(rows, q) {
    let out = rows;
    if (q.koleksi && q.koleksi.indexOf('eq.') === 0) {
      const nama = q.koleksi.slice(3);
      out = out.filter((r) => r.koleksi === nama);
    }
    if (q.id) {
      if (q.id.indexOf('eq.') === 0) {
        const id = q.id.slice(3);
        out = out.filter((r) => String(r.id) === id);
      } else if (q.id.indexOf('in.(') === 0) {
        const daftar = q.id.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, ''));
        out = out.filter((r) => daftar.indexOf(String(r.id)) !== -1);
      }
    }
    return out;
  }

  function semua() {
    const out = [];
    tabel.forEach((m, koleksi) => m.forEach((data, id) => out.push({ koleksi, id, data })));
    return out;
  }

  const server = http.createServer(function (req, res) {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', function () {
      const url = req.url || '/';
      const q = parseQuery(url);
      res.setHeader('Content-Type', 'application/json');

      // --- Storage ---
      if (url.indexOf('/storage/v1/object/public/') === 0) {
        const path = url.slice('/storage/v1/object/public/'.length);
        const obj = storage.get(path);
        if (!obj) { res.statusCode = 404; return res.end('{"message":"not found"}'); }
        res.setHeader('Content-Type', obj.tipe);
        return res.end(obj.buffer);
      }
      if (url.indexOf('/storage/v1/object/') === 0) {
        const path = url.slice('/storage/v1/object/'.length);
        if (req.method === 'POST') {
          storage.set(path, { tipe: req.headers['content-type'] || 'application/octet-stream', buffer: Buffer.from(body, 'binary') });
          res.statusCode = 200;
          return res.end('{"ok":true}');
        }
        if (req.method === 'DELETE') {
          storage.delete(path);
          res.statusCode = 200;
          return res.end('{"ok":true}');
        }
      }

      // --- PostgREST tabel dokumen ---
      if (url.indexOf('/rest/v1/dokumen') !== 0) {
        res.statusCode = 404;
        return res.end('{"message":"not found"}');
      }
      const rows = semua();
      if (req.method === 'GET') {
        const balas = function () {
          const out = cocok(rows, q).map((r) => {
            if (q.select === 'id') return { id: r.id };
            if (q.select === 'data') return { data: r.data };
            if (q.select === 'koleksi') return { koleksi: r.koleksi };
            return r;
          });
          res.end(JSON.stringify(out));
        };
        // Penundaan opsional untuk menguji perilaku saat pull lambat.
        if (opsi.tundaGet) return setTimeout(balas, opsi.tundaGet);
        return balas();
      }
      if (req.method === 'POST') {
        let daftar = [];
        try { daftar = JSON.parse(body || '[]'); } catch (e) { res.statusCode = 400; return res.end('{"message":"bad json"}'); }
        (Array.isArray(daftar) ? daftar : [daftar]).forEach(function (r) {
          baris(r.koleksi).set(String(r.id), r.data || {});
        });
        res.statusCode = 201;
        return res.end('[]');
      }
      if (req.method === 'DELETE') {
        const target = cocok(rows, q);
        target.forEach(function (r) {
          baris(r.koleksi).delete(String(r.id));
        });
        res.statusCode = 200;
        return res.end('[]');
      }
      res.statusCode = 405;
      res.end('{"message":"method"}');
    });
  });

  return {
    server: server,
    tabel: tabel,
    storage: storage,
    opsi: opsi,
    jumlah: function (koleksi) {
      return tabel.has(koleksi) ? tabel.get(koleksi).size : 0;
    },
    isi: function (koleksi, id) {
      return tabel.has(koleksi) ? tabel.get(koleksi).get(String(id)) : undefined;
    },
    benih: function (koleksi, rows) {
      rows.forEach(function (r) {
        baris(koleksi).set(String(r.id), Object.assign({}, r));
      });
    }
  };
}

module.exports = { buatMock: buatMock };

if (require.main === module) {
  const port = Number(process.argv[2]) || 54321;
  const mock = buatMock();
  mock.server.listen(port, function () {
    console.log('Mock Supabase di http://127.0.0.1:' + port);
  });
}

// Bump versi cache (?v=N -> N+1) untuk semua js/*.js di HTML yang diberikan.
// Aman terhadap quoting shell: memakai metode String literal, bukan regex
// dengan karakter khusus.  node tools/bump-versi-cache.js file1.html ...
'use strict';
const fs = require('fs');
const path = require('path');

const root = process.argv[2];
const files = process.argv.slice(3);
for (const f of files) {
  const p = path.join(root, f);
  let c = fs.readFileSync(p, 'utf8');
  // Cari pola js/<nama>.js?v=<angka> secara manual.
  let hasil = '';
  let i = 0;
  while (i < c.length) {
    const mulai = c.indexOf('js/', i);
    if (mulai === -1) { hasil += c.slice(i); break; }
    hasil += c.slice(i, mulai);
    const tanda = c.indexOf('?v=', mulai);
    const ujung = tanda === -1 ? -1 : c.indexOf('"', tanda);
    const potongan = tanda === -1 ? -1 : c.slice(mulai, ujung === -1 ? c.length : ujung);
    if (tanda === -1 || potongan.indexOf('.js') === -1) {
      hasil += c.slice(mulai, mulai + 3);
      i = mulai + 3;
      continue;
    }
    const sebelumAngka = tanda + 3;
    let sesudahAngka = sebelumAngka;
    while (sesudahAngka < c.length && c[sesudahAngka] >= '0' && c[sesudahAngka] <= '9') sesudahAngka++;
    const angka = parseInt(c.slice(sebelumAngka, sesudahAngka), 10);
    hasil += c.slice(mulai, sebelumAngka) + String(angka + 1);
    i = sesudahAngka;
  }
  fs.writeFileSync(p, hasil, 'utf8');
  console.log('bumped', f);
}

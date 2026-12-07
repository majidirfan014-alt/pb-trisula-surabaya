/* ==========================================================================
   EKSTRAKURIKULER — komponen antarmuka bersama (pemilih siswa, grafik,
   bar persentase, slider, kombinasi sekolah dengan pencarian).
   ========================================================================== */

var EkskulUI = (function () {
  var chartPromise = null;

  /* --- Grafik Chart.js: pakai salinan lokal dulu, cadangan dari CDN ------ */
  function loadChart() {
    if (window.Chart) return Promise.resolve(window.Chart);
    if (chartPromise) return chartPromise;
    chartPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      var lokal = 'js/vendor/chart.umd.min.js';
      var cdn = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
      var coba = [lokal, cdn];
      var idx = 0;
      function next(err) {
        if (idx >= coba.length) {
          reject(err || new Error('Gagal memuat Chart.js.'));
          return;
        }
        script.src = coba[idx++];
        script.onload = function () {
          if (window.Chart) resolve(window.Chart);
          else next(new Error('Chart.js tidak tersedia.'));
        };
        script.onerror = function () {
          next(new Error('Gagal memuat ' + script.src));
        };
      }
      next();
      document.head.appendChild(script);
    });
    return chartPromise;
  }

  function destroyChart(canvas) {
    if (canvas && canvas._chart) {
      canvas._chart.destroy();
      canvas._chart = null;
    }
  }

  function chartOptions(extra) {
    var opts = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, boxWidth: 8, padding: 16, color: '#334155', font: { size: 12, family: 'inherit' } }
        },
        tooltip: {
          backgroundColor: '#051b42',
          borderColor: 'rgba(214, 40, 57, 0.45)',
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#64748b', font: { size: 11 }, maxRotation: 0, autoSkipPadding: 12 }
        },
        y: {
          beginAtZero: true,
          grid: { color: '#e2e8f0' },
          ticks: { color: '#64748b', font: { size: 11 } }
        }
      }
    };
    if (extra) {
      if (extra.min !== undefined) opts.scales.y.min = extra.min;
      if (extra.max !== undefined) opts.scales.y.max = extra.max;
      if (extra.noLegend) opts.plugins.legend.display = false;
      if (extra.yTitle) opts.scales.y.title = { display: true, text: extra.yTitle, color: '#64748b', font: { size: 11 } };
      if (extra.xTitle) opts.scales.x.title = { display: true, text: extra.xTitle, color: '#64748b', font: { size: 11 } };
      if (extra.horizontal) {
        opts.indexAxis = 'y';
        if (extra.max !== undefined) opts.scales.x.max = extra.max;
        opts.scales.x.beginAtZero = true;
      }
    }
    return opts;
  }

  function showChartFallback(canvas, message) {
    if (!canvas || !canvas.parentElement) return;
    canvas.style.display = 'none';
    var host = canvas.parentElement;
    var fallback = host.querySelector('.chart-fallback');
    if (!fallback) {
      fallback = document.createElement('div');
      fallback.className = 'chart-fallback';
      host.appendChild(fallback);
    }
    fallback.textContent = message || 'Grafik tidak dapat dimuat.';
  }

  function clearChartFallback(canvas) {
    if (!canvas || !canvas.parentElement) return;
    canvas.style.display = '';
    var fallback = canvas.parentElement.querySelector('.chart-fallback');
    if (fallback && fallback.parentNode) fallback.parentNode.removeChild(fallback);
  }

  function drawLine(canvas, labels, datasets, extra) {
    return loadChart().then(function (Chart) {
      destroyChart(canvas);
      clearChartFallback(canvas);
      var prepared = datasets.map(function (ds, i) {
        var color = ds.color || ['#0b3d91', '#d62839', '#1565d8', '#a31621', '#4c8de0'][i % 5];
        return {
          label: ds.label,
          data: ds.data,
          borderColor: color,
          backgroundColor: color + '22',
          tension: 0.35,
          fill: !!ds.fill,
          spanGaps: true,
          pointRadius: 3,
          pointHoverRadius: 5
        };
      });
      canvas._chart = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: { labels: labels, datasets: prepared },
        options: chartOptions(extra)
      });
      return canvas._chart;
    }).catch(function (err) {
      showChartFallback(canvas, err.message || 'Grafik tidak dapat dimuat.');
    });
  }

  function drawBar(canvas, labels, datasets, extra) {
    return loadChart().then(function (Chart) {
      destroyChart(canvas);
      clearChartFallback(canvas);
      var prepared = datasets.map(function (ds, i) {
        var color = ds.color || ['#0b3d91', '#d62839', '#1565d8', '#a31621', '#4c8de0'][i % 5];
        return {
          label: ds.label,
          data: ds.data,
          backgroundColor: color,
          borderRadius: 6,
          maxBarThickness: extra && extra.horizontal ? 22 : 34
        };
      });
      canvas._chart = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: { labels: labels, datasets: prepared },
        options: chartOptions(extra)
      });
      return canvas._chart;
    }).catch(function (err) {
      showChartFallback(canvas, err.message || 'Grafik tidak dapat dimuat.');
    });
  }

  function drawDoughnut(canvas, labels, values) {
    return loadChart().then(function (Chart) {
      destroyChart(canvas);
      clearChartFallback(canvas);
      var colors = ['#15803d', '#d97706', '#1e40af', '#a31621'];
      canvas._chart = new Chart(canvas.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: labels,
          datasets: [{
            data: values,
            backgroundColor: colors,
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: { usePointStyle: true, boxWidth: 8, padding: 12, color: '#334155', font: { size: 12 } }
            }
          }
        }
      });
      return canvas._chart;
    }).catch(function (err) {
      showChartFallback(canvas, err.message || 'Grafik tidak dapat dimuat.');
    });
  }

  /* --- Bar persentase ----------------------------------------------------- */
  function barPercent(label, persen, opts) {
    opts = opts || {};
    var v = persen === null || persen === undefined || !isFinite(persen) ? null : Math.max(0, Math.min(100, Number(persen)));
    var tone = opts.tone ? ' tone-' + opts.tone : '';
    var g = opts.grade || (v === null ? null : (typeof EkskulHitung !== 'undefined' && EkskulHitung ? EkskulHitung.grade(v) : null));
    if (!opts.tone && g && g.warna) tone = ' tone-grade-' + g.warna;
    return '<div class="bar-row">' +
      '<div class="bar-meta"><b>' + Utils.esc(label) + '</b>' +
      (g && opts.gradeTampil !== false ? ' ' + gradeBadge(g, { compact: true }) : '') +
      '<span class="bar-angka">' + (v === null ? '—' : Utils.esc(v) + '%') + '</span></div>' +
      '<div class="bar-track"><div class="bar-fill' + tone + '" style="width:' + (v === null ? 0 : v) + '%"></div></div>' +
      (v === null ? '<div class="bar-kosong">' + Utils.esc(opts.kosong || 'Belum ada data.') + '</div>' : '') +
      '</div>';
  }

  function pctBadge(persen) {
    if (persen === null || persen === undefined || !isFinite(persen)) return '<span class="pct-badge">—</span>';
    return '<span class="pct-badge">' + Utils.esc(persen) + '%</span>';
  }

  // Lencana grade A-E berwarna (A hijau, B biru, C kuning, D oranye, E merah).
  function gradeBadge(g, opts) {
    opts = opts || {};
    if (!g) return '<span class="grade-badge grade-kosong">-</span>';
    var isi = Utils.esc(g.huruf) + (opts.compact ? '' : ' <small>' + Utils.esc(g.label || '') + '</small>');
    return '<span class="grade-badge grade-' + Utils.esc(g.warna || String(g.huruf).toLowerCase()) + '"' +
      (g.label ? ' title="' + Utils.esc(g.label) + '"' : '') + '>' + isi + '</span>';
  }

  // Gabungan persentase + grade (dipakai di tabel & kartu ringkas).
  function pctGrade(persen, opts) {
    opts = opts || {};
    var g = (typeof EkskulHitung !== 'undefined' && EkskulHitung) ? EkskulHitung.grade(persen) : null;
    return pctBadge(persen) + (opts.gradeTampil === false || !g ? '' : ' ' + gradeBadge(g, { compact: true }));
  }

  /* --- Pemilih angka 1-10 sekali sentuh (tombol bulat) --------------------- */
  // opts: { value: 1..10 (0/kosong = belum dipilih), tidakDinilai: bool }
  function skala10(name, label, opts) {
    opts = opts || {};
    var v = Number(opts.value);
    if (!isFinite(v) || v < 1 || v > 10) v = 0;
    var mati = !!opts.tidakDinilai;
    var tombol = '';
    for (var i = 1; i <= 10; i++) {
      tombol += '<button type="button" class="skala10-btn' + (v === i ? ' aktif' : '') + '" data-skala10="' + i + '"' +
        (mati ? ' disabled' : '') + ' aria-pressed="' + (v === i ? 'true' : 'false') + '">' + i + '</button>';
    }
    return '<div class="skala10' + (mati ? ' skala10-mati' : '') + '" data-skala10-row="' + Utils.esc(name) + '">' +
      '<div class="skala10-head"><b>' + Utils.esc(label) + '</b>' +
      '<label class="skala10-lewat"><input type="checkbox" data-skala10-lewat' + (mati ? ' checked' : '') + '> Tidak dinilai</label></div>' +
      '<div class="skala10-btns" role="group" aria-label="' + Utils.esc(label) + '">' + tombol + '</div>' +
      '<div class="skala10-info" data-skala10-info>' +
      (mati ? 'Tidak dinilai' : (v ? 'Dipilih: ' + v : 'Belum dipilih')) + '</div>' +
      '<input type="hidden" data-skala10-value value="' + (mati ? '' : (v || '')) + '">' +
      '</div>';
  }

  function bindSkala10(root) {
    var host = root || document;
    if (host.getAttribute && host.getAttribute('data-skala10-bound')) return;
    if (host.setAttribute) host.setAttribute('data-skala10-bound', '1');

    function setMati(row, mati) {
      row.classList.toggle('skala10-mati', mati);
      row.querySelectorAll('.skala10-btn').forEach(function (b) {
        b.disabled = mati;
      });
      var input = row.querySelector('[data-skala10-value]');
      var info = row.querySelector('[data-skala10-info]');
      if (mati) {
        if (input) input.value = '';
        row.querySelectorAll('.skala10-btn').forEach(function (b) {
          b.classList.remove('aktif');
          b.setAttribute('aria-pressed', 'false');
        });
        if (info) info.textContent = 'Tidak dinilai';
      } else if (info && info.textContent === 'Tidak dinilai') {
        info.textContent = 'Belum dipilih';
      }
    }

    host.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-skala10]') : null;
      if (!btn || btn.disabled) return;
      var row = btn.closest('[data-skala10-row]');
      if (!row) return;
      var val = btn.getAttribute('data-skala10');
      var input = row.querySelector('[data-skala10-value]');
      var info = row.querySelector('[data-skala10-info]');
      var lewat = row.querySelector('[data-skala10-lewat]');
      if (lewat && lewat.checked) {
        lewat.checked = false;
        setMati(row, false);
      }
      var sama = btn.classList.contains('aktif');
      row.querySelectorAll('.skala10-btn').forEach(function (b) {
        b.classList.remove('aktif');
        b.setAttribute('aria-pressed', 'false');
      });
      if (!sama) {
        btn.classList.add('aktif');
        btn.setAttribute('aria-pressed', 'true');
        if (input) input.value = val;
        if (info) info.textContent = 'Dipilih: ' + val;
      } else {
        if (input) input.value = '';
        if (info) info.textContent = 'Belum dipilih';
      }
    });

    host.addEventListener('change', function (e) {
      var box = e.target.closest ? e.target.closest('[data-skala10-lewat]') : null;
      if (!box) return;
      var row = box.closest('[data-skala10-row]');
      if (!row) return;
      setMati(row, box.checked);
    });
  }

  /* --- Komponen unggah foto (Jurnal Harian) -------------------------------- */
  // Maks 3 foto JPG/PNG/WEBP. File asli maksimal 10 MB, otomatis dikompres
  // (lebar maks ~1600px) hingga di bawah 2 MB. Pratinjau kecil + tombol Hapus.
  var MAKS_FOTO = 3;
  var MAKS_FILE = 10 * 1024 * 1024;
  var TARGET_KOMPRES = 2 * 1024 * 1024;

  function kompresFoto(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('Pilih file gambar terlebih dahulu.'));
      var tipe = String(file.type || '').toLowerCase();
      if (['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].indexOf(tipe) === -1) {
        return reject(new Error('Format file harus JPG, PNG, atau WEBP.'));
      }
      if (file.size > MAKS_FILE) {
        return reject(new Error('Ukuran file maksimal 10 MB.'));
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('File gambar tidak dapat dibaca.'));
      };
      img.onload = function () {
        try {
          var lebar = img.naturalWidth || 1200;
          var tinggi = img.naturalHeight || 900;
          var skala = Math.min(1, 1600 / Math.max(lebar, 1));
          var hasil = null;
          var kualitas = 0.85;
          function gambarUlang(faktor, kual, selesai) {
            var w = Math.max(1, Math.round(lebar * skala * faktor));
            var h = Math.max(1, Math.round(tinggi * skala * faktor));
            var canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            var ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            canvas.toBlob(function (blob) {
              if (!blob) return selesai(null);
              selesai(blob);
            }, 'image/jpeg', kual);
          }
          function langkah(faktor) {
            gambarUlang(faktor, kualitas, function (blob) {
              if (!blob) {
                URL.revokeObjectURL(url);
                return reject(new Error('Gagal mengompres gambar.'));
              }
              if (blob.size <= TARGET_KOMPRES || kualitas <= 0.5) {
                if (blob.size > TARGET_KOMPRES && faktor > 0.5) {
                  kualitas = 0.75;
                  return langkah(faktor * 0.7);
                }
                hasil = blob;
                URL.revokeObjectURL(url);
                return resolve({
                  blob: hasil,
                  nama: String(file.name || 'foto.jpg').replace(/\.[^.]+$/, '') + '.jpg',
                  tipe: 'image/jpeg',
                  ukuran: hasil.size
                });
              }
              kualitas = Math.max(0.5, kualitas - 0.15);
              langkah(faktor);
            });
          }
          langkah(1);
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(new Error('Gagal memproses gambar.'));
        }
      };
      img.src = url;
    });
  }

  function uploadFotoHtml(id, opts) {
    opts = opts || {};
    return '<div class="upload-foto" data-up-foto="' + Utils.esc(id) + '">' +
      '<div class="upload-foto-grid" data-up-list></div>' +
      '<button type="button" class="upload-box" data-up-pick="' + Utils.esc(id) + '">' +
      '<span class="upload-icon">' + UI.icon('plus', 22) + '</span>' +
      '<span class="upload-text">Pilih foto (JPG/PNG/WEBP, maks ' + MAKS_FOTO + ')</span>' +
      '</button>' +
      '<input type="file" class="doc-input" data-up-input="' + Utils.esc(id) + '" accept="image/jpeg,image/png,image/webp" hidden>' +
      '<div class="upload-spin-wrap" data-up-spin hidden><span class="upload-spin" aria-hidden="true"></span> Mengompres foto...</div>' +
      '<div class="field-error" data-up-err></div>' +
      '<div class="help">' + Utils.esc(opts.help || 'File asli maksimal 10 MB, otomatis dikompres di bawah 2 MB.') + '</div>' +
      '</div>';
  }

  // items: [{ fid | url, nama }] — preview + hapus. onChange(items) dipanggil
  // setiap penambahan/penghapusan. Spinner SELALU berhenti (sukses/gagal).
  function bindUploadFoto(host, items, onChange) {
    var root = host.querySelector('[data-up-foto]');
    if (!root) return;
    var list = root.querySelector('[data-up-list]');
    var input = root.querySelector('[data-up-input]');
    var pick = root.querySelector('[data-up-pick]');
    var spin = root.querySelector('[data-up-spin]');
    var err = root.querySelector('[data-up-err]');
    var data = items || [];

    function gambar() {
      list.innerHTML = data.map(function (f, i) {
        var src = f.url || f.preview || '';
        return '<div class="upload-foto-item">' +
          (src ? '<img src="' + Utils.esc(src) + '" alt="' + Utils.esc(f.nama || 'foto') + '">'
            : '<span class="upload-icon">' + UI.icon('clipboard', 22) + '</span>') +
          '<button type="button" class="btn btn-sm btn-danger upload-foto-hapus" data-up-hapus="' + i + '">' +
          UI.icon('trash', 16) + '</button>' +
          '</div>';
      }).join('');
      list.querySelectorAll('[data-up-hapus]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var i = Number(btn.getAttribute('data-up-hapus'));
          var f = data[i];
          if (f && f.fid && typeof FileStore !== 'undefined') FileStore.hapus(f.fid);
          if (f && f.url && f.url.indexOf('blob:') === 0) URL.revokeObjectURL(f.url);
          data.splice(i, 1);
          gambar();
          if (onChange) onChange(data);
        });
      });
      if (pick) pick.hidden = data.length >= MAKS_FOTO;
    }

    if (pick) {
      pick.addEventListener('click', function () {
        err.textContent = '';
        input.click();
      });
    }
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      if (data.length >= MAKS_FOTO) {
        err.textContent = 'Maksimal ' + MAKS_FOTO + ' foto.';
        return;
      }
      err.textContent = '';
      if (spin) spin.hidden = false;
      if (pick) pick.disabled = true;
      kompresFoto(file).then(function (hasil) {
        var simpan = (typeof FileStore !== 'undefined' && FileStore)
          ? FileStore.simpan(hasil.blob, { nama: hasil.nama, tipe: hasil.tipe, ukuran: hasil.ukuran })
          : Promise.resolve({ fid: '', nama: hasil.nama, tipe: hasil.tipe, ukuran: hasil.ukuran });
        return simpan.then(function (ref) {
          data.push({
            fid: ref.fid || '',
            nama: ref.nama || hasil.nama,
            tipe: ref.tipe || hasil.tipe,
            ukuran: ref.ukuran || hasil.ukuran,
            url: URL.createObjectURL(hasil.blob)
          });
        });
      }).then(function () {
        if (spin) spin.hidden = true;
        if (pick) pick.disabled = false;
        gambar();
        if (onChange) onChange(data);
      }, function (e) {
        if (spin) spin.hidden = true;
        if (pick) pick.disabled = false;
        err.textContent = (e && e.message) || 'Gagal memproses foto.';
      });
    });

    gambar();
    return {
      get: function () { return data; },
      set: function (arr) {
        data = (arr || []).map(function (f) {
          return { fid: f.fid || '', nama: f.nama || 'foto', tipe: f.tipe || '', ukuran: f.ukuran || 0, url: f.url || '' };
        });
        gambar();
      }
    };
  }


  /* --- Pemilih siswa: pencarian lalu centang ------------------------------ */
  // opts: { id, label, siswa: [], selected: [], multiple: true, help }
  function pickerHtml(opts) {
    var id = opts.id;
    var multiple = opts.multiple !== false;
    var selected = opts.selected || [];
    var siswa = (opts.siswa || []).slice().sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    });
    var html = '<div class="picker" data-picker="' + Utils.esc(id) + '" data-multiple="' + (multiple ? '1' : '0') + '">' +
      '<div class="picker-head">' +
      '<label class="label" for="picker-cari-' + Utils.esc(id) + '">' + Utils.esc(opts.label || 'Siswa/Siswi') + '</label>' +
      '<div class="picker-tools">' +
      '<input class="input" type="search" id="picker-cari-' + Utils.esc(id) + '" placeholder="Cari nama / kelas / ID..." data-picker-cari autocomplete="off">' +
      '<span class="picker-count" data-picker-count>0 terpilih</span>' +
      '</div>' +
      (opts.help ? '<div class="help">' + Utils.esc(opts.help) + '</div>' : '') +
      '</div>' +
      '<div class="picker-list" data-picker-list>';

    if (!siswa.length) {
      html += '<div class="picker-empty">Tidak ada siswa untuk dipilih.</div>';
    }
    siswa.forEach(function (s) {
      var checked = selected.indexOf(s.id) !== -1 ? ' checked' : '';
      html += '<label class="picker-item" data-picker-item data-cari="' +
        Utils.esc((s.nama + ' ' + s.kelas + ' ' + (s.id_siswa || '') + ' ' + EkskulData.namaSekolah(s.sekolah_id)).toLowerCase()) + '">' +
        '<input type="checkbox" value="' + Utils.esc(s.id) + '"' + checked + '>' +
        '<span class="picker-info"><b>' + Utils.esc(s.nama) + '</b>' +
        '<span>' + Utils.esc((s.id_siswa || '') + ' · Kelas ' + s.kelas + ' · ' + EkskulData.namaSekolah(s.sekolah_id)) + '</span></span>' +
        '</label>';
    });
    html += '</div></div>';
    return html;
  }

  function bindPicker(id, onChange) {
    var root = document.querySelector('[data-picker="' + id + '"]');
    if (!root) return { getSelected: function () { return []; } };
    var cari = root.querySelector('[data-picker-cari]');
    var list = root.querySelector('[data-picker-list]');
    var count = root.querySelector('[data-picker-count]');
    var multiple = root.getAttribute('data-multiple') === '1';

    function refreshCount() {
      var n = root.querySelectorAll('input[type="checkbox"]:checked').length;
      if (count) count.textContent = n + ' terpilih';
    }

    function getSelected() {
      var boxes = root.querySelectorAll('input[type="checkbox"]:checked');
      var out = [];
      for (var i = 0; i < boxes.length; i++) out.push(boxes[i].value);
      return out;
    }

    function syncSelection() {
      var boxes = root.querySelectorAll('input[type="checkbox"]');
      if (!multiple) {
        var checked = root.querySelector('input[type="checkbox"]:checked');
        for (var i = 0; i < boxes.length; i++) {
          if (boxes[i] !== checked) boxes[i].checked = false;
        }
      }
      refreshCount();
      if (onChange) onChange(getSelected());
    }

    root.addEventListener('change', function (e) {
      if (e.target.type !== 'checkbox') return;
      syncSelection();
    });

    if (cari) {
      cari.addEventListener('input', function () {
        var q = String(cari.value || '').trim().toLowerCase();
        var items = list ? list.querySelectorAll('[data-picker-item]') : [];
        var ada = 0;
        for (var i = 0; i < items.length; i++) {
          var cocok = !q || items[i].getAttribute('data-cari').indexOf(q) !== -1;
          items[i].style.display = cocok ? '' : 'none';
          if (cocok) ada++;
        }
        var empty = list ? list.querySelector('.picker-empty') : null;
        if (list) {
          if (!ada && !empty) {
            var div = document.createElement('div');
            div.className = 'picker-empty';
            div.textContent = 'Tidak ada siswa yang cocok.';
            list.appendChild(div);
          } else if (ada && empty) {
            empty.parentNode.removeChild(empty);
          }
        }
      });
    }

    refreshCount();

    return {
      getSelected: getSelected,
      setSelected: function (ids) {
        var set = {};
        (ids || []).forEach(function (id) {
          set[id] = true;
        });
        var boxes = root.querySelectorAll('input[type="checkbox"]');
        for (var i = 0; i < boxes.length; i++) {
          boxes[i].checked = !!set[boxes[i].value];
        }
        refreshCount();
      },
      clear: function () {
        var boxes = root.querySelectorAll('input[type="checkbox"]');
        for (var i = 0; i < boxes.length; i++) boxes[i].checked = false;
        refreshCount();
      }
    };
  }

  /* --- Kombobox sekolah dengan kolom cari --------------------------------- */
  // opts: { id, sekolah: [], value, allowEmpty, emptyLabel }
  function comboHtml(opts) {
    var id = opts.id;
    var value = opts.value || '';
    var current = '';
    (opts.sekolah || []).forEach(function (s) {
      if (s.id === value) current = s.nama;
    });
    return '<div class="combo-wrap" data-combo="' + Utils.esc(id) + '" data-value="' + Utils.esc(value) + '">' +
      '<label class="label" for="combo-cari-' + Utils.esc(id) + '">' + Utils.esc(opts.label || 'Sekolah') + '</label>' +
      '<input class="input" type="search" id="combo-cari-' + Utils.esc(id) + '" data-combo-cari autocomplete="off" placeholder="' +
      Utils.esc(opts.placeholder || 'Ketik untuk mencari sekolah...') + '" value="' + Utils.esc(current) + '">' +
      '<input type="hidden" name="' + Utils.esc(opts.name || 'sekolah_id') + '" data-combo-value value="' + Utils.esc(value) + '">' +
      '<div class="combo-hasil" data-combo-hasil hidden></div>' +
      (opts.help ? '<div class="help">' + Utils.esc(opts.help) + '</div>' : '') +
      '</div>';
  }

  function bindCombo(id, sekolahList, onChange) {
    var root = document.querySelector('[data-combo="' + id + '"]');
    if (!root) return { getValue: function () { return ''; } };
    var cari = root.querySelector('[data-combo-cari]');
    var hidden = root.querySelector('[data-combo-value]');
    var hasil = root.querySelector('[data-combo-hasil]');

    function render(q) {
      var list = (sekolahList || []).filter(function (s) {
        if (!q) return true;
        return (s.nama + ' ' + (s.alamat || '')).toLowerCase().indexOf(q) !== -1;
      });
      if (!list.length) {
        hasil.innerHTML = '<button type="button" disabled>Tidak ada sekolah cocok</button>';
      } else {
        hasil.innerHTML = list.map(function (s) {
          return '<button type="button" data-pilih="' + Utils.esc(s.id) + '">' + Utils.esc(s.nama) +
            (s.alamat ? '<small>' + Utils.esc(s.alamat) + '</small>' : '') + '</button>';
        }).join('');
      }
      hasil.hidden = false;
    }

    function pilih(s) {
      hidden.value = s.id;
      root.setAttribute('data-value', s.id);
      cari.value = s.nama;
      hasil.hidden = true;
      if (onChange) onChange(s.id);
    }

    cari.addEventListener('focus', function () {
      render(String(cari.value || '').trim().toLowerCase());
    });
    cari.addEventListener('input', function () {
      hidden.value = '';
      root.setAttribute('data-value', '');
      render(String(cari.value || '').trim().toLowerCase());
    });
    hasil.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-pilih]') : null;
      if (!btn) return;
      var sid = btn.getAttribute('data-pilih');
      var found = null;
      (sekolahList || []).forEach(function (s) {
        if (s.id === sid) found = s;
      });
      if (found) pilih(found);
    });
    document.addEventListener('click', function (e) {
      if (!root.contains(e.target)) hasil.hidden = true;
    });

    return {
      getValue: function () {
        return hidden.value;
      },
      setValue: function (v) {
        hidden.value = v || '';
        var nama = '';
        (sekolahList || []).forEach(function (s) {
          if (s.id === v) nama = s.nama;
        });
        cari.value = nama;
      }
    };
  }

  return {
    loadChart: loadChart,
    drawLine: drawLine,
    drawBar: drawBar,
    drawDoughnut: drawDoughnut,
    destroyChart: destroyChart,
    barPercent: barPercent,
    pctBadge: pctBadge,
    gradeBadge: gradeBadge,
    pctGrade: pctGrade,
    skala10: skala10,
    bindSkala10: bindSkala10,
    kompresFoto: kompresFoto,
    uploadFotoHtml: uploadFotoHtml,
    bindUploadFoto: bindUploadFoto,
    pickerHtml: pickerHtml,
    bindPicker: bindPicker,
    comboHtml: comboHtml,
    bindCombo: bindCombo
  };
})();

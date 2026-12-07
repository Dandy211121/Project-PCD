# Audit Akurasi — StrukturScan

Tanggal audit: 7 Desember 2026

## Ringkasan

| | Sebelum | Sesudah |
|---|---|---|
| Label kelas | Salah: "Retak Ringan/Sedang/Berat" dipasang ke kelas normal/tekstur/retak | Dibaca langsung dari checkpoint: Normal, Tekstur Berpori, Retak |
| Confidence | Kadang angka buatan (selalu ≥ 88%) | Selalu probabilitas softmax asli dari model |
| Tingkat keparahan | Diturunkan dari label yang salah + confidence | Estimasi dari luas area retakan (PCD), hanya bila model memprediksi retak |
| Model vs PCD tidak sepakat | PCD diam-diam mengganti hasil model | Hasil model tetap; ditandai "Perlu verifikasi manual" |
| Akurasi data test | Tidak pernah diukur | Skrip `backend/evaluate.py` tersedia |

## Temuan

### 1. Label kelas tertukar (kritis, sudah diperbaiki)
Checkpoint `weights/resnet18_3kelas_best.pth` menyimpan
`class_names = ['0_normal_smooth', '1_texture_porous', '2_crack']`, tetapi kode
lama menamai output model `["Retak Ringan", "Retak Sedang", "Retak Berat"]`.
Akibatnya tembok normal tampil sebagai "Retak Ringan", tekstur berpori sebagai
"Retak Sedang", dan retak sebagai "Retak Berat". Model ini tidak pernah dilatih
untuk membedakan tingkat keparahan.

### 2. Confidence buatan (kritis, sudah diperbaiki)
Bila PCD tidak menemukan garis retakan, kode lama mengganti hasil menjadi
"Tidak Ada Retakan (Normal)" dengan confidence `max(0.88, ...)`, yaitu angka
yang bukan berasal dari model.

### 3. Akurasi model di luar data training lebih rendah dari 98,3% (belum bisa diperbaiki lewat kode)
`best_acc = 0.983` di checkpoint adalah akurasi **validasi** terbaik saat
training. Pada 3 gambar yang pernah diunggah ke aplikasi:

| Gambar | Isi sebenarnya | Prediksi model |
|---|---|---|
| INS-2026-001 | Dinding dengan retakan jelas | Tekstur Berpori (85,5%) ❌ |
| INS-2026-002 | Permukaan putih polos | Normal (89,9%) ✅ |
| INS-2026-004 | Ilustrasi pantai (bukan dinding) | Retak (99,8%) ❌ |

Preprocessing alternatif (center crop, grayscale, normalisasi lain) sudah
dicoba dan tidak membuat INS-2026-001 terbaca sebagai retak, jadi ini kelemahan
model, bukan bug preprocessing. Tiga gambar terlalu sedikit untuk mengukur
akurasi, tetapi cukup untuk menunjukkan bahwa 98,3% tidak boleh dilaporkan
sebagai akurasi aplikasi tanpa uji data test.

Penyebab yang mungkin:
- Data training berbeda karakter dengan foto lapangan (mis. patch close-up
  227×227 vs foto dinding utuh).
- Tidak ada kelas "bukan dinding", sehingga gambar apa pun dipaksa masuk ke
  salah satu dari 3 kelas.

### 4. Ambang PCD belum dikalibrasi (sedang, didokumentasikan)
`DARKNESS_THRESHOLD = 18`, `MIN_CRACK_PIXELS = 45`, `MIN_CRACK_RATIO = 0.0005`
dan batas keparahan (1% / 3% / 8% area) adalah heuristik. Luas area pada foto
tanpa skala **tidak setara** dengan lebar retak dalam mm (dasar ACI 224R),
sehingga keparahan kini diberi label "estimasi PCD" di UI.

### 5. Lain-lain (sudah diperbaiki)
- Orientasi EXIF foto HP diabaikan, sehingga foto miring dianalisis apa adanya.
  Sekarang foto diluruskan dulu dengan `ImageOps.exif_transpose`.
- Ekstensi file upload diambil mentah dari nama file (bisa `.html`) lalu
  disajikan oleh `/uploads`. Sekarang dibatasi ke ekstensi gambar.
- `numpy` dipakai tetapi tidak tercantum di `requirements.txt`.

## Perubahan kode

| File | Perubahan |
|---|---|
| `backend/model_loader.py` | Kelas dibaca dari checkpoint; nama tampilan dipetakan; mengembalikan `class_key`/`is_crack` |
| `backend/pcd_edges.py` | Dipisah: `analyze_crack_pixels`, `estimate_severity`, `save_crack_overlay` |
| `backend/analysis.py` (baru) | Pipeline gabungan model + PCD dengan `review_flag` |
| `backend/main.py` | `/predict` memakai pipeline baru; `/health` menampilkan kelas & `best_acc`; EXIF; validasi ekstensi |
| `backend/database.py` | Kolom baru `crack_ratio`, `review_flag` (migrasi otomatis); `update_analysis`; hapus `map_class_to_severity` |
| `backend/evaluate.py` (baru) | Akurasi, confusion matrix, precision/recall/F1 per kelas pada data test |
| `backend/reanalyze.py` (baru) | Menjalankan ulang analisis untuk inspeksi lama di database |
| `frontend/src/...` | Probabilitas asli selalu ditampilkan; peringatan verifikasi; teks penjelasan & catatan keparahan |

## Langkah berikutnya

1. **Hitung akurasi sebenarnya:** siapkan folder data test (gambar yang tidak dipakai saat
   training) dengan subfolder `0_normal_smooth`, `1_texture_porous`, `2_crack`, lalu jalankan:
   ```
   python evaluate.py path/ke/data_test --out hasil_evaluasi.json
   ```
   Angka inilah yang dilaporkan sebagai akurasi.
2. **Perbaiki data lama:** jalankan `python reanalyze.py` (backup sudah ada di
   `backend/inspections.backup-before-fix.db`).
3. **Tingkatkan model (butuh training ulang):** tambahkan foto lapangan nyata ke kelas
   `2_crack`, tambahkan kelas "bukan dinding", dan bila perlu tingkat keparahan, labeli
   data per tingkat keparahan (berdasarkan lebar retak terukur).

## Penyederhanaan aplikasi (7 Desember 2026)

- Menu sekarang hanya **Unggah → Hasil → Laporan → Riwayat**. Setelah unggah, aplikasi langsung membuka Hasil.
- Dihapus: halaman Ringkasan, Pengaturan, Ekspor/Unduh JSON, edit data, status ditinjau/selesai,
  catatan inspektur, simulasi pindai, zoom/layar penuh, pencarian & filter tanggal di bar atas,
  serta endpoint `/overview` dan `PATCH /inspections/{id}` beserta kodenya.
- Penjelasan & saran ditulis dalam bahasa sederhana tanpa istilah teknis model.
  Hasil yang belum pasti (tidak terdeteksi retak tetapi ada pola mirip retakan) ditampilkan sebagai
  **"Perlu dicek langsung"**, bukan "kondisi baik".
- Laporan bisa dicetak atau disimpan sebagai PDF lewat tombol "Cetak / simpan PDF" (navigasi disembunyikan saat cetak).
- Data lama di database sudah dianalisis ulang dengan `reanalyze.py`.

## Audit tembok mulus vs bermotif (7 Desember 2026)

Diuji dengan `backend/audit_samples.py` pada 12 gambar: 3 tembok mulus, 1 cat bertekstur,
6 tembok bermotif tiruan (bata ×2, batu alam, keramik, garis cat, wallpaper), dan 2 foto retak asli.

| | Sebelum filter pola | Sesudah filter pola |
|---|---|---|
| Benar | 7/11 | 8/12 (1 gambar bata baru ditambahkan) |
| Tembok mulus | 3/3 benar | 3/3 benar |
| Garis palsu PCD pada keramik/garis cat/wallpaper | 10–15% area | **0%** |
| Retakan asli (area PCD) | 4,0% / 3,4% | 4,0% / 3,4% (tidak ikut terhapus) |
| Bata nat terang, batu alam | terbaca retak oleh model | **masih salah**, perlu training ulang |
| 2 foto retak asli | terlewat oleh model | **masih terlewat**, perlu training ulang |

Filter pola (`pcd_edges.remove_wall_pattern`): proyeksi baris/kolom untuk garis yang membentang
≥60% foto, ditambah autokorelasi (FFT) untuk motif berulang. Skor periodik: pola 0,49–0,89, retakan 0,05–0,15.
Sebagian besar gambar uji adalah gambar tiruan; uji ulang dengan foto nyata lewat `audit_samples.py`.

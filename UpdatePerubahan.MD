# Catatan Pembaruan — StrukturScan

Dokumen ini merangkum seluruh perubahan, perbaikan, dan penyempurnaan terbaru dibandingkan versi sebelumnya agar mudah dipahami dan dijadikan bahan laporan/revisi.

---

## Ringkasan Perbandingan (Sebelum vs Sesudah)

| Aspek | Versi Sebelumnya | Versi Sekarang (Terbaru) |
| :--- | :--- | :--- |
| **Lokasi Kode Training** | Tercampur di `Backend/` (`train.py`, `prepare_dataset.py`, `evaluate.py`, `audit_samples.py`) + folder dataset ~9 GB di lokal | Dipisahkan sepenuhnya ke notebook mandiri **[StrukturScan_Training_Colab.ipynb](StrukturScan_Training_Colab.ipynb)** untuk Google Colab; `Backend/` khusus inferensi |
| **Performa Model AI** | Belum terdokumentasi di Colab; evaluasi lokal terbatas | **ResNet-18 (4 kelas)** tervalidasi pada `1.980` foto test: **Akurasi 95,25%**, **Macro F1 95,36%**, **F1 Retak 97,01%** |
| **Algoritma Deteksi Garis PCD** | *Difference of Gaussians* satu sisi dengan threshold tetap `18.0` + erosi `MinFilter(3)` (retak rambut hilang, kusen jendela kena *halo*, beton kasar penuh noise) | **Multi-Scale Two-Sided Dark-Valley** + **Threshold Adaptif (`p80`)** + **Hysteresis (`8.0 / 14.0`)** + **Supresi kaca jendela *overexposed*** + **filter *blob*** |
| **Visualisasi Overlay** | Menampilkan garis kontur + kotak persegi bernomor (`#1`, `#2`, ...) yang sering menumpuk & menutupi area kosong | **Hanya garis kontur bersih** mengikuti lekukan retakan (tanpa kotak `#1` dst.) |
| **Informasi Jumlah Retakan di UI** | Menampilkan jumlah segmen (`15 garis`, `15 garis retakan terpisah`, tabel segmen `#1, #2`) | **Dihilangkan** dari seluruh halaman UI & laporan agar fokus pada **Kondisi**, **Tingkat keparahan**, dan **Luas area retakan (%)** |
| **Ukuran Proyek Lokal** | ~9,84 GB (termasuk dataset mentah & dataset latih) | **~831 MB** (~47 MB di luar `.venv` & `node_modules`) |

---

## Rincian Perubahan

### 1. Pemisahan Training ke Google Colab
- **Dibuat notebook mandiri:** `StrukturScan_Training_Colab.ipynb` (19 cell lengkap dengan penjelasan Markdown dan komentar bahasa Indonesia di tiap blok kode):
  - Cek GPU & *mount* Google Drive + salin cepat ke SSD lokal Colab (`rsync`) atau unduh dataset langsung opsional.
  - Penyusunan otomatis 4 kelas dari 5 dataset (`bd3`, `metricea`, `masonry`, `minc2500`, `coco`) dengan pencegahan *data leakage* (melewati folder `augment`) dan penyeimbangan kuota.
  - Training ResNet-18 (warm-up 3 epoch + fine-tuning AdamW + *class weight* + *label smoothing* + *early stopping*) yang otomatis menyimpan `training_history.csv` dan `grafik_training_loss_acc.png` (300 DPI) ke Google Drive.
  - Evaluasi data test (15%) dengan auto-save `confusion_matrix_test.png` (300 DPI).
  - Validasi *threshold* PCD terhadap *ground-truth mask* dataset **Masonry** (Cell 6A).
  - Backup & unduh otomatis bobot `resnet18_v2.pth` untuk dipasang di `Backend/weights/`.
- **Dihapus dari `Backend/`:** `prepare_dataset.py`, `train.py`, `evaluate.py`, dan `audit_samples.py`.

### 2. Pembaruan Algoritma PCD & Kalibrasi Threshold (`Backend/pcd_edges.py`)
Berdasarkan uji coba *sweep threshold* (`7.0–18.0`) serta pengujian pada foto retak rambut, foto jendela, beton kasar, dan mask Masonry:
- **Penggantian DoG + Erosi `3×3` dengan Multi-Scale Two-Sided Dark-Valley (`skala 2, 4, 8, 14, 24 px`):**
  - Menghilangkan efek *halo* pada tepi langkah (*step-edge*) seperti pinggiran kusen jendela dan pintu.
  - Menjaga garis retak rambut tipis 1–2 px tetap utuh (tidak terhapus oleh `MinFilter(3)`).
- **Threshold Adaptif Berbasis Kekasaran Permukaan (`p80`) + Hysteresis (`8.0 / 14.0`):**
  - Pada dinding halus, ambang tetap sensitif (`8.0 / 14.0`) sehingga retak rambut halus ikut tergaris.
  - Pada beton kasar berkontras tinggi, ambang otomatis menyesuaikan ke atas di atas *noise* tekstur sehingga awan merah palsu di latar menghilang.
- **Penyelamat Celah Hitam Lebar (`GaussianBlur(35)`):** memastikan retakan lebar yang menyentuh tepi foto tetap tergaris utuh sampai ujung.
- **Supresi Kaca Jendela *Overexposed* (`_overexposed_window_mask`):** menekan deteksi palsu pada bayangan objek di balik kaca jendela yang sangat terang (`≥ 242`) tanpa menghapus retakan hitam pekat.
- **Filter Grid Multi-Pita (`_count_separated_bands`) & Filter Bentuk (*Blob*):**
  - Memastikan 1–2 garis retak horizontal/vertikal tunggal tidak ikut terpotong oleh filter nat keramik/bata.
  - Membuang bintik pendek (`diag < 20 px`) dan bercak noda beton berbentuk gumpalan.
- **Overlay Garis Bersih Tanpa Kotak (`save_crack_overlay`):** menghapus penggambaran kotak persegi dan tag nomor `#1`, `#2`, ... sehingga overlay hanya menandai kontur retakannya saja.

### 3. Pembaruan Tampilan Frontend & Perbaikan Bug
- **Penghapusan info "Jumlah retakan":** dihapus dari `HasilPage.jsx`, `LaporanPage.jsx` (termasuk tabel rincian segmen `#1, #2`), `RiwayatPage.jsx`, `RingkasanPage.jsx`, `UploadPage.jsx`, serta teks penjelasan di `recommendations.js`.
- **Penyesuaian label toggle overlay:** teks di `ResultImage.jsx` diubah dari *"Tandai garis & kotak retakan"* menjadi *"Tandai garis retakan"*.
- **Perbaikan bug `Backend/model_loader.py`:** memperbaiki karakter `+` nyasar pada baris 163 yang sebelumnya menyebabkan `TypeError` saat inferensi.
- **Analisis ulang data lama:** seluruh riwayat inspeksi di SQLite diperbarui lewat `reanalyze.py` agar langsung menampilkan hasil dan overlay terbaru.

### 4. Hasil Uji Coba 4 Kategori Terbaru

| Kategori | Contoh Uji | Prediksi ResNet-18 | Keyakinan | Luas Retak PCD |
| :--- | :--- | :--- | ---: | ---: |
| **Normal** | `bd3/plain/cls04_001.jpg` | Tidak Ada Retakan (Normal) | 93,5% | 0,00% |
| **Retak Ringan** | `bd3/minor_crack/cls02_002.jpg` | Retak | 96,8% | 0,93% |
| **Retak Sedang** | `INS-2026-003` (retak rambut) | Retak | 99,0% | 1,77% |
| **Retak Berat** | `INS-2026-007` (retak beton Y lebar) | Retak | 94,3% | 7,16% |

### 5. Pembersihan Proyek & Dokumentasi
- Menghapus folder & file tidak terpakai: `Backend/dataset_mentah/`, `Backend/dataset/`, `skills-lock.json`, `frontend/dist/`, dan `Backend/__pycache__/`.
- Menyederhanakan seluruh dokumentasi Markdown menjadi dua file saja: **[Readme.MD](Readme.MD)** dan **[UpdatePerubahan.MD](UpdatePerubahan.MD)** (menghapus `AUDIT.md`, `TRAINING.md`, dan `trainning-data.md`).

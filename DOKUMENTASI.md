# StrukturScan — Sistem Deteksi & Analisis Retakan Struktur

**StrukturScan** adalah aplikasi web untuk mendeteksi, mengklasifikasikan, dan memvisualisasikan retakan pada permukaan dinding dan beton menggunakan pendekatan **Hybrid Deep Learning (ResNet-18, 4 kelas) + Pengolahan Citra Digital (PCD) Native**.

- **Frontend:** React 19 + Vite (`frontend/`)
- **Backend:** FastAPI + PyTorch (ResNet-18) + NumPy/Pillow (PCD) + SQLite (`Backend/`)
- **Training & Evaluasi:** Notebook Google Colab mandiri ([StrukturScan_Training_Colab.ipynb](StrukturScan_Training_Colab.ipynb))
- **Acuan Rekomendasi Teknis:** ACI 224R, ACI 224.1R, dan SNI 2847:2019

---

## Daftar Isi

1. [Dataset yang Digunakan & Fungsinya](#1-dataset-yang-digunakan--fungsinya)
2. [Alur Lengkap: Unggah Foto hingga Hasil Analisis](#2-alur-lengkap-unggah-foto-hingga-hasil-analisis)
3. [Proses & Hasil Training Model ResNet-18 (`training_history.xlsx`)](#3-proses--hasil-training-model-resnet-18-training_historyxlsx)
4. [Struktur Proyek & Teknologi](#4-struktur-proyek--teknologi)
5. [Cara Menjalankan Aplikasi & Training di Google Colab](#5-cara-menjalankan-aplikasi--training-di-google-colab)
6. [Daftar Endpoint REST API](#6-daftar-endpoint-rest-api)

---

## 1. Dataset yang Digunakan & Fungsinya

Model **ResNet-18** dilatih menggunakan **5 dataset** yang saling melengkapi untuk mengatasi masalah umum deteksi retakan di lapangan: tembok bermotif (bata, keramik, batu alam) yang sering salah dianggap retak, foto non-dinding yang dipaksa masuk kelas retak, serta retakan utuh pada foto lapangan.

### Flowchart Penyusunan Dataset (`StrukturScan_Training_Colab.ipynb` — Cell 3A)

```mermaid
flowchart TD
    subgraph RAW["5 Dataset Mentah (dataset_mentah/)"]
        D1["BD3 Building Defects\n3.965 foto (Prioritas)"]
        D2["Metricéa Lab 380\n476 foto (Prioritas)"]
        D3["Masonry Crack\n240 foto + 240 mask (Prioritas)"]
        D4["MINC-2500\n57.500 foto (Sampling 6 kategori)"]
        D5["COCO val2017\n5.000 foto (Sampling)"]
    end

    PREP["Penyusunan Otomatis (seed=42)\n1. Lewati subfolder augment (anti-data leakage)\n2. Ambil 100% data prioritas lapangan\n3. Cek mask Masonry (> 20 px putih -> Retak)\n4. Sampling acak round-robin maks 3.500/kelas"]

    subgraph FINAL["Dataset Siap Latih — 13.202 Foto"]
        C0["0_normal_smooth\n3.500 foto"]
        C1["1_texture_porous\n3.500 foto"]
        C2["2_crack\n2.702 foto"]
        C3["3_bukan_dinding\n3.500 foto"]
    end

    D1 & D2 & D3 & D4 & D5 --> PREP
    PREP --> C0 & C1 & C2 & C3
```

### Tabel 5 Dataset, Jumlah, Pemetaan Kelas, & Fungsinya

| Dataset | Total Mentah | Dipakai | Pemetaan ke 4 Kelas Target | Fungsi Utama dalam Proyek |
| :--- | ---: | ---: | :--- | :--- |
| **BD3 Building Defects** *(Prioritas)* | 3.965 foto | **3.965** (100%) | `plain` → Normal (600) · `algae`, `stain` → Bertekstur (1.141) · `major_crack`, `minor_crack`, `peeling`, `spalling` → Retak (2.224) | Sumber utama foto lapangan nyata bangunan; melatih model mengenali retak utuh, cat mengelupas (*peeling*), beton terkelupas (*spalling*), serta membedakan lumut/noda dari retakan. |
| **Metricéa Lab 380** *(Prioritas)* | 476 foto | **476** (100%) | `non_cracked` → Normal (238) · `cracked` → Retak (238) | Menambah variasi foto lapangan dengan sudut kamera, jarak pemotretan, dan kondisi cahaya yang beragam agar model tidak hanya menghafal potongan *close-up*. |
| **Masonry Crack (Dais dkk.)** *(Prioritas)* | 240 foto + 240 mask | **240** (100%) | Mask `> 20` piksel putih → Retak (240); mask kosong → Bertekstur | Melatih deteksi retakan pada dinding bata (*masonry*) yang banyak garis nat, sekaligus menyediakan **ground-truth mask** untuk memvalidasi *threshold* PCD (Cell 6A Colab). |
| **MINC-2500** *(Sampling 6 kategori)* | 57.500 foto | **5.021** | `painted`, `polishedstone` → Normal (2.662) · `brick`, `tile`, `wallpaper`, `stone` → Bertekstur (2.359) | Mengatasi *false positive* dinding bermotif (bata, keramik, batu alam, wallpaper) agar pola material tidak salah diklasifikasikan sebagai retakan. |
| **COCO val2017** *(Sampling)* | 5.000 foto | **3.500** | Semua foto objek/pemandangan umum → Bukan Dinding (3.500) | Melatih model menolak foto yang bukan permukaan struktur (orang, hewan, kendaraan, benda) agar tidak mencemari hasil inspeksi. |

**Penjelasan Strategi Penyusunan Dataset:**
- **Prioritas Data Lapangan:** Seluruh foto dari `BD3`, `Metricéa`, dan `Masonry` diambil 100% terlebih dahulu karena paling mirip dengan foto kamera pengguna di lapangan.
- **Anti-*Data Leakage*:** Setiap subfolder yang mengandung kata `augment` otomatis dilewati supaya salinan gambar yang sama tidak bocor ke data validasi/uji (*test*) dan menghasilkan akurasi semu.
- **Penyeimbangan Kuota:** Sisa kuota hingga batas `3.500` foto per kelas diisi secara acak bergiliran (*round-robin*) dari `MINC-2500` dan `COCO`, menjaga rasio antar kelas tetap seimbang (`3.500 : 3.500 : 2.702 : 3.500` atau `~1,3 : 1`).

---

## 2. Alur Lengkap: Unggah Foto hingga Hasil Analisis

Sistem menggunakan arsitektur **Hybrid / Late Fusion**: **ResNet-18** memutuskan kelas kondisi dinding dari konteks semantik keseluruhan gambar, sedangkan **PCD Native** bekerja pada resolusi lebih tinggi untuk menggaris lokasi retakan, mengukur proporsi luas area, menentukan tingkat keparahan, dan melakukan validasi silang pola tembok.

### 2A. Flowchart Alur End-to-End Aplikasi (Unggah → Analisis → Tampil di UI)

```mermaid
flowchart TD
    U["1. User Unggah Foto di Frontend\n(UploadPage: foto + lokasi + kategori + inspektur)"] --> API["2. Kirim Request POST /predict\n(multipart/form-data ke FastAPI Backend)"]
    API --> MIME{"3. File Gambar Valid?\n(MIME image/* & bisa dibuka PIL)"}
    MIME -- "Tidak" --> E400["Tolak (HTTP 400)\nGambar rusak atau bukan file citra"]
    MIME -- "Ya" --> EXIF["4. Koreksi Orientasi EXIF\n(ImageOps.exif_transpose)"]
    EXIF --> PG{"5. Lolos PhotoGate?\nSisi >= 64 px & Colorfulness <= 90\n(atau force=true)"}
    PG -- "Tidak" --> E422A["Tolak (HTTP 422, code: not_wall)\nUI tampilkan opsi 'Tetap periksa'"]
    PG -- "Ya" --> RN["6. Inferensi ResNet-18 (model_loader.py)\nResize 224x224 + Normalisasi ImageNet\nSoftmax 4 kelas"]
    RN --> NW{"7. Prediksi '3_bukan_dinding'?\n(dan force=false)"}
    NW -- "Ya" --> E422B["Tolak (HTTP 422, code: not_wall)\nFoto bukan permukaan dinding"]
    NW -- "Tidak" --> PCD["8. Analisis PCD Adaptif (pcd_edges.py)\nEkstrak garis retakan, filter pola/jendela,\nhitung luas area (%)"]
    PCD --> HYB["9. Penggabungan Hybrid (analysis.py)\n• Cek pattern_only -> koreksi ke Pola Tembok\n• Tentukan keparahan (Ringan/Sedang/Berat/Kritis)\n• Beri review_flag jika confidence < 65% atau tidak sepakat\n• Simpan overlay garis kontur PNG transparan"]
    HYB --> DB["10. Simpan Foto & Hasil ke SQLite\n(Backend/uploads/ & inspections.db)"]
    DB --> UI["11. Tampilkan di Frontend\n• HasilPage: foto + overlay garis, status, keparahan, luas (%), saran\n• LaporanPage: siap cetak / simpan PDF & ekspor CSV"]
```

### 2B. Flowchart Detail Pengolahan Citra Digital (`Backend/pcd_edges.py`)

```mermaid
flowchart TD
    IN["1. Foto RGB Input"] --> RES["2. Resize maks 900 px (LANCZOS)\nKonversi Grayscale + Blur Halus (r=1.2)"]
    RES --> DV["3. Multi-Scale Two-Sided Dark-Valley\n4 arah (H, V, D1, D2), skala 2, 4, 8, 14, 24 px\nmin(sisi_kiri - p, sisi_kanan - p)"]
    DV --> WIN["4. Supresi Kaca Jendela Overexposed\nDeteksi area terang luas >= 242 (>= 0,8% foto)\nTekan kandidat bayangan kaca (retak pekat < 110 tetap lolos)"]
    WIN --> ADP["5. Threshold Adaptif + Penyelamat Celah Lebar\n• bg_roughness = persentil ke-80 valley\n• weak = max(8.0, p80 x 2.8) | strong = max(14.0, weak x 1.5)\n• Gabung celah hitam lebar (GaussianBlur r=35)"]
    ADP --> BORD["6. Hapus Garis Bingkai Foto & Filter Pola Tembok\n• Buang garis tepi crop 10 px (>= 80% penuh)\n• Buang pola periodik (FFT >= 0.35) atau grid multi-pita\n  (>= 3 garis sejajar atau kombinasi baris + kolom)"]
    BORD --> HYS["7. Hysteresis Dual-Threshold + Filter Bentuk\n• Buang komponen < 20 px atau diagonal < 20 px\n• Tolak bercak/blob beton (elongation < 3.2 & fill > 0.30)\n• Lolos jika punya >= 6 px kuat ATAU retak rambut panjang (>= 30 px)"]
    HYS --> SEV["8. Hitung Luas Area (%) & Keparahan\nRingan < 1% | Sedang 1-3% | Berat 3-8% | Kritis >= 8%"]
    SEV --> OV["9. Buat Overlay PNG Transparan\nHanya garis kontur + isi tipis sesuai warna keparahan\n(tanpa kotak pembatas #1)"]
```

### Tabel Tahapan & Parameter Kunci pada Alur Analisis

| Tahap | Modul Kode | Parameter Utama | Fungsi & Alasan Teknis |
| :--- | :--- | :--- | :--- |
| **Pra-Validasi Foto** | `photo_gate.py` | `MIN_SIDE = 64 px`, `MAX_COLORFULNESS = 90.0` | Menolak gambar terlalu kecil/buram atau ilustrasi/poster berwarna mencolok sebelum masuk model AI (tembok bata merah tetap lolos karena nilainya ~60). |
| **Klasifikasi AI** | `model_loader.py` | ResNet-18, `224×224`, Softmax 4 kelas | Memutuskan kelas permukaan berdasarkan konteks visual global sehingga pola bata/keramik dan foto bukan dinding tidak salah dibaca retak. |
| **Dark-Valley Dua Sisi** | `pcd_edges.py` | Skala `(2, 4, 8, 14, 24)` px, 4 orientasi | Retakan adalah lembah gelap di kedua sisi (`terang → gelap → terang`), sedangkan pinggir kusen jendela/pintu hanya gelap di satu sisi (*step-edge*). Rumus `min(a-p, b-p)` menghilangkan efek *halo* tepi kusen. |
| **Supresi Area *Overexposed*** | `pcd_edges.py` | Intensitas `≥ 242`, luas `≥ 0,8%` foto | Mencegah bayangan buram di balik kaca jendela putih terang terbaca sebagai retakan, sambil tetap meloloskan retakan hitam pekat (`< 110`). |
| **Threshold Adaptif & Hysteresis** | `pcd_edges.py` | `weak ≥ 8.0`, `strong ≥ 14.0`, adaptif `p80 × 2.8` | Dinding halus tetap memakai ambang rendah (`8.0 / 14.0`) agar retak rambut tertangkap utuh; beton kasar otomatis menaikkan ambang di atas *noise* tekstur permukaannya. |
| **Filter Pola Tembok** | `pcd_edges.py` | FFT `≥ 0.35`, Grid `≥ 60%` (`≥ 3` pita / baris+kolom) | Membuang pola berulang (nat keramik, bata, wallpaper) tanpa memotong 1–2 garis retakan lurus horizontal/vertikal tunggal. |
| **Estimasi Keparahan** | `pcd_edges.py`, `analysis.py` | `< 1%` Ringan · `1–3%` Sedang · `3–8%` Berat · `≥ 8%` Kritis | Indikator visual relatif dari rasio luas piksel retakan terhadap foto, dipetakan ke warna garis overlay (hijau/kuning/oranye/merah) dan panduan rekomendasi. |
| **Gerbang Verifikasi Manual** | `analysis.py` | `LOW_CONFIDENCE = 65%`, `PCD_DISAGREE_RATIO = 1%` | Jika keyakinan model `< 65%` atau model menyatakan normal padahal PCD menemukan garis gelap `≥ 1%`, sistem menampilkan peringatan *"Perlu dicek langsung"*. |

---

## 3. Proses & Hasil Training Model ResNet-18 (`training_history.xlsx`)

Training dilakukan di **Google Colab (GPU CUDA)** memakai **13.202 foto** yang dibagi secara *stratified* menjadi **9.242 data latih (70%)**, **1.980 data validasi (15%)**, dan **1.980 data uji / test (15%)** dengan `seed = 42`.

### Flowchart Training ResNet-18 di Google Colab

```mermaid
flowchart TD
    DS["1. Dataset Final (13.202 foto)\nSplit Stratified 70% Train (9.242) / 15% Val (1.980) / 15% Test (1.980)"] --> AUG["2. Augmentasi Data Train\nRandomResizedCrop, Flip H/V, Rotasi 15 deg,\nColorJitter, Grayscale, GaussianBlur"]
    AUG --> W1["3. Fase Warm-up (Epoch 1-3)\nFreeze backbone ImageNet, latih layer fc saja\nAdamW lr = 9e-4 + Class Weight + Label Smoothing 0.1"]
    W1 --> W2["4. Fase Fine-Tuning (Epoch 4-22)\nUnfreeze seluruh layer ResNet-18\nAdamW lr = 3e-4 + CosineAnnealingLR"]
    W2 --> ES["5. Early Stopping (patience = 6)\nBerhenti di Epoch 22 -> Simpan Bobot Terbaik Epoch 16\n(Val Acc 94,60% | Val Macro F1 94,73%)"]
    ES --> TEST["6. Evaluasi 1.980 Data Test Terpisah\nAkurasi 95,25% | Macro F1 95,36% | F1 Retak 97,01%\nSimpan ke Backend/weights/resnet18_v2.pth"]
```

### 3A. Tabel Riwayat Training per Epoch (`training_history.xlsx` — Epoch 1 s.d. 22)

| Epoch | Fase | Train Loss | Val Loss | Train Acc | Val Acc | Val Macro F1 | Keterangan |
| :---: | :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| 1 | Warm-up (`fc`) | 1,0912 | 0,8803 | 56,2% | 71,6% | 71,2% | Checkpoint awal disimpan |
| 2 | Warm-up (`fc`) | 0,9014 | 0,8273 | 69,5% | 76,3% | 76,3% | Naik signifikan (+5,1% F1) |
| 3 | Warm-up (`fc`) | 0,8694 | 0,8155 | 71,7% | 76,4% | 76,3% | Akhir fase warm-up |
| 4 | Fine-tuning | 0,7354 | 0,6084 | 80,8% | 89,2% | 89,1% | Lonjakan besar saat seluruh layer dibuka (+12,8% F1) |
| 5 | Fine-tuning | 0,6128 | 0,6822 | 87,4% | 84,5% | 84,7% | Fluktuasi awal penyesuaian bobot |
| 6 | Fine-tuning | 0,5724 | 0,5448 | 89,5% | 91,3% | 91,4% | Menembus > 91% |
| 7 | Fine-tuning | 0,5509 | 0,5567 | 90,6% | 90,6% | 90,8% | Stabil di ~91% |
| 8 | Fine-tuning | 0,5352 | 0,6087 | 91,6% | 88,6% | 88,9% | Fluktuasi ringan |
| 9 | Fine-tuning | 0,5209 | 0,5349 | 92,2% | 91,5% | 91,7% | Rekor F1 baru |
| 10 | Fine-tuning | 0,5080 | 0,5401 | 92,6% | 91,6% | 91,8% | Rekor F1 baru |
| 11 | Fine-tuning | 0,5052 | 0,5534 | 92,9% | 90,7% | 90,9% | Stabil |
| 12 | Fine-tuning | 0,4882 | 0,5026 | 94,0% | 93,1% | 93,3% | Menembus > 93% |
| 13 | Fine-tuning | 0,4815 | 0,4899 | 94,1% | 93,3% | 93,4% | Val loss turun < 0,49 |
| 14 | Fine-tuning | 0,4719 | 0,5043 | 94,9% | 92,4% | 92,5% | Stabil |
| 15 | Fine-tuning | 0,4595 | 0,5083 | 95,3% | 93,4% | 93,6% | Rekor F1 baru |
| **16** | **Fine-tuning** | **0,4543** | **0,4815** | **95,4%** | **94,6%** | **94,7%** | **Model Terbaik Disimpan (`resnet18_v2.pth`)** |
| 17 | Fine-tuning | 0,4404 | 0,4797 | 96,4% | 94,3% | 94,5% | Val loss terendah (0,4797), F1 sedikit di bawah Ep. 16 |
| 18 | Fine-tuning | 0,4365 | 0,4995 | 96,8% | 93,3% | 93,5% | Stagnan (2/6) |
| 19 | Fine-tuning | 0,4260 | 0,4875 | 97,2% | 93,6% | 93,7% | Stagnan (3/6) |
| 20 | Fine-tuning | 0,4296 | 0,4810 | 96,8% | 94,5% | 94,6% | Stagnan (4/6) |
| 21 | Fine-tuning | 0,4161 | 0,4902 | 97,7% | 93,9% | 94,1% | Stagnan (5/6) |
| 22 | Fine-tuning | 0,4135 | 0,5011 | 97,9% | 93,2% | 93,4% | **Early Stopping (6/6)** — training dihentikan otomatis |

**Penjelasan Grafik & Dinamika Training (`training_history.xlsx`):**
1. **Fase Warm-up (Epoch 1–3):** Hanya lapisan klasifikasi akhir (`fc`) yang dilatih; akurasi validasi naik cepat dari `71,6%` ke `76,4%` dan *val loss* turun dari `0,8803` ke `0,8155` tanpa merusak bobot *pretrained* ImageNet.
2. **Lonjakan Fase Fine-Tuning (Epoch 4–16):** Saat seluruh layer ResNet-18 dibuka pada Epoch 4, akurasi validasi langsung melesat dari `76,4%` → `89,2%` dan *val loss* anjlok ke `0,6084`. Performa terus meningkat stabil hingga mencapai titik optimal di **Epoch 16** (`val acc 94,60%`, `val Macro F1 94,73%`).
3. **Generalisasi Sehat (Bebas *Overfitting*):** Pada Epoch 16, selisih antara `train acc` (`95,4%`) dan `val acc` (`94,6%`) hanya **0,8%**, serta selisih *loss* hanya `0,0272` (`0,4543` vs `0,4815`). Setelah Epoch 16, `train acc` terus naik menuju `97,9%` sementara `val loss` mulai sedikit naik ke `0,5011`. Mekanisme **Early Stopping (`patience = 6`)** berhasil menghentikan training di Epoch 22 dan mempertahankan bobot terbaik dari **Epoch 16**.

---

### 3B. Hasil Evaluasi pada 1.980 Data Test Terpisah

#### Confusion Matrix (Baris = Label Asli, Kolom = Prediksi Model)

| Label Asli \ Prediksi | `0_normal_smooth` | `1_texture_porous` | `2_crack` | `3_bukan_dinding` | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **`0_normal_smooth`** | **482** | 36 | 2 | 5 | 525 |
| **`1_texture_porous`** | 17 | **497** | 6 | 5 | 525 |
| **`2_crack`** | 2 | 13 | **389** | 1 | 405 |
| **`3_bukan_dinding`** | 5 | 2 | 0 | **518** | 525 |

#### Metrik Per Kelas & Keseluruhan

| Kelas | Precision | Recall | F1-Score | Jumlah Data Test |
| :--- | ---: | ---: | ---: | ---: |
| `0_normal_smooth` | 95,26% | 91,81% | 93,50% | 525 |
| `1_texture_porous` | 90,69% | 94,67% | 92,64% | 525 |
| **`2_crack` (Retak)** | **97,98%** | **96,05%** | **97,01%** | **405** |
| `3_bukan_dinding` | 97,92% | 98,67% | 98,29% | 525 |
| **Keseluruhan (1.980 foto)** | — | — | **Macro F1: 95,36%** | **Akurasi: 95,25%** |

**Penjelasan Hasil Evaluasi Data Test:**
- **Melampaui Validasi:** Akurasi pada 1.980 foto test yang belum pernah dilihat saat training mencapai **95,25%** (lebih tinggi dari validasi `94,60%`), membuktikan kemampuan generalisasi yang sangat baik.
- **Akurasi Tinggi pada Kelas Kritis (`2_crack`):** Precision **97,98%** dan Recall **96,05%** (F1 **97,01%**); retakan yang terlewat hanya `16 / 405` (**3,95%**, jauh di bawah batas toleransi 10%).
- **Alarm Palsu Sangat Rendah:** Dinding mulus dan bermotif yang salah dianggap retak hanya `8 / 1.050` (**0,76%**), dan foto bukan dinding yang salah dianggap retak adalah **0,00%** (`0 / 525`).
- **Kesalahan Terbesar Bersifat Aman:** Sebanyak `53` dari `94` total kesalahan (**56%**) hanyalah pertukaran antara `0_normal_smooth` ↔ `1_texture_porous` (`36` + `17`). Secara aplikasi, keduanya sama-sama berstatus **"Tidak Ada Retakan"** sehingga tidak memicu peringatan retakan palsu.

---

## 4. Struktur Proyek & Teknologi

```text
Project PCD/
├── Backend/                           # Server FastAPI + Inferensi ResNet-18 & PCD
│   ├── main.py                        # Endpoint REST API, CORS, static /uploads
│   ├── analysis.py                    # Pipeline penggabungan hybrid (AI + PCD)
│   ├── model_loader.py                # Pemuat bobot ResNet-18 (.pth) & inferensi
│   ├── pcd_edges.py                   # Algoritma PCD adaptif & generator overlay garis
│   ├── photo_gate.py                  # Validasi awal ukuran & warna foto
│   ├── database.py                    # Manajemen SQLite (inspections.db) & CRUD
│   ├── reanalyze.py                   # Utilitas hitung ulang riwayat SQLite
│   ├── requirements.txt               # Dependensi Python backend
│   ├── uploads/                       # Penyimpanan foto unggahan & overlay PNG
│   └── weights/
│       └── resnet18_v2.pth            # Bobot ResNet-18 hasil training Colab (Epoch 16)
├── frontend/                          # Antarmuka Web React + Vite
│   ├── src/
│   │   ├── App.jsx                    # Routing hash & state global
│   │   ├── components/                # ResultImage, ResultGuide, layout, & komponen UI
│   │   ├── pages/                     # UploadPage, HasilPage, LaporanPage, RingkasanPage, RiwayatPage
│   │   ├── services/api.js            # Klien REST API & ekspor CSV
│   │   └── utils/                     # severity.js & recommendations.js
│   ├── package.json
│   └── vite.config.js
├── StrukturScan_Training_Colab.ipynb  # Notebook mandiri training & evaluasi Google Colab
├── Readme.MD                          # Dokumentasi lengkap proyek (file ini)
└── UpdatePerubahan.MD                 # Catatan riwayat perubahan & perbaikan terbaru
```

---

## 5. Cara Menjalankan Aplikasi & Training di Google Colab

### A. Menjalankan Aplikasi Lokal

**Prasyarat:** Python 3.10–3.12, Node.js 18+, dan file bobot `Backend/weights/resnet18_v2.pth`.

1. **Jalankan Backend (FastAPI):**
   ```powershell
   cd Backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```
   Verifikasi di `http://localhost:8000/health` (`"model_loaded": true`) dan Swagger UI di `http://localhost:8000/docs`.

2. **Jalankan Frontend (React + Vite)** di terminal baru:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Buka browser ke **`http://localhost:5173`**. *(Opsional: buat `frontend/.env` dengan `VITE_API_URL=http://localhost:8000` jika port backend berbeda.)*

### B. Training Ulang di Google Colab

1. Unggah folder dataset (`dataset/` atau `dataset_mentah/`) ke Google Drive di `MyDrive/strukturscan/`.
2. Unggah dan buka **[StrukturScan_Training_Colab.ipynb](StrukturScan_Training_Colab.ipynb)** di [colab.research.google.com](https://colab.research.google.com).
3. Aktifkan GPU: **Runtime → Change runtime type → T4 GPU**.
4. Jalankan seluruh cell berurutan untuk menyusun dataset, melatih model, menyimpan `training_history.csv`, `grafik_training_loss_acc.png`, `confusion_matrix_test.png`, dan mengunduh `resnet18_v2.pth`.
5. Letakkan `resnet18_v2.pth` ke `Backend/weights/resnet18_v2.pth`, restart server backend, lalu jalankan `python reanalyze.py` di folder `Backend/` bila ingin memperbarui riwayat lama.

---

## 6. Daftar Endpoint REST API

| Method | Endpoint | Fungsi |
| :--- | :--- | :--- |
| `GET` | `/health` | Cek status server, kesiapan model ResNet-18, kelas aktif, dan metadata checkpoint |
| `POST` | `/predict` | Validasi foto (`PhotoGate`), jalankan ResNet-18 + PCD, simpan hasil & overlay ke SQLite |
| `GET` | `/inspections` | Ambil seluruh daftar riwayat inspeksi terbaru |
| `GET` | `/inspections/{id}` | Ambil detail satu inspeksi berdasarkan ID |
| `PATCH` | `/inspections/{id}` | Perbarui metadata (lokasi/struktur, jenis struktur, inspektur) |
| `POST` | `/inspections/{id}/feedback` | Simpan koreksi label kelas dari pengguna ke `Backend/feedback_foto/` |
| `DELETE` | `/inspections/{id}` | Hapus data inspeksi beserta foto asli & gambar overlay-nya |
| `GET` | `/inspections/export.csv` | Unduh seluruh rekap riwayat inspeksi dalam format CSV |

---

> Untuk daftar terperinci seluruh perubahan dibanding versi sebelumnya, lihat **[UpdatePerubahan.MD](UpdatePerubahan.MD)**.

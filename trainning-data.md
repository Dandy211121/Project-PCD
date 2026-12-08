# Dokumentasi Dataset, Clustering PCD, & Klasifikasi ResNet-18 — StrukturScan

Ringkasan to-the-point mengenai pemilihan dataset, proses *clustering* & alasan pemilihan tiap standar/parameter, arsitektur **ResNet-18**, dan hasil pelatihan model `Backend/weights/resnet18_v2.pth`.

---

## 1. Pemilihan Dataset & Fungsinya

### Flowchart Penyusunan Dataset (`Backend/prepare_dataset.py`)

```mermaid
flowchart LR
    subgraph RAW["5 Dataset Mentah"]
        D1["BD3 Building Defects\n3.965 foto - Prioritas"]
        D2["Metricea Lab 380\n476 foto - Prioritas"]
        D3["Masonry Crack\n240 foto + mask - Prioritas"]
        D4["MINC-2500\n57.500 foto - Sampling"]
        D5["COCO val2017\n5.000 foto - Sampling"]
    end

    PREP["prepare_dataset.py\nLewati folder augment\nAmbil semua data prioritas\nSampling acak maks 3.500/kelas"]

    subgraph FINAL["Dataset Final - 13.202 Foto"]
        C0["0_normal_smooth\n3.500 foto"]
        C1["1_texture_porous\n3.500 foto"]
        C2["2_crack\n2.702 foto"]
        C3["3_bukan_dinding\n3.500 foto"]
    end

    D1 --> PREP
    D2 --> PREP
    D3 --> PREP
    D4 --> PREP
    D5 --> PREP

    PREP --> C0
    PREP --> C1
    PREP --> C2
    PREP --> C3
```

**Penjelasan Alur Flowchart Penyusunan Dataset:**
1. **Input 5 Dataset Mentah (`dataset_mentah/`)**: Skrip membaca seluruh folder sumber yang terdiri dari 3 dataset prioritas lapangan (**BD3 Building Defects** 3.965 foto, **Metricéa Lab 380** 476 foto, dan **Masonry Crack** 240 foto + mask) serta 2 dataset besar untuk sampling (**MINC-2500** 57.500 foto dan **COCO val2017** 5.000 foto).
2. **Pemrosesan di `prepare_dataset.py`**:
   - Memindai file gambar dan **melewati subfolder bernama `augment`** agar foto duplikat tidak bocor ke data validasi/test (*anti-data leakage*).
   - Memetakan tiap foto ke kelas target berdasarkan aturan nama folder terdekat (khusus Masonry ditentukan dari jumlah piksel putih pada file mask-nya).
   - Mengambil **100% data prioritas** terlebih dahulu, lalu mengisi sisa kuota tiap kelas hingga batas **maksimal 3.500 foto/kelas** melalui sampling acak bergiliran (*round-robin*) dari MINC-2500 dan COCO.
3. **Output Dataset Final (`Backend/dataset/` — 13.202 foto)**: Seluruh foto terpilih disalin ke 4 folder kelas siap latih, yaitu `0_normal_smooth` (3.500 foto), `1_texture_porous` (3.500 foto), `2_crack` (2.702 foto), dan `3_bukan_dinding` (3.500 foto).

### Tabel Sumber Dataset, Jumlah, & Fungsinya

| Dataset | Dipakai | Pemetaan ke Kelas | Fungsi Utama |
| :--- | ---: | :--- | :--- |
| **BD3 Building Defects** *(prioritas)* | **3.965** / 3.965 | `plain` → Normal (600)<br>`algae`, `stain` → Bertekstur (1.141)<br>`major/minor_crack`, `peeling`, `spalling` → Retak (2.224) | Foto lapangan bangunan nyata; mengajarkan retak utuh, cat mengelupas, beton terkelupas, dan membedakan noda/lumut dari retak. |
| **Metricéa Lab 380** *(prioritas)* | **476** / 476 | `non_cracked` → Normal (238)<br>`cracked` → Retak (238) | Foto lapangan dengan variasi jarak, sudut, dan cahaya agar model tidak hanya hafal *crop* close-up. |
| **Masonry Crack** *(prioritas)* | **240** / 240 | Mask `> 20` piksel putih → Retak (240) | Melatih deteksi retakan pada dinding bata (*masonry*) yang punya banyak garis nat. |
| **MINC-2500** *(sampling 6 kategori)* | **5.021** / 57.500 | `painted`, `polishedstone` → Normal (2.662)<br>`brick`, `tile`, `wallpaper`, `stone` → Bertekstur (2.359) | Mengatasi *false positive* model lama yang membaca bata/batu alam sebagai retak (86–99%). |
| **COCO val2017** *(sampling)* | **3.500** / 5.000 | Semua foto umum → Bukan Dinding (3.500) | Melatih penolakan foto non-dinding (orang, pemandangan, benda) agar tidak dipaksa masuk kelas retak. |

**Total Dataset Final (`Backend/dataset/`):** **13.202 foto** (`0_normal_smooth` **3.500** · `1_texture_porous` **3.500** · `2_crack` **2.702** · `3_bukan_dinding` **3.500**).

### Mekanisme Pengelompokan & Penyalinan ke Masing-Masing Kelas (`prepare_dataset.py`)

| Tahap | Proses yang Dijalankan | Hasil / Contoh Nyata |
| :--- | :--- | :--- |
| **1. Scan & Filter** (`collect`) | Membaca 5 folder di `dataset_mentah/`, mengambil file gambar saja, dan melewati folder yang mengandung kata `augment` (anti-*data leakage*). | Dataset yang belum diunduh otomatis dilewati; duplikat augmentasi tidak ikut masuk. |
| **2. Penentuan Kelas** (`label_for` & `collect_masonry`) | **Rule folder terdekat** untuk BD3, Metricéa, MINC-2500 (17 kategori lain diabaikan), & COCO; **analisis mask** untuk Masonry (`(mask > 127).sum() > 20`). | Seluruh 240 mask Masonry punya `> 20` piksel putih → masuk `2_crack`. |
| **3. Penyeimbangan Kuota** (`pick`, `seed=42`) | Ambil **100% data prioritas** (`bd3`, `metricea`, `masonry`) terlebih dulu, lalu isi sisa kuota hingga **3.500/kelas** secara acak bergiliran (*round-robin*) dari `minc2500` & `coco`. | `0_normal_smooth`: 838 prioritas + 2.662 MINC = **3.500**<br>`1_texture_porous`: 1.141 prioritas + 2.359 MINC = **3.500**<br>`2_crack`: 2.224 BD3 + 240 Masonry + 238 Metricéa = **2.702**<br>`3_bukan_dinding`: 3.500 acak COCO = **3.500** |
| **4. Salin & Rename** (`shutil.copy2`) | File **disalin** (folder `dataset_mentah/` tetap utuh) dengan format nama `<sumber>__<subfolder>__<namafile>` agar tidak bentrok nama dan asal file terlacak. | `dataset_mentah/bd3/plain/cls04_001.jpg` → `dataset/0_normal_smooth/bd3__plain__cls04_001.jpg` |

---

## 2. Proses Clustering & Alasan Standar Pembagiannya

> **Catatan:** Sistem tidak memakai K-Means/DBSCAN untuk klasifikasi. Pengelompokan dilakukan di dua tahap: **(1) pengelompokan dataset ke 4 kelas** (`prepare_dataset.py`) dan **(2) clustering spasial multi-retakan berbasis *Connected-Components* BFS 8-tetangga** (`pcd_edges.py`).

### Flowchart Clustering Spasial PCD (`Backend/pcd_edges.py`)

```mermaid
flowchart TD
    IN["Foto RGB"] --> RES["Resize maks 900 px\ndan Grayscale"]
    RES --> DOG["Difference of Gaussians\nBlur r=15 dikurangi r=1.2"]
    DOG --> THR["Threshold gelap > 18.0\ndan Opening 3x3 -> biner > 127"]
    THR --> PAT{"Filter Pola Tembok\nGrid >= 60% atau\nFFT >= 0.35?"}
    PAT -- "Ya - Buang pola" --> CLEAN["Mask Bebas Pola"]
    PAT -- "Tidak" --> CLEAN
    CLEAN --> GATE{"Total >= 45 px\ndan >= 0.05%?"}
    GATE -- "Tidak" --> NONE["0 klaster retakan"]
    GATE -- "Ya" --> BFS["Dilasi +-2 px -> BFS 8-tetangga\nBuang klaster < 25 px, maks 15 klaster"]
    BFS --> MEAS["Distance Transform p95x2 untuk lebar\nLuas, panjang, bounding box\nKeparahan: <1% | 1-3% | 3-8% | >=8%"]
```

**Penjelasan Alur Flowchart Clustering Spasial PCD:**
1. **Input & Normalisasi (`Foto RGB` → `Resize & Grayscale`)**: Foto input diperkecil ke dimensi maksimum **900 px** agar skala pengukuran seragam antar kamera, lalu diubah menjadi citra keabuan (*grayscale*).
2. **Ekstraksi Celah Gelap (`Difference of Gaussians`)**: Citra dikaburkan dengan blur latar lokal (`r = 15`) lalu dikurangi citra blur halus (`r = 1.2`) untuk memisahkan celah gelap retakan dari variasi cahaya atau bayangan.
3. **Binerisasi & Pembersihan (`Threshold & Opening 3×3`)**: Piksel dengan selisih gelap `> 18.0` ditandai sebagai kandidat retakan, lalu dibersihkan dari bintik pori kecil memakai *morphological opening* `3×3` (`MinFilter` → `MaxFilter`) dan dibinerisasi pada ambang `> 127`.
4. **Percabangan Filter Pola Tembok (`Grid >= 60%` atau `FFT >= 0.35?`)**:
   - **Ya**: Jika terdeteksi garis grid lurus (nat keramik/bata menutupi `>= 60%` baris/kolom) atau pola berulang teratur (skor periodisitas FFT `>= 0,35`), piksel pola dibuang terlebih dahulu untuk menghasilkan **Mask Bebas Pola**.
   - **Tidak**: Mask langsung diteruskan sebagai **Mask Bebas Pola**.
5. **Percabangan Gerbang Global (`Total >= 45 px dan >= 0.05%?`)**:
   - **Tidak**: Total piksel kandidat terlalu kecil/noise, sehingga alur berhenti dengan hasil **0 klaster retakan**.
   - **Ya**: Sinyal retakan dinyatakan signifikan dan masuk ke tahap pengelompokan klaster.
6. **Clustering Spasial (`Dilasi ±2 px → BFS 8-tetangga`)**: Mask didilasi `±2 px` untuk menyambung segmen retakan yang terputus tipis, kemudian dikelompokkan dengan BFS **8-tetangga** (termasuk arah diagonal). Klaster noise `< 25 px` dibuang dan diambil maksimal **15 klaster terbesar**.
7. **Pengukuran & Estimasi Keparahan**: Setiap klaster dihitung lebarnya via *Distance Transform* (`persentil ke-95 × 2`), panjang, luas piksel, serta *bounding box*. Rasio luas retakan terhadap seluruh foto memetakan tingkat keparahan: `< 1%` (Ringan), `1–3%` (Sedang), `3–8%` (Berat), dan `>= 8%` (Kritis).

### Tabel Alasan Standar & Parameter (Dataset & Clustering PCD)

| Tahap | Standar / Parameter | Alasan Dipilih Angka Segitu (To-the-Point) |
| :--- | :--- | :--- |
| **4 Kelas Dataset** | `Normal`, `Bertekstur`, `Retak`, `Bukan Dinding` | Hasil audit model 3-kelas lama (`AUDIT.md`): tembok bermotif sering terbaca retak dan foto non-dinding dipaksa masuk kelas retak. Pemisahan 4 kelas menyelesaikan keduanya. |
| **Cap & Anti-Leakage** | Maks `3.500`/kelas, prioritas lapangan, lewati folder `augment` | Menjaga rasio kelas seimbang (`3.500 : 2.702 ≈ 1,3 : 1`). Jika terlalu besar (mis. 20.000), kelas Normal mendominasi; jika folder `augment` ikut masuk, duplikat bocor ke data test (*data leakage*). |
| **Binerisasi Mask** | Piksel putih `> 127` | Titik tengah eksak citra 8-bit (`0–255`). Jika `> 0`, noise kompresi JPG di latar hitam (`1–15`) ikut terbaca; jika `== 255`, tepi putih yang pudar (`200–254`) hilang. |
| **Label Mask Masonry** | Jumlah piksel putih `> 20` | Pada citra `224×224`, retakan asli sekecil apa pun berupa garis puluhan piksel (~0,04% area). Jika `< 5`, titik debu mask dianggap retak; jika `> 200`, retakan rambut pendek terbuang. |
| **Normalisasi Ukuran** | `MAX_DIM = 900` px | Menyamakan skala piksel antar kamera HP (4000 px) dan foto web (600 px) agar radius blur/dilasi konsisten dan proses cepat. Terlalu kecil (`224` px) mengaburkan retak rambut; terlalu besar memperlambat FFT/BFS. |
| **Kompensasi Cahaya** | `GaussianBlur(15) - GaussianBlur(1.2)` & ambang `> 18.0` | Metode *Difference of Gaussians* menghilangkan efek bayangan/cahaya tak merata. `r=1.2` meredam noise sensor, `r=15` memodelkan latar lokal. Selisih `18` (~7% skala) di atas noise plester (`3–10`) tapi masih menangkap retak rambut; terlalu kecil (`5`) bikin plester terbaca retak, terlalu besar (`50`) bikin retak tipis hilang. |
| **Pembersihan Noise** | *Opening* `3×3` (`MinFilter` → `MaxFilter`) | Operasi morfologi standar terkecil untuk menghapus bintik pori `1–2` px lalu mengembalikan ketebalan retak asli. Kernel besar (`7×7`) ikut menghapus retak rambut tipis. |
| **Filter Pola Tembok** | Grid lurus `>= 60%` (dominasi `>= 30%`) & FFT `>= 0.35` (abaikan `< 4%`) | Nat bata/keramik membentang lurus nyaris penuh foto (`>= 60%`). Secara empiris (`AUDIT.md`), skor periodisitas FFT retakan hanya **0,05–0,15** sedangkan pola tembok **0,49–0,89**. Ambang `0,35` di celah aman terbukti menekan deteksi palsu pola jadi **0%** tanpa menghapus retakan asli. |
| **Gerbang Global PCD** | `>= 45` px **dan** `>= 0,05%` luas foto | Memastikan sinyal gelap benar-benar membentuk struktur retakan, bukan sekadar 1–2 noda kecil. Jika terlalu tinggi (`1%`), retak rambut tunggal akan terlewat. |
| **Clustering Retakan** | Dilasi `±2 px` + BFS **8-tetangga** + min `25 px` + maks `15` klaster | Dilasi `±2 px` menyambung celah putus tipis (pengukuran luas tetap pakai mask asli); **8-tetangga** menjaga garis diagonal $45^\circ$ tidak terpecah; min `25 px` membuang lubang paku/noda; maks `15` mencegah overlay kotak terlalu penuh. |
| **Ukur Lebar & Panjang** | *Distance Transform* (`max_iter=40`), **Persentil ke-95 × 2**, `max(diag, area/avg_w)` | `max_iter=40` (~80 px) mencegah loop lambat di area *spalling* lebar. Persentil ke-95 (bukan `max` mutlak) menghindari lonjakan *outlier* di persimpangan retakan. Rumus panjang cocok untuk retak lurus maupun berliku. |
| **Estimasi Keparahan** | `< 1%` Ringan · `1–3%` Sedang · `3–8%` Berat · `>= 8%` Kritis | Indikator visual relatif karena foto 2D tanpa objek kalibrasi tidak memiliki skala milimeter (ACI 224R). Keputusan utama retak tetap dipegang ResNet-18, bukan angka heuristik PCD semata. |

---

## 3. Proses ResNet-18 & Isi Arsitekturnya

### Flowchart Training & Inferensi Hybrid (`train.py`, `main.py`, `analysis.py`)

```mermaid
flowchart TD
    subgraph TRAIN["A. Training ResNet-18 - train.py"]
        DS["13.202 foto\nSplit 70% / 15% / 15%"] --> AUG["Augmentasi Train\nCrop, Flip, Rotasi 15, ColorJitter, Blur"]
        AUG --> W1["Warm-up Epoch 1-3\nFreeze backbone, latih fc\nAdamW lr=9e-4"]
        W1 --> W2["Fine-tuning Epoch 4+\nUnfreeze semua layer\nAdamW lr=3e-4 + Class Weight"]
        W2 --> CKPT["Early Stopping patience=6\nSimpan Macro F1 Val terbaik\n-> resnet18_v2.pth"]
    end

    subgraph INF["B. Inferensi Aplikasi - /predict"]
        UP["Foto + Koreksi EXIF"] --> PG{"PhotoGate\nSisi >= 64 px &\nColorfulness <= 90?"}
        PG -- "Tidak" --> REJ["Tolak HTTP 422"]
        PG -- "Ya" --> RN["ResNet-18 Softmax 4 kelas"]
        RN --> NW{"Bukan Dinding?"}
        NW -- "Ya" --> REJ
        NW -- "Tidak" --> COMB["Gabung dengan PCD\nKlaster, overlay, severity,\nreview_flag jika < 65%"]
    end
```

**Penjelasan Alur Flowchart Training & Inferensi Hybrid:**

- **A. Alur Training ResNet-18 (`train.py`):**
  1. **Pembagian Data (`Split 70% / 15% / 15%`)**: Sebanyak 13.202 foto dibagi secara merata per kelas menjadi data latih (*train*), validasi (*val*), dan uji (*test*) dengan `seed = 42`.
  2. **Augmentasi Data Train**: Data latih diberi transformasi acak (*crop*, *flip* horizontal/vertikal, rotasi hingga `15°`, *ColorJitter*, *grayscale*, dan *blur*) untuk mensimulasikan kondisi pengambilan foto di lapangan.
  3. **Fase Warm-up (Epoch 1–3)**: Seluruh *backbone* ResNet-18 dibekukan (*freeze*) dan hanya lapisan klasifikasi akhir (`fc`) yang dilatih menggunakan AdamW (`lr = 9e-4`) agar bobot *pretrained* ImageNet tidak terganggu di awal.
  4. **Fase Fine-tuning (Epoch 4+)**: Seluruh layer jaringan dibuka (*unfreeze*) lalu dilatih bersama menggunakan AdamW (`lr = 3e-4`), *CosineAnnealingLR*, serta *Class Weight* untuk menyeimbangkan kelas `2_crack`.
  5. **Early Stopping & Checkpoint**: Training berhenti otomatis bila Macro F1 validasi tidak meningkat selama `6` epoch berturut-turut (*patience = 6*), dan bobot dengan skor Macro F1 validasi terbaik disimpan ke `Backend/weights/resnet18_v2.pth`.

- **B. Alur Inferensi Aplikasi (`/predict`):**
  1. **Unggah Foto & Koreksi EXIF**: Foto yang diunggah pengguna dibaca dan orientasinya diluruskan otomatis (`exif_transpose`) agar tidak terbalik.
  2. **Percabangan `PhotoGate` (`Sisi >= 64 px & Colorfulness <= 90?`)**:
     - **Tidak**: Foto terlalu kecil atau terlalu berwarna-warni (mis. poster/ilustrasi), sehingga langsung ditolak dengan respons **HTTP 422** (pengguna tetap bisa memaksa lewat opsi *Tetap periksa*).
     - **Ya**: Foto lolos validasi awal dan diteruskan ke model AI.
  3. **Klasifikasi ResNet-18 (`Softmax 4 kelas`)**: Model menghasilkan probabilitas asli untuk 4 kelas (`Normal`, `Bertekstur/Bermotif`, `Retak`, dan `Bukan Dinding`).
  4. **Percabangan Cek `Bukan Dinding?`**:
     - **Ya**: Prediksi kelas tertinggi adalah `3_bukan_dinding`, sehingga foto ditolak dengan **HTTP 422** agar tidak mencemari riwayat inspeksi.
     - **Tidak**: Foto dipastikan permukaan dinding/struktur dan dilanjutkan ke tahap penggabungan.
  5. **Penggabungan dengan PCD (`analysis.py`)**: Keputusan kelas dari ResNet-18 dipadukan dengan hasil clustering PCD untuk menyusun daftar klaster retakan, menggambar *overlay* PNG transparan, menghitung tingkat keparahan (*severity*), serta menambahkan `review_flag` bila keyakinan model `< 65%` atau hasil AI dan PCD tidak sepakat.

### Tabel Isi Arsitektur ResNet-18

| Blok Layer | Isi Utama | Output | Peran |
| :--- | :--- | :--- | :--- |
| **Input** | EXIF Transpose → RGB → Resize → Normalisasi ImageNet | `3 × 224 × 224` | Menyesuaikan format citra dengan bobot *pretrained* ImageNet. |
| **Stem** | `Conv 7×7 (stride 2)` + `BN` + `ReLU` + `MaxPool 3×3` | `64 × 56 × 56` | Ekstraksi kontras & tepi dasar. |
| **Stage 1–4 (`layer1–4`)** | 4 tahap × 2 `BasicBlock` (`Conv 3×3` + `BN` + `ReLU` + *Skip Connection*), channel `64 → 128 → 256 → 512` | `512 × 7 × 7` | Ekstraksi fitur bertingkat: tekstur halus → garis/nat → pola retak → konteks semantik dinding vs non-dinding. *Skip connection* ($y = F(x)+x$) mencegah *vanishing gradient*. |
| **Pooling & Head (`fc`)** | `AdaptiveAvgPool2d(1×1)` → `Dropout(0.3)` *(train)* → `Linear(512 → 4)` → `Softmax` | `4` probabilitas | Menghasilkan probabilitas asli untuk 4 kelas target. |

### Tabel Alasan Parameter Training & Validasi Aplikasi

| Parameter | Nilai | Alasan Dipilih Angka Segitu |
| :--- | :--- | :--- |
| **Split Data** | `70% / 15% / 15%` (`seed=42`) | Standar dataset menengah (~9.242 train, ~1.980 val, ~1.980 test) agar cukup data belajar dan evaluasi statistik stabil. |
| **Loss Function** | `CrossEntropyLoss` + *Class Weight* + `label_smoothing=0.1` | *Class weight* mengompensasi jumlah `2_crack` yang lebih sedikit (2.702 vs 3.500); `label_smoothing=0.1` mencegah model terlalu *overconfident* (99,99% saat salah). |
| **Regularisasi & LR** | `Dropout(0.3)`, Warm-up `3 epoch` (`9e-4`), Fine-tune `3e-4`, `patience=6` | Warm-up menstabilkan layer `fc` baru agar tidak merusak bobot ImageNet; `lr=3e-4` standar stabil *fine-tuning* AdamW; `patience=6` mencegah *overfitting* sekaligus memberi ruang konvergensi scheduler kosinus. |
| **PhotoGate** | `MIN_SIDE = 64` px, `MAX_COLORFULNESS = 90.0` | Foto `< 64 px` terlalu buram; tembok cat/bata merah bernilai colorfulness `10–60`, sedangkan ilustrasi/poster mencolok `> 100`. Nilai `90` menyaring gambar non-tembok mencolok tanpa menolak bata merah. |
| **Review Flag** | `LOW_CONFIDENCE = 65%`, `PCD_DISAGREE_RATIO = 1%` | Jika keyakinan `< 65%` atau model bilang normal padahal PCD menemukan garis gelap `>= 1%` foto, sistem meminta verifikasi manual daripada menyembunyikan keraguan. |

---

## 4. Hasil Setelah Training ResNet-18

### Perbandingan Model Lama (v1) vs Model Baru (v2)

| Metrik / Aspek | Model Lama (`resnet18_3kelas_best.pth`) | Model Baru (`resnet18_v2.pth`) |
| :--- | :--- | :--- |
| **Jumlah Kelas** | 3 kelas (tanpa bukan dinding) | **4 kelas** (termasuk bukan dinding) |
| **Epoch Terbaik** | Tidak tercatat | **Epoch ke-16** |
| **Akurasi Validasi (`best_acc`)** | 98,30% *(overfit patch close-up)* | **94,60%** *(4 kelas foto lapangan + motif + non-dinding)* |
| **Macro F1 Validasi (`best_val_f1`)** | Tidak tercatat | **94,73%** |
| **Tembok Bermotif (Bata/Keramik)** | Sering salah terbaca Retak (86–99%) | Terlatih dengan MINC-2500 + filter pola PCD (garis palsu pola = **0%**) |
| **Foto Bukan Dinding** | Ilustrasi pantai terbaca **Retak (99,8%)** | Ditolak `PhotoGate` & kelas `3_bukan_dinding` |

### Bukti Hasil Uji Nyata (`Backend/inspections.db`)

| ID | File Uji | Prediksi ResNet-18 | Confidence | Hasil Clustering PCD |
| :--- | :--- | :--- | ---: | :--- |
| **`INS-2026-001`** | `istockphoto-499725456-170667a.jpg` | **Tidak Ada Retakan (Bertekstur/Bermotif)** | **70,78%** | `crack_ratio = 0,007%`, **0 klaster**, keparahan **normal** |
| **`INS-2026-002`** | `cls01_004.jpg` | **Retak** | **94,48%** | `crack_ratio = 1,79%`, **15 klaster**, keparahan **sedang** *(klaster `#1`: 1.478 px, lebar maks 14 px, panjang 220,6 px)* |

> **Catatan Evaluasi Test Terpisah:** Angka **94,60%** dan **94,73%** adalah metrik validasi terbaik yang tersimpan di checkpoint `resnet18_v2.pth`. Untuk melampirkan *confusion matrix* data test terpisah di laporan, jalankan `python evaluate.py path/ke/data_test` atau uji foto lapangan dengan `python audit_samples.py path/ke/foto_uji`.

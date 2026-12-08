# Dokumentasi Dataset, Clustering PCD, & Klasifikasi ResNet-18 — StrukturScan

Ringkasan to-the-point mengenai pemilihan dataset, proses *clustering* & alasan pemilihan tiap standar/parameter, arsitektur **ResNet-18**, serta daftar **filter pengolahan citra** dan **tools/library** yang digunakan pada proyek **StrukturScan** (`Backend/weights/resnet18_v2.pth`).

---

## 1. Pemilihan Dataset & Fungsinya

### Flowchart Penyusunan Dataset (`Backend/prepare_dataset.py`)

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '14px', 'lineColor': '#64748b', 'edgeLabelBackground': '#f8fafc', 'clusterBkg': '#e2e8f0', 'clusterBorder': '#64748b', 'textColor': '#0f172a'}}}%%
flowchart TD
    subgraph RAW["5 Dataset Mentah (dataset_mentah/)"]
        direction LR
        D1["BD3 Defects\n3.965 foto\n(Prioritas)"]
        D2["Metricea Lab\n476 foto\n(Prioritas)"]
        D3["Masonry Crack\n240 foto + mask\n(Prioritas)"]
        D4["MINC-2500\n57.500 foto\n(Sampling)"]
        D5["COCO val2017\n5.000 foto\n(Sampling)"]
    end

    PREP["prepare_dataset.py\n1. Lewati folder augment (anti-leakage)\n2. Ambil 100% data prioritas lapangan\n3. Sampling acak maks 3.500 foto/kelas"]

    subgraph FINAL["Dataset Final — 13.202 Foto (Backend/dataset/)"]
        direction LR
        C0["0_normal_smooth\n3.500 foto"]
        C1["1_texture_porous\n3.500 foto"]
        C2["2_crack\n2.702 foto"]
        C3["3_bukan_dinding\n3.500 foto"]
    end

    D1 & D2 & D3 & D4 & D5 --> PREP
    PREP --> C0 & C1 & C2 & C3

    classDef step fill:#f8fafc,stroke:#334155,stroke-width:2px,color:#0f172a
    classDef accent fill:#dbeafe,stroke:#2563eb,stroke-width:2px,color:#1e3a8a
    classDef ok fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d
    class D1,D2,D3,D4,D5 step
    class PREP accent
    class C0,C1,C2,C3 ok
    linkStyle default stroke:#64748b,stroke-width:2px
```

**Penjelasan Alur Flowchart Penyusunan Dataset:**

1. **Input 5 Dataset Mentah (`dataset_mentah/`)**: Skrip membaca seluruh folder sumber yang terdiri dari 3 dataset prioritas lapangan (**BD3 Building Defects** 3.965 foto, **Metricéa Lab 380** 476 foto, dan **Masonry Crack** 240 foto + mask) serta 2 dataset besar untuk sampling (**MINC-2500** 57.500 foto dan **COCO val2017** 5.000 foto).
2. **Pemrosesan di `prepare_dataset.py`**:
   - Memindai file gambar dan **melewati subfolder bernama `augment`** agar foto duplikat tidak bocor ke data validasi/test (*anti-data leakage*).
   - Memetakan tiap foto ke kelas target berdasarkan aturan nama folder terdekat (khusus Masonry ditentukan dari jumlah piksel putih pada file mask-nya).
   - Mengambil **100% data prioritas** terlebih dahulu, lalu mengisi sisa kuota tiap kelas hingga batas **maksimal 3.500 foto/kelas** melalui sampling acak bergiliran (*round-robin*) dari MINC-2500 dan COCO.
3. **Output Dataset Final (`Backend/dataset/` — 13.202 foto)**: Seluruh foto terpilih disalin ke 4 folder kelas siap latih, yaitu `0_normal_smooth` (3.500 foto), `1_texture_porous` (3.500 foto), `2_crack` (2.702 foto), dan `3_bukan_dinding` (3.500 foto).

### Tabel Sumber Dataset, Jumlah, & Fungsinya

| Dataset                                        |                  Dipakai | Pemetaan ke Kelas                                                                                                                    | Fungsi Utama                                                                                                                  |
| :--------------------------------------------- | -----------------------: | :----------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| **BD3 Building Defects** *(prioritas)* |  **3.965** / 3.965 | `plain` → Normal (600)`algae`, `stain` → Bertekstur (1.141)`major/minor_crack`, `peeling`, `spalling` → Retak (2.224) | Foto lapangan bangunan nyata; mengajarkan retak utuh, cat mengelupas, beton terkelupas, dan membedakan noda/lumut dari retak. |
| **Metricéa Lab 380** *(prioritas)*    |      **476** / 476 | `non_cracked` → Normal (238)`cracked` → Retak (238)                                                                            | Foto lapangan dengan variasi jarak, sudut, dan cahaya agar model tidak hanya hafal *crop* close-up.                         |
| **Masonry Crack** *(prioritas)*        |      **240** / 240 | Mask `> 20` piksel putih → Retak (240)                                                                                            | Melatih deteksi retakan pada dinding bata (*masonry*) yang punya banyak garis nat.                                          |
| **MINC-2500** *(sampling 6 kategori)*  | **5.021** / 57.500 | `painted`, `polishedstone` → Normal (2.662)`brick`, `tile`, `wallpaper`, `stone` → Bertekstur (2.359)                  | Mengatasi *false positive* model lama yang membaca bata/batu alam sebagai retak (86–99%).                                  |
| **COCO val2017** *(sampling)*          |  **3.500** / 5.000 | Semua foto umum → Bukan Dinding (3.500)                                                                                             | Melatih penolakan foto non-dinding (orang, pemandangan, benda) agar tidak dipaksa masuk kelas retak.                          |

**Total Dataset Final (`Backend/dataset/`):** **13.202 foto** (`0_normal_smooth` **3.500** · `1_texture_porous` **3.500** · `2_crack` **2.702** · `3_bukan_dinding` **3.500**).

### Mekanisme Pengelompokan & Penyalinan ke Masing-Masing Kelas (`prepare_dataset.py`)

| Tahap                                                              | Proses yang Dijalankan                                                                                                                                                                                          | Hasil / Contoh Nyata                                                                                                                                                                                                                                              |
| :----------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Scan & Filter** (`collect`)                           | Membaca 5 folder di `dataset_mentah/`, mengambil file gambar saja, dan melewati folder yang mengandung kata `augment` (anti-*data leakage*).                                                              | Dataset yang belum diunduh otomatis dilewati; duplikat augmentasi tidak ikut masuk.                                                                                                                                                                               |
| **2. Penentuan Kelas** (`label_for` & `collect_masonry`) | **Rule folder terdekat** untuk BD3, Metricéa, MINC-2500 (17 kategori lain diabaikan), & COCO; **analisis mask** untuk Masonry (`(mask > 127).sum() > 20`).                                       | Seluruh 240 mask Masonry punya `> 20` piksel putih → masuk `2_crack`.                                                                                                                                                                                        |
| **3. Penyeimbangan Kuota** (`pick`, `seed=42`)           | Ambil **100% data prioritas** (`bd3`, `metricea`, `masonry`) terlebih dulu, lalu isi sisa kuota hingga **3.500/kelas** secara acak bergiliran (*round-robin*) dari `minc2500` & `coco`. | `0_normal_smooth`: 838 prioritas + 2.662 MINC = **3.500**`1_texture_porous`: 1.141 prioritas + 2.359 MINC = **3.500**`2_crack`: 2.224 BD3 + 240 Masonry + 238 Metricéa = **2.702**`3_bukan_dinding`: 3.500 acak COCO = **3.500** |
| **4. Salin & Rename** (`shutil.copy2`)                     | File **disalin** (folder `dataset_mentah/` tetap utuh) dengan format nama `<sumber>__<subfolder>__<namafile>` agar tidak bentrok nama dan asal file terlacak.                                         | `dataset_mentah/bd3/plain/cls04_001.jpg` → `dataset/0_normal_smooth/bd3__plain__cls04_001.jpg`                                                                                                                                                               |

---

## 2. Proses Clustering & Alasan Standar Pembagiannya

> **Catatan:** Sistem tidak memakai K-Means/DBSCAN untuk klasifikasi. Pengelompokan dilakukan di dua tahap: **(1) pengelompokan dataset ke 4 kelas** (`prepare_dataset.py`) dan **(2) clustering spasial multi-retakan berbasis *Connected-Components* BFS 8-tetangga** (`pcd_edges.py`).

### Flowchart Clustering Spasial PCD (`Backend/pcd_edges.py`)

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '14px', 'lineColor': '#64748b', 'edgeLabelBackground': '#f8fafc', 'textColor': '#0f172a'}}}%%
flowchart TD
    IN["1. Foto RGB Input"] --> RES["2. Resize maks 900 px & Grayscale"]
    RES --> DOG["3. Difference of Gaussians\nBlur r=15 dikurangi Blur r=1.2"]
    DOG --> THR["4. Threshold gelap > 18.0\nOpening 3x3 -> biner > 127"]
    THR --> PAT{"5. Pola Tembok?\nGrid >= 60% atau\nFFT >= 0.35"}
    PAT -- "Ya (buang pola)" --> CLEAN["6. Mask Bebas Pola"]
    PAT -- "Tidak" --> CLEAN
    CLEAN --> GATE{"7. Lolos Gerbang?\n>= 45 px dan >= 0.05%"}
    GATE -- "Tidak" --> NONE["0 klaster retakan"]
    GATE -- "Ya" --> BFS["8. Dilasi +-2 px -> BFS 8-tetangga\nBuang < 25 px, maks 15 klaster"]
    BFS --> MEAS["9. Ukur & Keparahan\nLebar (Distance Transform p95x2), panjang, bbox\nRingan <1% | Sedang 1-3% | Berat 3-8% | Kritis >=8%"]

    classDef step fill:#f8fafc,stroke:#334155,stroke-width:2px,color:#0f172a
    classDef accent fill:#dbeafe,stroke:#2563eb,stroke-width:2px,color:#1e3a8a
    classDef decision fill:#fef9c3,stroke:#ca8a04,stroke-width:2px,color:#713f12
    classDef ok fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d
    classDef reject fill:#fee2e2,stroke:#dc2626,stroke-width:2px,color:#7f1d1d
    class IN,RES,DOG,THR,CLEAN step
    class PAT,GATE decision
    class BFS accent
    class MEAS ok
    class NONE reject
    linkStyle default stroke:#64748b,stroke-width:2px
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

| Tahap                          | Standar / Parameter                                                                                 | Alasan Dipilih Angka Segitu (To-the-Point)                                                                                                                                                                                                                                                                                                             |
| :----------------------------- | :-------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **4 Kelas Dataset**      | `Normal`, `Bertekstur`, `Retak`, `Bukan Dinding`                                            | Hasil audit model 3-kelas lama (`AUDIT.md`): tembok bermotif sering terbaca retak dan foto non-dinding dipaksa masuk kelas retak. Pemisahan 4 kelas menyelesaikan keduanya.                                                                                                                                                                          |
| **Cap & Anti-Leakage**   | Maks `3.500`/kelas, prioritas lapangan, lewati folder `augment`                                 | Menjaga rasio kelas seimbang (`3.500 : 2.702 ≈ 1,3 : 1`). Jika terlalu besar (mis. 20.000), kelas Normal mendominasi; jika folder `augment` ikut masuk, duplikat bocor ke data test (*data leakage*).                                                                                                                                           |
| **Binerisasi Mask**      | Piksel putih `> 127`                                                                              | Titik tengah eksak citra 8-bit (`0–255`). Jika `> 0`, noise kompresi JPG di latar hitam (`1–15`) ikut terbaca; jika `== 255`, tepi putih yang pudar (`200–254`) hilang.                                                                                                                                                                   |
| **Label Mask Masonry**   | Jumlah piksel putih `> 20`                                                                        | Pada citra `224×224`, retakan asli sekecil apa pun berupa garis puluhan piksel (~0,04% area). Jika `< 5`, titik debu mask dianggap retak; jika `> 200`, retakan rambut pendek terbuang.                                                                                                                                                         |
| **Normalisasi Ukuran**   | `MAX_DIM = 900` px                                                                                | Menyamakan skala piksel antar kamera HP (4000 px) dan foto web (600 px) agar radius blur/dilasi konsisten dan proses cepat. Terlalu kecil (`224` px) mengaburkan retak rambut; terlalu besar memperlambat FFT/BFS.                                                                                                                                   |
| **Kompensasi Cahaya**    | `GaussianBlur(15) - GaussianBlur(1.2)` & ambang `> 18.0`                                        | Metode *Difference of Gaussians* menghilangkan efek bayangan/cahaya tak merata. `r=1.2` meredam noise sensor, `r=15` memodelkan latar lokal. Selisih `18` (~7% skala) di atas noise plester (`3–10`) tapi masih menangkap retak rambut; terlalu kecil (`5`) bikin plester terbaca retak, terlalu besar (`50`) bikin retak tipis hilang. |
| **Pembersihan Noise**    | *Opening* `3×3` (`MinFilter` → `MaxFilter`)                                               | Operasi morfologi standar terkecil untuk menghapus bintik pori `1–2` px lalu mengembalikan ketebalan retak asli. Kernel besar (`7×7`) ikut menghapus retak rambut tipis.                                                                                                                                                                         |
| **Filter Pola Tembok**   | Grid lurus `>= 60%` (dominasi `>= 30%`) & FFT `>= 0.35` (abaikan `< 4%`)                    | Nat bata/keramik membentang lurus nyaris penuh foto (`>= 60%`). Secara empiris (`AUDIT.md`), skor periodisitas FFT retakan hanya **0,05–0,15** sedangkan pola tembok **0,49–0,89**. Ambang `0,35` di celah aman terbukti menekan deteksi palsu pola jadi **0%** tanpa menghapus retakan asli.                                |
| **Gerbang Global PCD**   | `>= 45` px **dan** `>= 0,05%` luas foto                                                   | Memastikan sinyal gelap benar-benar membentuk struktur retakan, bukan sekadar 1–2 noda kecil. Jika terlalu tinggi (`1%`), retak rambut tunggal akan terlewat.                                                                                                                                                                                       |
| **Clustering Retakan**   | Dilasi `±2 px` + BFS **8-tetangga** + min `25 px` + maks `15` klaster                  | Dilasi `±2 px` menyambung celah putus tipis (pengukuran luas tetap pakai mask asli); **8-tetangga** menjaga garis diagonal $45^\circ$ tidak terpecah; min `25 px` membuang lubang paku/noda; maks `15` mencegah overlay kotak terlalu penuh.                                                                                            |
| **Ukur Lebar & Panjang** | *Distance Transform* (`max_iter=40`), **Persentil ke-95 × 2**, `max(diag, area/avg_w)` | `max_iter=40` (~80 px) mencegah loop lambat di area *spalling* lebar. Persentil ke-95 (bukan `max` mutlak) menghindari lonjakan *outlier* di persimpangan retakan. Rumus panjang cocok untuk retak lurus maupun berliku.                                                                                                                       |
| **Estimasi Keparahan**   | `< 1%` Ringan · `1–3%` Sedang · `3–8%` Berat · `>= 8%` Kritis                          | Indikator visual relatif karena foto 2D tanpa objek kalibrasi tidak memiliki skala milimeter (ACI 224R). Keputusan utama retak tetap dipegang ResNet-18, bukan angka heuristik PCD semata.                                                                                                                                                             |

---

## 3. Proses ResNet-18 & Isi Arsitekturnya

### Flowchart 3A: Training ResNet-18 (`Backend/train.py`)

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '14px', 'lineColor': '#64748b', 'edgeLabelBackground': '#f8fafc', 'textColor': '#0f172a'}}}%%
flowchart TD
    DS["1. Dataset Final (13.202 foto)\nSplit stratified 70% Train / 15% Val / 15% Test"]
    DS --> AUG["2. Augmentasi Data Train\nCrop, Flip, Rotasi 15 deg, ColorJitter, Blur"]
    AUG --> W1["3. Warm-up (Epoch 1–3)\nFreeze backbone, latih layer fc saja\nAdamW lr = 9e-4"]
    W1 --> W2["4. Fine-tuning (Epoch 4+)\nUnfreeze seluruh layer ResNet-18\nAdamW lr = 3e-4 + Class Weight + Label Smoothing"]
    W2 --> CKPT["5. Early Stopping (patience = 6)\nSimpan bobot Macro F1 Val terbaik\n-> Backend/weights/resnet18_v2.pth"]

    classDef step fill:#f8fafc,stroke:#334155,stroke-width:2px,color:#0f172a
    classDef accent fill:#dbeafe,stroke:#2563eb,stroke-width:2px,color:#1e3a8a
    classDef ok fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d
    class DS,AUG step
    class W1,W2 accent
    class CKPT ok
    linkStyle default stroke:#64748b,stroke-width:2px
```

**Penjelasan Alur Training ResNet-18 (`train.py`):**

1. **Pembagian Data (`Split 70% / 15% / 15%`)**: Sebanyak 13.202 foto dibagi secara merata per kelas menjadi data latih (*train*), validasi (*val*), dan uji (*test*) dengan `seed = 42`.
2. **Augmentasi Data Train**: Data latih diberi transformasi acak (*crop*, *flip* horizontal/vertikal, rotasi hingga `15°`, *ColorJitter*, *grayscale*, dan *blur*) untuk mensimulasikan kondisi pengambilan foto di lapangan.
3. **Fase Warm-up (Epoch 1–3)**: Seluruh *backbone* ResNet-18 dibekukan (*freeze*) dan hanya lapisan klasifikasi akhir (`fc`) yang dilatih menggunakan AdamW (`lr = 9e-4`) agar bobot *pretrained* ImageNet tidak terganggu di awal.
4. **Fase Fine-tuning (Epoch 4+)**: Seluruh layer jaringan dibuka (*unfreeze*) lalu dilatih bersama menggunakan AdamW (`lr = 3e-4`), *CosineAnnealingLR*, serta *Class Weight* untuk menyeimbangkan kelas `2_crack`.
5. **Early Stopping & Checkpoint**: Training berhenti otomatis bila Macro F1 validasi tidak meningkat selama `6` epoch berturut-turut (*patience = 6*), dan bobot dengan skor Macro F1 validasi terbaik disimpan ke `Backend/weights/resnet18_v2.pth`.

### Flowchart 3B: Inferensi Aplikasi (`Backend/main.py` & `Backend/analysis.py`)

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '14px', 'lineColor': '#64748b', 'edgeLabelBackground': '#f8fafc', 'textColor': '#0f172a'}}}%%
flowchart TD
    UP["1. Unggah Foto (/predict)\nBaca gambar & koreksi rotasi EXIF"]
    UP --> PG{"2. Lolos PhotoGate?\nSisi >= 64 px dan\nColorfulness <= 90"}
    PG -- "Tidak" --> REJ["Tolak Foto (HTTP 422)\nBisa dipaksa via force=true"]
    PG -- "Ya" --> RN["3. Klasifikasi ResNet-18\nSoftmax 4 kelas"]
    RN --> NW{"4. Terdeteksi\nBukan Dinding?"}
    NW -- "Ya" --> REJ
    NW -- "Tidak" --> COMB["5. Gabung dengan Analisis PCD\nHitung klaster, gambar overlay, estimasi severity,\nberi review_flag jika confidence < 65%"]

    classDef step fill:#f8fafc,stroke:#334155,stroke-width:2px,color:#0f172a
    classDef accent fill:#dbeafe,stroke:#2563eb,stroke-width:2px,color:#1e3a8a
    classDef decision fill:#fef9c3,stroke:#ca8a04,stroke-width:2px,color:#713f12
    classDef ok fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d
    classDef reject fill:#fee2e2,stroke:#dc2626,stroke-width:2px,color:#7f1d1d
    class UP step
    class PG,NW decision
    class RN accent
    class COMB ok
    class REJ reject
    linkStyle default stroke:#64748b,stroke-width:2px
```

**Penjelasan Alur Inferensi Aplikasi (`/predict`):**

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

| Blok Layer                           | Isi Utama                                                                                                                  | Output              | Peran                                                                                                                                                                                  |
| :----------------------------------- | :------------------------------------------------------------------------------------------------------------------------- | :------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Input**                      | EXIF Transpose → RGB → Resize → Normalisasi ImageNet                                                                    | `3 × 224 × 224` | Menyesuaikan format citra dengan bobot *pretrained* ImageNet.                                                                                                                        |
| **Stem**                       | `Conv 7×7 (stride 2)` + `BN` + `ReLU` + `MaxPool 3×3`                                                            | `64 × 56 × 56`  | Ekstraksi kontras & tepi dasar.                                                                                                                                                        |
| **Stage 1–4 (`layer1–4`)** | 4 tahap × 2 `BasicBlock` (`Conv 3×3` + `BN` + `ReLU` + *Skip Connection*), channel `64 → 128 → 256 → 512` | `512 × 7 × 7`   | Ekstraksi fitur bertingkat: tekstur halus → garis/nat → pola retak → konteks semantik dinding vs non-dinding. *Skip connection* ($y = F(x)+x$) mencegah *vanishing gradient*. |
| **Pooling & Head (`fc`)**    | `AdaptiveAvgPool2d(1×1)` → `Dropout(0.3)` *(train)* → `Linear(512 → 4)` → `Softmax`                         | `4` probabilitas  | Menghasilkan probabilitas asli untuk 4 kelas target.                                                                                                                                   |

### Tabel Alasan Parameter Training & Validasi Aplikasi

| Parameter                   | Nilai                                                                                | Alasan Dipilih Angka Segitu                                                                                                                                                                                                |
| :-------------------------- | :----------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Split Data**        | `70% / 15% / 15%` (`seed=42`)                                                    | Standar dataset menengah (~9.242 train, ~1.980 val, ~1.980 test) agar cukup data belajar dan evaluasi statistik stabil.                                                                                                    |
| **Loss Function**     | `CrossEntropyLoss` + *Class Weight* + `label_smoothing=0.1`                    | *Class weight* mengompensasi jumlah `2_crack` yang lebih sedikit (2.702 vs 3.500); `label_smoothing=0.1` mencegah model terlalu *overconfident* (99,99% saat salah).                                               |
| **Regularisasi & LR** | `Dropout(0.3)`, Warm-up `3 epoch` (`9e-4`), Fine-tune `3e-4`, `patience=6` | Warm-up menstabilkan layer `fc` baru agar tidak merusak bobot ImageNet; `lr=3e-4` standar stabil *fine-tuning* AdamW; `patience=6` mencegah *overfitting* sekaligus memberi ruang konvergensi scheduler kosinus. |
| **PhotoGate**         | `MIN_SIDE = 64` px, `MAX_COLORFULNESS = 90.0`                                    | Foto `< 64 px` terlalu buram; tembok cat/bata merah bernilai colorfulness `10–60`, sedangkan ilustrasi/poster mencolok `> 100`. Nilai `90` menyaring gambar non-tembok mencolok tanpa menolak bata merah.         |
| **Review Flag**       | `LOW_CONFIDENCE = 65%`, `PCD_DISAGREE_RATIO = 1%`                                | Jika keyakinan `< 65%` atau model bilang normal padahal PCD menemukan garis gelap `>= 1%` foto, sistem meminta verifikasi manual daripada menyembunyikan keraguan.                                                     |

---

## 4. Filter Pengolahan Citra & Tools yang Digunakan

### 4.1 Daftar Filter & Operasi Pengolahan Citra (Pembagian Tahap Pra-Processing & Processing)

Secara garis besar, seluruh operasi citra di **StrukturScan** terbagi menjadi dua tahap utama: **Pra-Processing** (menyiapkan, memvalidasi, menormalisasi, dan meredam *noise* pada citra input) dan **Processing** (ekstraksi fitur, segmentasi, penyaringan pola, klasifikasi AI, pengukuran retakan, serta pembuatan *overlay* hasil).

#### A. Tahap Pra-Processing (*Pre-processing* — Persiapan & Normalisasi Citra)

| Filter / Operasi                                       | Lokasi Kode                                                                        | Parameter Utama                                                                                                                                                             | Fungsi Utama                                                                                                                                                                                               |
| :----------------------------------------------------- | :--------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **EXIF Transpose** (`ImageOps.exif_transpose`) | `main.py`, `train.py`, `evaluate.py`, `reanalyze.py`, `audit_samples.py` | Otomatis dari tag EXIF                                                                                                                                                      | Meluruskan orientasi foto kamera HP (mis. mode potret) agar tidak miring atau terbalik sebelum diproses.                                                                                                   |
| **PhotoGate: Filter Ukuran & Colorfulness**      | `photo_gate.py` (`PhotoGate.check`, `colorfulness`)                          | `MIN_SIDE = 64` px, `MAX_COLORFULNESS = 90.0` (Hasler & Süsstrunk)                                                                                                     | Validasi awal untuk menolak foto terlalu kecil/buram atau terlalu berwarna-warni (poster, ilustrasi, logo) sebelum masuk tahap *processing*.                                                             |
| **Resampling LANCZOS** (`thumbnail`)           | `pcd_edges.py` (`analyze_crack_pixels`)                                        | `MAX_DIM = 900` px                                                                                                                                                        | Menormalisasi ukuran foto beresolusi tinggi dengan interpolasi tajam agar skala piksel konsisten antar kamera pada jalur PCD.                                                                              |
| **Konversi Grayscale** (`convert("L")`)        | `pcd_edges.py` (`analyze_crack_pixels`)                                        | 1 kanal (`0–255`)                                                                                                                                                        | Mengubah citra RGB menjadi intensitas keabuan agar deteksi celah gelap fokus pada kontras kecerahan, tidak terganggu warna cat dinding.                                                                    |
| **Gaussian Blur Halus** (`GaussianBlur`)       | `pcd_edges.py` (`analyze_crack_pixels`)                                        | `radius = 1.2`                                                                                                                                                            | *Low-pass filter* untuk meredam *noise* sensor kamera dan bintik mikro permukaan sebelum ekstraksi retakan.                                                                                            |
| **Praproses & Augmentasi ImageNet**              | `train.py` (`TRAIN_TF`), `model_loader.py` (`PREPROCESS`)                  | `Resize(224)`, `ToTensor`, `Normalize`; ditambah `RandomResizedCrop`, `Flip`, `Rotation(15°)`, `ColorJitter`, `Grayscale`, `GaussianBlur` saat *train* | Menyamakan ukuran (`224×224`) dan distribusi RGB (`mean=[0.485, 0.456, 0.406]`, `std=[0.229, 0.224, 0.225]`) sesuai standar *pretrained* ResNet-18, serta memperkaya variasi foto saat pelatihan. |

#### B. Tahap Processing (*Processing* — Ekstraksi Fitur, Segmentasi, Klasifikasi, Pengukuran, & Visualisasi)

| Filter / Operasi                                                                                     | Lokasi Kode                                                                       | Parameter Utama                                                           | Fungsi Utama                                                                                                                                                                  |
| :--------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Gaussian Blur Latar Lokal & Difference of Gaussians (DoG)**                                  | `pcd_edges.py` (`analyze_crack_pixels`)                                       | `radius = 15`, selisih `bg - smooth`                                  | Memodelkan pencahayaan latar lokal lalu menguranginya dengan citra halus (*local background subtraction*) untuk menonjolkan celah gelap retakan tanpa terpengaruh bayangan. |
| **Thresholding Gelap & Binerisasi**                                                            | `pcd_edges.py` (`analyze_crack_pixels`)                                       | `DARKNESS_THRESHOLD = 18.0`, biner `> 127`                            | Segmentasi piksel kandidat celah yang jauh lebih gelap dari permukaan sekitarnya menjadi citra biner (retak vs latar).                                                        |
| **Morphological Opening `3×3`** (`MinFilter` → `MaxFilter`)                            | `pcd_edges.py` (`analyze_crack_pixels`)                                       | Kernel `3×3`                                                           | Erosi dilanjutkan dilasi untuk menghapus bintik *noise* pori plester berukuran `1–2 px` pada mask biner sambil menjaga ketebalan retak asli.                             |
| **Filter Pola Tembok: Proyeksi Grid**                                                          | `pcd_edges.py` (`remove_wall_pattern`)                                        | `GRID_LINE_FILL = 0.6` (`>= 60%`), dominasi `>= 30%`                | Mendeteksi dan membuang garis lurus panjang (nat keramik, nat bata horizontal/vertikal, garis cat) agar tidak terbaca sebagai retakan.                                        |
| **Filter Pola Tembok: Autokorelasi FFT 2D**                                                    | `pcd_edges.py` (`periodicity`)                                                | `PATTERN_PERIODICITY = 0.35` (`np.fft.rfft2`/`irfft2`)              | Mengukur pengulangan pola periodik (teorema Wiener–Khinchin) untuk membuang motif teratur (bata, wallpaper, batu alam) tanpa menghapus retak lurus tunggal.                  |
| **Dilasi Spasial (`_spread`) & Clustering BFS 8-Tetangga**                                   | `pcd_edges.py` (`extract_crack_components`)                                   | Dilasi `k = 2` px, min `25 px`, maks `15` klaster                   | Menyambungkan celah retakan yang terputus tipis lalu mengelompokkan piksel terhubung (termasuk diagonal) menjadi segmen retakan individual.                                   |
| **Erosi `3×3` Berulang & Distance Transform**                                               | `pcd_edges.py` (`_erode_3x3`, `_distance_transform`, `estimate_severity`) | `max_iter = 40`, persentil ke-95 × 2                                   | Mengupas mask retakan lapis demi lapis untuk mengukur lebar maksimum, lebar rata-rata, panjang, luas, *bounding box*, dan estimasi keparahan (*severity*).                |
| **Klasifikasi ResNet-18 & Penggabungan Hybrid**                                                | `model_loader.py` (`predict_image`), `analysis.py` (`analyze_image`)      | Softmax 4 kelas, `LOW_CONFIDENCE = 0.65`, `PCD_DISAGREE_RATIO = 0.01` | Menentukan kelas kondisi dinding (Normal, Bertekstur, Retak, Bukan Dinding) dan menggabungkannya dengan metrik PCD serta *review flag*.                                     |
| **Dilasi Kontur Overlay (`MaxFilter(5)`) & Bounding Box** *(Pasca-processing visualisasi)* | `pcd_edges.py` (`save_crack_overlay`)                                         | Kernel `5×5`, `dilated & (~mask)`, `ImageDraw`                     | Membentuk garis kontur tepi retakan pekat, isi semi-transparan, serta kotak bernomor (`#1`, `#2`, ...) pada gambar *overlay* PNG hasil akhir.                           |

---

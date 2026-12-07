# StrukturScan — Website Analisis Deteksi Retakan

Aplikasi web untuk inspeksi dan klasifikasi retakan struktur (beton, dinding, jembatan, jalan) menggunakan **React + Vite** di Frontend dan **FastAPI + PyTorch (ResNet-18) + SQLite** di Backend, dilengkapi ekstraksi garis tepi retakan (*Pengolahan Citra Digital*) dan rekomendasi tindakan teknis mengacu pada **ACI 224R**, **ACI 224.1R**, dan **SNI 2847:2019**.

---

## Struktur Project

```text
├── Backend/
│   ├── main.py              # Server FastAPI, CORS, & endpoint API
│   ├── model_loader.py      # Loader ResNet-18 (.pth) & fungsi prediksi
│   ├── database.py          # SQLite (inspections.db) & CRUD helper
│   ├── pcd_edges.py         # Deteksi garis tepi retakan (overlay PNG)
│   ├── requirements.txt     # Dependensi Python
│   └── weights/             # Letakkan file model .pth di sini
└── Frontend/
    ├── src/                 # Komponen UI, halaman dashboard, & API client
    ├── package.json
    └── vite.config.js
```

---

## Prasyarat

- **Python 3.10 – 3.12** (Windows `win_amd64` standar / macOS / Linux)
- **Node.js** (v18+) & **npm**
- File model ResNet-18 (`.pth`), letakkan di `Backend/weights/resnet18_v2.pth` *(atau sesuaikan `MODEL_PATH` di `Backend/model_loader.py`)*

---

## Cara Menjalankan

### 1. Clone Repository

```bash
git clone <url-repository-anda>
cd <nama-folder-repository>
```

### 2. Jalankan Backend (FastAPI + ResNet-18)

Masuk ke folder `Backend` dan buat virtual environment:

```bash
cd Backend
python -m venv .venv
```

Aktifkan virtual environment:

- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  ```

Install dependensi dan jalankan server:

```bash
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Verifikasi backend berjalan:

- Cek status model: `http://localhost:8000/health` (pastikan `"model_loaded": true`)
- Dokumentasi API (Swagger UI): `http://localhost:8000/docs`

> **Catatan:**
>
> - File model `.pth`, database `inspections.db`, dan folder `uploads/` diabaikan oleh `.gitignore`.
> - Sesuaikan `CLASS_NAMES` dan `INPUT_SIZE` di `Backend/model_loader.py` agar cocok dengan konfigurasi training model Anda.

---

### 3. Jalankan Frontend (React + Vite)

Buka **terminal baru** dari root repository, lalu masuk ke folder `Frontend`:

```bash
cd Frontend
npm install
npm run dev
```

Buka browser dan akses URL yang tampil di terminal (umumnya **`http://localhost:5173`**).

*(Opsional)* Jika backend berjalan di alamat selain `http://localhost:8000`, buat file `Frontend/.env` dengan isi:

```env
VITE_API_URL=http://localhost:8000
```

---

## Ringkasan Endpoint API Backend

| Method     | Endpoint              | Fungsi                                                                                                                                                                 |
| :--------- | :-------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/health`           | Cek status server, kesiapan model, dan mode validasi foto                                                                                                              |
| `GET`    | `/inspections`      | Ambil seluruh riwayat pemeriksaan dari SQLite                                                                                                                          |
| `GET`    | `/inspections/{id}` | Ambil detail satu pemeriksaan                                                                                                                                          |
| `POST`   | `/predict`          | Validasi foto, jalankan ResNet-18 + PCD, simpan ke SQLite. Foto yang bukan tembok ditolak (HTTP 422, `code: "not_wall"`); kirim `force=true` untuk tetap memeriksa |
| `DELETE` | `/inspections/{id}` | Hapus data pemeriksaan beserta gambarnya                                                                                                                               |

---

## Validasi Foto

Sebelum dianalisis, foto dicek oleh `Backend/photo_gate.py`:

1. **Cek warna:** gambar yang terlalu berwarna (ilustrasi, pemandangan, poster) ditolak.
2. **Cek objek:** ResNet-18 ImageNet (`Backend/weights/imagenet_resnet18.pth`) menolak foto yang
   jelas berisi objek lain (orang, hewan, kendaraan, diagram, logo). Bila file ini tidak ada,
   hanya cek warna yang berjalan.

Foto tembok asli yang tertolak tetap bisa diperiksa lewat tombol **"Ini foto tembok, tetap periksa"**.

---

## Dataset untuk Training

Semua dataset yang disarankan untuk melatih ulang model. Cara memakainya ada di [TRAINING.md](TRAINING.md).

**Cara cepat:**

1. Unduh dataset ke folder yang sudah disiapkan di `Backend/dataset_mentah/` (setiap folder punya `BACA_SAYA.txt`).
2. `python prepare_dataset.py` untuk menyusun `Backend/dataset/` secara otomatis dan seimbang.
3. `python train.py dataset --epochs 30 --out weights/resnet18_v2.pth`

### Retak (termasuk mengelupas & spalling)

| Dataset                                  | Isi                                                      | Link                                                                                                                                                                                                                                           |
| ---------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BD3 Building Defects ⭐                  | 3.965 foto bangunan: retak, mengelupas, spalling, normal | [Kaggle (dataset lengkap)](https://www.kaggle.com/datasets/praveenkottari/bd3-dataset-for-building-defect-detection) · [GitHub](https://github.com/samy101/bd3-building-defects-detection-dataset) · [Paper](https://eprints.iisc.ac.in/87198/) |
| Masonry Crack (Dais dkk. 2021) ⭐        | Foto tembok bata retak & tidak retak                     | [GitHub](https://github.com/dimitrisdais/crack_detection_CNN_masonry) · [Paper](https://eprints.whiterose.ac.uk/173705/)                                                                                                                        |
| Concrete Crack Images for Classification | 40.000 potongan dinding beton, retak / tidak             | [Mendeley](https://data.mendeley.com/datasets/5y9wdsg2zt/2)                                                                                                                                                                                     |
| SDNET2018                                | 56.000 potongan tembok, jembatan, jalan, retak / tidak   | [USU Digital Commons](https://digitalcommons.usu.edu/all_datasets/48) · [Paper](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6247444/)                                                                                                          |
| Metricéa Lab 380 ⭐                     | 380 foto lapangan asli, retak / tidak                    | [Mendeley](https://data.mendeley.com/datasets/cmcx9kvr68)                                                                                                                                                                                       |
| Bricks & Masonry Crack (drone, Hamburg)  | Foto drone bangunan bata                                 | [Zenodo](https://zenodo.org/records/6870108)                                                                                                                                                                                                    |
| CODEBRIM (opsional, 36 GB)               | Cacat beton jembatan: retak, spalling, tulangan terbuka  | [Zenodo](https://zenodo.org/records/2620293)                                                                                                                                                                                                    |

### Tembok mulus & bermotif (agar motif tidak dianggap retak)

| Dataset                    | Isi                                                                         | Link                                                                                                                                                             |
| -------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MINC-2500 ⭐               | Foto material: brick, tile, wallpaper, painted, stone, polishedstone        | [Hugging Face](https://huggingface.co/datasets/mcimpoi/minc-2500_split_1) · [Situs resmi](http://minc.cs.cornell.edu/) · [Paper](https://arxiv.org/abs/1412.0623) |
| DTD (Describable Textures) | 5.640 foto tekstur & motif, 47 kategori (jangan pakai kategori *cracked*) | [Oxford VGG](https://www.robots.ox.ac.uk/~vgg/data/dtd/)                                                                                                          |

### Bukan tembok

| Dataset      | Isi                     | Link                                                                                                 |
| ------------ | ----------------------- | ---------------------------------------------------------------------------------------------------- |
| COCO val2017 | 5.000 foto umum, ±1 GB | [Unduh ZIP](http://images.cocodataset.org/zips/val2017.zip) · [Situs resmi](https://cocodataset.org/) |

⭐ = paling penting, karena berisi foto lapangan atau tembok bata/bermotif.
Cantumkan sitasi setiap dataset di laporan, dan cek lisensinya di halaman masing-masing.

---

## Training Ulang Model

Panduan lengkap menyiapkan dataset, training (di laptop atau Google Colab), evaluasi akurasi,
dan memasang model baru ada di **[TRAINING.md](TRAINING.md)**.

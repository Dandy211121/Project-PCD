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
- File model ResNet-18 (`.pth`), letakkan di `Backend/weights/resnet18_3kelas_best.pth` *(atau sesuaikan `MODEL_PATH` di `Backend/model_loader.py`)*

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

| Method     | Endpoint              | Fungsi                                                                 |
| :--------- | :-------------------- | :--------------------------------------------------------------------- |
| `GET`    | `/health`           | Cek status server dan kesiapan model ResNet-18                         |
| `GET`    | `/overview`         | Statistik KPI, tren harian, distribusi keparahan & kelas               |
| `GET`    | `/inspections`      | Ambil seluruh riwayat inspeksi dari SQLite                             |
| `GET`    | `/inspections/{id}` | Ambil detail satu inspeksi                                             |
| `POST`   | `/predict`          | Upload gambar, jalankan ResNet-18 + PCD edge overlay, simpan ke SQLite |
| `PATCH`  | `/inspections/{id}` | Update lokasi, kategori, inspektur, status, atau catatan               |
| `DELETE` | `/inspections/{id}` | Hapus data inspeksi beserta gambar terkait                             |

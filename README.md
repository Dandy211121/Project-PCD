# RESTO-VISION (StrukturScan)

Aplikasi web untuk mendeteksi retak pada foto dinding. Foto diperiksa oleh model **ResNet-18** untuk menentukan apakah dinding retak, lalu luas retaknya diukur dengan **Pengolahan Citra Digital (PCD)** untuk menentukan tingkat keparahan (ringan, sedang, berat, atau kritis).

Di dalam kode dan tampilan aplikasi, nama yang dipakai adalah **StrukturScan**.

---

## 1. Yang Perlu Dipasang Terlebih Dahulu

| Program | Versi | Keterangan |
|---|---|---|
| **Python** | 3.10 atau lebih baru | Untuk server backend. Saat memasang di Windows, centang **"Add Python to PATH"**. Unduh di https://www.python.org/downloads/ |
| **Node.js** | 20.19 atau lebih baru (disarankan versi LTS) | Untuk tampilan web. `npm` ikut terpasang bersama Node.js. Unduh di https://nodejs.org/ |
| **Koneksi internet** | – | Hanya diperlukan saat pertama kali menjalankan, untuk mengunduh library (sekitar 1 GB, sebagian besar PyTorch). |

Bobot model hasil training (`Backend/weights/resnet18_v2.pth`) sudah disertakan di file zip, jadi **tidak perlu training ulang**. File ini tidak disimpan di GitHub karena ukurannya besar (45 MB). Jika kode diambil dari GitHub, letakkan file bobot tersebut di folder `Backend/weights/`.

Cek versi yang terpasang dengan perintah berikut di Command Prompt atau PowerShell:

```
python --version
node --version
```

---

## 2. Cara Menjalankan (Cara Cepat, Windows)

1. Ekstrak file zip, lalu buka folder `Project-PCD`.
2. Klik dua kali **`jalankan_backend.bat`**.
   - Saat pertama kali, skrip membuat virtual environment dan memasang library Python. Proses ini butuh beberapa menit.
   - Tunggu sampai muncul tulisan `Application startup complete`.
   - **Jangan tutup jendela ini** selama aplikasi dipakai.
3. Klik dua kali **`jalankan_frontend.bat`**.
   - Saat pertama kali, skrip memasang library JavaScript (`npm install`).
   - Tunggu sampai muncul alamat `http://localhost:5173`.
   - **Jangan tutup jendela ini juga.**
4. Buka **http://localhost:5173** di browser (Chrome, Edge, atau Firefox).

Untuk menghentikan aplikasi, tekan `Ctrl + C` di kedua jendela, atau tutup jendelanya.

Saat dijalankan berikutnya, skrip tidak memasang ulang library, jadi aplikasi langsung menyala.

---

## 3. Cara Menjalankan (Manual, Lewat Terminal)

Cara ini sama dengan skrip di atas, dan bisa dipakai juga di macOS atau Linux.

### Terminal 1: Backend

```
cd Backend
python -m venv .venv
```

Pasang library (cukup sekali):

```
# Windows
.venv\Scripts\python.exe -m pip install -r requirements.txt

# macOS / Linux
.venv/bin/python -m pip install -r requirements.txt
```

Nyalakan server:

```
# Windows
.venv\Scripts\python.exe main.py

# macOS / Linux
.venv/bin/python main.py
```

Server berjalan di **http://127.0.0.1:8000**. Untuk mengecek, buka http://127.0.0.1:8000/health di browser. Jika model sudah siap, hasilnya berisi `"status": "ok"`. Dokumentasi API otomatis tersedia di http://127.0.0.1:8000/docs.

### Terminal 2: Frontend

```
cd frontend
npm install
npm run dev
```

Lalu buka **http://localhost:5173** di browser.

---

## 4. Cara Memakai Aplikasi

1. Buka menu **Unggah**.
2. Pilih salah satu cara:
   - **Satu foto:** pilih atau tarik satu foto dinding (JPG, PNG, WEBP, atau BMP).
   - **Satu folder:** klik tombol pilih folder, lalu pilih folder berisi banyak foto. Semua foto diperiksa satu per satu.
3. Lihat hasilnya di halaman **Hasil**: kondisi dinding, tingkat keparahan, luas retak (%), foto dengan tanda retak, dan saran perbaikan.
4. Buka **Laporan** untuk melihat laporan. Untuk unggahan satu folder, laporan digabung dan foto diurutkan dari yang paling parah. Laporan bisa dicetak atau disimpan sebagai PDF lewat tombol cetak di browser.
5. Menu **Riwayat** dan **Ringkasan** menampilkan semua pemeriksaan sebelumnya.

Foto terbaik adalah foto **dari dekat, tegak lurus ke dinding**, dengan retak yang terlihat jelas. Foto bangunan dari jauh bisa ditolak sebagai "bukan dinding".

---

## 5. Teknologi yang Dipakai

### Backend (folder `Backend`)

| Teknologi | Kegunaan |
|---|---|
| Python | Bahasa pemrograman server |
| FastAPI | Membuat REST API (`/predict`, `/inspections`, dan lain-lain) |
| Uvicorn | Menjalankan server FastAPI |
| python-multipart | Menerima file foto yang diunggah |
| PyTorch dan torchvision | Menjalankan model ResNet-18 untuk klasifikasi foto |
| Pillow (PIL) | Membaca foto dan pengolahan citra (grayscale, Gaussian blur, filter morfologi) |
| NumPy | Perhitungan piksel pada pengolahan citra (ambang, hysteresis, FFT, connected component) |
| SQLite | Database lokal untuk menyimpan riwayat pemeriksaan (`inspections.db`, dibuat otomatis) |

### Frontend (folder `frontend`)

| Teknologi | Kegunaan |
|---|---|
| React 19 | Membuat tampilan web |
| Vite 8 | Menjalankan server pengembangan dan membangun aplikasi |
| CSS Modules | Pengaturan tampilan per komponen |

### Training model

| Teknologi | Kegunaan |
|---|---|
| Google Colab (GPU) | Tempat training model, lihat `StrukturScan_Training_Colab.ipynb` |
| ResNet-18 pralatih ImageNet | Model dasar yang dilatih ulang (transfer learning) dengan 4 kelas |
| AdamW, cosine annealing, augmentasi data | Pengaturan training |

Hasil training per epoch ada di `training_history.csv`. Pada data uji, akurasi model **95,25%** dengan macro F1 **95,36%**.

---

## 6. Metode Singkat

1. **Klasifikasi (ResNet-18).** Foto diubah ke ukuran 224 × 224 piksel, lalu model menentukan satu dari 4 kelas: dinding mulus, dinding bertekstur, dinding retak, atau bukan dinding.
2. **Pengolahan Citra Digital.** Foto diubah ke grayscale dan dihaluskan. Bagian yang lebih gelap dari latar di sekitarnya dicari dengan ambang adaptif dan hysteresis. Garis pola tembok seperti nat bata dibuang dengan analisis FFT, lalu setiap retak dipisahkan dengan connected component labeling.
3. **Penggabungan.** Model menentukan ada retak atau tidak, sedangkan PCD mengukur luas retak. Jika foto utuh dinilai tidak retak tetapi ada garis mencurigakan, foto juga diperiksa per bagian.
4. **Tingkat keparahan** dihitung dari persentase luas retak terhadap luas foto:

| Luas retak | Tingkat keparahan |
|---|---|
| di bawah 1% | Ringan |
| 1% sampai di bawah 3% | Sedang |
| 3% sampai di bawah 8% | Berat |
| 8% atau lebih | Kritis |

---

## 7. Struktur Folder

```
Project-PCD/
├── jalankan_backend.bat        Skrip start backend (Windows)
├── jalankan_frontend.bat       Skrip start frontend (Windows)
├── README.md                   Petunjuk ini
├── RIWAYAT_PERUBAHAN.md        Riwayat pengerjaan proyek per tahap
├── DOKUMENTASI.md              Dokumentasi lengkap dataset, alur, dan hasil training
├── StrukturScan_Training_Colab.ipynb   Notebook training di Google Colab
├── training_history.csv        Riwayat training per epoch
├── Backend/
│   ├── main.py                 Server FastAPI dan daftar endpoint
│   ├── analysis.py             Penggabungan hasil model dan PCD
│   ├── model_loader.py         Memuat ResNet-18 dan melakukan prediksi
│   ├── pcd_edges.py            Pengolahan citra untuk mendeteksi dan mengukur retak
│   ├── photo_gate.py           Pemeriksaan awal foto (ukuran, foto bukan dinding)
│   ├── database.py             Penyimpanan riwayat ke SQLite
│   ├── reanalyze.py            Menganalisis ulang data lama (opsional)
│   ├── requirements.txt        Daftar library Python
│   └── weights/resnet18_v2.pth Bobot model hasil training
└── frontend/
    ├── package.json            Daftar library JavaScript
    ├── index.html
    └── src/
        ├── App.jsx             Navigasi halaman
        ├── pages/              Halaman Unggah, Hasil, Laporan, Riwayat, Ringkasan
        ├── components/         Komponen tampilan
        ├── services/api.js     Penghubung ke backend
        └── utils/              Aturan keparahan dan saran perbaikan
```

Folder `Backend/uploads` dan file `Backend/inspections.db` dibuat otomatis saat backend pertama kali dijalankan.

---

## 8. Riwayat Pengerjaan

Riwayat pengerjaan proyek dari awal sampai versi akhir ada di `RIWAYAT_PERUBAHAN.md`. Folder `.git` juga disertakan, jadi setiap perubahan kode bisa dilihat dengan `git log --oneline` dan `git show <kode-commit>`.

---

## 9. Jika Ada Masalah

| Masalah | Penyelesaian |
|---|---|
| `python` atau `node` tidak dikenali | Program belum terpasang atau belum masuk PATH. Pasang ulang, dan untuk Python centang "Add Python to PATH". Tutup lalu buka lagi terminalnya. |
| Halaman web muncul tetapi foto gagal diperiksa | Backend belum menyala. Pastikan jendela backend masih terbuka dan http://127.0.0.1:8000/health bisa dibuka. |
| Port 8000 atau 5173 sudah dipakai | Tutup program lain yang memakai port itu. Frontend harus berjalan di port **5173**, karena backend hanya menerima permintaan dari alamat tersebut. |
| Pemasangan library lama | Wajar saat pertama kali, karena PyTorch berukuran besar. Pastikan koneksi internet stabil. |
| Ingin mengulang dari awal | Hapus folder `Backend/.venv` dan `frontend/node_modules`, lalu jalankan skripnya lagi. Untuk menghapus riwayat, hapus `Backend/inspections.db` dan folder `Backend/uploads`. |

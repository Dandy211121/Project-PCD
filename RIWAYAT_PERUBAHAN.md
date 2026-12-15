# Riwayat Perubahan Proyek

Catatan ini merangkum perjalanan pengerjaan aplikasi dari awal sampai versi akhir. Isinya disusun dari riwayat commit Git, jadi setiap tahap bisa dicek langsung dengan perintah:

```
git log --oneline
git show <kode-commit>
```

Folder `.git` ikut disertakan di file zip, sehingga seluruh riwayat dan perubahan kode di setiap tahap masih bisa dilihat.

---

## Tahap 1: Kerangka awal aplikasi (15–17 November 2026)

| Commit | Tanggal | Perubahan |
|---|---|---|
| `fc833ee` | 15 Nov | Kerangka pertama aplikasi StrukturScan: backend FastAPI, model ResNet-18, deteksi tepi PCD awal, dan tampilan React (halaman Overview, Unggah, Inspeksi, Laporan, Pengaturan). |
| `09b22d7` | 16 Nov | Perombakan tampilan: gaya halaman, warna, dan animasi diperbarui. |
| `1511ff2` | 16 Nov | Perbaikan pengolahan citra di `pcd_edges.py`, penyimpanan database, dan halaman detail inspeksi. |
| `133609b`, `f175742` | 17 Nov | Penggabungan cabang kerja `solo` ke `main` (Pull Request #1). |

## Tahap 2: Training model dan penyederhanaan tampilan (7 Desember 2026)

| Commit | Tanggal | Perubahan |
|---|---|---|
| `774f83c` | 7 Des | Perapian kode backend dan halaman unggah. |
| `e0b68cf` | 7 Des | Hasil training model dimasukkan. Halaman Overview dan Pengaturan dihapus, diganti halaman Riwayat. Aturan tingkat keparahan dipindah ke `severity.js`. |
| `ef14977` | 7 Des | Memakai bobot model baru (`resnet18_v2.pth`, 4 kelas). Halaman Ringkasan ditambahkan, dan halaman Riwayat dilengkapi pencarian dan filter. |
| `f6d3863`, `f9efbc1` | 7 Des | Penggabungan cabang `training` ke `main` (Pull Request #2). |
| `8353837` | 7 Des | Audit kode: perbaikan analisis gabungan model dan PCD, pemeriksaan foto bukan dinding, serta halaman Hasil dan Laporan. |

## Tahap 3: Dokumentasi training dan PCD adaptif (8–10 Desember 2026)

| Commit | Tanggal | Perubahan |
|---|---|---|
| `71e61ba` | 8 Des | Penambahan dokumen penjelasan data training dan perbaikan kecil di beberapa halaman. |
| `f4d3694` | 8 Des | Penjelasan alur flowchart, tahap pra-pemrosesan, dan daftar tools diperbarui. |
| `32b7576` | 10 Des | Training dipindah ke Google Colab (`StrukturScan_Training_Colab.ipynb`). PCD diganti dengan metode adaptif: ambang menyesuaikan kekasaran dinding, hysteresis dua ambang, dan filter pola tembok. Kotak bernomor pada foto dihapus, dan dokumentasi dirapikan. |

## Tahap 4: Fitur folder dan peningkatan akurasi (10–14 Desember 2026)

| Commit | Tanggal | Perubahan |
|---|---|---|
| `6a013ff` | 10 Des | **Impor satu folder sekaligus.** Semua foto dalam folder diperiksa, lalu hasilnya digabung menjadi satu laporan yang diurutkan dari tingkat keparahan tertinggi. Diuji dengan folder berisi 50 foto. |
| `a41b015` | 10 Des | **Pemeriksaan per bagian.** Jika foto utuh dinilai tidak retak tetapi ada garis mencurigakan, foto dipotong menjadi beberapa bagian dan diperiksa ulang. Retak yang terdeteksi naik dari 10 menjadi 23 dari 45 foto uji. |
| `89a637d` | 14 Des | Foto kecil diperbesar sebelum diperiksa. Dinding bata bersih tidak lagi terbaca retak. Retak yang mengikuti nat bata kini terukur dengan benar. Hasil uji: 24 dari 45 foto retak terdeteksi, dan 0 dari 36 dinding bersih salah terdeteksi. |
| `643950d` | 14 Des | Luas retak pada foto kecil diukur pada ukuran aslinya, supaya tidak membesar karena foto diperbesar. |

## Tahap 5: Persiapan pengumpulan (15 Desember 2026)

| Perubahan |
|---|
| `README.md` berisi langkah menjalankan aplikasi, daftar teknologi, dan ringkasan metode. |
| Skrip `jalankan_backend.bat` dan `jalankan_frontend.bat` untuk menyalakan aplikasi dengan sekali klik. |
| Dokumentasi lama dipindah ke `DOKUMENTASI.md`, dan catatan riwayat ini ditambahkan. |

---

## Ganti Nama Menjadi RESTO-VISION (15 Desember)

| Perubahan |
|---|
| Nama aplikasi di tampilan (judul tab, sidebar, laporan PDF, ekspor CSV) dan di backend diganti dari StrukturScan menjadi RESTO-VISION, sesuai judul laporan. |
| Notebook training diganti nama menjadi `RESTO-VISION_Training_Colab.ipynb`, dengan folder Drive `MyDrive/restovision`. |
| Pengujian diulang memakai foto tembok asli dari Wikimedia Commons. |
---

## Pengujian Utama

| Pengujian | Hasil |
|---|---|
| Akurasi model pada data uji | 95,25% (macro F1 95,36%) |
| Uji folder 50 foto asli | 33 foto diproses, 17 ditolak sebagai bukan dinding; laporan gabungan berperingkat benar |
| Uji 74 foto asli (36 retak, 34 dinding tanpa retak, 4 bukan dinding) | 21 dari 24 foto retak yang diterima terdeteksi; 3 dari 16 dinding tanpa retak yang diperiksa salah terbaca retak |
| Uji file tidak biasa (foto sangat besar atau kecil, PNG transparan, WEBP, BMP, file rusak) | Tidak ada yang membuat server berhenti; file bermasalah ditolak dengan pesan yang jelas |

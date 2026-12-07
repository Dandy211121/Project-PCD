# Training Ulang Model

Panduan singkat untuk melatih ulang model pendeteksi retak supaya lebih akurat.

## Target

| Foto                                                                       | Hasil yang benar                                             |
| -------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Tembok **mulus** (cat polos, beton halus)                            | Tidak ada retakan                                            |
| Tembok **bermotif** (bata, keramik, batu alam, wallpaper, garis cat) | Tidak ada retakan, garis pola **tidak** dihitung retak |
| Tembok **retak / mengelupas / spalling**                             | Retak                                                        |
| Foto **bukan tembok**                                                | Ditolak                                                      |

**Kenapa perlu training ulang?** Hasil audit model sekarang:

- ✅ Tembok mulus sudah benar.
- ❌ Tembok **bata dan batu alam** terbaca **retak** (86–99%).
- ❌ Foto dinding retak utuh dan **cat mengelupas** terbaca tidak retak.

Model sekarang belum pernah melihat foto seperti ini. Solusinya: latih ulang dengan dataset yang memuat semua jenis foto di atas.

---

## Langkah 1: Unduh dataset ke folder yang sudah disiapkan

Folder unduhan sudah tersedia di `backend/dataset_mentah/`. Setiap folder berisi file
**`BACA_SAYA.txt`** yang menjelaskan link unduhan dan cara mengekstraknya.

```
backend/dataset_mentah/
├── bd3/              ⭐ retak, mengelupas, spalling, normal
├── masonry/          ⭐ tembok bata retak & tidak retak
├── metricea/         ⭐ foto lapangan retak & tidak retak
├── concrete_crack/      potongan dinding beton retak & tidak retak
├── sdnet2018/           potongan tembok/jembatan/jalan retak & tidak retak
├── minc2500/         ⭐ bata, keramik, wallpaper, batu, cat (tembok bermotif & mulus)
├── dtd/                 tekstur & motif
├── coco/                foto bukan tembok
└── foto_sendiri/     ⭐ foto kamu sendiri (subfolder 0_, 1_, 2_, 3_)
```

| Folder              | Unduh dari                                                                                                                 | Yang harus terlihat setelah diekstrak                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `bd3/`            | [Kaggle BD3](https://www.kaggle.com/datasets/praveenkottari/bd3-dataset-for-building-defect-detection) (perlu login Kaggle) | folder `Algae`, `major crack`, `minor crack`, `normal`, `peeling`, `spalling`, `stain` |
| `masonry/`        | [GitHub Dais dkk.](https://github.com/dimitrisdais/crack_detection_CNN_masonry) → Code → Download ZIP                     | `dataset/crack_detection_224_images` dan `..._masks`                                             |
| `metricea/`       | [Mendeley Metricéa Lab 380](https://data.mendeley.com/datasets/cmcx9kvr68) → Download All                                 | `Cracked`, `Uncracked`                                                                           |
| `concrete_crack/` | [Mendeley Concrete Crack](https://data.mendeley.com/datasets/5y9wdsg2zt/2) → Download All                                  | `Positive`, `Negative`                                                                           |
| `sdnet2018/`      | [USU SDNET2018](https://digitalcommons.usu.edu/all_datasets/48)                                                             | `D`, `P`, `W` (berisi `CD/UD`, `CP/UP`, `CW/UW`)                                         |
| `minc2500/`       | [MINC](http://minc.cs.cornell.edu/) → `minc-2500.tar.gz`                                                                 | `images/brick`, `images/tile`, …                                                                |
| `dtd/`            | [Oxford DTD](https://www.robots.ox.ac.uk/~vgg/data/dtd/) → `dtd-r1.0.1.tar.gz`                                           | `images/striped`, `images/grid`, …                                                              |
| `coco/`           | [COCO val2017](http://images.cocodataset.org/zips/val2017.zip) (±1 GB)                                                     | `val2017/*.jpg`                                                                                    |

**Tidak harus semua diunduh.** Minimal: **BD3, masonry, MINC, COCO**, ditambah foto sendiri.
Dataset yang tidak diunduh otomatis dilewati.

> Cantumkan sitasi setiap dataset di laporan dan cek lisensinya. Sebagian (misalnya DTD) hanya untuk non-komersial.

---

## Langkah 2: Susun dataset otomatis

Jalankan dari folder `backend`:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python prepare_dataset.py
```

Skrip ini membuat folder `backend/dataset/` yang siap dipakai training:

```
backend/dataset/
├── 0_normal_smooth/    tembok mulus
├── 1_texture_porous/   tembok bertekstur & bermotif (bata, keramik, wallpaper, batu)
├── 2_crack/            retak, mengelupas, spalling
└── 3_bukan_dinding/    bukan tembok
```

Yang dilakukan skrip secara otomatis:

- Setiap foto dimasukkan ke kelas yang benar (tabel di bawah).
- **Foto lapangan (BD3, masonry, Metricéa, foto sendiri) dipakai semua.**
- Kuota sisanya diisi acak dan merata dari dataset lain, **maksimal 3.500 per kelas** supaya seimbang.
- Hasil augmentasi bawaan dataset dan kategori `cracked` dari DTD **dilewati**.
- Label masonry diambil dari **mask**: ada retakan → retak, mask kosong → bata tanpa retak.
- Folder `dataset_mentah` tidak diubah (file hanya disalin).

| Kelas                | Diambil dari                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0_normal_smooth`  | BD3 *normal* · Metricéa *Uncracked* · Concrete Crack *Negative* · SDNET *UW* · MINC *painted*, *polishedstone*                               |
| `1_texture_porous` | Masonry tanpa retak · BD3 *Algae*, *stain* · MINC *brick*, *tile*, *wallpaper*, *stone* · DTD motif · SDNET *UD*, *UP*                    |
| `2_crack`          | BD3 *major/minor crack*, *peeling*, *spalling* · Masonry retak · Metricéa *Cracked* · Concrete Crack *Positive* · SDNET *CW*, *CD*, *CP* |
| `3_bukan_dinding`  | COCO                                                                                                                                                          |

Opsi tambahan:

```powershell
python prepare_dataset.py --per-kelas 5000   # ubah jumlah maksimum per kelas
python prepare_dataset.py --bersihkan        # kosongkan dataset/ lalu susun ulang
```

Di akhir, skrip menampilkan jumlah foto per kelas dan **peringatan** bila ada kelas yang kosong atau tidak seimbang.

---

## Langkah 3: Training

Laptop tanpa GPU akan sangat lambat. Pakai **Google Colab**.

### Google Colab (disarankan)

1. Upload `backend/train.py` dan folder `dataset` ke Google Drive, misalnya ke folder `strukturscan`.
2. Buka [colab.research.google.com](https://colab.research.google.com), lalu pilih **Runtime → Change runtime type → GPU**.
3. Jalankan:
   ```python
   from google.colab import drive
   drive.mount('/content/drive')
   %cd /content/drive/MyDrive/strukturscan
   !python train.py dataset --epochs 30 --batch-size 64 --out resnet18_v2.pth
   ```
4. Download `resnet18_v2.pth` ke folder `backend/weights/`.

### Laptop

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python train.py dataset --epochs 30 --out weights/resnet18_v2.pth
```

Data otomatis dibagi menjadi 70% latih, 15% validasi, dan 15% test.

---

## Langkah 4: Cek hasil

### A. Akurasi data test (muncul di akhir training)

```
=== DATA TEST (2100 gambar) - angka ini yang dilaporkan ===
Akurasi 92.10%   Macro F1 91.80%
Confusion matrix (baris = asli, kolom = prediksi):
  0_normal_smooth         510      12       3       0
  1_texture_porous         15     489      21       0
  2_crack                   4      18     503       0
  3_bukan_dinding           0       2       1     447
```

_(Angka di atas hanya contoh.)_

Yang perlu dilihat di confusion matrix:

- **Baris `1_texture_porous`, kolom `2_crack`** = tembok bermotif yang salah dianggap retak. Harus **sekecil mungkin**.
- **Baris `2_crack`, kolom selain `2_crack`** = retakan yang terlewat.

| Target                                    | Nilai  |
| ----------------------------------------- | ------ |
| Akurasi test                              | ≥ 90% |
| Tembok mulus/bermotif yang dianggap retak | ≤ 5%  |
| Retakan yang terlewat                     | ≤ 10% |

### B. Uji dengan foto nyata (wajib)

Siapkan folder berisi foto kamu sendiri, lalu beri nama file sesuai hasil yang diharapkan:

```
foto_uji/
├── mulus_kamar.jpg
├── motif_bata_depan.jpg
├── motif_keramik_dapur.jpg
├── retak_tembok_belakang.jpg
└── bukan_kucing.jpg
```

Jalankan:

```powershell
python audit_samples.py foto_uji
```

Skrip akan menandai setiap foto **OK** atau **SALAH**, lalu menampilkan jumlah yang benar.

---

## Langkah 5: Pasang ke aplikasi

1. Buka `backend/model_loader.py`, lalu ganti baris ini:
   ```python
   MODEL_PATH = Path(__file__).parent / "weights" / "resnet18_v2.pth"
   ```
2. Restart backend:
   ```powershell
   uvicorn main:app --reload --port 8000
   ```
3. Hitung ulang riwayat lama:
   ```powershell
   python reanalyze.py
   ```

---

## Pengaman tambahan di aplikasi (sudah aktif)

Walaupun modelnya belum sempurna, aplikasi sudah punya pengaman berbasis PCD:

- **Filter pola tembok:** garis lurus yang membentang di seluruh foto (nat keramik, nat bata, garis cat) dan motif yang berulang teratur (wallpaper, bata) **dibuang** dari perhitungan retakan.
- Bila model bilang "retak" tetapi garisnya ternyata pola tembok, hasilnya menjadi **"Tidak ada retakan (pola tembok)"** dengan catatan untuk dicek.
- **Validasi foto:** foto selain tembok ditolak.

---

## Masalah umum

| Masalah                           | Solusi                                                                 |
| --------------------------------- | ---------------------------------------------------------------------- |
| Memori penuh / `out of memory`  | Tambahkan `--batch-size 16`                                          |
| Training sangat lambat            | Pakai Google Colab dengan GPU                                          |
| `Data train/val kosong`         | Cek nama folder dan isi `backend/dataset/`                           |
| Bata/keramik masih dianggap retak | Tambah foto bata/keramik tanpa retak ke `1_texture_porous`           |
| Retakan masih terlewat            | Tambah foto retak lapangan (BD3, Masonry, foto sendiri) ke `2_crack` |
| Error saat aplikasi memuat model  | Pastikan `MODEL_PATH` benar, lalu restart backend                    |

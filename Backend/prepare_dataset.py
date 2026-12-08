"""Susun dataset training secara otomatis dari hasil unduhan.

1. Unduh dataset dan ekstrak ke subfolder dataset_mentah/ (lihat BACA_SAYA.txt di tiap folder).
   Dataset yang tidak diunduh dilewati saja.
2. Jalankan (dari folder backend, venv aktif):
       python prepare_dataset.py
   Opsi:
       --per-kelas 3500        jumlah maksimum foto per kelas (default 3500)
       --sumber dataset_mentah --tujuan dataset
       --bersihkan             kosongkan folder tujuan dulu
3. Hasilnya folder dataset/ siap untuk: python train.py dataset

Aturan pemilihan foto:
- Foto lapangan (foto_sendiri, BD3, masonry, metricea) SELALU dipakai semua.
- Sisa kuota tiap kelas diisi acak dan merata dari dataset lain.
- File disalin, bukan dipindah; folder dataset_mentah tidak diubah.
"""

import argparse
import random
import shutil
from collections import Counter, defaultdict
from pathlib import Path

# Ekstensi gambar yang diproses serta daftar 4 kelas target proyek
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}
CLASSES = ["0_normal_smooth", "1_texture_porous", "2_crack", "3_bukan_dinding"]
N, T, C, X = CLASSES  # singkatan: Normal, Tekstur, Crack (retak), Bukan dinding

# Kategori tekstur dari dataset DTD yang mewakili permukaan bermotif/berpori (bukan retak)
DTD_PATTERNS = {
    "banded", "chequered", "dotted", "grid", "lined", "striped", "zigzagged",
    "honeycombed", "marbled", "stratified", "paisley", "polka-dotted", "pitted",
    "porous", "bumpy",
}


def _exact(*names):
    """Helper aturan pencocokan: True jika nama folder sama persis (case-insensitive)."""
    names = {n.lower() for n in names}
    return lambda part: part in names


def _contains(*words):
    """Helper aturan pencocokan: True jika nama folder mengandung salah satu kata."""
    return lambda part: any(w in part for w in words)


def _contains_not(word, *excluded):
    """Helper aturan pencocokan: True jika mengandung `word` tetapi tidak mengandung kata pengecualian."""
    return lambda part: word in part and not any(e in part for e in excluded)


# Untuk tiap sumber: daftar (pencocok nama folder, kelas tujuan).
# Label foto = folder terdekat (dari dalam ke luar) yang cocok dengan aturan.
# Kelas None = sengaja tidak dipakai.
SOURCES = {
    "foto_sendiri": {"priority": True, "rules": [(_exact(k), k) for k in CLASSES]},
    # Folder kelas BD3 (Kaggle): Algae, major crack, minor crack, normal/plain, peeling, spalling, stain
    "bd3": {
        "priority": True,
        "rules": [
            (_exact("normal", "plain"), N),
            (_exact("algae", "stain"), T),
            (_exact("major crack", "minor crack", "major_crack", "minor_crack", "peeling", "spalling"), C),
        ],
    },
    # Masonry (Dais dkk.) adalah dataset segmentasi: label diambil dari mask (lihat collect_masonry)
    "masonry": {"priority": True, "rules": []},
    "metricea": {
        "priority": True,
        "rules": [
            (_contains("uncrack", "non_crack", "non-crack", "non crack", "noncrack"), N),
            (_contains_not("crack", "uncrack", "non_crack", "non-crack", "non crack", "noncrack"), C),
        ],
    },
    "concrete_crack": {
        "priority": False,
        "rules": [(_exact("negative"), N), (_exact("positive"), C)],
    },
    "sdnet2018": {
        "priority": False,
        "rules": [(_exact("uw"), N), (_exact("ud", "up"), T), (_exact("cw", "cd", "cp"), C)],
    },
    "minc2500": {
        "priority": False,
        "rules": [
            (_exact("painted", "polishedstone"), N),
            (_exact("brick", "tile", "wallpaper", "stone"), T),
        ],
    },
    "dtd": {
        "priority": False,
        "rules": [(_exact("cracked"), None), (_exact(*DTD_PATTERNS), T)],
    },
    "coco": {"priority": False, "rules": [(lambda part: True, X)]},
}


def label_for(path: Path, root: Path, rules) -> str | None:
    """Menentukan kelas tujuan sebuah file foto berdasarkan nama folder induknya."""
    parts = [p.lower() for p in path.relative_to(root).parts[:-1]]
    for part in reversed(parts):  # periksa dari folder terdekat dengan file terlebih dahulu
        for match, target in rules:
            if match(part):
                return target
    # Kasus khusus seperti COCO: gambar diletakkan langsung di dalam folder sumber tanpa subfolder
    for match, target in rules:
        if match(""):
            return target
    return None


def collect_masonry(root: Path, found) -> None:
    """
    Repo crack_detection_CNN_masonry: dataset/crack_detection_224_images + ..._masks.
    Mask berisi piksel putih -> retak; mask kosong -> tembok bata tanpa retak (bermotif).
    """
    import numpy as np
    from PIL import Image

    for img_dir in root.rglob("*"):
        if not (img_dir.is_dir() and img_dir.name.lower().endswith("_images")):
            continue
        mask_dir = img_dir.with_name(img_dir.name[: -len("_images")] + "_masks")
        if not mask_dir.is_dir():
            continue
        masks = {m.stem: m for m in mask_dir.iterdir() if m.suffix.lower() in IMAGE_EXTS}
        for f in img_dir.iterdir():
            m = masks.get(f.stem)
            if f.suffix.lower() not in IMAGE_EXTS or m is None:
                continue
            # Jika mask memiliki lebih dari 20 piksel terang, foto dikategorikan sebagai retak
            has_crack = (np.asarray(Image.open(m).convert("L")) > 127).sum() > 20
            found[C if has_crack else T]["masonry"].append(f)


def collect(src_root: Path):
    """Memindai semua sumber di `src_root` dan mengelompokkan file menurut kelas -> sumber."""
    found = defaultdict(lambda: defaultdict(list))  # kelas -> sumber -> [file]
    for name, cfg in SOURCES.items():
        root = src_root / name
        if not root.is_dir():
            continue
        if name == "masonry":
            collect_masonry(root, found)
            continue
        for f in root.rglob("*"):
            if f.suffix.lower() not in IMAGE_EXTS or not f.is_file():
                continue
            # Lewati hasil augmentasi bawaan dataset (duplikat -> akurasi test palsu)
            if any("augment" in part.lower() for part in f.relative_to(root).parts):
                continue
            target = label_for(f, root, cfg["rules"])
            if target:
                found[target][name].append(f)
    return found


def pick(found, per_class: int, rng: random.Random):
    """Memilih foto per kelas: seluruh sumber prioritas diambil, sisa kuota dibagi merata dari sumber lain."""
    chosen = {}
    for cls in CLASSES:
        by_source = found.get(cls, {})
        files = []
        # Ambil semua foto dari sumber prioritas (foto lapangan & koreksi pengguna)
        for name, items in by_source.items():
            if SOURCES[name]["priority"]:
                files += [(name, f) for f in items]
        # Kuota sisa dibagi merata ke dataset non-prioritas secara round-robin acak
        others = {n: rng.sample(v, len(v)) for n, v in by_source.items() if not SOURCES[n]["priority"]}
        remaining = max(per_class - len(files), 0)
        while remaining > 0 and any(others.values()):
            for name in list(others):
                if remaining == 0:
                    break
                if others[name]:
                    files.append((name, others[name].pop()))
                    remaining -= 1
        chosen[cls] = files
    return chosen


def main():
    """Titik masuk CLI: pindai dataset mentah, pilih sampel berimbang, dan salin ke folder tujuan."""
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sumber", type=Path, default=Path("dataset_mentah"))
    ap.add_argument("--tujuan", type=Path, default=Path("dataset"))
    ap.add_argument("--per-kelas", type=int, default=3500)
    ap.add_argument("--bersihkan", action="store_true")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    if not args.sumber.is_dir():
        raise SystemExit(f"Folder sumber {args.sumber} tidak ditemukan.")

    found = collect(args.sumber)
    print("Foto yang ditemukan per sumber:")
    totals = Counter()
    for cls in CLASSES:
        for name, items in sorted(found.get(cls, {}).items()):
            totals[name] += len(items)
            print(f"  {name:<15} -> {cls:<17} {len(items):>7}")
    if not totals:
        raise SystemExit("Belum ada foto. Unduh dan ekstrak dataset ke dataset_mentah/ dulu.")
    missing = [n for n in SOURCES if n not in totals]
    if missing:
        print(f"  (belum diunduh / tidak ada foto: {', '.join(missing)})")

    # Jika flag --bersihkan aktif, hapus isi folder kelas tujuan sebelumnya
    if args.bersihkan and args.tujuan.exists():
        for cls in CLASSES:
            shutil.rmtree(args.tujuan / cls, ignore_errors=True)
        for split_file in args.tujuan.parent.glob("weights/*.split.json"):
            print(f"  catatan: {split_file} memakai pembagian data lama; hapus bila ingin dibagi ulang")

    # Pilih sampel dan salin dengan nama file datar (prefix nama sumber) untuk mencegah bentrok nama
    chosen = pick(found, args.per_kelas, random.Random(args.seed))
    print("\nMenyalin ke", args.tujuan)
    for cls, files in chosen.items():
        out = args.tujuan / cls
        out.mkdir(parents=True, exist_ok=True)
        for name, f in files:
            rel = f.relative_to(args.sumber / name)
            flat = "__".join(rel.parts)
            dst = out / f"{name}__{flat}"
            if not dst.exists():
                shutil.copy2(f, dst)

    # Cetak ringkasan komposisi akhir dataset dan beri peringatan bila ada kelas kosong/timpang
    print("\nHasil akhir:")
    counts = {cls: len(list((args.tujuan / cls).glob("*"))) for cls in CLASSES}
    for cls, n in counts.items():
        src = Counter(name for name, _ in chosen[cls])
        detail = ", ".join(f"{k} {v}" for k, v in src.most_common())
        print(f"  {cls:<17} {n:>6}   ({detail or 'kosong'})")

    nonzero = [n for n in counts.values() if n]
    if len(nonzero) < len(CLASSES):
        print("\nPERINGATAN: ada kelas kosong. Unduh dataset untuk kelas itu sebelum training.")
    elif max(nonzero) > 2 * min(nonzero):
        print("\nPERINGATAN: jumlah antar kelas tidak seimbang (selisih > 2x). Tambah foto di kelas yang sedikit.")
    print("\nSelanjutnya: python train.py dataset --epochs 30 --out weights/resnet18_v2.pth")


if __name__ == "__main__":
    main()

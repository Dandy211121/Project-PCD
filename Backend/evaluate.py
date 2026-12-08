"""Evaluasi akurasi model ResNet-18 pada data TEST terpisah.

Struktur folder data test (nama subfolder = nama kelas di checkpoint):

    data_test/
    ├── 0_normal_smooth/   *.jpg
    ├── 1_texture_porous/  *.jpg
    └── 2_crack/           *.jpg

Pakai gambar yang TIDAK dipakai saat training maupun validasi.

Jalankan (dari folder backend, venv aktif):
    python evaluate.py path/ke/data_test
    python evaluate.py path/ke/data_test --out hasil_evaluasi.json
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from model_loader import CHECKPOINT_META, CLASS_KEYS, load_resnet18_model, predict_image

# Ekstensi gambar yang diikutsertakan saat memindai folder test
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}


def collect_samples(root: Path) -> list[tuple[Path, int]]:
    """Mengumpulkan daftar pasangan (path_file, indeks_kelas_asli) dari subfolder data test."""
    samples: list[tuple[Path, int]] = []
    found = {p.name for p in root.iterdir() if p.is_dir()}
    # Laporkan folder yang namanya tidak terdaftar di CLASS_KEYS model
    unknown = found - set(CLASS_KEYS)
    if unknown:
        print(f"Peringatan: folder {sorted(unknown)} tidak dikenal, diabaikan.")
    for idx, key in enumerate(CLASS_KEYS):
        folder = root / key
        if not folder.is_dir():
            print(f"Peringatan: folder kelas '{key}' tidak ada.")
            continue
        for f in sorted(folder.rglob("*")):
            if f.suffix.lower() in IMAGE_EXTS:
                samples.append((f, idx))
    return samples


def main() -> int:
    """Menjalankan evaluasi model pada seluruh sampel test, mencetak metrik, dan opsional menyimpan JSON."""
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("test_dir", type=Path)
    parser.add_argument("--out", type=Path, help="Simpan hasil ke file JSON")
    args = parser.parse_args()

    # Muat model ResNet-18 aktif dan kumpulkan daftar sampel test
    model = load_resnet18_model()
    samples = collect_samples(args.test_dir)
    if not samples:
        print("Tidak ada gambar ditemukan.")
        return 1

    n = len(CLASS_KEYS)
    cm = np.zeros((n, n), dtype=int)  # baris = label asli, kolom = prediksi
    wrong: list[dict] = []

    # Jalankan prediksi pada setiap gambar test dan catat confusion matrix serta daftar kesalahan
    for i, (path, true_idx) in enumerate(samples, 1):
        image = ImageOps.exif_transpose(Image.open(path))
        pred = predict_image(model, image)
        pred_idx = CLASS_KEYS.index(pred["class_key"])
        cm[true_idx, pred_idx] += 1
        if pred_idx != true_idx:
            wrong.append({
                "file": str(path),
                "label": CLASS_KEYS[true_idx],
                "prediksi": pred["class_key"],
                "confidence": pred["confidence"],
            })
        if i % 50 == 0:
            print(f"  {i}/{len(samples)} gambar diproses...")

    # Hitung akurasi total serta precision, recall, dan F1-score untuk masing-masing kelas
    total = int(cm.sum())
    accuracy = float(np.trace(cm) / total)

    per_class = {}
    for k in range(n):
        tp = cm[k, k]
        precision = tp / cm[:, k].sum() if cm[:, k].sum() else 0.0
        recall = tp / cm[k, :].sum() if cm[k, :].sum() else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        per_class[CLASS_KEYS[k]] = {
            "precision": round(float(precision), 4),
            "recall": round(float(recall), 4),
            "f1": round(float(f1), 4),
            "support": int(cm[k, :].sum()),
        }
    macro_f1 = float(np.mean([v["f1"] for v in per_class.values()]))

    # Cetak ringkasan hasil evaluasi dan confusion matrix ke terminal
    width = max(len(k) for k in CLASS_KEYS) + 2
    print(f"\nJumlah gambar test : {total}")
    print(f"Akurasi            : {accuracy * 100:.2f}%")
    print(f"Macro F1           : {macro_f1 * 100:.2f}%")
    if "best_acc" in CHECKPOINT_META:
        print(f"(best_acc checkpoint, akurasi validasi saat training: {CHECKPOINT_META['best_acc'] * 100:.2f}%)")

    print("\nConfusion matrix (baris = label asli, kolom = prediksi):")
    print(" " * width + "".join(f"{k[:14]:>16}" for k in CLASS_KEYS))
    for k in range(n):
        print(f"{CLASS_KEYS[k]:<{width}}" + "".join(f"{v:>16}" for v in cm[k]))

    print("\nPer kelas:")
    print(f"{'kelas':<{width}}{'precision':>11}{'recall':>9}{'f1':>8}{'jumlah':>8}")
    for key, m in per_class.items():
        print(f"{key:<{width}}{m['precision']:>11.4f}{m['recall']:>9.4f}{m['f1']:>8.4f}{m['support']:>8}")

    # Tampilkan 10 kesalahan prediksi dengan tingkat keyakinan tertinggi untuk bahan analisis error
    print(f"\nSalah klasifikasi: {len(wrong)} gambar")
    for w in sorted(wrong, key=lambda x: -x["confidence"])[:10]:
        print(f"  {w['label']} -> {w['prediksi']} ({w['confidence'] * 100:.1f}%)  {w['file']}")

    # Simpan laporan lengkap ke file JSON bila argumen --out diberikan
    if args.out:
        args.out.write_text(json.dumps({
            "total": total,
            "accuracy": round(accuracy, 4),
            "macro_f1": round(macro_f1, 4),
            "class_keys": CLASS_KEYS,
            "confusion_matrix": cm.tolist(),
            "per_class": per_class,
            "misclassified": wrong,
        }, indent=2), encoding="utf-8")
        print(f"\nHasil disimpan ke {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

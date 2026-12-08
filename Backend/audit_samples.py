"""Audit cepat seluruh pipeline (validasi foto + model + PCD) pada folder contoh.

Nama file menentukan hasil yang DIHARAPKAN:
    mulus_*    -> tidak retak (tembok mulus)
    motif_*    -> tidak retak (bata, keramik, wallpaper, batu, garis cat)
    tekstur_*  -> tidak retak (cat bertekstur, beton kasar)
    retak_*    -> retak
    bukan_*    -> ditolak validasi foto

Jalankan dari folder backend (venv aktif):
    python audit_samples.py path/ke/folder_contoh
"""

import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps

from analysis import analyze_image
from model_loader import DISPLAY_NAMES, NOT_A_WALL_CLASS_KEY, load_resnet18_model
from photo_gate import PhotoGate

# Format ekstensi foto uji yang dipindai
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def expected(name: str) -> str:
    """Menentukan ekspektasi hasil uji dari awalan nama file contoh."""
    if name.startswith("retak"):
        return "retak"
    if name.startswith("bukan"):
        return "ditolak"
    return "tidak retak"


def main() -> int:
    """Menjalankan pengujian menyeluruh PhotoGate + ResNet-18 + PCD dan mencetak tabel hasil."""
    if len(sys.argv) != 2:
        print(__doc__)
        return 1
    folder = Path(sys.argv[1])
    model, gate = load_resnet18_model(), PhotoGate()
    # Gunakan direktori sementara untuk menampung file overlay hasil pengujian
    tmp = Path(tempfile.mkdtemp())

    rows, correct = [], 0
    for f in sorted(p for p in folder.iterdir() if p.suffix.lower() in IMAGE_EXTS):
        image = ImageOps.exif_transpose(Image.open(f))
        # Tahap 1: uji gerbang warna & ukuran minimum (PhotoGate)
        accepted, _ = gate.check(image)
        if not accepted:
            got, detail = "ditolak", ""
        else:
            # Tahap 2: uji klasifikasi model ResNet-18 dan filter pola/retak PCD
            r = analyze_image(model, image, tmp / "overlay.png")
            if r["predicted_class"] == DISPLAY_NAMES[NOT_A_WALL_CLASS_KEY]:
                got = "ditolak"
            elif "tidak ada retakan" in r["predicted_class"].lower():
                got = "tidak retak"
            else:
                got = "retak"
            detail = (f"{r['predicted_class']} {r['confidence'] * 100:.0f}% | "
                      f"area PCD {r['crack_ratio'] * 100:.1f}% | {r['severity']}")
        # Bandingkan hasil aktual dengan ekspektasi dari nama file
        ok = got == expected(f.name)
        correct += ok
        rows.append((f.name, expected(f.name), got, "OK " if ok else "SALAH", detail))

    # Cetak tabel perbandingan hasil uji dan skor ketepatan total
    w = max(len(r[0]) for r in rows) + 2
    print(f"{'file':<{w}}{'harapan':<13}{'hasil':<13}{'':<7}detail")
    for name, exp, got, mark, detail in rows:
        print(f"{name:<{w}}{exp:<13}{got:<13}{mark:<7}{detail}")
    print(f"\nBenar {correct}/{len(rows)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

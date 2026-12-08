"""Analisis ulang semua inspeksi lama dengan pipeline yang sudah diperbaiki.

Berguna setelah memperbarui bobot model ResNet-18 atau algoritma PCD agar
seluruh catatan inspeksi di SQLite mendapatkan prediksi dan overlay terbaru.

Jalankan dari folder Backend (venv aktif):
    python reanalyze.py
"""

from uuid import uuid4

from PIL import Image, ImageOps

from analysis import analyze_image
from database import UPLOADS_DIR, init_db, list_inspections, update_analysis
from model_loader import load_resnet18_model


def main() -> None:
    """Memproses ulang semua foto yang tersimpan di database dan memperbarui overlay-nya."""
    init_db()
    model = load_resnet18_model()
    for row in list_inspections():
        image_path = UPLOADS_DIR / row["image_filename"]
        if not image_path.exists():
            print(f"{row['id']}: gambar tidak ditemukan, dilewati")
            continue

        # Buka foto dengan orientasi EXIF benar lalu jalankan ulang pipeline AI + PCD
        image = ImageOps.exif_transpose(Image.open(image_path))
        overlay_filename = f"{row['id']}_{uuid4().hex[:8]}_edges.png"
        result = analyze_image(model, image, UPLOADS_DIR / overlay_filename)

        # Perbarui record di SQLite dan hapus file overlay lama agar tidak menumpuk
        old_overlay = row.get("overlay_filename")
        update_analysis(row["id"], overlay_filename=overlay_filename, **result)
        if old_overlay and old_overlay != overlay_filename:
            (UPLOADS_DIR / old_overlay).unlink(missing_ok=True)

        print(
            f"{row['id']}: {result['predicted_class']} ({result['confidence']:.2%}, "
            f"{result['severity']}, {result['crack_count']} retakan)"
            + (f"  [VERIFIKASI: {result['review_flag']}]" if result["review_flag"] else "")
        )


if __name__ == "__main__":
    main()

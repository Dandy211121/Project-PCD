"""Analisis ulang semua inspeksi lama dengan pipeline yang sudah diperbaiki.

Data lama tersimpan dengan label kelas yang salah (mis. "Retak Berat" padahal
model memprediksi kelas 2_crack) dan confidence buatan. Skrip ini menjalankan
ulang model + PCD pada gambar asli di folder uploads/ dan menimpa hasilnya.
Data lain (struktur, inspektur, status, catatan) tidak diubah.

Jalankan dari folder backend (venv aktif), sebaiknya backup inspections.db dulu:
    python reanalyze.py
"""

from uuid import uuid4

from PIL import Image, ImageOps

from analysis import analyze_image
from database import UPLOADS_DIR, init_db, list_inspections, update_analysis
from model_loader import load_resnet18_model


def main() -> None:
    init_db()
    model = load_resnet18_model()
    for row in list_inspections():
        image_path = UPLOADS_DIR / row["image_filename"]
        if not image_path.exists():
            print(f"{row['id']}: gambar tidak ditemukan, dilewati")
            continue

        image = ImageOps.exif_transpose(Image.open(image_path))
        overlay_filename = f"{row['id']}_{uuid4().hex[:8]}_edges.png"
        result = analyze_image(model, image, UPLOADS_DIR / overlay_filename)

        old_overlay = row.get("overlay_filename")
        update_analysis(row["id"], overlay_filename=overlay_filename, **result)
        if old_overlay and old_overlay != overlay_filename:
            (UPLOADS_DIR / old_overlay).unlink(missing_ok=True)

        print(
            f"{row['id']}: {row['predicted_class']} ({row['confidence']:.2%}, {row['severity']})"
            f"  ->  {result['predicted_class']} ({result['confidence']:.2%}, {result['severity']})"
            + (f"  [VERIFIKASI: {result['review_flag']}]" if result["review_flag"] else "")
        )


if __name__ == "__main__":
    main()

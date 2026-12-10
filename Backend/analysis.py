"""Pipeline analisis gabungan: klasifikasi ResNet-18 + pengukuran multi-retakan PCD.

Pembagian peran:
- Model ResNet-18 memutuskan KELAS (normal / tekstur berpori / retak / bukan dinding).
  Confidence yang disimpan = probabilitas softmax asli dari model.
- PCD (pcd_edges) dipakai untuk overlay garis retakan, deteksi beberapa retakan
  terpisah (bounding box + hitung jumlah), dan estimasi tingkat keparahan dari luas area.
- Bila keduanya tidak sepakat, atau keyakinan model rendah, hasil diberi
  review_flag agar diverifikasi manual (bukan disembunyikan).
"""

from pathlib import Path
from typing import Any

import torch.nn as nn
from PIL import Image

from model_loader import CRACK_CLASS_KEY, display_name, predict_crack_probs, predict_image
from pcd_edges import analyze_crack_pixels, estimate_severity, save_crack_overlay

# Batas minimal keyakinan model; di bawah nilai ini sistem menambahkan peringatan verifikasi
LOW_CONFIDENCE = 0.65
# Batas rasio luas garis gelap PCD yang memicu peringatan bila model menyatakan tidak retak
PCD_DISAGREE_RATIO = 0.01

# Pemeriksaan per bagian (tiling): foto lebar diperkecil ke 224x224 sehingga retak tipis bisa hilang.
# Bila model menilai foto utuh tidak retak, foto dipotong menjadi beberapa bagian yang saling tumpang
# tindih pada dua ukuran, lalu tiap bagian diperiksa ulang oleh model (total 25 potongan).
TILE_GRIDS = (
    ((0.0, 0.25, 0.5), 0.5),                  # 3x3 potongan, masing-masing 1/2 lebar & tinggi
    ((0.0, 2 / 9, 4 / 9, 6 / 9), 1 / 3),      # 4x4 potongan, masing-masing 1/3 lebar & tinggi
)
TILE_CRACK_MIN = 0.85           # peluang retak minimal pada satu potongan agar hasil dinaikkan ke Retak
TILE_PCD_SUPPORT = 0.004        # potongan itu juga harus berisi garis retak PCD minimal 0,4% luasnya


def tile_crack_check(model: nn.Module, image: Image.Image, mask) -> dict[str, Any]:
    """Periksa potongan-potongan foto; kembalikan potongan dengan peluang retak tertinggi yang didukung PCD."""
    w, h = image.size
    mh, mw = mask.shape
    boxes = [
        (x0, y0, x0 + size, y0 + size) for starts, size in TILE_GRIDS for y0 in starts for x0 in starts
    ]
    crops = [image.crop((int(b[0] * w), int(b[1] * h), int(b[2] * w), int(b[3] * h))) for b in boxes]
    probs = predict_crack_probs(model, crops)

    hit = None
    for box, prob in zip(boxes, probs):
        region = mask[int(box[1] * mh): int(box[3] * mh), int(box[0] * mw): int(box[2] * mw)]
        support = float(region.mean()) if region.size else 0.0
        # Potongan dianggap retak hanya bila model yakin DAN PCD juga menemukan garis retak di sana
        if prob >= TILE_CRACK_MIN and support >= TILE_PCD_SUPPORT and (hit is None or prob > hit["prob"]):
            hit = {"prob": prob, "box": [round(v, 2) for v in box], "pcd_ratio": round(support, 4)}
    return {"max_prob": max(probs) if probs else 0.0, "hit": hit}


def analyze_image(
    model: nn.Module,
    image: Image.Image,
    overlay_path: Path,
) -> dict[str, Any]:
    """Menjalankan inferensi AI dan analisis PCD pada satu foto, lalu menyimpan gambar overlay-nya."""
    # 1. Klasifikasi kondisi permukaan menggunakan model deep learning ResNet-18
    result = predict_image(model, image)
    # 2. Ekstraksi fitur garis retakan, filter pola tembok, dan segmentasi komponen retak dengan PCD
    pcd = analyze_crack_pixels(image)
    crack_ratio = float(pcd["crack_ratio"])

    flags: list[str] = []

    # Pemeriksaan per bagian: hanya bila model menilai foto utuh tidak retak, sementara PCD menemukan
    # garis yang bukan sekadar pola tembok. Hasil dinaikkan ke Retak bila ada potongan yang jelas retak.
    tile_check = None
    pattern_only_pre = pcd["has_pattern"] and not pcd["has_crack_features"]
    if not result["is_crack"] and pcd["has_crack_features"] and not pattern_only_pre:
        tile_check = tile_crack_check(model, image, pcd["mask"])
        if tile_check["hit"]:
            result = {
                **result,
                "class_key": CRACK_CLASS_KEY,
                "is_crack": True,
                "is_not_wall": False,
                "predicted_class": display_name(CRACK_CLASS_KEY),
                "confidence": tile_check["hit"]["prob"],
            }
            flags.append(
                "Retak terdeteksi saat foto diperiksa per bagian (foto utuh tampak tidak retak karena "
                "retaknya kecil dibanding seluruh foto)."
            )

    # Tandai peringatan jika model memprediksi gambar bukan foto dinding/beton
    if result.get("is_not_wall"):
        flags.append(
            "Gambar ini sepertinya bukan foto dinding atau beton. Unggah foto permukaan struktur."
        )

    predicted_class = result["predicted_class"]
    # True apabila PCD mendeteksi pola berulang/grid (mis. nat keramik/bata) tanpa sisa fitur retak
    pattern_only = pcd["has_pattern"] and not pcd["has_crack_features"]

    cracks: list[dict[str, Any]] = []
    crack_count = 0

    # 3. Gabungkan keputusan AI dan hasil pengukuran PCD untuk menentukan kelas akhir & keparahan
    if result["is_crack"] and pattern_only:
        # AI menduga retak, namun PCD memastikan garis hanyalah pola tembok teratur -> koreksi ke normal
        predicted_class = "Tidak Ada Retakan (Pola Tembok)"
        severity = "normal"
        flags.append(
            "Garis pada foto terbaca sebagai pola tembok (nat bata, keramik, atau motif), "
            "bukan retakan. Bila ada retakan di sela pola, cek langsung di lokasi."
        )
        save_crack_overlay(pcd["mask"], overlay_path, None)
    elif result["is_crack"]:
        # AI mendeteksi retak: gunakan hasil PCD untuk menghitung jumlah segmen & tingkat keparahan
        if pcd["has_crack_features"]:
            cracks = pcd["cracks"]
            crack_count = int(pcd["crack_count"])
            severity = estimate_severity(crack_ratio)
        else:
            # Jika retak terlalu halus hingga tidak tertangkap mask PCD, beri keparahan default ringan
            severity = "ringan"
            flags.append(
                "Garis retakan pada foto tidak terlihat jelas. Bisa jadi retak rambut yang "
                "sangat halus; cek langsung di lokasi."
            )
        save_crack_overlay(pcd["mask"], overlay_path, severity, cracks=cracks)
    else:
        # AI menyatakan tidak ada retakan
        severity = "normal"
        # Garis gelap pada dinding yang yakin dikenali model sebagai bermotif adalah nat/motif,
        # bukan tanda retak, jadi tidak perlu catatan "cek langsung".
        confident_texture = (
            result.get("class_key") == "1_texture_porous" and result["confidence"] >= LOW_CONFIDENCE
        )
        # Jika PCD menemukan banyak garis gelap padahal AI menilai normal, tambahkan flag verifikasi manual
        if (
            crack_ratio >= PCD_DISAGREE_RATIO
            and not result.get("is_not_wall")
            and not confident_texture
        ):
            flags.append(
                f"Ada pola garis gelap seluas {crack_ratio * 100:.1f}% foto yang mirip retakan. "
                "Cek langsung di lokasi untuk memastikan."
            )
        save_crack_overlay(pcd["mask"], overlay_path, None)

    # 4. Tambahkan catatan peringatan bila probabilitas prediksi model masih rendah
    if result["confidence"] < LOW_CONFIDENCE:
        flags.append(
            "Hasil kurang pasti. Ambil ulang foto yang lebih terang, fokus, dan "
            "diambil tegak lurus ke permukaan."
        )

    return {
        "predicted_class": predicted_class,
        "confidence": result["confidence"],
        "probabilities": result["probabilities"],
        "severity": severity,
        "crack_ratio": round(crack_ratio, 6),
        "review_flag": " ".join(flags),
        "tile_check": tile_check,
        "crack_count": crack_count,
        "cracks": cracks,
    }

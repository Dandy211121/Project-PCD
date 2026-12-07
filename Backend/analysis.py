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

from model_loader import predict_image
from pcd_edges import analyze_crack_pixels, estimate_severity, save_crack_overlay

LOW_CONFIDENCE = 0.65
PCD_DISAGREE_RATIO = 0.01


def analyze_image(
    model: nn.Module,
    image: Image.Image,
    overlay_path: Path,
) -> dict[str, Any]:
    result = predict_image(model, image)
    pcd = analyze_crack_pixels(image)
    crack_ratio = float(pcd["crack_ratio"])

    flags: list[str] = []

    if result.get("is_not_wall"):
        flags.append(
            "Gambar ini sepertinya bukan foto dinding atau beton. Unggah foto permukaan struktur."
        )

    predicted_class = result["predicted_class"]
    pattern_only = pcd["has_pattern"] and not pcd["has_crack_features"]

    cracks: list[dict[str, Any]] = []
    crack_count = 0

    if result["is_crack"] and pattern_only:
        predicted_class = "Tidak Ada Retakan (Pola Tembok)"
        severity = "normal"
        flags.append(
            "Garis pada foto terbaca sebagai pola tembok (nat bata, keramik, atau motif), "
            "bukan retakan. Bila ada retakan di sela pola, cek langsung di lokasi."
        )
        save_crack_overlay(pcd["mask"], overlay_path, None)
    elif result["is_crack"]:
        if pcd["has_crack_features"]:
            cracks = pcd["cracks"]
            crack_count = int(pcd["crack_count"])
            severity = estimate_severity(crack_ratio)
        else:
            severity = "ringan"
            flags.append(
                "Garis retakan pada foto tidak terlihat jelas. Bisa jadi retak rambut yang "
                "sangat halus; cek langsung di lokasi."
            )
        save_crack_overlay(pcd["mask"], overlay_path, severity, cracks=cracks)
    else:
        severity = "normal"
        # Garis gelap pada dinding yang yakin dikenali model sebagai bermotif adalah nat/motif,
        # bukan tanda retak, jadi tidak perlu catatan "cek langsung".
        confident_texture = (
            result.get("class_key") == "1_texture_porous" and result["confidence"] >= LOW_CONFIDENCE
        )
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
        "crack_count": crack_count,
        "cracks": cracks,
    }

"""Pipeline analisis gabungan: klasifikasi ResNet-18 + pengukuran retakan PCD.

Pembagian peran:
- Model ResNet-18 memutuskan KELAS (normal / tekstur berpori / retak).
  Confidence yang disimpan = probabilitas softmax asli dari model.
- PCD (pcd_edges) hanya dipakai untuk overlay garis retakan dan ESTIMASI
  tingkat keparahan dari luas area retakan. PCD tidak mengganti keputusan model.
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
# Luas area minimal pola garis gelap agar dianggap "PCD melihat retakan"
# ketika model memprediksi bukan retak (di bawah ini dianggap noise/pori).
PCD_DISAGREE_RATIO = 0.01


def analyze_image(model: nn.Module, image: Image.Image, overlay_path: Path) -> dict[str, Any]:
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

    if result["is_crack"] and pattern_only:
        # Garis yang dilihat model ternyata pola tembok -> tidak dihitung sebagai retakan
        predicted_class = "Tidak Ada Retakan (Pola Tembok)"
        severity = "normal"
        flags.append(
            "Garis pada foto terbaca sebagai pola tembok (nat bata, keramik, atau motif), "
            "bukan retakan. Bila ada retakan di sela pola, cek langsung di lokasi."
        )
        save_crack_overlay(pcd["mask"], overlay_path, None)
    elif result["is_crack"]:
        if pcd["has_crack_features"]:
            severity = estimate_severity(crack_ratio)
        else:
            severity = "ringan"
            flags.append(
                "Garis retakan pada foto tidak terlihat jelas. Bisa jadi retak rambut yang "
                "sangat halus; cek langsung di lokasi."
            )
        save_crack_overlay(pcd["mask"], overlay_path, severity)
    else:
        severity = "normal"
        if crack_ratio >= PCD_DISAGREE_RATIO and not result.get("is_not_wall"):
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
    }

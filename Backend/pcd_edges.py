from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

SEVERITY_RGB = {
    "ringan": (34, 197, 94),
    "sedang": (234, 179, 8),
    "berat": (249, 115, 22),
    "kritis": (239, 68, 68),
}


def generate_crack_edge_overlay(
    image: Image.Image,
    output_path: Path,
    severity: str = "sedang",
) -> dict[str, object]:
    """
    Deteksi garis tepi retakan menggunakan pemrosesan citra (local background
    subtraction + morphological filtering). Mengembalikan metadata apakah fitur
    retakan nyata terdeteksi agar tembok mulus tidak salah ditandai.
    """
    rgb = image.convert("RGB")
    max_dim = 900
    if max(rgb.size) > max_dim:
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

    gray = rgb.convert("L")
    smooth = gray.filter(ImageFilter.GaussianBlur(radius=1.2))
    local_bg = gray.filter(ImageFilter.GaussianBlur(radius=15))

    smooth_arr = np.asarray(smooth, dtype=np.float32)
    bg_arr = np.asarray(local_bg, dtype=np.float32)

    # Retakan nyata jauh lebih gelap secara lokal dibanding latar beton/tembok
    darkness_diff = bg_arr - smooth_arr
    crack_mask = darkness_diff > 18.0

    # Hilangkan noise bintik halus tekstur cat/beton
    mask_img = Image.fromarray((crack_mask.astype(np.uint8)) * 255, mode="L")
    cleaned = mask_img.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    cleaned_arr = np.asarray(cleaned, dtype=np.uint8) > 127

    h, w = smooth_arr.shape
    total_pixels = h * w
    crack_pixels = int(np.sum(cleaned_arr))
    crack_ratio = crack_pixels / total_pixels if total_pixels > 0 else 0.0

    # Ambang minimal agar tembok mulus / gradasi cahaya tidak dianggap retak
    has_crack_features = crack_pixels >= 45 and crack_ratio >= 0.0005

    rgba = np.zeros((h, w, 4), dtype=np.uint8)

    if has_crack_features:
        dilated = cleaned.filter(ImageFilter.MaxFilter(5))
        dilated_arr = np.asarray(dilated, dtype=np.uint8) > 127
        edge_arr = dilated_arr & (~cleaned_arr)

        r, g, b = SEVERITY_RGB.get(severity, SEVERITY_RGB["sedang"])
        rgba[cleaned_arr] = [r, g, b, 55]
        rgba[edge_arr] = [r, g, b, 235]

    overlay_img = Image.fromarray(rgba, mode="RGBA")
    overlay_img.save(output_path, format="PNG")

    return {
        "has_crack_features": has_crack_features,
        "crack_pixels": crack_pixels,
        "crack_ratio": round(crack_ratio, 6),
    }

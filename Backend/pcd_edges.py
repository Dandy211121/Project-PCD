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
) -> Path:
    """
    Deteksi garis tepi retakan menggunakan pemrosesan citra (local background
    subtraction + edge contour extraction) dan simpan sebagai overlay RGBA PNG.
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

    # Retakan umumnya lebih gelap dari latar beton/aspal di sekitarnya
    darkness_diff = bg_arr - smooth_arr
    crack_mask = darkness_diff > 13.0

    # Hilangkan noise titik terisolasi dengan median/erosi ringan via PIL Max/MinFilter
    mask_img = Image.fromarray((crack_mask.astype(np.uint8)) * 255, mode="L")
    cleaned = mask_img.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    dilated = cleaned.filter(ImageFilter.MaxFilter(5))

    cleaned_arr = np.asarray(cleaned, dtype=np.uint8) > 127
    dilated_arr = np.asarray(dilated, dtype=np.uint8) > 127

    # Garis tepi = batas luar di sekitar area retakan
    edge_arr = dilated_arr & (~cleaned_arr)

    # Fallback: jika gambar terlalu seragam, gunakan FIND_EDGES ter-threshold
    if not np.any(edge_arr):
        edges = smooth.filter(ImageFilter.FIND_EDGES)
        edge_arr = np.asarray(edges, dtype=np.uint8) > 42

    h, w = smooth_arr.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    r, g, b = SEVERITY_RGB.get(severity, SEVERITY_RGB["sedang"])

    # Isi tipis area retakan
    rgba[cleaned_arr] = [r, g, b, 55]
    # Garis tepi tegas di sekeliling retakan
    rgba[edge_arr] = [r, g, b, 235]

    overlay_img = Image.fromarray(rgba, mode="RGBA")
    overlay_img.save(output_path, format="PNG")
    return output_path

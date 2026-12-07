from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SEVERITY_RGB = {
    "ringan": (34, 197, 94),
    "sedang": (234, 179, 8),
    "berat": (249, 115, 22),
    "kritis": (239, 68, 68),
}

# Parameter deteksi (heuristik, belum dikalibrasi dengan data berlabel)
MAX_DIM = 900                # gambar diperkecil agar crack_ratio sebanding antar foto
DARKNESS_THRESHOLD = 18.0    # selisih kecerahan lokal minimal agar piksel dianggap celah
MIN_CRACK_PIXELS = 45
MIN_CRACK_RATIO = 0.0005

# Batas estimasi keparahan berdasarkan proporsi luas piksel retakan.
# CATATAN: ini estimasi visual, BUKAN lebar retakan dalam mm (foto tidak punya
# skala), sehingga tidak bisa langsung dipadankan dengan batas lebar ACI 224R.
# Filter pola tembok (bata, keramik, garis cat, wallpaper, batu alam)
PATTERN_PERIODICITY = 0.35   # autokorelasi mask: pola tembok 0.49-0.89, retakan 0.05-0.15
GRID_LINE_FILL = 0.6         # garis yang menutupi >= 60% lebar/tinggi foto = garis pola (nat)

SEVERITY_RATIO_BANDS = [
    (0.01, "ringan"),
    (0.03, "sedang"),
    (0.08, "berat"),
]


def _spread(mask: np.ndarray, k: int, rows: bool = True, cols: bool = True) -> np.ndarray:
    """Dilasi sederhana +-k piksel (vertikal dan/atau horizontal)."""
    out = mask.copy()
    for s in range(1, k + 1):
        if rows:
            out[s:] |= mask[:-s]
            out[:-s] |= mask[s:]
        if cols:
            out[:, s:] |= mask[:, :-s]
            out[:, :-s] |= mask[:, s:]
    return out


def periodicity(mask: np.ndarray) -> float:
    """
    Seberapa berulang pola pada mask (0 = acak, 1 = sangat berulang).
    Dihitung dari puncak autokorelasi (via FFT) di luar pergeseran kecil.
    Motif tembok berulang secara teratur; retakan tidak.
    """
    x = mask.astype(np.float32)
    x -= x.mean()
    if not np.any(x):
        return 0.0
    h, w = mask.shape
    spec = np.fft.rfft2(x, s=(2 * h, 2 * w))
    ac = np.fft.irfft2(spec * np.conj(spec))[:h, :w]
    ac /= ac[0, 0]
    r = max(int(0.04 * max(h, w)), 3)
    ac[:r, :] = 0  # abaikan pergeseran kecil (bentuk garis itu sendiri)
    ac[:, :r] = 0
    return float(ac.max())


def remove_wall_pattern(mask: np.ndarray) -> tuple[np.ndarray, bool]:
    """
    Buang garis pola tembok dari mask retakan:
    1. Garis lurus yang membentang hampir seluruh lebar/tinggi foto (nat keramik,
       nat bata horizontal, garis cat) -> dibuang (proyeksi baris/kolom).
    2. Bila sisa mask masih berulang teratur (motif wallpaper, batu, bata),
       sisa itu juga pola -> dibuang.
    Mengembalikan (mask_sisa, ada_pola).
    """
    if not mask.any():
        return mask, False

    pattern = periodicity(mask) >= PATTERN_PERIODICITY

    row_fill = _spread(mask, 2, rows=True, cols=False).mean(axis=1)
    col_fill = _spread(mask, 2, rows=False, cols=True).mean(axis=0)
    grid = np.zeros_like(mask)
    grid[row_fill >= GRID_LINE_FILL, :] = True
    grid[:, col_fill >= GRID_LINE_FILL] = True
    has_grid = grid.any() and (mask & _spread(grid, 3)).sum() >= 0.3 * mask.sum()

    if not (pattern or has_grid):
        return mask, False

    residual = mask & ~_spread(grid, 3)
    if residual.any() and periodicity(residual) >= PATTERN_PERIODICITY:
        residual = np.zeros_like(mask)
    return residual, True


def analyze_crack_pixels(image: Image.Image) -> dict[str, object]:
    """
    Deteksi piksel kandidat retakan dengan local background subtraction +
    morphological opening, lalu buang garis/motif pola tembok.
    Mengembalikan mask retakan dan metrik luasnya.
    """
    rgb = image.convert("RGB")
    if max(rgb.size) > MAX_DIM:
        rgb.thumbnail((MAX_DIM, MAX_DIM), Image.Resampling.LANCZOS)

    gray = rgb.convert("L")
    smooth = gray.filter(ImageFilter.GaussianBlur(radius=1.2))
    local_bg = gray.filter(ImageFilter.GaussianBlur(radius=15))

    smooth_arr = np.asarray(smooth, dtype=np.float32)
    bg_arr = np.asarray(local_bg, dtype=np.float32)

    # Retakan nyata jauh lebih gelap secara lokal dibanding latar beton/tembok
    crack_mask = (bg_arr - smooth_arr) > DARKNESS_THRESHOLD

    # Hilangkan noise bintik halus tekstur cat/beton (opening 3x3)
    mask_img = Image.fromarray(crack_mask.astype(np.uint8) * 255, mode="L")
    cleaned = mask_img.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    cleaned_arr = np.asarray(cleaned, dtype=np.uint8) > 127

    # Garis nat bata/keramik dan motif berulang bukan retakan
    cleaned_arr, has_pattern = remove_wall_pattern(cleaned_arr)

    total_pixels = cleaned_arr.size
    crack_pixels = int(np.sum(cleaned_arr))
    crack_ratio = crack_pixels / total_pixels if total_pixels > 0 else 0.0

    return {
        "mask": cleaned_arr,
        "has_crack_features": crack_pixels >= MIN_CRACK_PIXELS
        and crack_ratio >= MIN_CRACK_RATIO,
        "crack_pixels": crack_pixels,
        "has_pattern": has_pattern,
        "crack_ratio": round(crack_ratio, 6),
    }


def estimate_severity(crack_ratio: float) -> str:
    """Estimasi tingkat keparahan dari proporsi luas piksel retakan (heuristik)."""
    for upper, label in SEVERITY_RATIO_BANDS:
        if crack_ratio < upper:
            return label
    return "kritis"


def save_crack_overlay(mask: np.ndarray, output_path: Path, severity: str | None) -> None:
    """Simpan overlay PNG transparan. severity=None -> overlay kosong."""
    h, w = mask.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)

    if severity is not None:
        mask_img = Image.fromarray(mask.astype(np.uint8) * 255, mode="L")
        dilated_arr = np.asarray(mask_img.filter(ImageFilter.MaxFilter(5)), dtype=np.uint8) > 127
        edge_arr = dilated_arr & (~mask)

        r, g, b = SEVERITY_RGB.get(severity, SEVERITY_RGB["sedang"])
        rgba[mask] = [r, g, b, 55]
        rgba[edge_arr] = [r, g, b, 235]

    Image.fromarray(rgba, mode="RGBA").save(output_path, format="PNG")


def generate_crack_edge_overlay(
    image: Image.Image,
    output_path: Path,
    severity: str = "sedang",
) -> dict[str, object]:
    """Kompatibilitas lama: analisis + simpan overlay dalam satu panggilan."""
    info = analyze_crack_pixels(image)
    save_crack_overlay(
        info["mask"], output_path, severity if info["has_crack_features"] else None
    )
    return {k: v for k, v in info.items() if k != "mask"}

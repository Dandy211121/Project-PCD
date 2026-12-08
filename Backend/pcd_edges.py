"""Modul Pengolahan Citra Digital (PCD) untuk deteksi dan pengukuran garis retakan.

Tahapan utama yang dikerjakan:
1. Praproses grayscale + pengurangan latar lokal (local background subtraction)
   untuk memisahkan celah gelap retakan dari variasi pencahayaan permukaan.
2. Operasi morfologi (opening) untuk membersihkan noise bintik kecil.
3. Penyaringan pola tembok berulang (nat keramik, bata, wallpaper) menggunakan
   autokorelasi FFT dan proyeksi baris/kolom.
4. Segmentasi multi-retakan (connected-components BFS) + distance transform untuk
   menghitung jumlah retakan, panjang, lebar, serta menggambar overlay PNG transparan.
"""

from collections import deque
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

# Pemetaan warna RGB overlay berdasarkan tingkat keparahan retakan
SEVERITY_RGB = {
    "ringan": (34, 197, 94),
    "sedang": (234, 179, 8),
    "berat": (249, 115, 22),
    "kritis": (239, 68, 68),
}

# Parameter deteksi (heuristik)
MAX_DIM = 900                # gambar diperkecil agar metrik sebanding antar foto
DARKNESS_THRESHOLD = 18.0    # selisih kecerahan lokal minimal agar piksel dianggap celah
MIN_CRACK_PIXELS = 45        # jumlah minimal piksel agar dianggap ada fitur retakan
MIN_CRACK_RATIO = 0.0005     # proporsi minimal luas retakan terhadap seluruh piksel foto
MIN_COMPONENT_PIXELS = 25    # ukuran minimal satu komponen retakan agar bukan noise
MAX_CRACK_COMPONENTS = 15    # batas maksimum jumlah retakan terpisah yang dilaporkan

# Filter pola tembok (bata, keramik, garis cat, wallpaper, batu alam)
PATTERN_PERIODICITY = 0.35   # skor periodisitas: pola tembok 0.48-0.75, retakan (termasuk retak lurus) <= 0.17
GRID_LINE_FILL = 0.6         # garis yang menutupi >= 60% lebar/tinggi foto = garis pola (nat)

# Batas estimasi keparahan berdasarkan proporsi luas piksel retakan
SEVERITY_RATIO_BANDS = [
    (0.01, "ringan"),
    (0.03, "sedang"),
    (0.08, "berat"),
]


def _spread(mask: np.ndarray, k: int, rows: bool = True, cols: bool = True) -> np.ndarray:
    """Dilasi sederhana +-k piksel (vertikal dan/atau horizontal) menggunakan pergeseran array."""
    out = mask.copy()
    for s in range(1, k + 1):
        if rows:
            # Geser piksel ke bawah dan ke atas sejauh s
            out[s:] |= mask[:-s]
            out[:-s] |= mask[s:]
        if cols:
            # Geser piksel ke kanan dan ke kiri sejauh s
            out[:, s:] |= mask[:, :-s]
            out[:, :-s] |= mask[:, s:]
    return out


def _erode_3x3(mask: np.ndarray) -> np.ndarray:
    """Erosi 8-tetangga 3x3 (pure NumPy): piksel tetap True hanya jika seluruh 3x3 tetangganya True."""
    if mask.shape[0] < 3 or mask.shape[1] < 3:
        return np.zeros_like(mask)
    padded = np.pad(mask, 1, mode="constant", constant_values=False)
    out = np.ones_like(mask, dtype=bool)
    for dy in range(3):
        for dx in range(3):
            out &= padded[dy : dy + mask.shape[0], dx : dx + mask.shape[1]]
    return out


def _distance_transform(mask: np.ndarray, max_iter: int = 40) -> np.ndarray:
    """Estimasi jarak piksel ke tepi (radius setengah-lebar) lewat erosi berulang."""
    dist = np.zeros(mask.shape, dtype=np.int16)
    cur = mask.copy()
    step = 0
    # Setiap iterasi erosi mengupas 1 piksel dari tepi; piksel paling dalam bertahan paling lama
    while cur.any() and step < max_iter:
        dist[cur] += 1
        cur = _erode_3x3(cur)
        step += 1
    return dist


def periodicity(mask: np.ndarray) -> float:
    """
    Seberapa berulang pola pada mask (0 = acak, 1 = sangat berulang).

    Dihitung dari autokorelasi (via FFT, teorema Wiener-Khinchin). Pola berulang
    sejati (nat bata, keramik, wallpaper) punya puncak di pergeseran s tetapi
    lembah di s/2. Garis tunggal yang panjang (retak lurus) juga berkorelasi
    tinggi bila digeser searah garisnya, tetapi korelasinya di s/2 sama tingginya.
    Karena itu skor = max(ac[s] - ac[s/2]): tinggi untuk pola, rendah untuk retak.
    """
    x = mask.astype(np.float32)
    x -= x.mean()  # pusatkan sinyal ke nol agar rata-rata tidak mendominasi autokorelasi
    if not np.any(x):
        return 0.0
    h, w = mask.shape
    # Hitung autokorelasi 2D dengan zero-padding 2x ukuran menggunakan Fast Fourier Transform
    spec = np.fft.rfft2(x, s=(2 * h, 2 * w))
    ac = np.fft.irfft2(spec * np.conj(spec))[:h, :w]
    ac /= ac[0, 0]  # normalisasi agar puncak di pergeseran (0,0) bernilai 1.0
    full = ac[::2, ::2]                              # korelasi di pergeseran s = 2k
    half = ac[: full.shape[0], : full.shape[1]]      # korelasi di pergeseran s/2 = k
    score = full - np.maximum(half, 0.0)
    r = max(int(0.04 * max(h, w)), 3)
    dy = np.arange(full.shape[0])[:, None] * 2
    dx = np.arange(full.shape[1])[None, :] * 2
    score[(dy < r) | (dx < r)] = 0  # abaikan pergeseran kecil (bentuk garis itu sendiri)
    return float(score.max())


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

    # Cek apakah keseluruhan mask memiliki sifat periodik (berulang teratur)
    pattern = periodicity(mask) >= PATTERN_PERIODICITY

    # Deteksi garis grid lurus (horizontal/vertikal) dengan menghitung rasio piksel aktif per baris/kolom
    row_fill = _spread(mask, 2, rows=True, cols=False).mean(axis=1)
    col_fill = _spread(mask, 2, rows=False, cols=True).mean(axis=0)
    grid = np.zeros_like(mask)
    grid[row_fill >= GRID_LINE_FILL, :] = True
    grid[:, col_fill >= GRID_LINE_FILL] = True
    # Grid dianggap signifikan bila setidaknya 30% piksel mask berada di sepanjang garis grid
    has_grid = grid.any() and (mask & _spread(grid, 3)).sum() >= 0.3 * mask.sum()

    if not (pattern or has_grid):
        return mask, False

    # Hapus piksel yang menempel pada garis grid (nat); jika sisa masih periodik, kosongkan seluruhnya
    residual = mask & ~_spread(grid, 3)
    if residual.any() and periodicity(residual) >= PATTERN_PERIODICITY:
        residual = np.zeros_like(mask)
    return residual, True


def extract_crack_components(mask: np.ndarray) -> list[dict[str, Any]]:
    """
    Pisahkan beberapa retakan terpisah pada mask menggunakan connected-components,
    lalu hitung bounding box ternormalisasi, panjang, dan estimasi lebar tiap retakan (px).
    """
    if not mask.any():
        return []

    h, w = mask.shape
    # Dilasi ringan 2 px agar segmen retakan yang terputus sedikit tetap tergabung dalam 1 komponen
    grouped = _spread(mask, 2)
    # Peta jarak untuk memperkirakan ketebalan/lebar retakan pada tiap piksel
    dist_map = _distance_transform(mask)

    visited = np.zeros((h, w), dtype=bool)
    ys, xs = np.nonzero(grouped)
    raw_components: list[dict[str, Any]] = []

    # Daftar 8 arah tetangga (atas, bawah, kiri, kanan, dan 4 diagonal) untuk penelusuran BFS
    neighbors = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]

    # Telusuri setiap piksel aktif untuk mengelompokkan komponen retakan terhubung (BFS)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited[sy, sx]:
            continue
        q = deque([(sy, sx)])
        visited[sy, sx] = True
        min_y = max_y = sy
        min_x = max_x = sx
        pts_count = 0

        while q:
            cy, cx = q.popleft()
            if mask[cy, cx]:
                # Hitung jumlah piksel retak asli dan perbarui batas kotak (bounding box)
                pts_count += 1
                if cy < min_y:
                    min_y = cy
                if cy > max_y:
                    max_y = cy
                if cx < min_x:
                    min_x = cx
                if cx > max_x:
                    max_x = cx
            for dy, dx in neighbors:
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h and 0 <= nx < w and grouped[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))

        # Abaikan bintik kecil yang jumlah pikselnya di bawah ambang minimum
        if pts_count < MIN_COMPONENT_PIXELS:
            continue

        # Hitung estimasi lebar (persentil-95 & rata-rata) dan panjang garis retakan dalam piksel
        crop_mask = mask[min_y : max_y + 1, min_x : max_x + 1]
        crop_dist = dist_map[min_y : max_y + 1, min_x : max_x + 1]
        comp_dists = crop_dist[crop_mask]

        bw = max_x - min_x + 1
        bh = max_y - min_y + 1
        p95_radius = float(np.percentile(comp_dists, 95)) if comp_dists.size else 1.0
        max_width_px = max(1.0, round(p95_radius * 2.0, 2))
        avg_width_px = max(1.0, round(float(comp_dists.mean()) * 2.0, 2)) if comp_dists.size else 1.0
        diag_px = float(np.hypot(bw, bh))
        est_len_px = max(diag_px, pts_count / max(avg_width_px, 1.0))

        raw_components.append({
            "area_px": int(pts_count),
            # Koordinat bounding box dinormalisasi ke rentang [0, 1] terhadap lebar & tinggi gambar
            "bbox": [
                round(min_x / w, 4),
                round(min_y / h, 4),
                round((max_x + 1) / w, 4),
                round((max_y + 1) / h, 4),
            ],
            "max_width_px": round(max_width_px, 2),
            "avg_width_px": round(avg_width_px, 2),
            "length_px": round(est_len_px, 1),
        })

    # Urutkan komponen dari yang paling luas dan ambil maksimal MAX_CRACK_COMPONENTS
    raw_components.sort(key=lambda c: c["area_px"], reverse=True)
    result = []
    for idx, comp in enumerate(raw_components[:MAX_CRACK_COMPONENTS], start=1):
        comp["id"] = idx
        result.append(comp)
    return result


def analyze_crack_pixels(image: Image.Image) -> dict[str, Any]:
    """
    Deteksi piksel kandidat retakan dengan local background subtraction +
    morphological opening, buang garis/motif pola tembok, dan hitung
    komponen multi-retakan beserta ukurannya (px).
    """
    # Perkecil dimensi gambar jika melebihi MAX_DIM agar ukuran piksel & kecepatan seragam
    rgb = image.convert("RGB")
    if max(rgb.size) > MAX_DIM:
        rgb.thumbnail((MAX_DIM, MAX_DIM), Image.Resampling.LANCZOS)

    # Ubah ke grayscale lalu buat versi halus (kurangi noise) dan latar belakang lokal (blur besar)
    gray = rgb.convert("L")
    smooth = gray.filter(ImageFilter.GaussianBlur(radius=1.2))
    local_bg = gray.filter(ImageFilter.GaussianBlur(radius=15))

    smooth_arr = np.asarray(smooth, dtype=np.float32)
    bg_arr = np.asarray(local_bg, dtype=np.float32)

    # Piksel yang jauh lebih gelap dari latar sekitarnya dianggap kandidat celah retakan
    crack_mask = (bg_arr - smooth_arr) > DARKNESS_THRESHOLD

    # Morphological opening (MinFilter = erosi lalu MaxFilter = dilasi) untuk menghilangkan bintik noise
    mask_img = Image.fromarray(crack_mask.astype(np.uint8) * 255, mode="L")
    cleaned = mask_img.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    cleaned_arr = np.asarray(cleaned, dtype=np.uint8) > 127

    # Buang garis pola tembok (nat keramik/bata/motif berulang)
    cleaned_arr, has_pattern = remove_wall_pattern(cleaned_arr)

    # Hitung total piksel retakan dan rasio luas terhadap seluruh area foto
    total_pixels = cleaned_arr.size
    crack_pixels = int(np.sum(cleaned_arr))
    crack_ratio = crack_pixels / total_pixels if total_pixels > 0 else 0.0
    has_features = crack_pixels >= MIN_CRACK_PIXELS and crack_ratio >= MIN_CRACK_RATIO

    # Jika fitur retakan signifikan, pecah menjadi daftar segmen retakan individual
    cracks = extract_crack_components(cleaned_arr) if has_features else []

    return {
        "mask": cleaned_arr,
        "has_crack_features": has_features,
        "crack_pixels": crack_pixels,
        "has_pattern": has_pattern,
        "crack_ratio": round(crack_ratio, 6),
        "cracks": cracks,
        "crack_count": len(cracks),
    }


def estimate_severity(crack_ratio: float) -> str:
    """Estimasi tingkat keparahan dari proporsi luas piksel retakan (heuristik)."""
    for upper, label in SEVERITY_RATIO_BANDS:
        if crack_ratio < upper:
            return label
    return "kritis"


def save_crack_overlay(
    mask: np.ndarray,
    output_path: Path,
    severity: str | None,
    cracks: list[dict[str, Any]] | None = None,
) -> None:
    """Simpan overlay PNG transparan dengan kontur retakan + kotak penanda tiap retakan."""
    h, w = mask.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)  # kanvas transparan penuh (alpha = 0)

    if severity is not None:
        # Buat garis tepi (kontur) retakan dengan mengurangkan hasil dilasi terhadap mask asli
        mask_img = Image.fromarray(mask.astype(np.uint8) * 255, mode="L")
        dilated_arr = np.asarray(mask_img.filter(ImageFilter.MaxFilter(5)), dtype=np.uint8) > 127
        edge_arr = dilated_arr & (~mask)

        # Warnai isi retakan secara semi-transparan dan tepinya secara pekat sesuai tingkat keparahan
        r, g, b = SEVERITY_RGB.get(severity, SEVERITY_RGB["sedang"])
        rgba[mask] = [r, g, b, 55]
        rgba[edge_arr] = [r, g, b, 235]

        out_img = Image.fromarray(rgba, mode="RGBA")
        # Gambar kotak pembatas (bounding box) dan label nomor (#1, #2, ...) untuk setiap segmen retakan
        if cracks:
            draw = ImageDraw.Draw(out_img)
            box_color = (r, g, b, 210)
            tag_bg = (27, 30, 39, 215)
            for comp in cracks:
                x1, y1, x2, y2 = comp["bbox"]
                px1 = max(0, int(x1 * w) - 3)
                py1 = max(0, int(y1 * h) - 3)
                px2 = min(w - 1, int(x2 * w) + 3)
                py2 = min(h - 1, int(y2 * h) + 3)
                draw.rectangle([px1, py1, px2, py2], outline=box_color, width=2)
                tag = f"#{comp['id']}"
                tx = px1
                ty = max(0, py1 - 16)
                tw = len(tag) * 6 + 8
                draw.rectangle([tx, ty, min(w - 1, tx + tw), min(h - 1, ty + 15)], fill=tag_bg)
                draw.text((tx + 4, ty + 2), tag, fill=(255, 255, 255, 245))
        out_img.save(output_path, format="PNG")
        return

    # Jika tidak ada retakan (severity=None), simpan overlay kosong transparan
    Image.fromarray(rgba, mode="RGBA").save(output_path, format="PNG")

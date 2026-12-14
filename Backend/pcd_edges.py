"""Modul Pengolahan Citra Digital (PCD) untuk deteksi dan pengukuran garis retakan.

Tahapan utama yang dikerjakan:
1. Praproses grayscale + multi-scale two-sided dark-valley response untuk menonjolkan
   celah gelap retakan di kedua sisi sambil menekan tepi langkah (step-edge kusen/pintu).
2. Supresi area overexposed (kaca jendela/lampu terang) dan garis bingkai foto.
3. Penyaringan pola tembok berulang (nat keramik, bata, wallpaper) menggunakan
   autokorelasi FFT dan proyeksi baris/kolom.
4. Hysteresis dual-threshold + filter kelangsingan bentuk (buang bercak/noda beton)
   serta segmentasi multi-retakan (BFS) untuk overlay garis retakan PNG transparan.
"""

from collections import deque
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageFilter

# Pemetaan warna RGB overlay berdasarkan tingkat keparahan retakan
SEVERITY_RGB = {
    "ringan": (34, 197, 94),
    "sedang": (234, 179, 8),
    "berat": (249, 115, 22),
    "kritis": (239, 68, 68),
}

# Parameter deteksi (hasil kalibrasi sweep threshold & uji foto jendela/retak rambut)
MAX_DIM = 900                # gambar diperkecil agar metrik sebanding antar foto
DARKNESS_THRESHOLD = 8.0     # ambang lemah dark-valley untuk menyambungkan retak rambut halus
STRONG_THRESHOLD = 14.0      # ambang kuat dark-valley untuk memastikan inti retakan tegas (hysteresis)
VALLEY_SCALES = (2, 4, 8, 14, 24)  # skala jarak dua sisi (px) untuk menangkap retak rambut hingga lebar
MIN_RAW_COMPONENT_PIXELS = 20  # ukuran minimal komponen piksel mentah sebelum clustering
MIN_COMPONENT_DIAG = 20.0    # panjang diagonal minimal (px) agar bintik/pori kecil terbuang
MIN_CRACK_PIXELS = 45        # jumlah minimal piksel agar dianggap ada fitur retakan
MIN_CRACK_RATIO = 0.0005     # proporsi minimal luas retakan terhadap seluruh piksel foto
MIN_COMPONENT_PIXELS = 30    # ukuran minimal satu komponen retakan agar bukan noise
COMPONENT_LINK_RADIUS = 3    # radius dilasi ringan untuk menyambungkan celah putus tipis antar segmen
MAX_CRACK_COMPONENTS = 15
# Batas atas ambang celah hitam pekat, HANYA untuk mengukur retak yang sudah dipastikan model.
# Pada dinding bata kontras bata-nat menaikkan ambang adaptif sangat tinggi sehingga celah retak
# yang hitam pekat ikut terbuang. Tidak dipakai saat menentukan ada/tidaknya retak, karena pada
# dinding bata bersih batas ini juga menangkap sebagian nat gelap.
MEASURE_DEEP_GAP_MAX = 70.0    # batas maksimum jumlah retakan terpisah yang dilaporkan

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


def _count_separated_bands(flags: np.ndarray, min_gap: int = 15) -> int:
    """Menghitung jumlah pita garis lurus yang terpisah minimal `min_gap` piksel."""
    idx = np.flatnonzero(flags)
    if idx.size == 0:
        return 0
    return 1 + int(np.sum(np.diff(idx) > min_gap))


def remove_wall_pattern(mask: np.ndarray) -> tuple[np.ndarray, bool]:
    """
    Buang garis pola tembok dari mask retakan:
    1. Garis grid lurus berulang (nat keramik/bata: minimal 2 baris/kolom sejajar terpisah
       atau kombinasi baris + kolom) -> dibuang, sementara 1 garis retak horizontal/vertikal
       tunggal tidak ikut terpotong.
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
    row_hits = row_fill >= GRID_LINE_FILL
    col_hits = col_fill >= GRID_LINE_FILL

    # Syarat pola grid sejati: ada >= 3 garis sejajar terpisah atau kombinasi baris & kolom (nat keramik/bata)
    n_row_bands = _count_separated_bands(row_hits)
    n_col_bands = _count_separated_bands(col_hits)
    is_multi_line_grid = (n_row_bands >= 3) or (n_col_bands >= 3) or (n_row_bands >= 1 and n_col_bands >= 1)

    grid = np.zeros_like(mask)
    if is_multi_line_grid or pattern:
        grid[row_hits, :] = True
        grid[:, col_hits] = True
    # Grid dianggap signifikan bila setidaknya 30% piksel mask berada di sepanjang garis grid
    has_grid = is_multi_line_grid and grid.any() and (mask & _spread(grid, 3)).sum() >= 0.3 * mask.sum()

    if not (pattern or has_grid):
        return mask, False

    # Hapus piksel yang menempel pada garis grid (nat); jika sisa masih periodik, kosongkan seluruhnya
    residual = mask & ~_spread(grid, 3)
    if residual.any() and periodicity(residual) >= PATTERN_PERIODICITY:
        residual = np.zeros_like(mask)
    return residual, True


def _remove_border_frame_lines(
    mask: np.ndarray, margin: int = 10, fill: float = 0.8
) -> np.ndarray:
    """Buang garis bingkai/crop gelap di tepi luar foto agar tidak terbaca sebagai retakan."""
    h, w = mask.shape
    out = mask.copy()
    if h > 2 * margin and w > 2 * margin:
        row_mean = out.mean(axis=1)
        col_mean = out.mean(axis=0)
        for y in list(range(margin)) + list(range(h - margin, h)):
            if row_mean[y] >= fill:
                out[max(0, y - 2) : min(h, y + 3), :] = False
        for x in list(range(margin)) + list(range(w - margin, w)):
            if col_mean[x] >= fill:
                out[:, max(0, x - 2) : min(w, x + 3)] = False
    return out


def extract_crack_components(mask: np.ndarray) -> list[dict[str, Any]]:
    """
    Pisahkan beberapa retakan terpisah pada mask menggunakan connected-components,
    lalu hitung bounding box ternormalisasi, panjang, dan estimasi lebar tiap retakan (px).
    """
    if not mask.any():
        return []

    h, w = mask.shape
    # Dilasi ringan agar segmen retakan rambut yang terputus sedikit tetap tergabung dalam 1 komponen
    grouped = _spread(mask, COMPONENT_LINK_RADIUS)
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


def _overexposed_window_mask(gray_arr: np.ndarray) -> np.ndarray:
    """Deteksi area super terang/overexposed luas (mis. kaca jendela, langit, lampu)
    agar bayangan objek di balik kaca & tepi kaca tidak terbaca sebagai retakan.
    """
    h, w = gray_arr.shape
    bright = gray_arr >= 242.0
    min_area = int(0.008 * h * w)
    if bright.sum() < min_area:
        return np.zeros((h, w), dtype=bool)

    # Ambil hanya area terang terhubung yang cukup luas (>= 0,8% foto) agar pantulan kecil aman
    visited = np.zeros((h, w), dtype=bool)
    ys, xs = np.nonzero(bright)
    big_bright = np.zeros((h, w), dtype=bool)
    neighbors = [(-1, 0), (1, 0), (0, -1), (0, 1)]
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited[sy, sx]:
            continue
        q = deque([(sy, sx)])
        visited[sy, sx] = True
        pts = [(sy, sx)]
        while q:
            cy, cx = q.popleft()
            for dy, dx in neighbors:
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h and 0 <= nx < w and bright[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))
                    pts.append((ny, nx))
        if len(pts) >= min_area:
            for py, px in pts:
                big_bright[py, px] = True

    if not big_bright.any():
        return np.zeros((h, w), dtype=bool)

    # Closing + pelebaran tipis untuk menutup objek buram di dalam kaca jendela & bingkai dalamnya
    mask_img = Image.fromarray(big_bright.astype(np.uint8) * 255, mode="L")
    pad_r = max(21, int(0.075 * max(h, w))) | 1
    erode_r = max(5, int(0.015 * max(h, w))) | 1
    expanded = mask_img.filter(ImageFilter.MaxFilter(pad_r)).filter(ImageFilter.MinFilter(erode_r))
    return np.asarray(expanded, dtype=np.uint8) > 127


def _dark_valley_response(
    smooth_arr: np.ndarray, scales: tuple[int, ...] = VALLEY_SCALES
) -> np.ndarray:
    """Hitung respons lembah gelap dua sisi (4 arah, multi-skala).

    Pada retakan sejati (terang -> gelap -> terang), kedua sisi sama-sama lebih terang
    sehingga min(a - p, b - p) tinggi. Pada tepi langkah satu sisi (step-edge kusen
    jendela/pintu), satu sisi datar sehingga nilai minimumnya mendekati 0.
    """
    h, w = smooth_arr.shape
    resp = np.zeros((h, w), dtype=np.float32)
    dirs = [(0, 1), (1, 0), (1, 1), (1, -1)]
    for d in scales:
        pad = np.pad(smooth_arr, d, mode="edge")
        for dy, dx in dirs:
            a = pad[d - dy * d : d - dy * d + h, d - dx * d : d - dx * d + w]
            b = pad[d + dy * d : d + dy * d + h, d + dx * d : d + dx * d + w]
            val = np.minimum(a - smooth_arr, b - smooth_arr)
            np.maximum(resp, val, out=resp)
    return resp


def _hysteresis_and_shape_filter(
    weak_mask: np.ndarray, strong_mask: np.ndarray
) -> np.ndarray:
    """Terapkan hysteresis dual-threshold + tolak bercak/noda beton yang tidak berbentuk garis."""
    if not weak_mask.any():
        return np.zeros_like(weak_mask, dtype=bool)

    h, w = weak_mask.shape
    grouped = _spread(weak_mask, 2)
    visited = np.zeros((h, w), dtype=bool)
    ys, xs = np.nonzero(grouped)
    keep = np.zeros((h, w), dtype=bool)
    neighbors = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]

    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited[sy, sx]:
            continue
        q = deque([(sy, sx)])
        visited[sy, sx] = True
        pts: list[tuple[int, int]] = []
        strong_cnt = 0
        min_y = max_y = sy
        min_x = max_x = sx
        while q:
            cy, cx = q.popleft()
            if weak_mask[cy, cx]:
                pts.append((cy, cx))
                if strong_mask[cy, cx]:
                    strong_cnt += 1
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

        area = len(pts)
        if area < MIN_RAW_COMPONENT_PIXELS:
            continue
        bw = max_x - min_x + 1
        bh = max_y - min_y + 1
        diag = float(np.hypot(bw, bh))
        # Tolak bintik/pori kecil yang terlalu pendek
        if diag < MIN_COMPONENT_DIAG:
            continue

        eff_width = area / max(diag, 1.0)
        elongation = diag / max(eff_width, 1.0)
        fill = area / max(bw * bh, 1)
        # Tolak bercak/noda beton berbentuk gumpalan (blob) dengan kelangsingan rendah
        if elongation < 3.2 and fill > 0.30 and area < 900:
            continue

        # Hysteresis: lolos bila punya inti retak kuat (>= 6 px) atau garis retak rambut panjang
        if strong_cnt >= 6 or (diag >= 30.0 and elongation >= 3.5):
            for py, px in pts:
                keep[py, px] = True

    return keep


def analyze_crack_pixels(image: Image.Image, deep_gap_max: float | None = None) -> dict[str, Any]:
    """
    Deteksi piksel kandidat retakan dengan multi-scale dark-valley + supresi kaca
    overexposed + hysteresis & filter bentuk, buang pola tembok, lalu hitung metriknya.
    """
    # Perkecil dimensi gambar jika melebihi MAX_DIM agar ukuran piksel & kecepatan seragam
    rgb = image.convert("RGB")
    if max(rgb.size) > MAX_DIM:
        rgb.thumbnail((MAX_DIM, MAX_DIM), Image.Resampling.LANCZOS)

    # Ubah ke grayscale lalu haluskan ringan untuk meredam noise sensor kamera
    gray = rgb.convert("L")
    gray_arr = np.asarray(gray, dtype=np.float32)
    smooth = gray.filter(ImageFilter.GaussianBlur(radius=1.2))
    smooth_arr = np.asarray(smooth, dtype=np.float32)

    # Ekstraksi lembah gelap dua sisi (menghindari efek halo tepi kusen/pintu)
    valley = _dark_valley_response(smooth_arr, VALLEY_SCALES)

    # Tekan kandidat palsu di dalam/pinggir kaca jendela overexposed (retak hitam pekat < 110 tetap lolos)
    win_mask = _overexposed_window_mask(gray_arr)
    if win_mask.any():
        valley[win_mask & (smooth_arr > 110.0)] = 0.0

    # Threshold adaptif berbasis kekasaran permukaan (persentil ke-80):
    # - Dinding halus -> tetap di 8.0 / 14.0 agar retak rambut tetap tertangkap.
    # - Beton/plester kasar -> otomatis naik di atas noise tekstur permukaan.
    bg_roughness = float(np.percentile(valley, 80))
    weak_thresh = max(DARKNESS_THRESHOLD, bg_roughness * 2.8)
    strong_thresh = max(STRONG_THRESHOLD, weak_thresh * 1.5)

    # Tangkap retakan sangat lebar / menyentuh tepi foto yang benar-benar hitam pekat terhadap latar luas
    wide_bg = np.asarray(gray.filter(ImageFilter.GaussianBlur(radius=35)), dtype=np.float32)
    wall_med = float(np.median(smooth_arr))
    deep_gap_thresh = max(45.0, strong_thresh * 2.5)
    if deep_gap_max is not None:
        deep_gap_thresh = min(deep_gap_thresh, deep_gap_max)
    deep_crack_mask = ((wide_bg - smooth_arr) > deep_gap_thresh) & (smooth_arr < wall_med - 45.0)
    if win_mask.any():
        deep_crack_mask &= ~(win_mask & (smooth_arr > 110.0))

    weak_mask = (valley > weak_thresh) | deep_crack_mask
    strong_mask = (valley > strong_thresh) | deep_crack_mask

    # Hapus garis bingkai foto & pola tembok berulang (nat keramik/bata/motif)
    weak_mask = _remove_border_frame_lines(weak_mask)
    strong_mask &= weak_mask
    weak_mask, has_pattern = remove_wall_pattern(weak_mask)
    strong_mask &= weak_mask

    # Hysteresis + buang bercak/noda beton yang bukan berbentuk garis retakan
    cleaned_arr = _hysteresis_and_shape_filter(weak_mask, strong_mask)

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
    """Simpan overlay PNG transparan berisi garis kontur & isi tipis mengikuti bentuk retakan saja."""
    _ = cracks  # dipertahankan untuk kompatibilitas pemanggil; kotak & label #1 tidak digambar
    h, w = mask.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)  # kanvas transparan penuh (alpha = 0)

    if severity is not None and mask.any():
        # Buat garis tepi (kontur) retakan dengan mengurangkan hasil dilasi terhadap mask asli
        mask_img = Image.fromarray(mask.astype(np.uint8) * 255, mode="L")
        dilated_arr = np.asarray(mask_img.filter(ImageFilter.MaxFilter(5)), dtype=np.uint8) > 127
        edge_arr = dilated_arr & (~mask)

        # Warnai isi retakan secara semi-transparan dan garis tepinya secara pekat sesuai keparahan
        r, g, b = SEVERITY_RGB.get(severity, SEVERITY_RGB["sedang"])
        rgba[mask] = [r, g, b, 60]
        rgba[edge_arr] = [r, g, b, 235]

        Image.fromarray(rgba, mode="RGBA").save(output_path, format="PNG")
        return

    # Jika tidak ada retakan (severity=None), simpan overlay kosong transparan
    Image.fromarray(rgba, mode="RGBA").save(output_path, format="PNG")
